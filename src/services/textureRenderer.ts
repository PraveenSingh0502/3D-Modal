import type { DesignLayer, ImageLayer, SectionDesign, TextLayer } from '../types/configurator';
import type { SectionDefinition } from '../types/product';

interface CachedImageEntry {
  status: 'loading' | 'ready' | 'error';
  image: HTMLImageElement;
  callbacks: Set<() => void>;
}

const imageCache = new Map<string, CachedImageEntry>();

export function loadCachedImage(src: string, onReady?: () => void): HTMLImageElement | null {
  const existing = imageCache.get(src);
  if (existing) {
    if (existing.status === 'ready') return existing.image;
    if (existing.status === 'loading' && onReady) {
      existing.callbacks.add(onReady);
    }
    return null;
  }

  const img = new Image();
  if (!src.startsWith('data:')) {
    img.crossOrigin = 'anonymous';
  }

  const entry: CachedImageEntry = {
    status: 'loading',
    image: img,
    callbacks: new Set(onReady ? [onReady] : []),
  };
  imageCache.set(src, entry);

  img.onload = () => {
    entry.status = 'ready';
    entry.callbacks.forEach((cb) => cb());
    entry.callbacks.clear();
  };
  img.onerror = () => {
    entry.status = 'error';
    entry.callbacks.clear();
  };
  img.src = src;

  return null;
}

export interface RenderOptions {
  /** Clip artwork strictly to panel shape (used in 2D preview & PDF, disabled on 3D UV bleed). */
  clipToShape?: boolean;
  /** Draw subtle fabric seam / sheen shading for 3D realism. */
  fabricShading?: boolean;
  /** Draw dashed bleed & safe-zone production guides. */
  showPrintGuides?: boolean;
  /** Callback fired if an image layer wasn't decoded yet and finishes loading asynchronously. */
  onAsyncImageReady?: () => void;
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  width: number,
  height: number,
): void {
  const cx = layer.x * width;
  const cy = layer.y * height;
  const boxWidth = Math.max(24, layer.width * width);
  const fontSizePx = Math.max(10, layer.fontSize * height);
  const lineHeight = fontSizePx * 1.18;

  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);

  ctx.font = `${layer.fontStyle} ${layer.fontWeight} ${fontSizePx}px ${layer.fontFamily}`;
  ctx.fillStyle = layer.color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = layer.textAlign;

  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${layer.letterSpacing}px`;
  }

  const lines = layer.text.split('\n');
  const totalHeight = lines.length * lineHeight;
  const startY = -totalHeight / 2 + lineHeight / 2;

  const anchorX =
    layer.textAlign === 'left'
      ? -boxWidth / 2
      : layer.textAlign === 'right'
        ? boxWidth / 2
        : 0;

  lines.forEach((line, index) => {
    ctx.fillText(line || ' ', anchorX, startY + index * lineHeight, boxWidth * 1.2);
  });

  ctx.restore();
}

function drawImageLayer(
  ctx: CanvasRenderingContext2D,
  layer: ImageLayer,
  width: number,
  height: number,
  onAsyncImageReady?: () => void,
): void {
  const img = loadCachedImage(layer.src, onAsyncImageReady);
  if (!img) return;

  const cx = layer.x * width;
  const cy = layer.y * height;
  const drawW = layer.width * width;
  const drawH = layer.height * height;

  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: DesignLayer,
  width: number,
  height: number,
  onAsyncImageReady?: () => void,
): void {
  if (!layer.visible) return;
  if (layer.type === 'text') {
    drawTextLayer(ctx, layer, width, height);
  } else {
    drawImageLayer(ctx, layer, width, height, onAsyncImageReady);
  }
}

export function traceSectionPath(
  ctx: CanvasRenderingContext2D,
  shape: SectionDefinition['shape'],
  width: number,
  height: number,
  insetPx = 0,
): void {
  ctx.beginPath();
  if (shape === 'triangle') {
    ctx.moveTo(width / 2, insetPx);
    ctx.lineTo(width - insetPx, height - insetPx);
    ctx.lineTo(insetPx, height - insetPx);
    ctx.closePath();
  } else {
    ctx.rect(insetPx, insetPx, width - insetPx * 2, height - insetPx * 2);
  }
}

export function renderSectionToCanvas(
  canvas: HTMLCanvasElement,
  sectionDef: SectionDefinition,
  design: SectionDesign,
  options: RenderOptions = {},
): void {
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);

  ctx.save();
  if (options.clipToShape) {
    traceSectionPath(ctx, sectionDef.shape, width, height);
    ctx.clip();
  }

  // Fill background color (extends into bleed area when clipToShape is false for clean 3D UVs)
  ctx.fillStyle = design.backgroundColor || sectionDef.defaultBackground;
  ctx.fillRect(0, 0, width, height);

  // Subtle woven polyester shading so solid colors retain realistic depth in 3D
  if (options.fabricShading) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
    grad.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.09)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  for (const layer of design.layers) {
    drawLayer(ctx, layer, width, height, options.onAsyncImageReady);
  }

  ctx.restore();

  if (options.showPrintGuides) {
    const pxPerInch = width / sectionDef.widthInches;
    const safeInset = Math.max(8, sectionDef.safeMarginInches * pxPerInch);

    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = Math.max(1.5, width / 600);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    traceSectionPath(ctx, sectionDef.shape, width, height, safeInset);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.lineWidth = Math.max(2, width / 500);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    traceSectionPath(ctx, sectionDef.shape, width, height, 1);
    ctx.stroke();
    ctx.restore();
  }
}

export function createSectionDataUrl(
  sectionDef: SectionDefinition,
  design: SectionDesign,
  maxWidth = 720,
): string {
  const scale = Math.min(1, maxWidth / sectionDef.textureWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sectionDef.textureWidth * scale);
  canvas.height = Math.round(sectionDef.textureHeight * scale);
  renderSectionToCanvas(canvas, sectionDef, design, {
    clipToShape: true,
    fabricShading: false,
    showPrintGuides: false,
  });
  return canvas.toDataURL('image/png');
}
