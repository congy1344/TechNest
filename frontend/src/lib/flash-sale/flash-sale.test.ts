import { describe, expect, test } from "vitest";
import type { components } from "../api/schema";
import { findFlashItem, soldPercent } from "./use-flash-sales";

const item: components["schemas"]["FlashSaleItem"] = {
  id: 10,
  variantId: 2,
  productSlug: "dien-thoai",
  productName: "Điện thoại",
  variantName: "Bạc / 256GB",
  thumbnailUrl: null,
  originalPrice: 10_000_000,
  salePrice: 8_000_000,
  quota: 7,
  sold: 3,
  perUserLimit: 2,
};
const active: components["schemas"]["FlashSale"] = {
  id: 1,
  name: "Giá sốc",
  startsAt: "2026-11-14T00:00:00Z",
  endsAt: "2026-11-14T01:00:00Z",
  status: "ACTIVE",
  items: [item],
};

describe("findFlashItem", () => {
  test("returns only the selected variant from an ACTIVE sale", () => {
    const upcoming = { ...active, id: 2, status: "UPCOMING" as const, items: [{ ...item, id: 20 }] };
    expect(findFlashItem([upcoming, active], item.variantId)).toBe(item);
    expect(findFlashItem([upcoming], item.variantId)).toBeNull();
  });

  test("returns null for an unknown variant or missing sales", () => {
    expect(findFlashItem([active], 999)).toBeNull();
    expect(findFlashItem(undefined, item.variantId)).toBeNull();
  });
});

describe("soldPercent", () => {
  test("rounds down the percentage sold", () => {
    expect(soldPercent({ sold: 3, quota: 7 })).toBe(42);
  });

  test("returns 100 when the quota is sold", () => {
    expect(soldPercent({ sold: 7, quota: 7 })).toBe(100);
  });

  test("keeps the percentage between zero and 100", () => {
    expect(soldPercent({ sold: 0, quota: 0 })).toBe(0);
    expect(soldPercent({ sold: -1, quota: 7 })).toBe(0);
    expect(soldPercent({ sold: 8, quota: 7 })).toBe(100);
  });
});
