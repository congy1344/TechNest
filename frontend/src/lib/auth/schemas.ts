import { z } from "zod";

const passwordSchema = z
  .string()
  .min(8, "Mật khẩu tối thiểu 8 ký tự")
  .refine((password) => new TextEncoder().encode(password).length <= 72, {
    message: "Mật khẩu quá dài",
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email không hợp lệ"),
  password: passwordSchema,
});

export const registerSchema = loginSchema
  .extend({
    fullName: z.string().trim().min(1, "Vui lòng nhập họ tên"),
    confirmPassword: z.string(),
  })
  .refine((input) => input.password === input.confirmPassword, {
    message: "Mật khẩu nhập lại không khớp",
    path: ["confirmPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
