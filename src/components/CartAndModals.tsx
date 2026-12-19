import { useState } from 'react';
import { Check, Code2, Copy, ExternalLink, ShoppingBag, Trash2, X } from 'lucide-react';
import type { ProductConfiguration } from '../types/configurator';
import type { ShopifyCartItem } from '../types/shopify';

interface ShopifyCartDrawerProps {
  open: boolean;
  items: ShopifyCartItem[];
  lastMode: 'live' | 'mock';
  onClose: () => void;
  onRemoveItem: (lineKey: string) => void;
}

export function ShopifyCartDrawer({
  open,
  items,
  lastMode,
  onClose,
  onRemoveItem,
}: ShopifyCartDrawerProps) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.linePrice, 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div className="drawer-title">
            <ShoppingBag size={18} />
            <h3>Shopify Cart ({items.length})</h3>
            <span className="mode-pill">
              {lastMode === 'live' ? 'Live /cart/add.js' : 'Mock Storefront API'}
            </span>
          </div>
          <button type="button" className="studio-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {items.length === 0 ? (
            <div className="drawer-empty">
              <p>Your cart is empty.</p>
              <span>
                Customize a product and click &ldquo;Add Custom Design to Cart&rdquo; to
                inspect the Shopify line-item payload.
              </span>
            </div>
          ) : (
            <div className="cart-item-list">
              {items.map((item) => {
                const isExpanded = expandedKey === item.lineKey;
                return (
                  <div key={item.lineKey} className="cart-item-card">
                    <div className="cart-item-top">
                      {item.previewImageUrl && (
                        <img
                          src={item.previewImageUrl}
                          alt={item.productTitle}
                          className="cart-item-thumb"
                        />
                      )}
                      <div className="cart-item-info">
                        <div className="cart-item-title">{item.productTitle}</div>
                        <div className="cart-item-variant">{item.variantTitle}</div>
                        <div className="cart-item-meta">
                          <span>SKU: {item.sku}</span>
                          <span>Qty: {item.quantity}</span>
                          <strong>${item.linePrice.toFixed(2)}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="studio-icon-btn danger"
                        onClick={() => onRemoveItem(item.lineKey)}
                        title="Remove from cart"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="cart-props-list">
                      {Object.entries(item.properties)
                        .filter(([k]) => !k.startsWith('_'))
                        .map(([key, val]) => (
                          <div key={key} className="cart-prop-row">
                            <span>{key}:</span>
                            <span>{val}</span>
                          </div>
                        ))}
                    </div>

                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() =>
                        setExpandedKey(isExpanded ? null : item.lineKey)
                      }
                    >
                      <Code2 size={12} />
                      <span>
                        {isExpanded
                          ? 'Hide Shopify /cart/add.js Payload'
                          : 'Inspect Shopify /cart/add.js Payload'}
                      </span>
                    </button>

                    {isExpanded && (
                      <pre className="json-pre">
                        {JSON.stringify(item.ajaxPayload, null, 2)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="drawer-foot">
          <div className="drawer-subtotal">
            <span>Estimated Subtotal</span>
            <strong>${subtotal.toFixed(2)} USD</strong>
          </div>
          <p className="drawer-note">
            Line-item properties prefixed with <code>_</code> remain hidden on checkout
            receipts while attaching the configuration ID, SKU, and proof PDF reference to
            the Shopify order.
          </p>
        </div>
      </div>
    </div>
  );
}

interface DeveloperInspectModalProps {
  open: boolean;
  config: ProductConfiguration;
  onClose: () => void;
}

export function DeveloperInspectModal({
  open,
  config,
  onClose,
}: DeveloperInspectModalProps) {
  const [tab, setTab] = useState<'json' | 'embed'>('embed');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-demo-url';
  const embedSnippet = `<iframe
  src="${origin}/?product=${config.productId}&embed=true"
  title="Custom Canopy Tent Configurator"
  style="width: 100%; height: 820px; border: 0; border-radius: 8px;"
  allow="clipboard-write"
></iframe>`;

  const activeText =
    tab === 'embed' ? embedSnippet : JSON.stringify(config, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard fallback omitted in restricted contexts
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="inspect-modal" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div className="modal-tabs">
            <button
              type="button"
              className={`modal-tab ${tab === 'embed' ? 'is-active' : ''}`}
              onClick={() => setTab('embed')}
            >
              Iframe Embed &amp; Bridge
            </button>
            <button
              type="button"
              className={`modal-tab ${tab === 'json' ? 'is-active' : ''}`}
              onClick={() => setTab('json')}
            >
              Configuration JSON ({config.configId})
            </button>
          </div>
          <button type="button" className="studio-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="inspect-modal-body">
          {tab === 'embed' && (
            <div className="embed-info">
              <p>
                Pass <code>?embed=true</code> to hide the outer storefront navigation and
                enable typed <code>window.parent.postMessage</code> events (
                <code>CONFIGURATOR_READY</code>, <code>CONFIG_CHANGED</code>,{' '}
                <code>PRICE_UPDATED</code>, <code>ADD_TO_CART</code>, <code>RESIZE</code>).
              </p>
              <a
                href="/embed-demo.html"
                target="_blank"
                rel="noreferrer"
                className="studio-btn"
              >
                <ExternalLink size={14} />
                <span>Open Live Iframe Host Demo</span>
              </a>
            </div>
          )}

          <div className="code-box-wrap">
            <button
              type="button"
              className="copy-code-btn"
              onClick={handleCopy}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <pre className="json-pre tall">{activeText}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
