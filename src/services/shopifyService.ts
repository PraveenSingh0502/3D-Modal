import type { ProductConfiguration } from '../types/configurator';
import type { PriceQuote } from '../types/pricing';
import type { ProductDefinition } from '../types/product';
import type { ShopifyCartAddPayload, ShopifyCartItem } from '../types/shopify';
import { getActiveSections } from '../config/products';

/**
 * Deterministic numeric variant ID lookup mirroring Shopify Storefront variant IDs.
 * In a live Shopify theme/Hydrogen storefront, this maps option SKU keys to variant.id.
 */
const SHOPIFY_VARIANT_IDS: Record<string, number> = {
  'MVP-CT10-FRM40-65-W0-SS': 4491029301,
  'MVP-CT10-FRM40-65-W1B-SS': 4491029302,
  'MVP-CT10-FRM40-65-W1B-DS': 4491029303,
  'MVP-CT10-FRM40-65-W1B2H-SS': 4491029304,
  'MVP-CT10-FRM40-65-W1B2H-DS': 4491029305,
  'MVP-CT10-FRM40-65-W3F-SS': 4491029306,
  'MVP-CT10-FRM40-65-W3F-DS': 4491029307,
  'MVP-CT10-FRM40-55-W0-SS': 4491029315,
  'MVP-CT10-FRM40-55-W1B-SS': 4491029316,
  'MVP-CT10-FRM40-55-W1B-DS': 4491029317,
  'MVP-CT10-FRM40-55-W1B2H-SS': 4491029318,
  'MVP-CT10-FRM40-55-W1B2H-DS': 4491029319,
  'MVP-CT10-FRM40-55-W3F-SS': 4491029320,
  'MVP-CT10-FRM40-55-W3F-DS': 4491029321,
  'MVP-CT10-TOP-65-W0-SS': 4491029308,
  'MVP-CT10-TOP-65-W1B-SS': 4491029309,
  'MVP-CT10-TOP-65-W1B-DS': 4491029310,
  'MVP-CT10-TOP-65-W1B2H-SS': 4491029311,
  'MVP-CT10-TOP-65-W1B2H-DS': 4491029312,
  'MVP-CT10-TOP-65-W3F-SS': 4491029313,
  'MVP-CT10-TOP-65-W3F-DS': 4491029314,
  'MVP-CT10-TOP-55-W0-SS': 4491029322,
  'MVP-TT6-4S-FIT': 4491029401,
  'MVP-TT6-4S-DRP': 4491029402,
  'MVP-TT6-3S-FIT': 4491029403,
  'MVP-TT6-3S-DRP': 4491029404,
};

export function resolveVariantSku(
  product: ProductDefinition,
  selectedOptions: Record<string, string>,
): { sku: string; variantId: number; variantTitle: string } {
  const skuParts = [product.skuPrefix];
  const titleParts: string[] = [];

  for (const group of product.optionGroups) {
    const selectedId = selectedOptions[group.id];
    if (!selectedId) continue;

    if (group.visibleWhen) {
      const visible = Object.entries(group.visibleWhen).every(([depId, allowed]) =>
        allowed.includes(selectedOptions[depId] ?? ''),
      );
      if (!visible) {
        skuParts.push('SS');
        continue;
      }
    }

    const choice = group.choices.find((c) => c.id === selectedId);
    if (choice) {
      skuParts.push(choice.skuCode);
      titleParts.push(choice.label);
    }
  }

  const sku = skuParts.join('-');
  const variantId = SHOPIFY_VARIANT_IDS[sku] ?? 4491029999;

  return {
    sku,
    variantId,
    variantTitle: titleParts.join(' / '),
  };
}

function summarizeConfiguration(
  product: ProductDefinition,
  config: ProductConfiguration,
): string {
  const activeSections = getActiveSections(product, config.selectedOptions);
  const customizedCount = activeSections.filter((sec) => {
    const d = config.sections[sec.id];
    return d && d.layers.some((l) => l.visible);
  }).length;

  return `${customizedCount}/${activeSections.length} panels with artwork`;
}

/**
 * Builds a standard Shopify Ajax Cart API (`/cart/add.js`) payload.
 * Keys prefixed with `_` are hidden from customer checkout receipts in Shopify
 * while remaining available in Order Admin & fulfillment webhooks.
 */
export function buildShopifyCartItem(
  product: ProductDefinition,
  config: ProductConfiguration,
  quote: PriceQuote,
  previewImageUrl?: string,
): ShopifyCartItem {
  const { sku, variantId, variantTitle } = resolveVariantSku(
    product,
    config.selectedOptions,
  );

  const addonLabels = config.selectedAddons
    .map((id) => product.addons.find((a) => a.id === id)?.label)
    .filter((label): label is string => Boolean(label));

  const properties: Record<string, string> = {
    'Configuration ID': config.configId,
    'Artwork Summary': summarizeConfiguration(product, config),
    'Turnaround': quote.estimatedTurnaround,
    'Quoted Unit Price': `$${quote.unitFinalPrice.toFixed(2)}`,
    'Add-ons': addonLabels.length > 0 ? addonLabels.join(', ') : 'None',
    _product_id: product.id,
    _sku: sku,
    _quote_id: quote.quoteId,
    _quoted_total_cents: String(Math.round(quote.totalPrice * 100)),
    _config_schema: config.schemaVersion,
    _pdf_proof_ref: `proof-${config.configId}.pdf`,
  };

  const ajaxPayload: ShopifyCartAddPayload = {
    items: [
      {
        id: variantId,
        quantity: config.quantity,
        properties,
      },
    ],
  };

  return {
    lineKey: `${sku}-${config.configId}-${Date.now()}`,
    variantId,
    sku,
    productTitle: product.name,
    variantTitle,
    quantity: config.quantity,
    unitPrice: quote.unitFinalPrice,
    linePrice: quote.totalPrice,
    properties,
    previewImageUrl,
    ajaxPayload,
    addedAt: new Date().toISOString(),
  };
}

/**
 * Dispatches to a real Shopify `/cart/add.js` endpoint when running inside a Shopify
 * storefront or configured proxy, or succeeds cleanly in local mock mode.
 */
export async function submitToShopifyCart(
  item: ShopifyCartItem,
): Promise<{ mode: 'live' | 'mock'; item: ShopifyCartItem }> {
  const shopifyCartEndpoint = import.meta.env.VITE_SHOPIFY_CART_ADD_URL as string | undefined;

  if (shopifyCartEndpoint) {
    const res = await fetch(shopifyCartEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item.ajaxPayload),
    });
    if (!res.ok) {
      throw new Error(`Shopify cart add failed with status ${res.status}`);
    }
    return { mode: 'live', item };
  }

  // Simulate realistic cart endpoint roundtrip
  await new Promise((r) => setTimeout(r, 180));
  return { mode: 'mock', item };
}
