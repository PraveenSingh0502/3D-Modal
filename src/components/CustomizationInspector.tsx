import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { DesignLayer, SectionDesign } from '../types/configurator';
import type { SectionDefinition } from '../types/product';
import { DYE_SUB_PALETTE, FONT_OPTIONS } from '../config/palette';

interface CustomizationInspectorProps {
  sectionDef: SectionDefinition;
  design: SectionDesign;
  selectedLayerId: string | null;
  onSelectLayer: (layerId: string | null) => void;
  onSetBackground: (color: string) => void;
  onApplyBgToGroup?: (color: string) => void;
  onUpdateLayer: (layerId: string, patch: Partial<DesignLayer>) => void;
  onRemoveLayer: (layerId: string) => void;
  onDuplicateLayer: (layerId: string) => void;
  onReorderLayer: (layerId: string, direction: 'up' | 'down') => void;
  onClearSection: () => void;
}

export function CustomizationInspector({
  sectionDef,
  design,
  selectedLayerId,
  onSelectLayer,
  onSetBackground,
  onApplyBgToGroup,
  onUpdateLayer,
  onRemoveLayer,
  onDuplicateLayer,
  onReorderLayer,
  onClearSection,
}: CustomizationInspectorProps) {
  const selectedLayer = design.layers.find((l) => l.id === selectedLayerId) ?? null;

  return (
    <div className="inspector-shell">
      {/* Section Background Color */}
      <section className="inspector-card">
        <div className="inspector-card-head">
          <h3>Panel Color — {sectionDef.shortLabel}</h3>
          <button
            type="button"
            className="text-link-btn"
            onClick={onClearSection}
            title="Reset panel background & remove layers"
          >
            <RotateCcw size={12} />
            <span>Reset Panel</span>
          </button>
        </div>

        <div className="swatch-grid">
          {DYE_SUB_PALETTE.map((swatch) => {
            const active =
              design.backgroundColor.toUpperCase() === swatch.hex.toUpperCase();
            return (
              <button
                key={swatch.hex}
                type="button"
                className={`color-swatch-btn ${active ? 'is-active' : ''}`}
                style={{ backgroundColor: swatch.hex }}
                title={`${swatch.name} (${swatch.hex})`}
                onClick={() => onSetBackground(swatch.hex)}
              />
            );
          })}
        </div>

        <div className="custom-color-row">
          <label className="custom-color-input-wrap">
            <span>Custom Hex</span>
            <input
              type="color"
              value={design.backgroundColor}
              onChange={(e) => onSetBackground(e.target.value.toUpperCase())}
            />
            <code>{design.backgroundColor.toUpperCase()}</code>
          </label>

          {sectionDef.syncGroup && onApplyBgToGroup && (
            <button
              type="button"
              className="studio-btn studio-btn-sm"
              onClick={() => onApplyBgToGroup(design.backgroundColor)}
            >
              Match All {sectionDef.group}
            </button>
          )}
        </div>
      </section>

      {/* Active Layer Properties */}
      {selectedLayer && (
        <section className="inspector-card">
          <div className="inspector-card-head">
            <h3>
              {selectedLayer.type === 'text' ? 'Text Properties' : 'Logo Properties'}
            </h3>
            <div className="layer-head-actions">
              <button
                type="button"
                className="studio-icon-btn"
                title="Duplicate layer"
                onClick={() => onDuplicateLayer(selectedLayer.id)}
              >
                <Copy size={13} />
              </button>
              <button
                type="button"
                className="studio-icon-btn danger"
                title="Delete layer"
                onClick={() => {
                  onRemoveLayer(selectedLayer.id);
                  onSelectLayer(null);
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>

          {selectedLayer.type === 'text' && (
            <div className="inspector-fields">
              <label className="field-block">
                <span>Text Content</span>
                <textarea
                  rows={2}
                  value={selectedLayer.text}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, { text: e.target.value })
                  }
                />
              </label>

              <div className="field-grid-2">
                <label className="field-block">
                  <span>Font Family</span>
                  <select
                    value={selectedLayer.fontFamily}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { fontFamily: e.target.value })
                    }
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field-block">
                  <span>Text Color</span>
                  <div className="inline-color-picker">
                    <input
                      type="color"
                      value={selectedLayer.color}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          color: e.target.value.toUpperCase(),
                        })
                      }
                    />
                    <code>{selectedLayer.color.toUpperCase()}</code>
                  </div>
                </label>
              </div>

              <div className="field-grid-2">
                <label className="field-block">
                  <span>Size ({Math.round(selectedLayer.fontSize * 100)}%)</span>
                  <input
                    type="range"
                    min={0.06}
                    max={0.62}
                    step={0.01}
                    value={selectedLayer.fontSize}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        fontSize: Number(e.target.value),
                      })
                    }
                  />
                </label>

                <label className="field-block">
                  <span>Tracking ({selectedLayer.letterSpacing}px)</span>
                  <input
                    type="range"
                    min={-2}
                    max={14}
                    step={1}
                    value={selectedLayer.letterSpacing}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        letterSpacing: Number(e.target.value),
                      })
                    }
                  />
                </label>
              </div>

              <div className="field-inline-toggles">
                <button
                  type="button"
                  className={`pill-toggle ${selectedLayer.fontWeight >= 700 ? 'is-active' : ''}`}
                  onClick={() =>
                    onUpdateLayer(selectedLayer.id, {
                      fontWeight: selectedLayer.fontWeight >= 700 ? 500 : 800,
                    })
                  }
                >
                  Bold
                </button>
                <button
                  type="button"
                  className={`pill-toggle ${selectedLayer.fontStyle === 'italic' ? 'is-active' : ''}`}
                  onClick={() =>
                    onUpdateLayer(selectedLayer.id, {
                      fontStyle:
                        selectedLayer.fontStyle === 'italic' ? 'normal' : 'italic',
                    })
                  }
                >
                  Italic
                </button>
                {(['left', 'center', 'right'] as const).map((align) => (
                  <button
                    key={align}
                    type="button"
                    className={`pill-toggle ${selectedLayer.textAlign === align ? 'is-active' : ''}`}
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, { textAlign: align })
                    }
                  >
                    {align[0]!.toUpperCase() + align.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedLayer.type === 'image' && (
            <div className="inspector-fields">
              <div className="image-meta-row">
                <span>File: {selectedLayer.fileName}</span>
                <span>
                  {selectedLayer.naturalWidth} × {selectedLayer.naturalHeight}px
                </span>
              </div>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={selectedLayer.preserveAspect}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, {
                      preserveAspect: e.target.checked,
                    })
                  }
                />
                <span>Lock aspect ratio while resizing</span>
              </label>
            </div>
          )}

          <div className="field-grid-2" style={{ marginTop: 10 }}>
            <label className="field-block">
              <span>Rotation ({selectedLayer.rotation}°)</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={selectedLayer.rotation}
                onChange={(e) =>
                  onUpdateLayer(selectedLayer.id, {
                    rotation: Number(e.target.value),
                  })
                }
              />
            </label>

            <label className="field-block">
              <span>Opacity ({Math.round(selectedLayer.opacity * 100)}%)</span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={selectedLayer.opacity}
                onChange={(e) =>
                  onUpdateLayer(selectedLayer.id, {
                    opacity: Number(e.target.value),
                  })
                }
              />
            </label>
          </div>
        </section>
      )}

      {/* Layer Stack */}
      <section className="inspector-card">
        <div className="inspector-card-head">
          <h3>Panel Layers ({design.layers.length})</h3>
        </div>

        {design.layers.length === 0 ? (
          <p className="empty-layers-note">
            No artwork layers on this panel yet. Add text or upload a logo above.
          </p>
        ) : (
          <ul className="layer-list">
            {[...design.layers].reverse().map((layer, revIdx) => {
              const actualIdx = design.layers.length - 1 - revIdx;
              const isSelected = layer.id === selectedLayerId;

              return (
                <li
                  key={layer.id}
                  className={`layer-row ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => onSelectLayer(layer.id)}
                >
                  <span className="layer-type-tag">
                    {layer.type === 'text' ? 'T' : 'IMG'}
                  </span>
                  <span className="layer-row-name">
                    {layer.type === 'text'
                      ? layer.text.replace(/\n/g, ' ') || 'Empty text'
                      : layer.name}
                  </span>

                  <div
                    className="layer-row-controls"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="studio-icon-btn"
                      disabled={actualIdx === design.layers.length - 1}
                      title="Bring forward"
                      onClick={() => onReorderLayer(layer.id, 'up')}
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      className="studio-icon-btn"
                      disabled={actualIdx === 0}
                      title="Send backward"
                      onClick={() => onReorderLayer(layer.id, 'down')}
                    >
                      <ArrowDown size={12} />
                    </button>
                    <button
                      type="button"
                      className="studio-icon-btn"
                      title={layer.visible ? 'Hide layer' : 'Show layer'}
                      onClick={() =>
                        onUpdateLayer(layer.id, { visible: !layer.visible })
                      }
                    >
                      {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                    <button
                      type="button"
                      className="studio-icon-btn"
                      title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                      onClick={() =>
                        onUpdateLayer(layer.id, { locked: !layer.locked })
                      }
                    >
                      {layer.locked ? <Lock size={12} /> : <Unlock size={12} />}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
