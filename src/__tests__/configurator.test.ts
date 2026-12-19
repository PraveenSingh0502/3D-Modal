import { describe, expect, it } from 'vitest';
import { CANOPY_TENT_10X10 } from '../config/products/canopyTent10x10';
import { TABLE_THROW_6FT } from '../config/products/tableThrow6ft';
import { getActiveSections } from '../config/products';
import { MockPricingClient } from '../services/pricingService';
import { buildShopifyCartItem, resolveVariantSku } from '../services/shopifyService';
import {
  configuratorReducer,
  createInitialConfiguration,
  createInitialHistory,
} from '../state/configuratorReducer';
import type { ImageLayer } from '../types/configurator';

describe('Product Registry & Conditional Sections', () => {
  it('activates only roof peaks and valances when no walls are selected', () => {
    const active = getActiveSections(CANOPY_TENT_10X10, {
      framePackage: 'canopy-frame',
      wallPackage: 'no-walls',
      printSide: 'single-sided',
    });
    expect(active.map((s) => s.id)).toEqual([
      'peak-front',
      'peak-back',
      'peak-left',
      'peak-right',
      'valance-front',
      'valance-back',
      'valance-left',
      'valance-right',
    ]);
  });

  it('activates back wall and half side walls when back-half-walls is chosen', () => {
    const active = getActiveSections(CANOPY_TENT_10X10, {
      framePackage: 'canopy-frame',
      wallPackage: 'back-half-walls',
      printSide: 'double-sided',
    });
    const ids = active.map((s) => s.id);
    expect(ids).toContain('wall-back');
    expect(ids).toContain('half-wall-left');
    expect(ids).toContain('half-wall-right');
    expect(ids).not.toContain('wall-left');
  });
});

describe('MockPricingClient', () => {
  const client = new MockPricingClient(0);

  it('computes base canopy + frame price accurately', async () => {
    const config = createInitialConfiguration(CANOPY_TENT_10X10);
    const quote = await client.calculateQuote(CANOPY_TENT_10X10, config);
    expect(quote.unitBasePrice).toBe(549);
    expect(quote.totalPrice).toBe(549);
  });

  it('applies wall options, double-sided print multiplier, add-ons, and volume discounts', async () => {
    const config = createInitialConfiguration(CANOPY_TENT_10X10);
    config.selectedOptions = {
      framePackage: 'canopy-frame',
      wallPackage: 'three-full-walls',
      printSide: 'double-sided',
    };
    config.selectedAddons = ['sandbags'];
    config.quantity = 5; // 10% volume discount

    const quote = await client.calculateQuote(CANOPY_TENT_10X10, config);
    // 549 + 419 + (85 * 2) + 65 = 1203 per unit -> 6015 gross -> 10% off = 5413.50
    expect(quote.unitSubtotal).toBe(1203);
    expect(quote.discountPercent).toBe(10);
    expect(quote.totalPrice).toBe(5413.5);
  });

  it('adds dynamic customization surcharges for non-palette hex and >2 image panels', async () => {
    const config = createInitialConfiguration(CANOPY_TENT_10X10);
    config.sections['peak-front']!.backgroundColor = '#123456'; // Custom hex

    const sampleImg: ImageLayer = {
      id: 'img-1',
      type: 'image',
      name: 'Logo',
      src: 'data:image/png;base64,AA==',
      fileName: 'logo.png',
      naturalWidth: 200,
      naturalHeight: 200,
      preserveAspect: true,
      x: 0.5,
      y: 0.5,
      width: 0.3,
      height: 0.3,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
    };

    config.sections['peak-front']!.layers.push({ ...sampleImg, id: 'i1' });
    config.sections['peak-back']!.layers.push({ ...sampleImg, id: 'i2' });
    config.sections['valance-front']!.layers.push({ ...sampleImg, id: 'i3' });

    const quote = await client.calculateQuote(CANOPY_TENT_10X10, config);
    // 1 extra image panel ($15) + 1 custom hex match ($25) = $40
    expect(quote.unitCustomizationPrice).toBe(40);
    expect(quote.totalPrice).toBe(589);
  });

  it('prices compact 5x5 canopy model option', async () => {
    const config = createInitialConfiguration(CANOPY_TENT_10X10);
    config.selectedOptions.tentModel = 'tent-55';
    const quote = await client.calculateQuote(CANOPY_TENT_10X10, config);
    expect(quote.unitBasePrice).toBe(549);
    expect(quote.unitOptionsPrice).toBe(-60);
    expect(quote.totalPrice).toBe(489);
  });

  it('prices secondary reusable product (6ft Table Throw)', async () => {
    const config = createInitialConfiguration(TABLE_THROW_6FT);
    const quote = await client.calculateQuote(TABLE_THROW_6FT, config);
    expect(quote.unitBasePrice).toBe(189);
    expect(quote.unitOptionsPrice).toBe(20);
    expect(quote.totalPrice).toBe(209);
  });
});

describe('Shopify Cart Adapter', () => {
  it('resolves deterministic SKU & variant ID and produces Ajax Cart payload', async () => {
    const client = new MockPricingClient(0);
    const config = createInitialConfiguration(CANOPY_TENT_10X10);
    config.selectedOptions = {
      framePackage: 'canopy-frame',
      tentModel: 'tent-65',
      wallPackage: 'back-half-walls',
      printSide: 'double-sided',
    };
    const quote = await client.calculateQuote(CANOPY_TENT_10X10, config);

    const resolved = resolveVariantSku(CANOPY_TENT_10X10, config.selectedOptions);
    expect(resolved.sku).toBe('MVP-CT10-FRM40-65-W1B2H-DS');
    expect(resolved.variantId).toBe(4491029305);

    const cartItem = buildShopifyCartItem(CANOPY_TENT_10X10, config, quote);
    expect(cartItem.ajaxPayload.items[0]?.id).toBe(4491029305);
    expect(cartItem.properties._config_id).toBeUndefined();
    expect(cartItem.properties['Configuration ID']).toBe(config.configId);
    expect(cartItem.properties._pdf_proof_ref).toBe(`proof-${config.configId}.pdf`);
  });
});

describe('Configurator Reducer & Undo/Redo', () => {
  it('records history and supports undo/redo and group syncing', () => {
    let state = createInitialHistory(CANOPY_TENT_10X10);

    state = configuratorReducer(state, {
      type: 'SET_SECTION_BG',
      sectionId: 'peak-front',
      color: '#B91C1C',
    });
    expect(state.present.sections['peak-front']?.backgroundColor).toBe('#B91C1C');

    state = configuratorReducer(state, {
      type: 'SYNC_SECTION_TO_GROUP',
      product: CANOPY_TENT_10X10,
      sourceSectionId: 'peak-front',
      syncGroup: 'roof-peaks',
    });
    expect(state.present.sections['peak-back']?.backgroundColor).toBe('#B91C1C');
    expect(state.present.sections['peak-left']?.backgroundColor).toBe('#B91C1C');

    state = configuratorReducer(state, { type: 'UNDO' });
    expect(state.present.sections['peak-back']?.backgroundColor).toBe('#0F294A');

    state = configuratorReducer(state, { type: 'REDO' });
    expect(state.present.sections['peak-back']?.backgroundColor).toBe('#B91C1C');
  });
});
