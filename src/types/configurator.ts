export type LayerType = 'text' | 'image';

export interface BaseLayer {
  id: string;
  type: LayerType;
  name: string;
  /** Normalized center X in [0, 1] relative to section width. */
  x: number;
  /** Normalized center Y in [0, 1] relative to section height. */
  y: number;
  /** Normalized width in (0, 2] relative to section width. */
  width: number;
  /** Normalized height in (0, 2] relative to section height. */
  height: number;
  /** Rotation in degrees around the layer center. */
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontFamily: string;
  /** Normalized font size as a fraction of section height. */
  fontSize: number;
  fontWeight: 400 | 500 | 600 | 700 | 800;
  fontStyle: 'normal' | 'italic';
  color: string;
  textAlign: 'left' | 'center' | 'right';
  letterSpacing: number;
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  src: string;
  fileName: string;
  naturalWidth: number;
  naturalHeight: number;
  preserveAspect: boolean;
}

export type DesignLayer = TextLayer | ImageLayer;

export interface SectionDesign {
  sectionId: string;
  backgroundColor: string;
  layers: DesignLayer[];
}

export interface ProductConfiguration {
  schemaVersion: '1.0';
  configId: string;
  productId: string;
  selectedOptions: Record<string, string>;
  selectedAddons: string[];
  quantity: number;
  sections: Record<string, SectionDesign>;
  updatedAt: string;
}
