import type { ProductConfiguration } from '../types/configurator';
import type { PriceLineItem, PriceQuote } from '../types/pricing';
import type { ProductDefinition } from '../types/product';
import { getActiveSections } from '../config/products';

/**
 * Contract for any pricing backend (REST API, GraphQL Storefront Pricing, or local mock).
 * Replacing MockPricingClient with HttpPricingClient requires no UI changes.
 */
export interface PricingClient {
  calculateQuote(
    product: ProductDefinition,
    config: ProductConfiguration,
    signal?: AbortSignal,
  ): Promise<PriceQuote>;
}

interface CatalogPricingRule {
  baseByOption: Record<string, Record<string, number>>;
  addonPrices: Record<string, number>;
  /** Fee per customized section beyond free standard roof branding, or per custom artwork upload. */
  complexArtworkSurchargePerPanel: number;
  customHexColorMatchFee: number;
}

const STANDARD_PALETTE_HEX = new Set([
  '#FFFFFF',
  '#14171A',
  '#363C44',
  '#0F294A',
  '#1D4ED8',
  '#0284C7',
  '#166534',
  '#15803D',
  '#B91C1C',
  '#DC2626',
  '#EA580C',
  '#EAB308',
  '#7F1D1D',
  '#5B21B6',
  '#D6C7B2',
  '#CBD5E1',
  '#1E3A5F',
]);

const CATALOG_RULES: Record<string, CatalogPricingRule> = {
  'canopy-tent-10x10': {
    baseByOption: {
      framePackage: {
        'canopy-frame': 549,
        'canopy-only': 349,
      },
      tentModel: {
        'tent-65': 0,
        'tent-55': -60,
      },
      wallPackage: {
        'no-walls': 0,
        'back-wall': 149,
        'back-half-walls': 329,
        'three-full-walls': 419,
      },
      printSide: {
        'single-sided': 0,
        'double-sided': 85,
      },
    },
    addonPrices: {
      sandbags: 65,
      'led-lights': 49,
      'rush-24h': 95,
    },
    complexArtworkSurchargePerPanel: 15,
    customHexColorMatchFee: 25,
  },
  'table-throw-6ft': {
    baseByOption: {
      backStyle: {
        'full-4-sided': 189,
        'open-back': 169,
      },
      fitStyle: {
        'fitted-box': 20,
        'relaxed-drape': 0,
      },
    },
    addonPrices: {
      'carry-case': 29,
      'rush-24h': 45,
    },
    complexArtworkSurchargePerPanel: 12,
    customHexColorMatchFee: 25,
  },
};

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function getVolumeDiscountPercent(quantity: number): number {
  if (quantity >= 10) return 15;
  if (quantity >= 5) return 10;
  if (quantity >= 2) return 5;
  return 0;
}

/**
 * Simulated async pricing API client. Mimics network latency and server-side
 * rule evaluation so the UI exercises real async states and cancellation.
 */
export class MockPricingClient implements PricingClient {
  private readonly latencyMs: number;

  constructor(latencyMs = 140) {
    this.latencyMs = latencyMs;
  }

