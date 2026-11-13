import { expect, test } from "vitest";
import type { components } from "../api/schema";
import { statusLabel, timelineSteps } from "./status";

const order: components["schemas"]["OrderDetail"] = {
  code: "TN23456789",
  status: "CONFIRMED",
  paymentMethod: "COD",
  items: [],
  subtotal: 100_000,
  shippingFee: 30_000,
  total: 130_000,
  shippingAddress: {
    recipientName: "Nguyễn An", phone: "0912345678", province: "Hà Nội",
    ward: "Phường Ba Đình", addressLine: "12 đường Hoàng Diệu",
  },
  note: null,
  createdAt: "2026-11-11T02:00:00Z",
  paidAt: null,
  shippedAt: null,
  deliveredAt: null,
  cancelledAt: null,
  paymentExpiresAt: null,
  cancellable: true,
};

test.each([
  ["PENDING_PAYMENT", "Chờ thanh toán"],
  ["PAID", "Đã thanh toán"],
  ["CONFIRMED", "Đã xác nhận"],
  ["SHIPPING", "Đang giao"],
  ["DELIVERED", "Đã giao"],
  ["CANCELLED", "Đã hủy"],
] as const)("labels %s in Vietnamese", (status, label) => {
  expect(statusLabel(status)).toBe(label);
});

test("a new COD order has one completed step and two upcoming steps", () => {
  expect(timelineSteps(order)).toEqual([
    { label: "Đặt hàng", at: order.createdAt, state: "done" },
    { label: "Đang giao", at: null, state: "upcoming" },
    { label: "Đã giao", at: null, state: "upcoming" },
  ]);
});

test("shipping is the current step", () => {
  const shippedAt = "2026-11-12T02:00:00Z";
  const steps = timelineSteps({ ...order, status: "SHIPPING", shippedAt, cancellable: false });
  expect(steps.map((step) => step.state)).toEqual(["done", "current", "upcoming"]);
  expect(steps[1].at).toBe(shippedAt);
});

test("a cancelled confirmed order ends with cancellation and has no upcoming steps", () => {
  const cancelledAt = "2026-11-11T03:00:00Z";
  expect(timelineSteps({ ...order, status: "CANCELLED", cancelledAt, cancellable: false })).toEqual([
    { label: "Đặt hàng", at: order.createdAt, state: "done" },
    { label: "Đã hủy", at: cancelledAt, state: "cancelled" },
  ]);
});

test("a delivered order preserves timestamps and marks delivery as current", () => {
  const shippedAt = "2026-11-12T02:00:00Z";
  const deliveredAt = "2026-11-13T02:00:00Z";
  expect(timelineSteps({ ...order, status: "DELIVERED", shippedAt, deliveredAt, cancellable: false })).toEqual([
    { label: "Đặt hàng", at: order.createdAt, state: "done" },
    { label: "Đang giao", at: shippedAt, state: "done" },
    { label: "Đã giao", at: deliveredAt, state: "current" },
  ]);
});

test("a new VNPay order has four steps with only placement completed", () => {
  expect(timelineSteps({ ...order, paymentMethod: "VNPAY", status: "PENDING_PAYMENT" })).toEqual([
    { label: "Đặt hàng", at: order.createdAt, state: "done" },
    { label: "Đã thanh toán", at: null, state: "upcoming" },
    { label: "Đang giao", at: null, state: "upcoming" },
    { label: "Đã giao", at: null, state: "upcoming" },
  ]);
});

test("a paid VNPay order completes payment with its timestamp", () => {
  const paidAt = "2026-11-11T02:05:00Z";
  const steps = timelineSteps({ ...order, paymentMethod: "VNPAY", status: "PAID", paidAt });
  expect(steps.map((step) => step.state)).toEqual(["done", "done", "upcoming", "upcoming"]);
  expect(steps[1]).toEqual({ label: "Đã thanh toán", at: paidAt, state: "done" });
});

test("a VNPay order cancelled before payment ends with cancellation", () => {
  const cancelledAt = "2026-11-11T02:20:00Z";
  expect(timelineSteps({ ...order, paymentMethod: "VNPAY", status: "CANCELLED", cancelledAt, cancellable: false })).toEqual([
    { label: "Đặt hàng", at: order.createdAt, state: "done" },
    { label: "Đã hủy", at: cancelledAt, state: "cancelled" },
  ]);
});
