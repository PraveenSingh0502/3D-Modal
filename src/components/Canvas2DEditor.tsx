import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  CopyPlus,
  Eye,
  EyeOff,
  ImagePlus,
  Redo2,
  Type,
  Undo2,
} from 'lucide-react';
import type {
  DesignLayer,
  ImageLayer,
  ProductConfiguration,
  SectionDesign,
  TextLayer,
} from '../types/configurator';
import type { SectionDefinition } from '../types/product';
import { SAMPLE_BRAND_ASSETS } from '../config/sampleAssets';
import { renderSectionToCanvas } from '../services/textureRenderer';

interface Canvas2DEditorProps {
  sectionDef: SectionDefinition;
  design: SectionDesign;
  selectedLayerId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  onSelectLayer: (layerId: string | null) => void;
  onAddLayer: (layer: DesignLayer) => void;
  onUpdateLayer: (
    layerId: string,
    patch: Partial<DesignLayer>,
    recordHistory?: boolean,
  ) => void;
  onPushSnapshot: (snapshot: ProductConfiguration) => void;
  currentConfig: ProductConfiguration;
  onRemoveLayer: (layerId: string) => void;
  onSyncToGroup?: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

type DragMode =
  | { kind: 'move'; layerId: string; startX: number; startY: number; origX: number; origY: number }
  | {
      kind: 'resize';
      layerId: string;
      corner: 'nw' | 'ne' | 'se' | 'sw';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      preserveAspect: boolean;
    }
  | { kind: 'rotate'; layerId: string; centerX: number; centerY: number };

const SNAP_THRESHOLD = 0.016;

export function Canvas2DEditor({
  sectionDef,
  design,
  selectedLayerId,
  canUndo,
  canRedo,
  onSelectLayer,
  onAddLayer,
  onUpdateLayer,
  onPushSnapshot,
  currentConfig,
  onRemoveLayer,
  onSyncToGroup,
  onUndo,
  onRedo,
}: Canvas2DEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [showGuides, setShowGuides] = useState(true);
  const [showSamples, setShowSamples] = useState(false);
  const [snapGuides, setSnapGuides] = useState<{ x: boolean; y: boolean }>({
    x: false,
    y: false,
  });
  const [dragState, setDragState] = useState<DragMode | null>(null);
  const preDragSnapshotRef = useRef<ProductConfiguration | null>(null);
  const [renderTick, setRenderTick] = useState(0);

  // Render crisp 2D preview onto visible canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = sectionDef.textureWidth;
    canvas.height = sectionDef.textureHeight;

    renderSectionToCanvas(canvas, sectionDef, design, {
      clipToShape: true,
      fabricShading: false,
      showPrintGuides: showGuides,
      onAsyncImageReady: () => setRenderTick((t) => t + 1),
    });
  }, [sectionDef, design, showGuides, renderTick]);

  // Keyboard nudge & delete support when a layer is selected
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!selectedLayerId) return;
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') {
        return;
      }

      const layer = design.layers.find((l) => l.id === selectedLayerId);
      if (!layer || layer.locked) return;

      const step = e.shiftKey ? 0.03 : 0.008;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onUpdateLayer(layer.id, { x: Math.max(0.02, layer.x - step) });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onUpdateLayer(layer.id, { x: Math.min(0.98, layer.x + step) });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        onUpdateLayer(layer.id, { y: Math.max(0.02, layer.y - step) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        onUpdateLayer(layer.id, { y: Math.min(0.98, layer.y + step) });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        onRemoveLayer(layer.id);
        onSelectLayer(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLayerId, design.layers, onUpdateLayer, onRemoveLayer, onSelectLayer]);

  const handleAddText = () => {
    const isTriangle = sectionDef.shape === 'triangle';
    const newLayer: TextLayer = {
      id: `txt-${Math.random().toString(36).slice(2, 8)}`,
      type: 'text',
      name: `Text ${design.layers.filter((l) => l.type === 'text').length + 1}`,
      text: 'CUSTOM TEXT',
      x: 0.5,
      y: isTriangle ? 0.66 : 0.5,
      width: 0.55,
      height: isTriangle ? 0.22 : 0.36,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fontFamily: 'Montserrat, sans-serif',
      fontSize: sectionDef.heightInches < 20 ? 0.38 : 0.16,
      fontWeight: 700,
      fontStyle: 'normal',
      color: '#FFFFFF',
      textAlign: 'center',
      letterSpacing: 1,
    };
    onAddLayer(newLayer);
    onSelectLayer(newLayer.id);
  };

  const addImageFromData = useCallback(
    (src: string, fileName: string, naturalWidth: number, naturalHeight: number) => {
      const panelRatio = sectionDef.widthInches / sectionDef.heightInches;
      const imgRatio = naturalWidth / Math.max(1, naturalHeight);

      // Fit comfortably inside 36% of panel height while honoring physical aspect ratio
      const targetH = sectionDef.shape === 'triangle' ? 0.34 : 0.48;
      let targetW = (targetH * imgRatio) / panelRatio;
      let adjustedH = targetH;
      if (targetW > 0.52) {
        const scale = 0.52 / targetW;
        targetW *= scale;
        adjustedH *= scale;
      }

      const newLayer: ImageLayer = {
        id: `img-${Math.random().toString(36).slice(2, 8)}`,
        type: 'image',
        name: fileName.replace(/\.[^.]+$/, ''),
        src,
        fileName,
        naturalWidth,
        naturalHeight,
        preserveAspect: true,
        x: 0.5,
        y: sectionDef.shape === 'triangle' ? 0.62 : 0.5,
        width: targetW,
        height: adjustedH,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
      };
      onAddLayer(newLayer);
      onSelectLayer(newLayer.id);
    },
    [sectionDef, onAddLayer, onSelectLayer],
  );

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') return;
      const probe = new Image();
      probe.onload = () => {
        addImageFromData(
          result,
          file.name,
          probe.naturalWidth || 400,
          probe.naturalHeight || 400,
        );
      };
      probe.src = result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const beginDrag = (
    e: ReactPointerEvent,
    mode: DragMode,
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    preDragSnapshotRef.current = currentConfig;
    setDragState(mode);
  };

  const handleStagePointerMove = (e: ReactPointerEvent) => {
    if (!dragState || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    if (dragState.kind === 'move') {
      const dx = (e.clientX - dragState.startX) / rect.width;
      const dy = (e.clientY - dragState.startY) / rect.height;
      let nextX = Math.max(0.02, Math.min(0.98, dragState.origX + dx));
      let nextY = Math.max(0.02, Math.min(0.98, dragState.origY + dy));

      const snapX = Math.abs(nextX - 0.5) < SNAP_THRESHOLD;
      const snapY = Math.abs(nextY - 0.5) < SNAP_THRESHOLD;
      if (snapX) nextX = 0.5;
      if (snapY) nextY = 0.5;

      setSnapGuides({ x: snapX, y: snapY });
      onUpdateLayer(dragState.layerId, { x: nextX, y: nextY }, false);
    } else if (dragState.kind === 'resize') {
      const dx = (e.clientX - dragState.startX) / rect.width;
      const dy = (e.clientY - dragState.startY) / rect.height;
      const sx = dragState.corner === 'ne' || dragState.corner === 'se' ? 1 : -1;
      const sy = dragState.corner === 'se' || dragState.corner === 'sw' ? 1 : -1;

      let nextW = Math.max(0.06, dragState.origW + dx * sx * 2);
      let nextH = Math.max(0.06, dragState.origH + dy * sy * 2);

      if (dragState.preserveAspect) {
        const scale = Math.max(nextW / dragState.origW, nextH / dragState.origH);
        nextW = Math.max(0.06, dragState.origW * scale);
        nextH = Math.max(0.06, dragState.origH * scale);
      }

      onUpdateLayer(
        dragState.layerId,
        { width: nextW, height: nextH },
        false,
      );
    } else if (dragState.kind === 'rotate') {
      const angleRad = Math.atan2(
        e.clientY - dragState.centerY,
        e.clientX - dragState.centerX,
      );
      let deg = Math.round((angleRad * 180) / Math.PI + 90);
      if (e.shiftKey) {
        deg = Math.round(deg / 15) * 15;
      }
      onUpdateLayer(dragState.layerId, { rotation: deg }, false);
    }
  };

  const endDrag = () => {
    if (dragState && preDragSnapshotRef.current) {
      onPushSnapshot(preDragSnapshotRef.current);
      preDragSnapshotRef.current = null;
    }
    setDragState(null);
    setSnapGuides({ x: false, y: false });
  };

  const selectedLayer = design.layers.find((l) => l.id === selectedLayerId) ?? null;
  const aspectRatio = sectionDef.widthInches / sectionDef.heightInches;

  return (
    <div className="editor-2d-shell">
      <div className="editor-2d-toolbar">
        <div className="editor-2d-toolbar-left">
          <button
            type="button"
            className="studio-btn studio-btn-primary"
            onClick={handleAddText}
          >
            <Type size={14} />
            <span>Add Text</span>
          </button>

          <button
            type="button"
            className="studio-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={14} />
            <span>Upload Logo</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/svg+xml,image/webp"
            className="sr-only"
            onChange={handleFileUpload}
          />

          <div className="sample-menu-wrap">
            <button
              type="button"
              className="studio-btn"
              onClick={() => setShowSamples((v) => !v)}
            >
              Sample Marks
            </button>
            {showSamples && (
              <div className="sample-popover">
                <div className="sample-popover-title">Insert Sample Brand Artwork</div>
                {SAMPLE_BRAND_ASSETS.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    className="sample-asset-btn"
                    onClick={() => {
                      addImageFromData(
                        asset.src,
                        asset.fileName,
                        asset.naturalWidth,
                        asset.naturalHeight,
                      );
                      setShowSamples(false);
                    }}
                  >
                    <img src={asset.src} alt="" className="sample-asset-thumb" />
                    <span>{asset.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="editor-2d-toolbar-right">
          {selectedLayer && !selectedLayer.locked && (
            <>
              <button
                type="button"
                className="studio-icon-btn"
                title="Center Horizontally"
                onClick={() => onUpdateLayer(selectedLayer.id, { x: 0.5 })}
              >
                <AlignCenterHorizontal size={14} />
              </button>
              <button
                type="button"
                className="studio-icon-btn"
                title="Center Vertically"
                onClick={() => onUpdateLayer(selectedLayer.id, { y: 0.5 })}
              >
                <AlignCenterVertical size={14} />
              </button>
            </>
          )}

          {sectionDef.syncGroup && onSyncToGroup && (
            <button
              type="button"
              className="studio-btn"
              title="Copy this panel's color & layers to all matching sides"
              onClick={onSyncToGroup}
            >
              <CopyPlus size={14} />
              <span>Apply to All {sectionDef.group}</span>
            </button>
          )}

          <button
            type="button"
            className={`studio-icon-btn ${showGuides ? 'is-active' : ''}`}
            title="Toggle print safe-zone guides"
            onClick={() => setShowGuides((v) => !v)}
          >
            {showGuides ? <Eye size={14} /> : <EyeOff size={14} />}
          </button>

          <div className="toolbar-divider" />

          <button
            type="button"
            className="studio-icon-btn"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="studio-icon-btn"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo"
          >
            <Redo2 size={14} />
          </button>
        </div>
      </div>

      <div className="editor-2d-stage-wrap">
        <div className="editor-2d-meta">
          <span>{sectionDef.label}</span>
          <span>
            {sectionDef.widthInches}&Prime; &times; {sectionDef.heightInches}&Prime;
            {showGuides ? ` · ${sectionDef.safeMarginInches}" safe margin` : ''}
          </span>
        </div>

        <div
          ref={stageRef}
          className="editor-2d-artboard"
          style={{ aspectRatio: `${aspectRatio}` }}
          onPointerDown={() => onSelectLayer(null)}
          onPointerMove={handleStagePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <canvas ref={canvasRef} className="editor-2d-canvas" />

          {/* Smart center snap guides */}
          {snapGuides.x && <div className="snap-guide-v" />}
          {snapGuides.y && <div className="snap-guide-h" />}

          {/* Interactive SVG/DOM layer handles */}
          {design.layers.map((layer) => {
            if (!layer.visible) return null;
            const isSelected = layer.id === selectedLayerId;

            return (
              <div
                key={layer.id}
                className={`layer-hitbox ${isSelected ? 'is-selected' : ''} ${layer.locked ? 'is-locked' : ''}`}
                style={{
                  left: `${layer.x * 100}%`,
                  top: `${layer.y * 100}%`,
                  width: `${layer.width * 100}%`,
                  height: `${layer.height * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                }}
                onPointerDown={(e) => {
                  onSelectLayer(layer.id);
                  if (layer.locked) {
                    e.stopPropagation();
                    return;
                  }
                  beginDrag(e, {
                    kind: 'move',
                    layerId: layer.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: layer.x,
                    origY: layer.y,
                  });
                }}
              >
                {isSelected && !layer.locked && (
                  <>
                    <div
                      className="rotate-handle"
                      title="Drag to rotate (hold Shift for 15° snap)"
                      onPointerDown={(e) => {
                        const rect = stageRef.current?.getBoundingClientRect();
                        if (!rect) return;
                        beginDrag(e, {
                          kind: 'rotate',
                          layerId: layer.id,
                          centerX: rect.left + layer.x * rect.width,
                          centerY: rect.top + layer.y * rect.height,
                        });
                      }}
                    />
                    {(['nw', 'ne', 'se', 'sw'] as const).map((corner) => (
                      <div
                        key={corner}
                        className={`resize-handle resize-${corner}`}
                        onPointerDown={(e) =>
                          beginDrag(e, {
                            kind: 'resize',
                            layerId: layer.id,
                            corner,
                            startX: e.clientX,
                            startY: e.clientY,
                            origX: layer.x,
                            origY: layer.y,
                            origW: layer.width,
                            origH: layer.height,
                            preserveAspect: layer.type === 'image' ? layer.preserveAspect : false,
                          })
                        }
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
