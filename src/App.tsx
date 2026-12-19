import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Code2, RotateCcw, ShoppingBag } from 'lucide-react';
import {
  getActiveSections,
  getProductDefinition,
  PRODUCT_LIST,
} from './config/products';
import type { PriceQuote } from './types/pricing';
import type { ShopifyCartItem } from './types/shopify';
import {
  configuratorReducer,
  createInitialHistory,
} from './state/configuratorReducer';
import { pricingService } from './services/pricingService';
import { buildShopifyCartItem, submitToShopifyCart } from './services/shopifyService';
import { generateConfigurationPdf } from './services/pdfService';
import { isInboundEmbedCommand, postEmbedMessage } from './services/embedBridge';
import { Preview3DViewport, type Preview3DHandle } from './components/Preview3DViewport';
import { SectionPanelNavigator } from './components/SectionPanelNavigator';
import { Canvas2DEditor } from './components/Canvas2DEditor';
import { CustomizationInspector } from './components/CustomizationInspector';
import { OptionsAndPricingPanel } from './components/OptionsAndPricingPanel';
import {
  DeveloperInspectModal,
  ShopifyCartDrawer,
} from './components/CartAndModals';

function readUrlFlags(): { productId: string; isEmbed: boolean } {
  if (typeof window === 'undefined') {
    return { productId: 'canopy-tent-10x10', isEmbed: false };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    productId: params.get('product') || 'canopy-tent-10x10',
    isEmbed: params.get('embed') === 'true',
  };
}

