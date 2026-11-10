import { expect, test } from "vitest";
import type { components } from "../api/schema";
import { applyOptimistic } from "./optimistic";

const cart: components["schemas"]["Cart"] = {
  items: [
    { variantId: 1, price: 100, quantity: 1 },
    { variantId: 2, price: 200, quantity: 2 },
  ].map((item) => ({
    ...item,
    sku: `SKU-${item.variantId}`,
    productSlug: `product-${item.variantId}`,
    productName: "Sản phẩm",
    variantName: "Biến thể",
    thumbnailUrl: null,
    compareAtPrice: null,
    stock: 10,
    maxQuantity: 10,
    issue: null,
  })),
  subtotal: 500,
  totalQuantity: 3,
  hasIssues: false,
};

test("recalculates subtotal and total quantity after setting a line", () => {
  const result = applyOptimistic(cart, { type: "set", variantId: 1, quantity: 3 });
  expect(result.subtotal).toBe(700);
  expect(result.totalQuantity).toBe(5);
});

test("recalculates subtotal after removing a line", () => {
  const result = applyOptimistic(cart, { type: "remove", variantId: 2 });
  expect(result.subtotal).toBe(100);
});
