import { describe, expect, test } from "vitest";
import type { components } from "../api/schema";
import { attributeOptions, initialVariant, isCombinationAvailable, selectAttribute } from "./variants";

const silver256: components["schemas"]["VariantResponse"] = {
  id: 1,
  sku: "BAC-256",
  name: "Bạc / 256GB",
  attributes: { color: "Bạc", storage: "256GB" },
  price: 20000000,
  compareAtPrice: null,
  stock: 5,
};
const silver512: components["schemas"]["VariantResponse"] = {
  id: 2,
  sku: "BAC-512",
  name: "Bạc / 512GB",
  attributes: { color: "Bạc", storage: "512GB" },
  price: 25000000,
  compareAtPrice: null,
  stock: 0,
};
const black256: components["schemas"]["VariantResponse"] = {
  id: 3,
  sku: "DEN-256",
  name: "Đen / 256GB",
  attributes: { color: "Đen", storage: "256GB" },
  price: 21000000,
  compareAtPrice: null,
  stock: 3,
};
// Đen / 512GB does not exist in the catalog.
const variants = [silver256, silver512, black256];

describe("catalog variants", () => {
  test("defaults to the cheapest variant in stock", () => {
    expect(initialVariant(variants, null)).toBe(silver256);
  });

  test("falls back to the cheapest variant in stock for an unknown SKU", () => {
    expect(initialVariant(variants, "KHONG-CO")).toBe(silver256);
  });

  test("keeps a valid SKU even when it is out of stock", () => {
    expect(initialVariant(variants, silver512.sku)).toBe(silver512);
  });

  test("selects the variant ID linked from a flash sale", () => {
    expect(initialVariant(variants, String(silver512.id))).toBe(silver512);
    expect(initialVariant([{ ...silver256, sku: String(silver512.id) }, silver512], String(silver512.id))).toBe(silver512);
  });

  test("marks a non-existent attribute combination as unavailable", () => {
    expect(isCombinationAvailable(variants, black256, "storage", "512GB")).toBe(false);
  });

  test("falls back to a real variant with the requested attribute", () => {
    expect(selectAttribute(variants, black256, "storage", "512GB")).toBe(silver512);
  });

  test("preserves the appearance order of attribute keys and values", () => {
    expect(attributeOptions(variants)).toEqual([
      { key: "color", values: ["Bạc", "Đen"] },
      { key: "storage", values: ["256GB", "512GB"] },
    ]);
  });
});
