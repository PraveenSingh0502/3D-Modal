import type { ProductConfiguration } from '../types/configurator';
import type { PriceQuote } from '../types/pricing';
import type { ShopifyCartAddPayload } from '../types/shopify';

export const EMBED_MESSAGE_SOURCE = 'mvp-canopy-configurator';

export type OutboundEmbedEvent =
  | {
      source: typeof EMBED_MESSAGE_SOURCE;
      type: 'CONFIGURATOR_READY';
      payload: { productId: string; configId: string };
    }
  | {
      source: typeof EMBED_MESSAGE_SOURCE;
      type: 'CONFIG_CHANGED';
      payload: { config: ProductConfiguration };
    }
  | {
      source: typeof EMBED_MESSAGE_SOURCE;
      type: 'PRICE_UPDATED';
      payload: { quote: PriceQuote };
    }
  | {
      source: typeof EMBED_MESSAGE_SOURCE;
      type: 'ADD_TO_CART';
      payload: {
        ajaxPayload: ShopifyCartAddPayload;
        quote: PriceQuote;
        config: ProductConfiguration;
      };
    }
  | {
      source: typeof EMBED_MESSAGE_SOURCE;
      type: 'RESIZE';
      payload: { height: number };
    };

export type InboundEmbedCommand =
  | { type: 'LOAD_CONFIG'; payload: { config: ProductConfiguration } }
  | { type: 'SET_OPTIONS'; payload: { selectedOptions: Record<string, string> } }
  | { type: 'REQUEST_STATE' };

export function postEmbedMessage(
  event: Omit<OutboundEmbedEvent, 'source'>,
  targetOrigin = '*',
): void {
  if (typeof window === 'undefined' || window.parent === window) {
    return;
  }
  window.parent.postMessage(
    {
      source: EMBED_MESSAGE_SOURCE,
      ...event,
    },
    targetOrigin,
  );
}

export function isInboundEmbedCommand(data: unknown): data is InboundEmbedCommand {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as { type?: unknown };
  return (
    candidate.type === 'LOAD_CONFIG' ||
    candidate.type === 'SET_OPTIONS' ||
    candidate.type === 'REQUEST_STATE'
  );
}
