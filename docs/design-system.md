# TechNest design system: "Clean Studio"

Hướng B, người dùng chọn ngày 2026-11-10. Sáng, tối giản, nhiều khoảng trắng, một màu nhấn xanh. Cảm giác cao cấp, tin cậy, giá minh bạch.
Nguồn tham khảo: skill `ui-ux-pro-max` (nhóm E-commerce / E-commerce Luxury), sau đó tinh chỉnh.

## Nguyên tắc

1. **Sản phẩm là nhân vật chính.** Ảnh lớn, nền trung tính, không trang trí thừa.
2. **Một màu nhấn duy nhất** (xanh `accent`) cho link, badge và trạng thái chọn. Nút chính màu đen/trắng, không dùng xanh.
3. **Đỏ chỉ dành cho sale và lỗi.** Không dùng đỏ để trang trí.
4. **Không hard-code màu trong component.** Chỉ dùng token (class Tailwind của shadcn: `bg-background`, `text-muted-foreground`, …).
5. **Chuyển động có mục đích:** phản hồi thao tác, dẫn mắt; tôn trọng `prefers-reduced-motion`.

## Màu (token shadcn trong `globals.css`)

| Token | Light | Dark | Dùng cho |
|---|---|---|---|
| `--background` | `#FBFBFA` | `#0B0B0C` | Nền trang |
| `--foreground` | `#0B0B0C` | `#F5F5F4` | Chữ chính |
| `--card` / `--popover` | `#FFFFFF` | `#141416` | Thẻ sản phẩm, menu |
| `--card-foreground` / `--popover-foreground` | `#0B0B0C` | `#F5F5F4` | |
| `--primary` | `#0B0B0C` | `#F5F5F4` | Nút chính (Mua ngay, Thanh toán) |
| `--primary-foreground` | `#FFFFFF` | `#0B0B0C` | |
| `--secondary` / `--muted` | `#F3F3F1` | `#1C1C1F` | Nền tile, ô ảnh, input |
| `--secondary-foreground` | `#0B0B0C` | `#F5F5F4` | |
| `--muted-foreground` | `#5F5F5C` | `#A1A1A6` | Chữ phụ (đạt AA trên nền) |
| `--accent` | `#E8F0FF` | `#14233D` | Nền badge/hover nhấn |
| `--accent-foreground` | `#0A56D6` | `#7FB0FF` | Chữ/icon nhấn, link |
| `--destructive` | `#DC2626` | `#F87171` | Giá sale, lỗi |
| `--success` | `#15803D` | `#4ADE80` | Còn hàng, thanh toán thành công (token mới) |
| `--border` / `--input` | `#ECECEA` | `#26262A` | Viền |
| `--ring` | `#0A56D6` | `#7FB0FF` | Focus ring |

## Chữ

- Font: **Be Vietnam Pro** (`next/font/google`, subsets `latin` + `vietnamese`, weights 400/500/600/700), gán vào `--font-sans`.
  Mono giữ font mono mặc định của dự án cho bảng thông số kỹ thuật.
- Thang cỡ: 12 / 14 / 16 (body) / 18 / 20 / 24 / 32 / 40 / 56 px. Tiêu đề lớn dùng `tracking-tight` (−0.02em), weight 700.
- Line-height: body 1.6, tiêu đề 1.1.
- Giá: weight 700, `tabular-nums`, luôn qua `formatVnd`.

## Hình khối và khoảng cách

- `--radius: 14px`: thẻ và tile dùng `rounded-2xl` (~18px), input dùng `rounded-lg`, nút dạng viên thuốc `rounded-full`.
- Khoảng cách theo bội số 4px. Lề trang 16px (mobile), 32px (desktop); container tối đa 1280px.
- Đổ bóng gần như không dùng; thẻ phân tách bằng viền `border`. Chỉ popover và dialog có bóng nhẹ.
- Vùng bấm tối thiểu 44×44px.

## Icon

- Dùng **Phosphor** (`@phosphor-icons/react`), tên export có hậu tố `Icon`. Server Component import từ `@phosphor-icons/react/ssr`; Client Component import từ `@phosphor-icons/react`.
- Mặc định `weight="regular"`; trạng thái chọn hoặc active dùng `weight="fill"`; ô danh mục và trạng thái rỗng dùng `weight="duotone"`.
- Cỡ chuẩn: 20px khi đi cùng chữ, 24px khi đứng riêng. Khi thay icon trong giao diện hiện có, giữ cỡ hiển thị tương đương (kể cả icon nhỏ và minh họa trạng thái rỗng); vùng bấm vẫn tối thiểu 44×44px.
- Icon trang trí có `aria-hidden="true"`. Nút chỉ có icon phải có tên truy cập bằng tiếng Việt (`aria-label`).

## Chuyển động

- Thời lượng: 150ms (hover, nhấn), 250ms (mở menu, đổi biến thể), 400ms (chuyển trang, drawer giỏ hàng).
- Easing: `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Token dùng chung: CSS `--duration-fast/base/slow`, `--ease-out-soft`; Motion dùng `durations = { fast: 0.15, base: 0.25, slow: 0.4 }` (giây) và `easeOutSoft = [0.2, 0.8, 0.2, 1]` từ `src/lib/motion.ts`.
- Dùng `ViewTransition` import từ `react` cho điều hướng và reveal khi Suspense tải xong: ảnh thẻ sản phẩm và ảnh đầu gallery dùng chung `product-image-<slug>`; danh sách `/products` crossfade từ skeleton sang nội dung. Chỉ đặt tên cho vùng ảnh, tránh phần tử tương tác; không bọc chuyển trang trong layout. Cặp ảnh cần có mặt trong cùng transition, nên thẻ sản phẩm dùng `prefetch={true}` và dữ liệu chi tiết có `use cache` (stale/revalidate 30 giây, expire 5 phút) để ảnh có thể được prefetch với `partialPrefetching`.
- Dùng **Motion** (`motion/react`) cho enter/exit/layout trong trang, như thêm/xóa dòng giỏ (`AnimatePresence` + `layout`), badge và drawer.
- Chỉ animate `transform` và `opacity`. Khi `prefers-reduced-motion: reduce`, tắt mọi animation/transition trên `::view-transition-*`; với Motion dùng `useReducedMotion` hoặc `MotionConfig reducedMotion="user"` và bỏ chuyển động không thiết yếu (kể cả opacity nếu cần).

## Thành phần đặc trưng (làm ở các phần sau)

- **Bento hero** ở trang chủ: ô lớn bên trái, flash sale và ưu đãi bên phải.
- **Thẻ sản phẩm:** ảnh vuông trên nền `muted`, badge giảm giá (`accent`), tên 1–2 dòng, giá; hover nâng ảnh `scale(1.03)`.
- **Đồng hồ flash sale:** ô số nền tương phản, `tabular-nums`, thông báo cho trình đọc màn hình mỗi phút (không phải mỗi giây).
- **Skeleton** cùng kích thước nội dung thật để không giật layout (CLS < 0.1).
