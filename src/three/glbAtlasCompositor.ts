import type { ProductConfiguration, SectionDesign } from '../types/configurator';
import type { SectionDefinition } from '../types/product';
import { renderSectionToCanvas } from '../services/textureRenderer';

export type TentGlbVariant = 'tent-65' | 'tent-55';

interface AtlasLayoutSpec {
  /** Eave line distance from center (0.5, 0.5) in 2048px atlas space. */
  peakBaseY: number;
  peakHalfWidth: number;
  valanceTopY: number;
  valanceBottomY: number;
  valanceHalfWidth: number;
}

const ATLAS_SIZE = 2048;
const HALF = ATLAS_SIZE / 2;

const ATLAS_LAYOUTS: Record<TentGlbVariant, AtlasLayoutSpec> = {
  'tent-65': {
    peakBaseY: 747,
    peakHalfWidth: 471,
    valanceTopY: 764,
    valanceBottomY: 1008,
    valanceHalfWidth: 467,
  },
  'tent-55': {
    peakBaseY: 741,
    peakHalfWidth: 487,
    valanceTopY: 754,
    valanceBottomY: 958,
    valanceHalfWidth: 487,
  },
};

const SIDE_SPECS: Array<{
  angleRad: number;
  peakId: string;
  valanceId: string;
}> = [
  { angleRad: 0, peakId: 'peak-front', valanceId: 'valance-front' },
  { angleRad: Math.PI / 2, peakId: 'peak-left', valanceId: 'valance-left' },
  { angleRad: Math.PI, peakId: 'peak-back', valanceId: 'valance-back' },
  { angleRad: -Math.PI / 2, peakId: 'peak-right', valanceId: 'valance-right' },
];

/**
 * Composites all 8 independent 2D canopy sections (4 peaks + 4 valances)
 * onto the single 2048x2048 cross-unwrapped UV atlas expected by Tent_6.5_6.5.glb
 * and Tent_5_5.glb (using glTF flipY = false orientation).
 */
export function compositeCanopyGlbAtlas(
  atlasCanvas: HTMLCanvasElement,
  variant: TentGlbVariant,
  sectionDefs: Map<string, SectionDefinition>,
  config: ProductConfiguration,
  scratchCanvases: Map<string, HTMLCanvasElement>,
  onAsyncImageReady?: () => void,
): void {
  if (atlasCanvas.width !== ATLAS_SIZE || atlasCanvas.height !== ATLAS_SIZE) {
    atlasCanvas.width = ATLAS_SIZE;
    atlasCanvas.height = ATLAS_SIZE;
  }

  const ctx = atlasCanvas.getContext('2d');
  if (!ctx) return;

  const layout = ATLAS_LAYOUTS[variant];
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  for (const side of SIDE_SPECS) {
    const peakDef = sectionDefs.get(side.peakId);
    const valDef = sectionDefs.get(side.valanceId);
    if (!peakDef || !valDef) continue;

    const peakDesign: SectionDesign = config.sections[side.peakId] ?? {
      sectionId: side.peakId,
      backgroundColor: peakDef.defaultBackground,
      layers: [],
    };
    const valDesign: SectionDesign = config.sections[side.valanceId] ?? {
      sectionId: side.valanceId,
      backgroundColor: valDef.defaultBackground,
      layers: [],
    };

    const peakScratch = getOrCreateScratch(scratchCanvases, side.peakId, peakDef);
    renderSectionToCanvas(peakScratch, peakDef, peakDesign, {
      clipToShape: false,
      fabricShading: false,
      showPrintGuides: false,
      onAsyncImageReady,
    });

    const valScratch = getOrCreateScratch(scratchCanvases, side.valanceId, valDef);
    renderSectionToCanvas(valScratch, valDef, valDesign, {
      clipToShape: false,
      fabricShading: false,
      showPrintGuides: false,
      onAsyncImageReady,
    });

    ctx.save();
    ctx.translate(HALF, HALF);
    ctx.rotate(side.angleRad);

    // 1. Fill full 90° roof quadrant wedge + hip seam bleed so corners match roof color
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-HALF, HALF);
    ctx.lineTo(HALF, HALF);
    ctx.closePath();
    ctx.fillStyle = peakDesign.backgroundColor || peakDef.defaultBackground;
    ctx.fill();

    // Draw triangular roof peak artwork aligned with apex at (0,0) and eave at peakBaseY
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-layout.peakHalfWidth - 14, layout.peakBaseY + 10);
    ctx.lineTo(layout.peakHalfWidth + 14, layout.peakBaseY + 10);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(
      peakScratch,
      -layout.peakHalfWidth,
      0,
      layout.peakHalfWidth * 2,
      layout.peakBaseY,
    );
    ctx.restore();

    // 2. Fill valance strip + corner wrap tabs with valance background color
    ctx.fillStyle = valDesign.backgroundColor || valDef.defaultBackground;
    ctx.fillRect(-HALF, layout.peakBaseY, ATLAS_SIZE, HALF - layout.peakBaseY);

    // Draw centered valance artwork cleanly inside the stitched valance border
    ctx.drawImage(
      valScratch,
      -layout.valanceHalfWidth,
      layout.valanceTopY,
      layout.valanceHalfWidth * 2,
      layout.valanceBottomY - layout.valanceTopY,
    );

    ctx.restore();
  }
}

function getOrCreateScratch(
  cache: Map<string, HTMLCanvasElement>,
  id: string,
  def: SectionDefinition,
): HTMLCanvasElement {
  let c = cache.get(id);
  if (!c) {
    c = document.createElement('canvas');
    c.width = def.textureWidth;
    c.height = def.textureHeight;
    cache.set(id, c);
  }
  return c;
}
