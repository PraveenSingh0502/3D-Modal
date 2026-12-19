export interface SampleBrandAsset {
  id: string;
  label: string;
  fileName: string;
  naturalWidth: number;
  naturalHeight: number;
  src: string;
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export const SAMPLE_BRAND_ASSETS: SampleBrandAsset[] = [
  {
    id: 'summit-shield',
    label: 'Summit Outdoors Mark',
    fileName: 'summit-outdoors-logo.svg',
    naturalWidth: 420,
    naturalHeight: 240,
    src: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 240" width="420" height="240">
        <rect x="14" y="14" width="392" height="212" rx="18" fill="#0F294A" stroke="#FFFFFF" stroke-width="6"/>
        <polygon points="110,164 175,68 232,142 268,96 318,164" fill="#FFFFFF"/>
        <polygon points="175,68 205,107 175,120 148,107" fill="#38BDF8"/>
        <text x="210" y="202" text-anchor="middle" font-family="Montserrat, Arial, sans-serif" font-size="26" font-weight="800" letter-spacing="4" fill="#FFFFFF">SUMMIT</text>
      </svg>
    `),
  },
  {
    id: 'roast-emblem',
    label: 'North Roast Emblem',
    fileName: 'north-roast-emblem.svg',
    naturalWidth: 320,
    naturalHeight: 320,
    src: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320">
        <circle cx="160" cy="160" r="144" fill="#14171A" stroke="#F59E0B" stroke-width="10"/>
        <circle cx="160" cy="160" r="122" fill="none" stroke="#F59E0B" stroke-width="2" stroke-dasharray="8 6"/>
        <path d="M110 145h82v34c0 24-18 42-41 42s-41-18-41-42v-34z" fill="#FFFFFF"/>
        <path d="M192 152h16c10 0 18 8 18 18s-8 18-18 18h-16" fill="none" stroke="#FFFFFF" stroke-width="10"/>
        <path d="M134 102c-8 12 8 20 0 32M158 96c-8 12 8 20 0 32M182 102c-8 12 8 20 0 32" fill="none" stroke="#F59E0B" stroke-width="6" stroke-linecap="round"/>
        <text x="160" y="264" text-anchor="middle" font-family="Oswald, Arial, sans-serif" font-size="24" font-weight="700" letter-spacing="3" fill="#F59E0B">NORTH ROAST</text>
      </svg>
    `),
  },
  {
    id: 'apex-motorsport',
    label: 'Apex Racing Stripe',
    fileName: 'apex-motorsport.svg',
    naturalWidth: 480,
    naturalHeight: 160,
    src: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 160" width="480" height="160">
        <polygon points="30,130 95,30 145,30 80,130" fill="#DC2626"/>
        <polygon points="105,130 170,30 200,30 135,130" fill="#FFFFFF"/>
        <text x="215" y="92" font-family="Oswald, Arial, sans-serif" font-size="56" font-weight="700" font-style="italic" fill="#FFFFFF">APEX</text>
        <text x="218" y="124" font-family="Montserrat, Arial, sans-serif" font-size="18" font-weight="700" letter-spacing="5" fill="#FCA5A5">MOTORSPORT</text>
      </svg>
    `),
  },
];
