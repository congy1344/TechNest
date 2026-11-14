import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { FlashSale, FlashSaleItem } from "@/lib/flash-sale/use-flash-sales";
import { formatVnd } from "@/lib/format";
import { FlashSaleBox } from "./flash-sale-box";
import { FlashSaleSection } from "./flash-sale-section";

const state = vi.hoisted(() => ({
  status: "authenticated",
  sales: [] as FlashSale[],
  clock: { upcoming: false, remaining: 60_000 as number | null, ended: false },
}));
vi.mock("@/lib/auth/auth-provider", () => ({ useAuth: () => ({ status: state.status }) }));
vi.mock("@/lib/flash-sale/use-flash-sales", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/flash-sale/use-flash-sales")>(),
  useFlashSales: () => ({ data: state.sales }),
  useFlashSaleClock: () => state.clock,
}));

const item: FlashSaleItem = {
  id: 10, variantId: 2, productSlug: "dien-thoai", productName: "Điện thoại",
  variantName: "Bạc / 256GB", thumbnailUrl: null, originalPrice: 10_000_000,
  salePrice: 8_000_000, quota: 7, sold: 3, perUserLimit: 2,
};
const sale: FlashSale = {
  id: 1, name: "Giá sốc", status: "ACTIVE", items: [item],
  startsAt: "2026-11-14T00:00:00Z", endsAt: "2026-11-14T01:00:00Z",
};

beforeEach(() => {
  state.status = "authenticated";
  state.sales = [sale];
  state.clock = { upcoming: false, remaining: 60_000, ended: false };
});

describe("flash sale box", () => {
  test("links authenticated customers to flash checkout and displays the offer", () => {
    const html = renderToStaticMarkup(<FlashSaleBox sale={sale} item={item} />);
    expect(html).toContain('href="/checkout?flashSaleItemId=10&amp;quantity=1"');
    expect(html).toContain(formatVnd(item.salePrice));
    expect(html).toContain(formatVnd(item.originalPrice));
    expect(html).toContain("Đã bán 3/7");
    expect(html).toContain("Mỗi khách tối đa 2");
    expect(html).toContain('aria-valuenow="42"');
  });

  test("preserves the full checkout URL through guest login", () => {
    state.status = "guest";
    const html = renderToStaticMarkup(<FlashSaleBox sale={sale} item={item} />);
    expect(html).toContain(`href="/login?next=${encodeURIComponent("/checkout?flashSaleItemId=10&quantity=1")}"`);
  });

  test("disables purchasing with a reason when sold out", () => {
    const html = renderToStaticMarkup(<FlashSaleBox sale={sale} item={{ ...item, sold: item.quota }} />);
    expect(html).toContain("Đã hết suất");
    expect(html).toContain('disabled=""');
    expect(html).toContain("aria-describedby=");
    expect(html).not.toContain("<a ");
  });

  test("disables purchasing when the client countdown ends before the API refreshes", () => {
    state.clock = { upcoming: false, remaining: 0, ended: true };
    const html = renderToStaticMarkup(<FlashSaleBox sale={sale} item={item} />);
    expect(html).toContain("Flash sale đã kết thúc");
    expect(html).toContain('disabled=""');
    expect(html).not.toContain("<a ");
  });

  test("waits for the client clock before enabling a purchase", () => {
    state.clock.remaining = null;
    expect(renderToStaticMarkup(<FlashSaleBox sale={sale} item={item} />)).toContain('disabled=""');
  });
});

describe("home flash sales", () => {
  test("renders nothing when there are no sales", () => {
    state.sales = [];
    expect(renderToStaticMarkup(<FlashSaleSection />)).toBe("");
  });

  test("links cards to variant IDs and shows prices, discounts and sold counts", () => {
    const html = renderToStaticMarkup(<FlashSaleSection />);
    expect(html).toContain('href="/products/dien-thoai?variant=2"');
    expect(html).toContain("-20%");
    expect(html).toContain("Đã bán 3/7");
    expect(html).toContain("<del ");
  });

  test("labels upcoming sales and sold-out cards", () => {
    state.clock.upcoming = true;
    state.sales = [{ ...sale, status: "UPCOMING", items: [{ ...item, sold: item.quota }] }];
    const html = renderToStaticMarkup(<FlashSaleSection />);
    expect(html).toContain("Bắt đầu sau");
    expect(html).toContain("Đã hết suất");
  });
});
