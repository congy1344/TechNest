import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { components } from "@/lib/api/schema";
import type { CheckoutInput } from "@/lib/checkout/schema";
import { ApiError } from "@/lib/auth/auth-provider";
import CheckoutPage from "./page";

type Summary = components["schemas"]["CheckoutSummary"];
type Order = components["schemas"]["OrderDetail"];
type SubmitInput = { input: CheckoutInput; paymentMethod: "COD" | "VNPAY" };
type QueryOptions = { queryKey: unknown[]; queryFn(context: { signal: AbortSignal }): Promise<Summary> };
type MutationOptions = {
  mutationFn(input: SubmitInput): Promise<Order>;
  onSuccess(order: Order): Promise<void>;
  onError(error: Error): Promise<void>;
};
const state = vi.hoisted(() => ({
  params: new URLSearchParams(),
  query: null as QueryOptions | null,
  mutation: null as MutationOptions | null,
  summary: { data: null as Summary | null, isFetching: false, isPlaceholderData: false, isError: false, refetch: vi.fn() },
  form: null as { disabled: boolean } | null,
  stepper: null as { quantity: number; maxQuantity: number; onChange(quantity: number): void } | null,
  client: { cancelQueries: vi.fn(), setQueryData: vi.fn(), invalidateQueries: vi.fn() },
  replace: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: state.replace }), useSearchParams: () => state.params }));
vi.mock("@/lib/api/client", () => ({ api: { GET: state.get, POST: state.post } }));
vi.mock("@/lib/auth/auth-provider", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/auth/auth-provider")>(),
  useAuth: () => ({ status: "authenticated", user: { id: 1 } }),
}));
vi.mock("sonner", () => ({ toast: { error: state.toast } }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: QueryOptions) => { state.query = options; return state.summary; },
  useMutation: (options: MutationOptions) => {
    state.mutation = options;
    return { isPending: false, isSuccess: false };
  },
  useQueryClient: () => state.client,
}));
vi.mock("@/components/cart/cart-drawer", () => ({ CartEmptyState: () => null }));
vi.mock("@/components/checkout/address-form", () => ({
  AddressForm: (props: NonNullable<typeof state.form>) => { state.form = props; return null; },
  AddressFormSkeleton: () => null,
}));
vi.mock("@/components/checkout/order-summary", () => ({ OrderSummary: () => null, OrderSummarySkeleton: () => null }));
vi.mock("@/components/cart/quantity-stepper", () => ({
  QuantityStepper: (props: NonNullable<typeof state.stepper>) => { state.stepper = props; return null; },
}));

const summary: Summary = {
  cart: {
    items: [{ variantId: 2, sku: "BAC", productSlug: "phone", productName: "Điện thoại", variantName: "Bạc", thumbnailUrl: null,
      price: 800_000, compareAtPrice: 1_000_000, quantity: 2, stock: 5, maxQuantity: 3, issue: null }],
    subtotal: 1_600_000, totalQuantity: 2, hasIssues: false,
  },
  shippingFee: 30_000, total: 1_630_000, defaultAddress: null,
};
const input: CheckoutInput = {
  recipientName: "Nguyễn An", phone: "0912345678", province: "Hà Nội",
  ward: "Phường Ba Đình", addressLine: "12 đường Hoàng Diệu", note: "Gọi trước",
};

function renderCheckout(query = "flashSaleItemId=10&quantity=2") {
  state.params = new URLSearchParams(query);
  return renderToStaticMarkup(<CheckoutPage />);
}
function order(paymentMethod: "COD" | "VNPAY") {
  // These callbacks only read the order code and payment method.
  return { code: "TN-1", paymentMethod } as Order;
}

