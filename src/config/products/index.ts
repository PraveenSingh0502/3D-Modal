import type { ProductDefinition, SectionDefinition } from '../../types/product';
import { CANOPY_TENT_10X10 } from './canopyTent10x10';
import { TABLE_THROW_6FT } from './tableThrow6ft';

export const PRODUCT_REGISTRY: Record<string, ProductDefinition> = {
  [CANOPY_TENT_10X10.id]: CANOPY_TENT_10X10,
  [TABLE_THROW_6FT.id]: TABLE_THROW_6FT,
};

export const PRODUCT_LIST: ProductDefinition[] = [
  CANOPY_TENT_10X10,
  TABLE_THROW_6FT,
];

export function getProductDefinition(productId: string): ProductDefinition {
  return PRODUCT_REGISTRY[productId] ?? CANOPY_TENT_10X10;
}

export function isConditionSatisfied(
  visibleWhen: Record<string, string[]> | undefined,
  selectedOptions: Record<string, string>,
): boolean {
  if (!visibleWhen) return true;
  return Object.entries(visibleWhen).every(([optionGroupId, allowedValues]) => {
    const selected = selectedOptions[optionGroupId];
    return selected !== undefined && allowedValues.includes(selected);
  });
}

export function getActiveSections(
  product: ProductDefinition,
  selectedOptions: Record<string, string>,
): SectionDefinition[] {
  return product.sections.filter((section) =>
    isConditionSatisfied(section.visibleWhen, selectedOptions),
  );
}
