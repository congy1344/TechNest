import { describe, expect, it } from "vitest";
import { adminOrderFilters, adminOrdersHref, adminTransitions } from "./admin";

describe("quản lý đơn hàng", () => {
  it("giữ bộ lọc trạng thái và trang khi điều hướng", () => {
    const filters = adminOrderFilters(new URLSearchParams("status=SHIPPING&page=2"));
    expect(filters).toEqual({ page: 2, status: "SHIPPING" });
    expect(adminOrdersHref(filters.page, filters.status)).toBe("/admin/orders?status=SHIPPING&page=2");
    expect(adminOrdersHref(0, filters.status)).toBe("/admin/orders?status=SHIPPING");
  });

  it("chuẩn hóa tham số sai về trạng thái mặc định", () => {
    for (const page of ["-1", "2.1", "1e2", "99999999999999"]) {
      expect(adminOrderFilters(new URLSearchParams({ page, status: "UNKNOWN" }))).toEqual({ page: 0, status: undefined });
    }
    expect(adminOrdersHref(0)).toBe("/admin/orders");
  });

  it("hiển thị đúng hành động tương ứng với từng trạng thái", () => {
    expect(adminTransitions).toEqual({
      PENDING_PAYMENT: ["CANCELLED"], PAID: ["SHIPPING"], CONFIRMED: ["SHIPPING", "CANCELLED"],
      SHIPPING: ["DELIVERED"], DELIVERED: [], CANCELLED: [],
    });
  });
});
