import { expect, test } from "vitest";
import { PROVINCES } from "./provinces";
import { checkoutSchema } from "./schema";

const validInput = {
  recipientName: "Nguyễn An",
  phone: "0912345678",
  province: "Hà Nội",
  ward: "Phường Ba Đình",
  addressLine: "12 đường Hoàng Diệu",
};

test("accepts a valid address with an optional note", () => {
  expect(checkoutSchema.safeParse(validInput).success).toBe(true);
  expect(checkoutSchema.safeParse({ ...validInput, note: "Gọi trước khi giao" }).success).toBe(true);
});

test("removes whitespace from the phone before validation", () => {
  expect(checkoutSchema.parse({ ...validInput, phone: "0912 345 678" }).phone).toBe("0912345678");
});

test.each(["12345", "+84912345678"])("rejects invalid phone %s with a Vietnamese error", (phone) => {
  const result = checkoutSchema.safeParse({ ...validInput, phone });
  expect(result.success).toBe(false);
  if (!result.success) {
    expect(result.error.issues).toContainEqual(expect.objectContaining({
      path: ["phone"], message: "Số điện thoại không hợp lệ",
    }));
  }
});

test("rejects a province outside the supported list", () => {
  expect(checkoutSchema.safeParse({ ...validInput, province: "Tỉnh không tồn tại" }).success).toBe(false);
});

test("allows 500 note characters and rejects 501", () => {
  expect(checkoutSchema.safeParse({ ...validInput, note: "a".repeat(500) }).success).toBe(true);
  expect(checkoutSchema.safeParse({ ...validInput, note: "a".repeat(501) }).success).toBe(false);
});

test("provides exactly 34 distinct provinces", () => {
  expect(PROVINCES).toHaveLength(34);
  expect(new Set(PROVINCES).size).toBe(34);
});

test.each([
  ["recipientName", "a"], ["recipientName", "a".repeat(101)],
  ["ward", ""], ["ward", "a".repeat(101)],
  ["addressLine", "1234"], ["addressLine", "a".repeat(201)],
  ["province", ""],
])("rejects an out-of-bounds %s", (field, value) => {
  expect(checkoutSchema.safeParse({ ...validInput, [field]: value }).success).toBe(false);
});

test("trims address fields and rejects whitespace-only input", () => {
  expect(checkoutSchema.parse({ ...validInput, recipientName: "  Nguyễn An  " }).recipientName).toBe("Nguyễn An");
  expect(checkoutSchema.safeParse({ ...validInput, ward: "   " }).success).toBe(false);
});
