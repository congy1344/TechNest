# TechNest

Cửa hàng đồ công nghệ trực tuyến: Spring Boot, Next.js, PostgreSQL.
Bài toán trọng tâm: flash sale với hàng trăm người mua cùng lúc mà không bán quá số hàng tồn kho.

> Đang xây dựng. Thiết kế: [docs/superpowers/specs](docs/superpowers/specs/2026-11-10-technest-design.md) · Plan: [docs/plans](docs/plans)

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Backend | Java 21, Spring Boot 4, Spring Security, Spring Data JPA, Flyway |
| Frontend | Next.js 16, TypeScript, Tailwind CSS, shadcn/ui |
| Database | PostgreSQL 16 |
| Test & CI | JUnit 5, Testcontainers, Vitest, k6, GitHub Actions |

## Chạy local

Cần Docker, JDK 21+, Node 22+.

```bash
cp .env.example .env
docker compose up -d --wait db
cd backend && ./mvnw spring-boot:run
cd frontend && npm install && npm run dev
```

Mở http://localhost:3000. Tài liệu API: http://localhost:8081/swagger-ui.html

## Đã có

- **Tài khoản:** đăng ký, đăng nhập, JWT 15 phút và refresh token xoay vòng trong cookie httpOnly (dùng lại token cũ thì thu hồi cả chuỗi), chặn dò mật khẩu, phân quyền khách/admin.
- **Catalog:**
  - Tìm kiếm tiếng Việt gõ không dấu bằng PostgreSQL full-text (`unaccent` + `tsvector` + GIN), có gợi ý khi gõ.
  - Lọc theo hãng, giá và thông số JSONB.
  - Trang sản phẩm render phía server, chọn biến thể theo tổ hợp còn hàng.
  - Dark mode.
- **Giỏ hàng:** khách vãng lai lưu ở trình duyệt, tự gộp vào giỏ trên server khi đăng nhập (không nhân đôi số lượng), cập nhật lạc quan.
- **Đặt hàng:** trừ kho bằng câu lệnh có điều kiện, chống đặt trùng bằng `clientRequestId`, luồng trạng thái chặn ở domain + `@Version`.
- **Thanh toán VNPay (sandbox):** ký HMAC-SHA512, IPN idempotent (khóa dòng đơn), giữ hàng 15 phút rồi tự hủy và trả kho.
- **Flash sale:** xem mục dưới.

## Flash sale không oversell

Mỗi lượt "Mua ngay" chạy trong một transaction gồm ba câu lệnh có điều kiện. Lệnh nào không cập nhật được đúng một dòng thì cả đơn rollback:

```sql
-- 1. hạn mức mỗi người
insert into flash_sale_usages ... on conflict (flash_sale_item_id, user_id) do update
  set quantity = flash_sale_usages.quantity + excluded.quantity
  where flash_sale_usages.quantity + excluded.quantity <= :per_user_limit;
-- 2. số suất
update flash_sale_items set sold = sold + :q where id = :id and sold + :q <= quota;
-- 3. tồn kho
update product_variants set stock = stock - :q where id = :id and stock >= :q;
```

- **Lưới an toàn cuối:** DB có `CHECK (sold <= quota)` và `CHECK (stock >= 0)`.
- **Không deadlock:** các khóa luôn được lấy theo cùng một thứ tự.
- **Khóa nóng ngắn nhất có thể:** các dòng bị tranh chấp (suất, tồn kho) được khóa sau cùng, ngay trước commit.
- **Hủy đơn trả lại đủ ba:** đơn bị hủy (khách hủy, hoặc đơn VNPay quá hạn) trả lại suất, hạn mức và tồn kho đúng một lần.

**Integration test** (Testcontainers, PostgreSQL thật) — [FlashSalePurchaseTest](backend/src/test/java/com/technest/flashsale/FlashSalePurchaseTest.java):
- 200 người mua song song, 10 suất: đúng 10 đơn, `sold = 10`, tồn kho giảm đúng 10.
- Một người, 20 tab cùng bấm, giới hạn 2: đúng 2 đơn.
- Số suất lớn hơn tồn kho thật: tồn kho chặn trước, không âm.

**Load test k6** ([load-test](load-test/README.md)): 500 người dùng bấm "Mua ngay" gần như cùng một lúc, giành 100 suất.

| Lượt | Đơn tạo | Bị từ chối (409) | Lỗi 5xx | `sold` | p95 đặt hàng | Thời gian chạy |
|---|---|---|---|---|---|---|
| 1 (JVM vừa khởi động) | 100 | 400 | 0 | 100/100 | 2,09 s | 2,9 s |
| 2 | 100 | 400 | 0 | 100/100 | 1,92 s | 2,7 s |

- **Cấu hình đo:** laptop Intel i5-11400H (12 luồng), RAM 16 GB, Windows 11. PostgreSQL 16 chạy trong Docker Desktop (4 CPU). Backend dùng một JVM với pool kết nối mặc định (10).
- **Vì sao p95 khoảng 2 giây:** mọi giao dịch đều phải xếp hàng trên cùng một dòng `flash_sale_items`, nên độ trễ tăng theo số người bấm cùng lúc.
- **Hướng mở rộng nếu cần chịu tải lớn hơn:** trừ suất trước trong Redis, hoặc đưa yêu cầu mua vào hàng đợi rồi ghi DB tuần tự. Ở quy mô của dự án, PostgreSQL một mình đã đủ đúng.

## Dữ liệu mẫu và nguồn ảnh

50 sản phẩm demo dùng tên hãng và model thật; giá và thông số chỉ để tham khảo, không phải bảng giá thật.
Ảnh minh họa theo loại sản phẩm (không phải ảnh đúng model) lấy từ [Unsplash](https://unsplash.com/license), danh sách ở [docs/seed-images.md](docs/seed-images.md).
