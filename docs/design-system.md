# TechNest Design System — Apple Store Online

> Tài liệu đặc tả đầy đủ xem tại [`../DESIGN.md`](../DESIGN.md) (Single Source of Truth, khởi tạo từ `VoltAgent/awesome-design-md` `apple` và bổ sung phần tùy biến tiếng Việt + OLED Dark Mode cho TechNest).

## Tóm tắt nhanh

- **Phong cách:** **Apple Store Online** — Giao diện tối giản lấy nhiếp ảnh sản phẩm làm trung tâm, xen kẽ các mảng nền sáng (`#F5F5F7` / `#FFFFFF`) và đen tuyền (`#000000` / `#1D1D1F`). Không bóng đổ trên chrome; duy nhất một bóng đổ mềm dành cho ảnh sản phẩm nổi trên bề mặt trắng.
- **Màu nhấn duy nhất:** **Action Blue** (`#0071E3` nút / `#0066CC` liên kết trên nền sáng; `#2997FF` chỉ dùng trên nền tối). **Ruby** (`#D70015` / `#E01A2B`) dành riêng cho Flash Sale, giảm giá và trạng thái lỗi.
- **Typography:** **Inter** (`vietnamese`, `300/400/500/600`, `font-optical-sizing: auto`), **JetBrains Mono** (`400/500`) chỉ cho mã SKU và phím tắt `⌘K`.
- **Hình khối & Vật liệu:** Nút chính & badge dạng `rounded-full` (pill), thẻ sản phẩm & showcase tile `rounded-[18px]`, chọn biến thể cấu hình `rounded-[11px]`, ô nhập liệu `rounded-[8px]`. Header kính mờ `.apple-frosted` (`blur(20px) saturate(180%)`) có fallback nền đặc khi `prefers-reduced-transparency: reduce`.
