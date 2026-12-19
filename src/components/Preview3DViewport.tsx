import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { RotateCw, Eye, Camera } from 'lucide-react';
import type { ProductConfiguration } from '../types/configurator';
import type { ProductDefinition } from '../types/product';
import {
  CanopySceneController,
  type CameraPreset,
} from '../three/CanopySceneController';

export interface Preview3DHandle {
  captureSnapshot: () => string | null;
  focusSection: (sectionId: string) => void;
}

interface Preview3DViewportProps {
  product: ProductDefinition;
  config: ProductConfiguration;
  activeSectionId: string;
  onSelectSection: (sectionId: string) => void;
}

const PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'hero', label: '3/4 Hero' },
  { id: 'front', label: 'Front' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'back', label: 'Back' },
  { id: 'top', label: 'Top' },
];

const SECTION_CAMERA_MAP: Record<string, CameraPreset> = {
  'peak-front': 'front',
  'valance-front': 'front',
  'peak-back': 'back',
  'valance-back': 'back',
  'wall-back': 'front',
  'peak-left': 'left',
  'valance-left': 'left',
  'wall-left': 'left',
  'half-wall-left': 'left',
  'peak-right': 'right',
  'valance-right': 'right',
  'wall-right': 'right',
  'half-wall-right': 'right',
  'table-front': 'front',
  'table-back': 'back',
  'table-left': 'left',
  'table-right': 'right',
  'table-top': 'top',
};

export const Preview3DViewport = forwardRef<Preview3DHandle, Preview3DViewportProps>(
  function Preview3DViewport(
    { product, config, activeSectionId, onSelectSection },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const controllerRef = useRef<CanopySceneController | null>(null);
    const onSelectRef = useRef(onSelectSection);
    onSelectRef.current = onSelectSection;

    const [autoRotate, setAutoRotate] = useState(false);
    const [activePreset, setActivePreset] = useState<CameraPreset>('hero');

    useEffect(() => {
      if (!mountRef.current) return;
      const controller = new CanopySceneController(mountRef.current, (secId) => {
        onSelectRef.current(secId);
      });
      controllerRef.current = controller;

      return () => {
        controller.dispose();
        controllerRef.current = null;
      };
    }, []);

    useEffect(() => {
      controllerRef.current?.sync(product, config);
    }, [product, config]);

    useEffect(() => {
      controllerRef.current?.setSelectedSection(activeSectionId);
    }, [activeSectionId]);

    useEffect(() => {
      controllerRef.current?.setAutoRotate(autoRotate);
    }, [autoRotate]);

    useImperativeHandle(
      ref,
      () => ({
        captureSnapshot: () => controllerRef.current?.captureSnapshot() ?? null,
        focusSection: (sectionId: string) => {
          const preset = SECTION_CAMERA_MAP[sectionId] ?? 'hero';
          setActivePreset(preset);
          controllerRef.current?.goToPreset(preset);
        },
      }),
      [],
    );

    const handlePresetClick = (preset: CameraPreset) => {
      setActivePreset(preset);
      setAutoRotate(false);
      controllerRef.current?.goToPreset(preset);
    };

    return (
      <div className="viewport-3d">
        <div ref={mountRef} className="viewport-3d-canvas" />

        <div className="viewport-3d-hint">
          <Eye size={13} />
          <span>Drag to orbit · Scroll to zoom · Click any panel to edit in 2D</span>
        </div>

        <div className="viewport-3d-toolbar">
          <div className="camera-presets" role="group" aria-label="Camera angles">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`camera-btn ${activePreset === preset.id ? 'is-active' : ''}`}
                onClick={() => handlePresetClick(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="viewport-3d-actions">
            <button
              type="button"
              className={`camera-btn icon-btn ${autoRotate ? 'is-active' : ''}`}
              onClick={() => setAutoRotate((v) => !v)}
              title="Toggle 360° turntable rotation"
            >
              <RotateCw size={14} />
              <span>360°</span>
            </button>
            <button
              type="button"
              className="camera-btn icon-btn"
              onClick={() => {
                const url = controllerRef.current?.captureSnapshot();
                if (!url) return;
                const a = document.createElement('a');
                a.href = url;
                a.download = `${product.id}-3d-preview.png`;
                a.click();
              }}
              title="Save 3D PNG preview"
            >
              <Camera size={14} />
            </button>
          </div>
        </div>
      </div>
    );
  },
);
