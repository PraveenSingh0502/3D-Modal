export type SectionShape = 'rect' | 'triangle';

export interface SectionDefinition {
  id: string;
  label: string;
  shortLabel: string;
  group: string;
  shape: SectionShape;
  /** Physical finished dimensions in inches (used for aspect ratio & PDF spec sheet). */
  widthInches: number;
  heightInches: number;
  /** Offscreen texture dimensions rendered for 3D UV mapping. */
  textureWidth: number;
  textureHeight: number;
  bleedInches: number;
  safeMarginInches: number;
  defaultBackground: string;
  syncGroup?: string;
  /** Optional condition: section is active when ANY listed option matches one of the allowed values. */
  visibleWhen?: Record<string, string[]>;
}

export interface OptionChoice {
  id: string;
  label: string;
  description?: string;
  skuCode: string;
  badge?: string;
}

export interface OptionGroup {
  id: string;
  label: string;
  choices: OptionChoice[];
  visibleWhen?: Record<string, string[]>;
}

export interface AddonDefinition {
  id: string;
  label: string;
  description: string;
  sku: string;
}

export type ProductRendererType = 'canopy-tent-10x10' | 'table-throw-6ft';

export interface ProductDefinition {
  id: string;
  name: string;
  subtitle: string;
  skuPrefix: string;
  shopifyProductId: string;
  leadTimeLabel: string;
  warrantyLabel: string;
  materialLabel: string;
  rendererType: ProductRendererType;
  defaultOptions: Record<string, string>;
  optionGroups: OptionGroup[];
  addons: AddonDefinition[];
  sections: SectionDefinition[];
}