beforeEach(() => {
  vi.clearAllMocks();
  state.query = null;
  state.mutation = null;
  state.form = null;
  state.stepper = null;
  state.summary = { data: structuredClone(summary), isFetching: false, isPlaceholderData: false, isError: false, refetch: vi.fn() };
  state.get.mockResolvedValue({ data: summary, response: { ok: true } });
  state.post.mockResolvedValue({ data: order("COD"), response: { ok: true } });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("flash checkout", () => {
  test("uses the URL item and quantity for the summary and order without clearing the cart", async () => {
    renderCheckout();
    const signal = new AbortController().signal;
    await state.query!.queryFn({ signal });
    expect(state.get).toHaveBeenCalledWith("/api/checkout", { signal, params: { query: { flashSaleItemId: 10, quantity: 2 } } });
    await state.mutation!.mutationFn({ input, paymentMethod: "COD" });
    expect(state.post).toHaveBeenCalledWith("/api/orders", { body: expect.objectContaining({ flashSaleItemId: 10, quantity: 2, expectedTotal: summary.total, paymentMethod: "COD" }) });
    await state.mutation!.onSuccess(order("COD"));
    expect(state.client.cancelQueries).not.toHaveBeenCalled();
    expect(state.client.setQueryData).not.toHaveBeenCalled();
    expect(state.client.invalidateQueries).not.toHaveBeenCalled();
    expect(state.replace).toHaveBeenCalledWith("/account/orders/TN-1?placed=1");
  });

  test("changes the URL and query key for the quantity while using the API maximum", () => {
    renderCheckout();
    const previousKey = state.query!.queryKey;
    expect(state.stepper).toMatchObject({ quantity: 2, maxQuantity: 3 });
    state.stepper!.onChange(3);
    expect(state.replace).toHaveBeenCalledWith("/checkout?flashSaleItemId=10&quantity=3", { scroll: false });
    renderCheckout("flashSaleItemId=10&quantity=3");
    expect(state.query!.queryKey).not.toEqual(previousKey);
  });

  test.each(["isFetching", "isPlaceholderData", "isError"] as const)("blocks orders while the summary is %s", async (flag) => {
    state.summary[flag] = true;
    renderCheckout();
    expect(state.form?.disabled).toBe(true);
    await expect(state.mutation!.mutationFn({ input, paymentMethod: "COD" })).rejects.toThrow();
    expect(state.post).not.toHaveBeenCalled();
  });

  test("toasts and refetches a conflict without touching the cart cache", async () => {
    renderCheckout();
    await state.mutation!.onError(new ApiError(409, { detail: "Đã hết suất flash sale" }));
    expect(state.toast).toHaveBeenCalledWith("Đã hết suất flash sale");
    expect(state.summary.refetch).toHaveBeenCalledOnce();
    expect(state.client.invalidateQueries).toHaveBeenCalledExactlyOnceWith({ queryKey: ["flash-sales"] });
  });

  test("keeps VNPay redirection and its payment-link fallback", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { assign } });
    renderCheckout();
    await state.mutation!.mutationFn({ input, paymentMethod: "VNPAY" });
    expect(state.post).toHaveBeenCalledWith("/api/orders", { body: expect.objectContaining({ paymentMethod: "VNPAY", flashSaleItemId: 10, quantity: 2 }) });
    state.post.mockResolvedValueOnce({ data: { paymentUrl: "https://payment.example" }, response: { ok: true } });
    await state.mutation!.onSuccess(order("VNPAY"));
    expect(assign).toHaveBeenCalledWith("https://payment.example");
    state.post.mockRejectedValueOnce(new Error("offline"));
    await state.mutation!.onSuccess(order("VNPAY"));
    expect(state.replace).toHaveBeenCalledWith("/account/orders/TN-1");
    expect(state.client.setQueryData).not.toHaveBeenCalled();
  });

  test("does not fall back to placing a cart order for an invalid flash item ID", () => {
    expect(renderCheckout("flashSaleItemId=bad")).toContain("Liên kết flash sale không hợp lệ");
    expect(state.query).toBeNull();
    expect(state.mutation).toBeNull();
  });

  test("still clears the cart after a normal cart order", async () => {
    renderCheckout("");
    expect(state.stepper).toBeNull();
    await state.mutation!.mutationFn({ input, paymentMethod: "COD" });
    expect(state.post).toHaveBeenCalledWith("/api/orders", { body: expect.objectContaining({ flashSaleItemId: null, quantity: null }) });
    await state.mutation!.onSuccess(order("COD"));
    expect(state.client.setQueryData).toHaveBeenCalledWith(["cart", 1], { items: [], subtotal: 0, totalQuantity: 0, hasIssues: false });
  });
});
