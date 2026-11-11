import { z } from "zod";
import { PROVINCES } from "./provinces";

export const checkoutSchema = z.object({
  recipientName: z.string().trim()
    .min(2, "Họ tên người nhận cần ít nhất 2 ký tự")
    .max(100, "Họ tên người nhận tối đa 100 ký tự"),
  phone: z.string().transform((phone) => phone.replace(/\s/g, ""))
    .pipe(z.string().regex(/^0\d{9}$/, "Số điện thoại không hợp lệ")),
  province: z.string().trim().min(1, "Vui lòng chọn tỉnh/thành phố")
    .max(100, "Tỉnh/thành phố tối đa 100 ký tự")
    .refine((province) => PROVINCES.includes(province), "Vui lòng chọn tỉnh/thành phố trong danh sách"),
  ward: z.string().trim().min(1, "Vui lòng nhập phường/xã")
    .max(100, "Phường/xã tối đa 100 ký tự"),
  addressLine: z.string().trim().min(5, "Địa chỉ cụ thể cần ít nhất 5 ký tự")
    .max(200, "Địa chỉ cụ thể tối đa 200 ký tự"),
  note: z.string().max(500, "Ghi chú tối đa 500 ký tự").optional(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
