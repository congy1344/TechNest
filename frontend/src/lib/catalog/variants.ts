import type { components } from "../api/schema";

export type Variant = components["schemas"]["VariantResponse"];

export function attributeOptions(variants: Variant[]): { key: string; values: string[] }[] {
  const options = new Map<string, Set<string>>();
  for (const variant of variants) {
    for (const [key, value] of Object.entries(variant.attributes)) {
      if (!options.has(key)) options.set(key, new Set());
      options.get(key)!.add(value);
    }
  }
  return Array.from(options, ([key, values]) => ({ key, values: [...values] }));
}

function cheapest(variants: Variant[]): Variant | undefined {
  return variants.reduce<Variant | undefined>(
    (best, variant) => !best || variant.price < best.price ? variant : best,
    undefined,
  );
}

export function initialVariant(variants: Variant[], selection: string | null): Variant {
  return variants.find((variant) => String(variant.id) === selection)
    ?? variants.find((variant) => variant.sku === selection)
    ?? cheapest(variants.filter((variant) => variant.stock > 0))
    ?? variants[0];
}

function matchesCombination(variant: Variant, current: Variant, key: string, value: string): boolean {
  return variant.attributes[key] === value
    && Object.entries(current.attributes).every(([otherKey, otherValue]) =>
      otherKey === key || variant.attributes[otherKey] === otherValue);
}

export function selectAttribute(variants: Variant[], current: Variant, key: string, value: string): Variant {
  return cheapest(variants.filter((variant) => matchesCombination(variant, current, key, value)))
    ?? cheapest(variants.filter((variant) => variant.attributes[key] === value))
    ?? current;
}

export function isCombinationAvailable(variants: Variant[], current: Variant, key: string, value: string): boolean {
  return variants.some((variant) => matchesCombination(variant, current, key, value));
}
