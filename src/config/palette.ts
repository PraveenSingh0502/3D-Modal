export interface ColorSwatch {
  name: string;
  hex: string;
}

export const DYE_SUB_PALETTE: ColorSwatch[] = [
  { name: 'Optic White', hex: '#FFFFFF' },
  { name: 'Jet Black', hex: '#14171A' },
  { name: 'Charcoal Slate', hex: '#363C44' },
  { name: 'MVP Navy', hex: '#0F294A' },
  { name: 'Royal Blue', hex: '#1D4ED8' },
  { name: 'Sky Cyan', hex: '#0284C7' },
  { name: 'Forest Green', hex: '#166534' },
  { name: 'Kelly Green', hex: '#15803D' },
  { name: 'Crimson Red', hex: '#B91C1C' },
  { name: 'Signal Red', hex: '#DC2626' },
  { name: 'Safety Orange', hex: '#EA580C' },
  { name: 'Athletic Gold', hex: '#EAB308' },
  { name: 'Maroon', hex: '#7F1D1D' },
  { name: 'Deep Purple', hex: '#5B21B6' },
  { name: 'Warm Sand', hex: '#D6C7B2' },
  { name: 'Cool Silver', hex: '#CBD5E1' },
];

export const FONT_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Montserrat (Bold Display)', value: 'Montserrat, sans-serif' },
  { label: 'Oswald (Tall Condensed)', value: 'Oswald, sans-serif' },
  { label: 'Inter (Clean Sans)', value: 'Inter, sans-serif' },
  { label: 'Roboto Condensed', value: '"Roboto Condensed", sans-serif' },
  { label: 'Playfair Display (Serif)', value: '"Playfair Display", serif' },
];
