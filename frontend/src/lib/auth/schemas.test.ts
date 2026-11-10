import { expect, test } from "vitest";
import { registerSchema } from "./schemas";

const validInput = {
  email: "an@mail.com",
  fullName: "Nguyễn An",
  password: "Password123",
  confirmPassword: "Password123",
};

test("rejects a seven-character password", () => {
  const result = registerSchema.safeParse({
    ...validInput,
    password: "1234567",
    confirmPassword: "1234567",
  });

  expect(result.success).toBe(false);
  if (!result.success) {
    expect(result.error.issues).toContainEqual(
      expect.objectContaining({
        path: ["password"],
        message: "Mật khẩu tối thiểu 8 ký tự",
      }),
    );
  }
});

test("rejects a password over 72 UTF-8 bytes", () => {
  const password = "ệ".repeat(30);
  const result = registerSchema.safeParse({
    ...validInput,
    password,
    confirmPassword: password,
  });

  expect(result.success).toBe(false);
  if (!result.success) {
    expect(result.error.issues).toContainEqual(
      expect.objectContaining({
        path: ["password"],
        message: "Mật khẩu quá dài",
      }),
    );
  }
});

test("rejects a mismatched password confirmation", () => {
  const result = registerSchema.safeParse({
    ...validInput,
    confirmPassword: "Different123",
  });

  expect(result.success).toBe(false);
  if (!result.success) {
    expect(result.error.issues).toContainEqual(
      expect.objectContaining({
        path: ["confirmPassword"],
        message: "Mật khẩu nhập lại không khớp",
      }),
    );
  }
});

test("accepts valid registration input", () => {
  expect(registerSchema.safeParse(validInput).success).toBe(true);
});
