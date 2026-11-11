import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { components } from "../../lib/api/schema";
import { formatVnd } from "../../lib/format";
import { CartSummary } from "./cart-summary";
import { QuantityStepper } from "./quantity-stepper";

const auth = vi.hoisted(() => ({ status: "authenticated" }));
vi.mock("../../lib/auth/auth-provider", () => ({ useAuth: () => auth }));

type Cart = components["schemas"]["Cart"];
const item: components["schemas"]["CartItem"] = {
  variantId: 1, sku: "PHONE", productSlug: "phone", productName: "Điện thoại",
  variantName: "Đen", thumbnailUrl: null, price: 100000, compareAtPrice: null,
  quantity: 3, stock: 2, maxQuantity: 2, issue: "INSUFFICIENT_STOCK",
};

function stepper(quantity: number, maxQuantity: number, disabled = false) {
  const html = renderToStaticMarkup(<QuantityStepper quantity={quantity} maxQuantity={maxQuantity} disabled={disabled} onChange={() => {}} />);
  return {
    html,
    decrease: html.match(/<button[^>]*aria-label="Giảm số lượng"[^>]*>/)?.[0],
    increase: html.match(/<button[^>]*aria-label="Tăng số lượng"[^>]*>/)?.[0],
  };
}

describe("cart quantity controls", () => {
  test("disables the lower and upper bounds and announces quantities", () => {
    const lower = stepper(1, 10);
    expect(lower.decrease).toContain('disabled=""');
    expect(lower.increase).not.toContain('disabled=""');
    expect(lower.html).toContain('aria-live="polite"');
    expect(stepper(10, 10).increase).toContain('disabled=""');
  });

  test("allows reducing an invalid quantity after stock drops", () => {
    const controls = stepper(3, 2);
    expect(controls.decrease).not.toContain('disabled=""');
    expect(controls.increase).toContain('disabled=""');
  });

  test("disables both controls when unavailable or busy", () => {
    for (const controls of [stepper(3, 0), stepper(2, 10, true)]) {
      expect(controls.decrease).toContain('disabled=""');
      expect(controls.increase).toContain('disabled=""');
    }
  });
});

describe("cart checkout availability", () => {
  const valid: Cart = { items: [{ ...item, quantity: 1, issue: null }], subtotal: 100000, totalQuantity: 1, hasIssues: false };

  beforeEach(() => { auth.status = "authenticated"; });

  test("uses the API subtotal and blocks checkout for stock issues", () => {
    const html = renderToStaticMarkup(<CartSummary cart={{ ...valid, items: [item, ...valid.items], subtotal: 100000, totalQuantity: 4, hasIssues: true }} />);
    expect(html).toContain(formatVnd(100000));
    expect(html).not.toContain(formatVnd(400000));
    expect(html.match(/<button[^>]*>/)?.[0]).toContain('disabled=""');
    expect(html).toContain("Vui lòng giảm số lượng hoặc xóa sản phẩm có cảnh báo");
    expect(html).toContain("aria-describedby=");
    expect(html).not.toContain("<a ");
  });

  test("explains why an empty cart cannot checkout", () => {
    const html = renderToStaticMarkup(<CartSummary cart={{ items: [], subtotal: 0, totalQuantity: 0, hasIssues: false }} />);
    expect(html.match(/<button[^>]*>/)?.[0]).toContain('disabled=""');
    expect(html).toContain("Thêm sản phẩm vào giỏ hàng để đặt hàng.");
    expect(html).not.toContain("<a ");
  });

  test("links to checkout for an authenticated user with a valid cart", () => {
    const html = renderToStaticMarkup(<CartSummary cart={valid} />);
    expect(html.match(/<a\s[^>]*>/)?.[0]).toContain('href="/checkout"');
    expect(html).not.toContain("<button");
    expect(html).toContain("Phí vận chuyển: Tính ở bước thanh toán");
  });

  test("links guests to login and then checkout", () => {
    auth.status = "guest";
    const html = renderToStaticMarkup(<CartSummary cart={valid} />);
    expect(html.match(/<a\s[^>]*>/)?.[0]).toContain('href="/login?next=/checkout"');
  });

  test("keeps checkout unavailable to guests when the cart has issues", () => {
    auth.status = "guest";
    const html = renderToStaticMarkup(<CartSummary cart={{ ...valid, hasIssues: true }} />);
    expect(html.match(/<button[^>]*>/)?.[0]).toContain('disabled=""');
    expect(html).not.toContain("<a ");
  });
});
