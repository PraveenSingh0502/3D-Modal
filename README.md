# 10x10 Custom Canopy Tent Configurator

An interactive 2D/3D custom print product configurator built with **React**, **TypeScript**, and **Three.js**, modeled after the [MVP Visuals 10x10 Custom Canopy Tent](https://mvpvisuals.com/products/10x10-custom-canopy-tent) experience.

---

## Architecture Overview

The application is structured around a declarative product registry so new print products can be added without modifying the 2D editor, pricing pipeline, Shopify cart adapter, or PDF generator.

```text
src/
├── types/                  # Strict TypeScript contracts (config, product, pricing, shopify)
├── config/
│   ├── palette.ts          # Dye-sublimation palette & Google Font options
│   ├── sampleAssets.ts     # Built-in vector marks for instant testing
│   └── products/
│       ├── canopyTent10x10.ts   # Primary 10x10 Canopy Tent schema (peaks, valances, conditional walls)
│       ├── tableThrow6ft.ts     # Secondary 6ft Table Throw schema demonstrating reusability
│       └── index.ts             # Registry & conditional visibility helpers
├── state/
│   └── configuratorReducer.ts   # Pure state machine with 40-step Undo/Redo history & panel sync
├── services/
│   ├── textureRenderer.ts  # Offscreen 2D Canvas renderer + decoded image cache (bleed/safe guides)
│   ├── pricingService.ts   # PricingClient interface + MockPricingClient / HttpPricingClient
│   ├── shopifyService.ts   # SKU/variant mapping + Shopify /cart/add.js payload builder
│   ├── pdfService.ts       # Client-side jsPDF Production Summary & Order Proof generator
│   └── embedBridge.ts      # Typed window.postMessage iframe host <-> configurator bridge
├── three/
│   └── CanopySceneController.ts # Imperative Three.js controller (UV alignment, raycasting, presets)
└── components/
    ├── Preview3DViewport.tsx
    ├── Canvas2DEditor.tsx
    ├── SectionPanelNavigator.tsx
    ├── CustomizationInspector.tsx
    ├── OptionsAndPricingPanel.tsx
    └── CartAndModals.tsx
```

---

## Key Technical Decisions

### 1. Normalized 2D Coordinate Model & GLB UV Atlas Synchronization
- Every text and image layer stores coordinates (`x`, `y`, `width`, `height`, `fontSize`) in **normalized `[0, 1]` UV space** rather than fixed pixels. This ensures identical proportional layout across the interactive 2D artboard, Three.js textures, and PDF print-proof previews.
- **GLB Integration (`public/models/Tent_6.5_6.5.glb` & `Tent_5_5.glb`)**: `CanopySceneController.ts` loads the provided `.glb` canopy meshes via `GLTFLoader`, preserves each model's baked `normalMap` and `roughnessMap` for cloth tension and seams, and composites all 8 independent 2D canopy sections (4 roof peaks + 4 valances) onto a live `2048x2048` `CanvasTexture` (`flipY = false`) via `src/three/glbAtlasCompositor.ts`.
- **Bidirectional Sync**: Edits in 2D re-composite the GLB UV atlas and wall textures with `texture.needsUpdate = true`. Clicking any panel directly on the 3D GLB mesh uses Three.js `Raycaster` hit-point zone mapping (`resolveGlbHitSection`) to select that section in the 2D studio.

### 2. Declarative Product Registry (`ProductDefinition`)
- Products declare their `optionGroups`, `addons`, `sections` (including physical inch dimensions, bleed/safe margins, `shape: 'rect' | 'triangle'`, and `visibleWhen` conditions), and `rendererType`.
- Switching between **10x10 Custom Logo Canopy Tent** and **6ft Custom Fitted Table Throw** exercises the exact same reducer, 2D editor, pricing service, Shopify adapter, and PDF exporter.

### 3. Dynamic Pricing Service (`PricingClient`)
- Pricing is decoupled from UI components behind the `PricingClient` interface (`src/services/pricingService.ts`).
- `MockPricingClient` simulates async network latency, `AbortController` cancellation, option-dependent surcharges (e.g., double-sided wall print scaling), dynamic customization fees (custom non-palette hex matching and multi-panel artwork prepress), and quantity volume tiers (`5% / 10% / 15%`).
- Set `VITE_PRICING_API_URL` in `.env` to swap to `HttpPricingClient` without touching UI code.

### 4. Shopify Ajax Cart Integration (`/cart/add.js`)
- `resolveVariantSku()` deterministically maps selected options to Shopify variant IDs and SKUs.
- `buildShopifyCartItem()` generates a standard `/cart/add.js` payload containing customer-facing properties (`Configuration ID`, `Artwork Summary`, `Turnaround`) alongside hidden fulfillment metadata (`_sku`, `_quote_id`, `_quoted_total_cents`, `_pdf_proof_ref`).
- Set `VITE_SHOPIFY_CART_ADD_URL` to post to a live storefront cart endpoint; otherwise the built-in Cart Drawer simulates the roundtrip and exposes the exact JSON payload.

### 5. Embeddable Iframe Mode (`?embed=true`)
- Append `?embed=true` (and optionally `?product=canopy-tent-10x10`) to embed cleanly inside any storefront `<iframe>`.
- Emits `CONFIGURATOR_READY`, `CONFIG_CHANGED`, `PRICE_UPDATED`, `ADD_TO_CART`, and `RESIZE` via `window.parent.postMessage`, and accepts `SET_OPTIONS`, `LOAD_CONFIG`, and `REQUEST_STATE`.
- Open `/embed-demo.html` to test a live host storefront page communicating with the embedded configurator.

### 6. Production Proof PDF (`jsPDF`)
- `generateConfigurationPdf()` captures a live snapshot from the WebGL canvas (`preserveDrawingBuffer: true`), renders crisp 2D previews for every active panel, lists itemized pricing and variant SKUs, and appends Shopify order fulfillment metadata.

---

## Running Locally

```bash
npm install
npm run dev
```

### Verification & Tests

```bash
npm test       # Run Vitest unit suite (pricing, Shopify payload, conditional sections, undo/redo)
npm run lint   # Strict TypeScript type-check
npm run build  # Production bundle (Vite + tsc)
```