export function App() {
  const initialFlags = useMemo(() => readUrlFlags(), []);
  const [productId, setProductId] = useState(initialFlags.productId);
  const isEmbed = initialFlags.isEmbed;

  const product = useMemo(() => getProductDefinition(productId), [productId]);

  const [history, dispatch] = useReducer(
    configuratorReducer,
    product,
    createInitialHistory,
  );
  const config = history.present;

  const activeSections = useMemo(
    () => getActiveSections(product, config.selectedOptions),
    [product, config.selectedOptions],
  );

  const [activeSectionId, setActiveSectionId] = useState<string>(
    () => activeSections[0]?.id ?? product.sections[0]!.id,
  );
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    () => config.sections[activeSections[0]?.id ?? '']?.layers[0]?.id ?? null,
  );

  // Mobile/tablet stage tab for smaller screens
  const [mobileView, setMobileView] = useState<'studio' | 'options'>('studio');

  // Async pricing state
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [isPricingLoading, setIsPricingLoading] = useState(false);
  const [pricingError, setPricingError] = useState<string | null>(null);

  // Shopify cart & modal states
  const [cartItems, setCartItems] = useState<ShopifyCartItem[]>([]);
  const [lastCartMode, setLastCartMode] = useState<'live' | 'mock'>('mock');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isInspectOpen, setIsInspectOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const preview3dRef = useRef<Preview3DHandle | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Ensure activeSectionId stays valid if conditional walls are toggled off
  useEffect(() => {
    const stillVisible = activeSections.some((s) => s.id === activeSectionId);
    if (!stillVisible && activeSections[0]) {
      setActiveSectionId(activeSections[0].id);
      setSelectedLayerId(null);
    }
  }, [activeSections, activeSectionId]);

  const activeSectionDef = useMemo(
    () => activeSections.find((s) => s.id === activeSectionId) ?? activeSections[0]!,
    [activeSections, activeSectionId],
  );

  const activeSectionDesign = useMemo(
    () =>
      config.sections[activeSectionDef.id] ?? {
        sectionId: activeSectionDef.id,
        backgroundColor: activeSectionDef.defaultBackground,
        layers: [],
      },
    [config.sections, activeSectionDef],
  );

  // Debounced async pricing quote fetch with AbortController cancellation
  useEffect(() => {
    const controller = new AbortController();
    setIsPricingLoading(true);
    setPricingError(null);

    const timer = setTimeout(() => {
      pricingService
        .calculateQuote(product, config, controller.signal)
        .then((nextQuote) => {
          setQuote(nextQuote);
          setIsPricingLoading(false);
          postEmbedMessage({ type: 'PRICE_UPDATED', payload: { quote: nextQuote } });
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setPricingError(
            err instanceof Error ? err.message : 'Unable to fetch pricing quote',
          );
          setIsPricingLoading(false);
        });
    }, 90);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [product, config]);

  // Outbound & inbound iframe postMessage bridge
  useEffect(() => {
    postEmbedMessage({
      type: 'CONFIGURATOR_READY',
      payload: { productId: product.id, configId: config.configId },
    });
  }, [product.id, config.configId]);

  useEffect(() => {
    postEmbedMessage({ type: 'CONFIG_CHANGED', payload: { config } });
  }, [config]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isInboundEmbedCommand(event.data)) return;
      if (event.data.type === 'LOAD_CONFIG') {
        dispatch({ type: 'LOAD_CONFIG', config: event.data.payload.config });
      } else if (event.data.type === 'SET_OPTIONS') {
        dispatch({
          type: 'SET_OPTIONS_BATCH',
          selectedOptions: event.data.payload.selectedOptions,
        });
      } else if (event.data.type === 'REQUEST_STATE') {
        postEmbedMessage({ type: 'CONFIG_CHANGED', payload: { config } });
        if (quote) {
          postEmbedMessage({ type: 'PRICE_UPDATED', payload: { quote } });
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [config, quote]);

  // Auto-report height when embedded in an iframe
  useEffect(() => {
    if (!isEmbed || !rootRef.current) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        postEmbedMessage({
          type: 'RESIZE',
          payload: { height: Math.ceil(entry.contentRect.height) },
        });
      }
    });
    observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, [isEmbed]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const handleSelectSection = useCallback((sectionId: string) => {
    setActiveSectionId(sectionId);
    setSelectedLayerId(null);
    preview3dRef.current?.focusSection(sectionId);
  }, []);

  const handleSwitchProduct = (nextProductId: string) => {
    const nextProd = getProductDefinition(nextProductId);
    setProductId(nextProd.id);
    dispatch({ type: 'RESET_PRODUCT', product: nextProd });
    const firstSec = nextProd.sections[0];
    if (firstSec) {
      setActiveSectionId(firstSec.id);
    }
    setSelectedLayerId(null);
  };

  const handleAddToCart = async () => {
    if (!quote) return;
    setIsAddingToCart(true);
    try {
      const snapshot = preview3dRef.current?.captureSnapshot() ?? undefined;
      const cartItem = buildShopifyCartItem(product, config, quote, snapshot);
      const result = await submitToShopifyCart(cartItem);
      setLastCartMode(result.mode);
      setCartItems((prev) => [result.item, ...prev]);
      setIsCartOpen(true);

      postEmbedMessage({
        type: 'ADD_TO_CART',
        payload: {
          ajaxPayload: result.item.ajaxPayload,
          quote,
          config,
        },
      });
      showToast(`Added ${product.name} to Shopify cart`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cart submission failed');
    } finally {
      setIsAddingToCart(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!quote) return;
    setIsGeneratingPdf(true);
    try {
      const snapshot = preview3dRef.current?.captureSnapshot() ?? null;
      const doc = generateConfigurationPdf({
        product,
        config,
        quote,
        preview3dDataUrl: snapshot,
      });
      doc.save(`${product.skuPrefix.toLowerCase()}-${config.configId}-proof.pdf`);
      showToast('Production proof PDF downloaded');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div ref={rootRef} className={`app-shell ${isEmbed ? 'is-embed' : ''}`}>
      {!isEmbed && (
        <header className="studio-header">
          <div className="brand-block">
            <div className="brand-mark">MVP</div>
            <div>
              <div className="brand-name">MVP Visuals Studio</div>
              <div className="brand-sub">Custom Print &amp; Canopy Configurator</div>
            </div>
          </div>

          <div className="header-product-switch" role="group" aria-label="Product template">
            {PRODUCT_LIST.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`product-switch-btn ${item.id === product.id ? 'is-active' : ''}`}
                onClick={() => handleSwitchProduct(item.id)}
              >
                {item.id === 'canopy-tent-10x10'
                  ? '10x10 Canopy Tent'
                  : '6ft Table Throw'}
              </button>
            ))}
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="studio-btn"
              onClick={() => {
                dispatch({ type: 'RESET_PRODUCT', product });
                setSelectedLayerId(null);
                showToast('Configuration reset to defaults');
              }}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>

            <button
              type="button"
              className="studio-btn"
              onClick={() => setIsInspectOpen(true)}
            >
              <Code2 size={14} />
              <span>Embed / JSON</span>
            </button>

            <button
              type="button"
              className="studio-btn cart-trigger-btn"
              onClick={() => setIsCartOpen(true)}
            >
              <ShoppingBag size={14} />
              <span>Cart ({cartItems.length})</span>
            </button>
          </div>
        </header>
      )}

      {isEmbed && (
        <div className="embed-topbar">
          <span className="embed-title">{product.name}</span>
          <div className="embed-topbar-actions">
            <button
              type="button"
              className="studio-btn studio-btn-sm"
              onClick={() => setIsInspectOpen(true)}
            >
              <Code2 size={12} />
              <span>JSON</span>
            </button>
            <button
              type="button"
              className="studio-btn studio-btn-sm cart-trigger-btn"
              onClick={() => setIsCartOpen(true)}
            >
              <ShoppingBag size={12} />
              <span>Cart ({cartItems.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile View Switcher */}
      <div className="mobile-mode-bar">
        <button
          type="button"
          className={mobileView === 'studio' ? 'is-active' : ''}
          onClick={() => setMobileView('studio')}
        >
          2D / 3D Design Studio
        </button>
        <button
          type="button"
          className={mobileView === 'options' ? 'is-active' : ''}
          onClick={() => setMobileView('options')}
        >
          Options &amp; Pricing ({quote ? `$${quote.totalPrice.toFixed(0)}` : '...'})
        </button>
      </div>

      <main className="studio-workspace">
        {/* Left Column: Section Selector + Color/Layer Inspector */}
        <div
          className={`workspace-left ${mobileView !== 'studio' ? 'mobile-hidden' : ''}`}
        >
          <SectionPanelNavigator
            sections={activeSections}
            activeSectionId={activeSectionDef.id}
            config={config}
            onSelectSection={handleSelectSection}
          />

          <CustomizationInspector
            sectionDef={activeSectionDef}
            design={activeSectionDesign}
            selectedLayerId={selectedLayerId}
            onSelectLayer={setSelectedLayerId}
            onSetBackground={(color) =>
              dispatch({
                type: 'SET_SECTION_BG',
                sectionId: activeSectionDef.id,
                color,
              })
            }
            onApplyBgToGroup={
              activeSectionDef.syncGroup
                ? (color) =>
                    dispatch({
                      type: 'APPLY_BG_TO_GROUP',
                      product,
                      syncGroup: activeSectionDef.syncGroup!,
                      color,
                    })
                : undefined
            }
            onUpdateLayer={(layerId, patch) =>
              dispatch({
                type: 'UPDATE_LAYER',
                sectionId: activeSectionDef.id,
                layerId,
                patch,
              })
            }
            onRemoveLayer={(layerId) =>
              dispatch({
                type: 'REMOVE_LAYER',
                sectionId: activeSectionDef.id,
                layerId,
              })
            }
            onDuplicateLayer={(layerId) =>
              dispatch({
                type: 'DUPLICATE_LAYER',
                sectionId: activeSectionDef.id,
                layerId,
              })
            }
            onReorderLayer={(layerId, direction) =>
              dispatch({
                type: 'REORDER_LAYER',
                sectionId: activeSectionDef.id,
                layerId,
                direction,
              })
            }
            onClearSection={() => {
              dispatch({
                type: 'CLEAR_SECTION',
                sectionId: activeSectionDef.id,
                defaultBg: activeSectionDef.defaultBackground,
              });
              setSelectedLayerId(null);
            }}
          />
        </div>

        {/* Center Column: Synchronized 3D Preview + 2D Artboard Editor */}
        <div
          className={`workspace-center ${mobileView !== 'studio' ? 'mobile-hidden' : ''}`}
        >
          <Preview3DViewport
            ref={preview3dRef}
            product={product}
            config={config}
            activeSectionId={activeSectionDef.id}
            onSelectSection={(secId) => {
              setActiveSectionId(secId);
              setSelectedLayerId(null);
            }}
          />

          <Canvas2DEditor
            sectionDef={activeSectionDef}
            design={activeSectionDesign}
            selectedLayerId={selectedLayerId}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            onSelectLayer={setSelectedLayerId}
            onAddLayer={(layer) =>
              dispatch({
                type: 'ADD_LAYER',
                sectionId: activeSectionDef.id,
                layer,
              })
            }
            onUpdateLayer={(layerId, patch, recordHistory) =>
              dispatch({
                type: 'UPDATE_LAYER',
                sectionId: activeSectionDef.id,
                layerId,
                patch,
                recordHistory,
              })
            }
            onPushSnapshot={(snapshot) =>
              dispatch({ type: 'PUSH_HISTORY_SNAPSHOT', snapshot })
            }
            currentConfig={config}
            onRemoveLayer={(layerId) =>
              dispatch({
                type: 'REMOVE_LAYER',
                sectionId: activeSectionDef.id,
                layerId,
              })
            }
            onSyncToGroup={
              activeSectionDef.syncGroup
                ? () => {
                    dispatch({
                      type: 'SYNC_SECTION_TO_GROUP',
                      product,
                      sourceSectionId: activeSectionDef.id,
                      syncGroup: activeSectionDef.syncGroup!,
                    });
                    showToast(`Applied ${activeSectionDef.shortLabel} artwork to all ${activeSectionDef.group}`);
                  }
                : undefined
            }
            onUndo={() => dispatch({ type: 'UNDO' })}
            onRedo={() => dispatch({ type: 'REDO' })}
          />
        </div>

        {/* Right Column: Product Variants, Add-ons, Pricing, Shopify Cart & PDF */}
        <div
          className={`workspace-right ${mobileView !== 'options' ? 'mobile-hidden' : ''}`}
        >
          <OptionsAndPricingPanel
            product={product}
            config={config}
            quote={quote}
            isPricingLoading={isPricingLoading}
            pricingError={pricingError}
            isAddingToCart={isAddingToCart}
            isGeneratingPdf={isGeneratingPdf}
            onSelectOption={(groupId, choiceId) =>
              dispatch({ type: 'SELECT_OPTION', groupId, choiceId })
            }
            onToggleAddon={(addonId) =>
              dispatch({ type: 'TOGGLE_ADDON', addonId })
            }
            onSetQuantity={(quantity) =>
              dispatch({ type: 'SET_QUANTITY', quantity })
            }
            onAddToCart={handleAddToCart}
            onDownloadPdf={handleDownloadPdf}
          />
        </div>
      </main>

      <ShopifyCartDrawer
        open={isCartOpen}
        items={cartItems}
        lastMode={lastCartMode}
        onClose={() => setIsCartOpen(false)}
        onRemoveItem={(lineKey) =>
          setCartItems((prev) => prev.filter((item) => item.lineKey !== lineKey))
        }
      />

      <DeveloperInspectModal
        open={isInspectOpen}
        config={config}
        onClose={() => setIsInspectOpen(false)}
      />

      {toastMessage && <div className="studio-toast">{toastMessage}</div>}
    </div>
  );
}
export default App;
