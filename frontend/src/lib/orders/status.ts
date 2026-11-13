import type { components } from "../api/schema";

type OrderDetail = components["schemas"]["OrderDetail"];

export function statusLabel(status: OrderDetail["status"]): string {
  return {
    PENDING_PAYMENT: "Chờ thanh toán",
    PAID: "Đã thanh toán",
    CONFIRMED: "Đã xác nhận",
    SHIPPING: "Đang giao",
    DELIVERED: "Đã giao",
    CANCELLED: "Đã hủy",
  }[status];
}

export function timelineSteps(order: OrderDetail): {
  label: string;
  at: string | null;
  state: "done" | "current" | "upcoming" | "cancelled";
}[] {
  const steps: ReturnType<typeof timelineSteps> = [
    { label: "Đặt hàng", at: order.createdAt, state: "done" },
    ...(order.paymentMethod === "VNPAY" ? [{ label: "Đã thanh toán", at: order.paidAt, state: order.paidAt ? "done" as const : "upcoming" as const }] : []),
    { label: "Đang giao", at: order.shippedAt, state: order.status === "SHIPPING" ? "current" : order.shippedAt ? "done" : "upcoming" },
    { label: "Đã giao", at: order.deliveredAt, state: order.status === "DELIVERED" ? "current" : "upcoming" },
  ];

  if (order.status === "CANCELLED") {
    return [
      ...steps.filter((step) => step.at !== null).map((step) => ({ ...step, state: "done" as const })),
      { label: "Đã hủy", at: order.cancelledAt, state: "cancelled" },
    ];
  }

  return steps;
}
