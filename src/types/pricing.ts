export interface PriceLineItem {
  id: string;
  label: string;
  category: 'base' | 'option' | 'customization' | 'addon' | 'discount';
  amount: number;
  note?: string;
}

export interface PriceQuote {
  quoteId: string;
  currency: 'USD';
  unitBasePrice: number;
  unitOptionsPrice: number;
  unitCustomizationPrice: number;
  unitAddonsPrice: number;
  unitSubtotal: number;
  discountPercent: number;
  discountAmount: number;
  unitFinalPrice: number;
  totalPrice: number;
  lineItems: PriceLineItem[];
  estimatedTurnaround: string;
  calculatedAt: string;
}
