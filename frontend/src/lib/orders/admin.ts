import type { components } from "@/lib/api/schema";

type OrderDetail = components["schemas"]["OrderDetail"];
type OrderStatus = OrderDetail["status"];
type AdminTarget = Extract<OrderStatus, "SHIPPING" | "DELIVERED" | "CANCELLED">;

export const adminTransitions = {
  PENDING_PAYMENT: ["CANCELLED"],
  PAID: ["SHIPPING"],
  CONFIRMED: ["SHIPPING", "CANCELLED"],
  SHIPPING: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
} satisfies Record<OrderStatus, AdminTarget[]>;

export const adminStatuses = Object.keys(adminTransitions) as OrderStatus[];
const maxPage = Math.floor(2_147_483_647 / 20);

const orderDateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

export function adminOrderFilters(params: { get(name: string): string | null }) {
  const status = adminStatuses.find((value) => value === params.get("status"));
  const rawPage = params.get("page") ?? "";
  const value = Number(rawPage);
  const page = /^\d+$/.test(rawPage) && value <= maxPage ? value : 0;
  return { page, status };
}

export function adminOrdersHref(page: number, status?: OrderStatus) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (page > 0) params.set("page", String(page));
  const search = params.toString();
  return search ? `/admin/orders?${search}` : "/admin/orders";
}

export function formatOrderDate(value: string) {
  return orderDateFormatter.format(new Date(value));
}

export const adminPaymentLabels: Record<OrderDetail["paymentMethod"], string> = {
  COD: "COD",
  VNPAY: "VNPay",
};
