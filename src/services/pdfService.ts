import { jsPDF } from 'jspdf';
import type { ProductConfiguration } from '../types/configurator';
import type { PriceQuote } from '../types/pricing';
import type { ProductDefinition } from '../types/product';
import { getActiveSections } from '../config/products';
import { resolveVariantSku } from './shopifyService';
import { createSectionDataUrl } from './textureRenderer';

export interface PdfGenerationInput {
  product: ProductDefinition;
  config: ProductConfiguration;
  quote: PriceQuote;
  preview3dDataUrl: string | null;
}

/**
 * Generates an order-ready Production Proof & Spec PDF structured to attach
 * directly to a Shopify order metafield or print fulfillment ticket.
 */
export function generateConfigurationPdf({
  product,
  config,
  quote,
  preview3dDataUrl,
}: PdfGenerationInput): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const { sku, variantId, variantTitle } = resolveVariantSku(
    product,
    config.selectedOptions,
  );
  const activeSections = getActiveSections(product, config.selectedOptions);

  // Header bar
  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('PRODUCTION PROOF & CONFIGURATION SUMMARY', margin, 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Proof Ref: ${config.configId}   |   SKU: ${sku}   |   Shopify Variant: #${variantId}`,
    margin,
    20,
  );

  let y = 36;

  // Product & order metadata card
  doc.setTextColor(20, 23, 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(product.name, margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  y += 5;
  doc.text(`${product.materialLabel}  •  ${quote.estimatedTurnaround}`, margin, y);
  y += 4.5;
  doc.text(`Generated: ${new Date().toLocaleString()}  •  Quote ID: ${quote.quoteId}`, margin, y);
  y += 6;

  // Two-column upper summary: 3D Preview on left, Selected Options + Pricing on right
  const leftColW = 86;
  const rightColX = margin + leftColW + 6;
  const rightColW = contentWidth - leftColW - 6;

  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, leftColW, 64, 2, 2, 'FD');

  if (preview3dDataUrl) {
    try {
      doc.addImage(preview3dDataUrl, 'PNG', margin + 2, y + 2, leftColW - 4, 54);
    } catch {
      doc.setFontSize(8);
      doc.text('3D snapshot unavailable', margin + 10, y + 30);
    }
  }
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('3D Studio Render Preview', margin + leftColW / 2, y + 61, { align: 'center' });

  // Right column: Specifications & Pricing
  let ry = y + 4;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Configuration & Pricing Breakdown', rightColX, ry);
  ry += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(51, 65, 85);
  const variantLines = doc.splitTextToSize(`Variant: ${variantTitle}`, rightColW);
  doc.text(variantLines, rightColX, ry);
  ry += variantLines.length * 3.8 + 1;
  doc.text(`Quantity: ${config.quantity} unit(s)`, rightColX, ry);
  ry += 5;

  doc.setDrawColor(226, 232, 240);
  doc.line(rightColX, ry, rightColX + rightColW, ry);
  ry += 4;

  for (const item of quote.lineItems) {
    const labelLines = doc.splitTextToSize(item.label, rightColW - 22);
    doc.text(labelLines, rightColX, ry);
    const priceStr =
      item.amount < 0
        ? `-$${Math.abs(item.amount).toFixed(2)}`
        : `$${item.amount.toFixed(2)}`;
    doc.text(priceStr, rightColX + rightColW, ry, { align: 'right' });
    ry += Math.max(4.2, labelLines.length * 3.8);
  }

  ry += 1;
  doc.line(rightColX, ry, rightColX + rightColW, ry);
  ry += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 41, 74);
  doc.text('Total Quoted Price:', rightColX, ry);
  doc.text(`$${quote.totalPrice.toFixed(2)} USD`, rightColX + rightColW, ry, {
    align: 'right',
  });

  y = Math.max(y + 70, ry + 8);

  // Section Artwork Previews Header
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Panel Artwork Specifications (${activeSections.length} Active Panels)`, margin, y);
  y += 5;

  const cardGap = 5;
  const cardW = (contentWidth - cardGap) / 2;
  const cardH = 44;

  activeSections.forEach((secDef, idx) => {
    const col = idx % 2;
    if (col === 0 && y + cardH > pageHeight - 16) {
      doc.addPage();
      y = 16;
    }

    const cardX = margin + col * (cardW + cardGap);
    const design = config.sections[secDef.id] ?? {
      sectionId: secDef.id,
      backgroundColor: secDef.defaultBackground,
      layers: [],
    };

    doc.setDrawColor(218, 224, 232);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(cardX, y, cardW, cardH, 1.5, 1.5, 'FD');

    // Panel artwork thumbnail
    const thumbMaxW = 46;
    const thumbMaxH = 30;
    const ratio = secDef.widthInches / secDef.heightInches;
    let drawW = thumbMaxW;
    let drawH = drawW / ratio;
    if (drawH > thumbMaxH) {
      drawH = thumbMaxH;
      drawW = drawH * ratio;
    }

    const sectionPng = createSectionDataUrl(secDef, design, 520);
    doc.addImage(
      sectionPng,
      'PNG',
      cardX + 3 + (thumbMaxW - drawW) / 2,
      y + 7 + (thumbMaxH - drawH) / 2,
      drawW,
      drawH,
    );

    // Panel specs on right side of card
    const textX = cardX + 52;
    const textW = cardW - 55;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(secDef.label, textX, y + 7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Size: ${secDef.widthInches}" × ${secDef.heightInches}" (Bleed ${secDef.bleedInches}")`,
      textX,
      y + 12,
    );
    doc.text(`BG Hex: ${design.backgroundColor.toUpperCase()}`, textX, y + 16.5);

    const visibleLayers = design.layers.filter((l) => l.visible);
    doc.text(`Layers: ${visibleLayers.length}`, textX, y + 21);

    const layerSummary = visibleLayers
      .slice(0, 3)
      .map((l) => (l.type === 'text' ? `T: "${l.text.replace(/\n/g, ' ')}"` : `IMG: ${l.fileName}`))
      .join('\n');

    if (layerSummary) {
      const wrapped = doc.splitTextToSize(layerSummary, textW);
      doc.setFontSize(7);
      doc.text(wrapped.slice(0, 4), textX, y + 26);
    } else {
      doc.setTextColor(148, 163, 184);
      doc.text('Solid color print (no overlays)', textX, y + 26);
    }

    if (col === 1 || idx === activeSections.length - 1) {
      y += cardH + 4;
    }
  });

  // Shopify Fulfillment Metadata Appendix
  if (y + 34 > pageHeight - 14) {
    doc.addPage();
    y = 16;
  } else {
    y += 2;
  }

  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentWidth, 26, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 41, 74);
  doc.text('SHOPIFY ORDER & PREPRESS METADATA', margin + 4, y + 6);

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`_product_id: ${product.shopifyProductId}   _variant_id: ${variantId}`, margin + 4, y + 12);
  doc.text(`_config_id: ${config.configId}   _quote_id: ${quote.quoteId}   _sku: ${sku}`, margin + 4, y + 17);
  doc.text(`_schema_version: ${config.schemaVersion}   _updated_at: ${config.updatedAt}`, margin + 4, y + 22);

  return doc;
}
