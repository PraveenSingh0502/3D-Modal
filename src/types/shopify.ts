export interface ShopifyCartAddPayload {
  items: Array<{
    id: number;
    quantity: number;
    properties: Record<string, string>;
  }>;
}

export interface ShopifyCartItem {
  lineKey: string;
  variantId: number;
  sku: string;
  productTitle: string;
  variantTitle: string;
  quantity: number;
  unitPrice: number;
  linePrice: number;
  properties: Record<string, string>;
  previewImageUrl?: string;
  ajaxPayload: ShopifyCartAddPayload;
  addedAt: string;
}