  async calculateQuote(
    product: ProductDefinition,
    config: ProductConfiguration,
    signal?: AbortSignal,
  ): Promise<PriceQuote> {
    if (this.latencyMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, this.latencyMs);
        if (signal) {
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              reject(new DOMException('Pricing quote request aborted', 'AbortError'));
            },
            { once: true },
          );
        }
      });
    }

    if (signal?.aborted) {
      throw new DOMException('Pricing quote request aborted', 'AbortError');
    }

    const rules = CATALOG_RULES[product.id];
    if (!rules) {
      throw new Error(`No pricing rules configured for product "${product.id}"`);
    }

    const lineItems: PriceLineItem[] = [];
    let unitBasePrice = 0;
    let unitOptionsPrice = 0;

    // 1. Evaluate option groups (first group is treated as base SKU price, subsequent groups as options)
    product.optionGroups.forEach((group, index) => {
      const selectedChoiceId = config.selectedOptions[group.id];
      if (!selectedChoiceId) return;

      // Skip hidden conditional option groups (e.g. printSide when wallPackage is no-walls)
      if (group.visibleWhen) {
        const visible = Object.entries(group.visibleWhen).every(([depId, allowed]) =>
          allowed.includes(config.selectedOptions[depId] ?? ''),
        );
        if (!visible) return;
      }

      const choice = group.choices.find((c) => c.id === selectedChoiceId);
      const rawAmount = rules.baseByOption[group.id]?.[selectedChoiceId] ?? 0;

      // Double-sided print scales dynamically with wall count
      let resolvedAmount = rawAmount;
      if (group.id === 'printSide' && selectedChoiceId === 'double-sided') {
        const wallChoice = config.selectedOptions.wallPackage;
        const wallMultiplier = wallChoice === 'three-full-walls' || wallChoice === 'back-half-walls' ? 2 : 1;
        resolvedAmount = rawAmount * wallMultiplier;
      }

      if (index === 0) {
        unitBasePrice = resolvedAmount;
        lineItems.push({
          id: `opt-${group.id}`,
          label: choice?.label ?? group.label,
          category: 'base',
          amount: resolvedAmount,
        });
      } else if (resolvedAmount !== 0) {
        unitOptionsPrice += resolvedAmount;
        lineItems.push({
          id: `opt-${group.id}`,
          label: choice?.label ?? group.label,
          category: 'option',
          amount: resolvedAmount,
        });
      }
    });

    // 2. Dynamic customization pricing based on active sections' layers & custom color matching
    const activeSections = getActiveSections(product, config.selectedOptions);
    let customImagePanels = 0;
    let usesNonStandardColor = false;

    for (const sectionDef of activeSections) {
      const design = config.sections[sectionDef.id];
      if (!design) continue;

      if (!STANDARD_PALETTE_HEX.has(design.backgroundColor.toUpperCase())) {
        usesNonStandardColor = true;
      }

      const hasUploadedArtwork = design.layers.some(
        (layer) => layer.visible && layer.type === 'image',
      );
      if (hasUploadedArtwork) {
        customImagePanels += 1;
      }
    }

    let unitCustomizationPrice = 0;
    // First 2 panels with logo graphics are included free; extra multi-panel graphic setups add a small prepress fee
    const billableArtworkPanels = Math.max(0, customImagePanels - 2);
    if (billableArtworkPanels > 0) {
      const artworkFee = billableArtworkPanels * rules.complexArtworkSurchargePerPanel;
      unitCustomizationPrice += artworkFee;
      lineItems.push({
        id: 'cust-multipanel-art',
        label: `Multi-Panel Graphic Prepress (${billableArtworkPanels} extra panel${billableArtworkPanels > 1 ? 's' : ''})`,
        category: 'customization',
        amount: artworkFee,
        note: 'First 2 logo panels included free',
      });
    }

    if (usesNonStandardColor) {
      unitCustomizationPrice += rules.customHexColorMatchFee;
      lineItems.push({
        id: 'cust-pantone-match',
        label: 'Custom Hex / PMS Color Calibration',
        category: 'customization',
        amount: rules.customHexColorMatchFee,
        note: 'Triggered by non-palette hex background',
      });
    }

    // 3. Hardware & service add-ons
    let unitAddonsPrice = 0;
    for (const addonId of config.selectedAddons) {
      const addonDef = product.addons.find((a) => a.id === addonId);
      const price = rules.addonPrices[addonId] ?? 0;
      if (addonDef && price > 0) {
        unitAddonsPrice += price;
        lineItems.push({
          id: `addon-${addonId}`,
          label: addonDef.label,
          category: 'addon',
          amount: price,
        });
      }
    }

    const quantity = Math.max(1, Math.floor(config.quantity));
    const unitSubtotal = roundCurrency(
      unitBasePrice + unitOptionsPrice + unitCustomizationPrice + unitAddonsPrice,
    );
    const discountPercent = getVolumeDiscountPercent(quantity);
    const grossTotal = roundCurrency(unitSubtotal * quantity);
    const discountAmount = roundCurrency((grossTotal * discountPercent) / 100);
    const totalPrice = roundCurrency(grossTotal - discountAmount);
    const unitFinalPrice = roundCurrency(totalPrice / quantity);

    if (discountPercent > 0) {
      lineItems.push({
        id: 'discount-volume',
        label: `Volume Discount (${discountPercent}% off for ${quantity}+ units)`,
        category: 'discount',
        amount: -discountAmount,
      });
    }

    const hasRush = config.selectedAddons.includes('rush-24h');

    return {
      quoteId: `QT-${Date.now().toString(36).toUpperCase()}`,
      currency: 'USD',
      unitBasePrice,
      unitOptionsPrice,
      unitCustomizationPrice,
      unitAddonsPrice,
      unitSubtotal,
      discountPercent,
      discountAmount,
      unitFinalPrice,
      totalPrice,
      lineItems,
      estimatedTurnaround: hasRush ? '24-Hour Priority Dispatch' : product.leadTimeLabel,
      calculatedAt: new Date().toISOString(),
    };
  }
}

/**
 * Production-ready HTTP pricing client skeleton showing how a real backend replaces MockPricingClient.
 */
export class HttpPricingClient implements PricingClient {
  private readonly endpointUrl: string;

  constructor(endpointUrl: string) {
    this.endpointUrl = endpointUrl;
  }

  async calculateQuote(
    product: ProductDefinition,
    config: ProductConfiguration,
    signal?: AbortSignal,
  ): Promise<PriceQuote> {
    const response = await fetch(this.endpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: product.id,
        selectedOptions: config.selectedOptions,
        selectedAddons: config.selectedAddons,
        quantity: config.quantity,
        sections: Object.values(config.sections).map((s) => ({
          sectionId: s.sectionId,
          backgroundColor: s.backgroundColor,
          layerCount: s.layers.filter((l) => l.visible).length,
          hasImages: s.layers.some((l) => l.visible && l.type === 'image'),
        })),
      }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`Pricing API error (${response.status})`);
    }
    return (await response.json()) as PriceQuote;
  }
}

const configuredEndpoint = import.meta.env.VITE_PRICING_API_URL as string | undefined;

export const pricingService: PricingClient = configuredEndpoint
  ? new HttpPricingClient(configuredEndpoint)
  : new MockPricingClient();
