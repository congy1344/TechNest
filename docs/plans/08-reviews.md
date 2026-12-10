# Phần 08 · Đánh giá sản phẩm

- [x] Thêm bảng đánh giá qua Flyway, giới hạn một đánh giá cho mỗi khách và sản phẩm, 1–5 sao và nhận xét tùy chọn tối đa 1.000 ký tự.
- [x] Công khai điểm trung bình, số lượt và danh sách phân trang tại `GET /api/catalog/products/{slug}/reviews`. Chỉ trả nội dung đánh giá, không công khai thông tin tài khoản.
- [x] Với phiên đăng nhập, dùng `GET /api/reviews/{slug}/eligibility` để lấy quyền đánh giá và `POST /api/reviews/{slug}` để gửi. Xác minh đơn `DELIVERED` theo khách và sản phẩm, kể cả khi sản phẩm có nhiều biến thể. Từ chối gửi trùng bằng ràng buộc PostgreSQL.
- [x] Hiển thị đánh giá và form tại trang sản phẩm, thêm lối vào từ đơn đã giao. Kiểm tra quyền, dữ liệu sai, tranh chấp gửi trùng và hiển thị công khai.

Maven verify đạt 138/138 test. Frontend đạt lint, kiểm tra TypeScript, 131/131 test Vitest và production build Turbopack trên Linux với Node.js 22. Đã sinh lại kiểu OpenAPI và thử luồng trên trình duyệt, từ chi tiết đơn đã giao đến gửi 4 sao bằng bàn phím và đọc lại nhận xét sau khi đăng xuất.
