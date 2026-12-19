import { Check, FileDown, Loader2, ShoppingBag, ShieldCheck, Truck } from 'lucide-react';
import type { ProductConfiguration } from '../types/configurator';
import type { PriceQuote } from '../types/pricing';
import type { ProductDefinition } from '../types/product';
import { isConditionSatisfied } from '../config/products';
import { resolveVariantSku } from '../services/shopifyService';

interface OptionsAndPricingPanelProps {
  product: ProductDefinition;
  config: ProductConfiguration;
  quote: PriceQuote | null;
  isPricingLoading: boolean;
  pricingError: string | null;
  isAddingToCart: boolean;
  isGeneratingPdf: boolean;
  onSelectOption: (groupId: string, choiceId: string) => void;
  onToggleAddon: (addonId: string) => void;
  onSetQuantity: (qty: number) => void;
  onAddToCart: () => void;
  onDownloadPdf: () => void;
}

export function OptionsAndPricingPanel({
  product,
  config,
  quote,
  isPricingLoading,
  pricingError,
  isAddingToCart,
  isGeneratingPdf,
  onSelectOption,
  onToggleAddon,
  onSetQuantity,
  onAddToCart,
  onDownloadPdf,
}: OptionsAndPricingPanelProps) {
  const { sku } = resolveVariantSku(product, config.selectedOptions);

  return (
    <aside className="commerce-panel">
      <div className="commerce-header">
        <div className="sku-meta-row">
          <span className="sku-badge">SKU: {sku}</span>
          <span className="turnaround-badge">
            <Truck size={12} />
            <span>{quote?.estimatedTurnaround ?? product.leadTimeLabel}</span>
          </span>
        </div>
        <h2 className="product-title">{product.name}</h2>
        <p className="product-subtitle">{product.subtitle}</p>
      </div>

      {/* Product Variant Option Groups */}
      <div className="option-groups">
        {product.optionGroups.map((group) => {
          if (!isConditionSatisfied(group.visibleWhen, config.selectedOptions)) {
            return null;
          }
          const currentChoice = config.selectedOptions[group.id];

          return (
            <div key={group.id} className="option-group">
              <div className="option-group-label">{group.label}</div>
              <div className="option-choice-list">
                {group.choices.map((choice) => {
                  const selected = choice.id === currentChoice;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      className={`option-choice-card ${selected ? 'is-selected' : ''}`}
                      onClick={() => onSelectOption(group.id, choice.id)}
                    >
                      <div className="option-choice-top">
                        <span className="option-choice-radio">
                          {selected && <Check size={11} strokeWidth={3} />}
                        </span>
                        <span className="option-choice-name">{choice.label}</span>
                        {choice.badge && (
                          <span className="option-choice-badge">{choice.badge}</span>
                        )}
                      </div>
                      {choice.description && (
                        <p className="option-choice-desc">{choice.description}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Hardware & Service Add-ons */}
      {product.addons.length > 0 && (
        <div className="option-group">
          <div className="option-group-label">Hardware &amp; Production Add-Ons</div>
          <div className="addon-list">
            {product.addons.map((addon) => {
              const checked = config.selectedAddons.includes(addon.id);
              return (
                <label
                  key={addon.id}
                  className={`addon-row ${checked ? 'is-selected' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleAddon(addon.id)}
                  />
                  <div className="addon-copy">
                    <span className="addon-name">{addon.label}</span>
                    <span className="addon-desc">{addon.description}</span>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Quantity & Volume Tier */}
      <div className="quantity-row">
        <div>
          <div className="option-group-label" style={{ marginBottom: 2 }}>
            Quantity
          </div>
          <span className="volume-hint">2+ save 5% · 5+ save 10% · 10+ save 15%</span>
        </div>
        <div className="qty-stepper">
          <button
            type="button"
            onClick={() => onSetQuantity(Math.max(1, config.quantity - 1))}
            aria-label="Decrease quantity"
          >
            −
          </button>
          <input
            type="number"
            min={1}
            max={250}
            value={config.quantity}
            onChange={(e) => onSetQuantity(Number(e.target.value) || 1)}
            aria-label="Quantity"
          />
          <button
            type="button"
            onClick={() => onSetQuantity(config.quantity + 1)}
            aria-label="Increase quantity"
          >
            +
          </button>
        </div>
      </div>

      {/* Live API Pricing Breakdown */}
      <div className="pricing-summary-box">
        <div className="pricing-head">
          <span>Live Price Breakdown</span>
          {isPricingLoading && (
            <span className="pricing-syncing">
              <Loader2 size={12} className="spin" /> Updating quote...
            </span>
          )}
        </div>

        {pricingError && <div className="pricing-error">{pricingError}</div>}

        {quote && (
          <>
            <ul className="pricing-lines">
              {quote.lineItems.map((item) => (
                <li
                  key={item.id}
                  className={item.category === 'discount' ? 'is-discount' : ''}
                >
                  <div>
                    <span>{item.label}</span>
                    {item.note && <small className="line-note">{item.note}</small>}
                  </div>
                  <span>
                    {item.amount < 0
                      ? `-$${Math.abs(item.amount).toFixed(2)}`
                      : `$${item.amount.toFixed(2)}`}
                  </span>
                </li>
              ))}
            </ul>

            <div className="pricing-total-row">
              <div>
                <span className="total-label">Total</span>
                {config.quantity > 1 && (
                  <span className="unit-sub-price">
                    ${quote.unitFinalPrice.toFixed(2)} / unit
                  </span>
                )}
              </div>
              <span className="total-amount">${quote.totalPrice.toFixed(2)}</span>
            </div>
          </>
        )}
      </div>

      {/* Primary CTAs */}
      <div className="commerce-actions">
        <button
          type="button"
          className="cta-primary"
          disabled={!quote || isPricingLoading || isAddingToCart}
          onClick={onAddToCart}
        >
          {isAddingToCart ? (
            <Loader2 size={16} className="spin" />
          ) : (
            <ShoppingBag size={16} />
          )}
          <span>
            {isAddingToCart ? 'Adding to Shopify Cart...' : 'Add Custom Design to Cart'}
          </span>
        </button>

        <button
          type="button"
          className="cta-secondary"
          disabled={!quote || isGeneratingPdf}
          onClick={onDownloadPdf}
        >
          {isGeneratingPdf ? (
            <Loader2 size={15} className="spin" />
          ) : (
            <FileDown size={15} />
          )}
          <span>
            {isGeneratingPdf
              ? 'Generating Production Proof...'
              : 'Download Production Summary PDF'}
          </span>
        </button>
      </div>

      <div className="warranty-footer">
        <ShieldCheck size={14} />
        <span>{product.warrantyLabel}</span>
      </div>
    </aside>
  );
}
