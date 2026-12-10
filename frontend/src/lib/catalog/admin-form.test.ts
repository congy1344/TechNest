import { describe, expect, it } from "vitest";
import { adminProductsHref, parseCatalogObject, parseVariantAttributes } from "./admin-form";

describe("biểu mẫu sản phẩm admin", () => {
  it("giữ nguyên kiểu giá trị thông số khi sửa lại sản phẩm", () => {
    expect(parseCatalogObject('{"ram":16,"wireless":true}')).toEqual({ ram: 16, wireless: true });
    expect(parseCatalogObject("  ")).toEqual({});
    expect(() => parseCatalogObject("[1,2]")).toThrow();
    expect(() => parseCatalogObject("{")).toThrow();
  });

  it("kiểm tra thuộc tính biến thể và mã hóa từ khóa tìm kiếm", () => {
    expect(parseVariantAttributes('{"color":"Bạc"}')).toEqual({ color: "Bạc" });
    expect(() => parseVariantAttributes('{"ram":16}')).toThrow();
    expect(adminProductsHref(2, "Bạc & Đen")).toBe("/admin/products?q=B%E1%BA%A1c+%26+%C4%90en&page=2");
  });
});
