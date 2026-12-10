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
- **Đánh giá sản phẩm:** khách có đơn đã giao có thể chấm 1–5 sao và thêm nhận xét từ chi tiết đơn hoặc trang sản phẩm. Mỗi khách có một lượt đánh giá cho mỗi sản phẩm, dùng chung cho các biến thể. Trang sản phẩm hiển thị điểm trung bình và nhận xét công khai.
- **Quản trị:** tổng quan doanh thu và tồn thấp, xử lý đơn hàng, quản lý danh mục và biến thể, điều chỉnh tồn có chống gửi trùng, lên lịch và theo dõi flash sale.

## Demo quản trị

Đặt `ADMIN_EMAIL` và `ADMIN_PASSWORD` trong `.env` trước khi khởi động backend. Sau khi đăng nhập, mở **Tài khoản → Quản trị cửa hàng** hoặc truy cập `/admin`.

1. Trong **Sản phẩm**, tạo sản phẩm và một biến thể, đặt giá gốc 1.000.000 ₫ rồi nhập 8 đơn vị tồn.
2. Trong **Flash sale**, tìm SKU vừa tạo, đặt giá 800.000 ₫, 4 suất, giới hạn 3 suất mỗi khách và chọn khung giờ đang diễn ra theo giờ Việt Nam.
3. Mở phiên trình duyệt khác với tài khoản khách, vào sản phẩm từ trang chủ và chọn **Mua ngay giá sốc**. Đặt một đơn COD, một đơn VNPay và một đơn COD để thử hủy. Luồng VNPay cần cấu hình môi trường thử nghiệm.
4. Trong **Đơn hàng**, giao đơn COD và đơn VNPay đã thanh toán, rồi hủy đơn COD còn lại. Mở lại lịch sử phía khách, chi tiết flash sale và **Tổng quan** để đối chiếu.

Lượt nghiệm thu ngày 23/11/2026 dùng PostgreSQL Testcontainers và cổng VNPay giả lập local có kiểm tra chữ ký, gửi IPN và quay lại trang kết quả. Sau hai đơn đã giao và một đơn đã hủy, flash sale ghi nhận **2/4 suất**, tồn kho còn **6/8**, khách còn **1 suất** trong hạn mức. Dashboard ghi nhận **3 đơn phát sinh** và **1.660.000 ₫** doanh thu gồm phí giao hàng. Đã kiểm tra phân quyền, lịch sử phía khách, bố cục 390 px, chế độ sáng/tối và điều hướng biểu đồ bằng bàn phím.

### Kết quả kiểm tra

| Hạng mục | Kết quả |
|---|---|
| Backend `mvn verify` với Docker | 135/135 test đạt |
| Frontend lint, kiểm tra TypeScript, Vitest | Đạt, 131/131 test |
| OpenAPI | Sinh lại kiểu TypeScript không phát sinh thay đổi, đối chiếu 13 đường dẫn API quản trị |
| Production build | `npm run build` với Turbopack đạt trên Linux (Node.js 22), gồm tất cả trang admin. Trên Windows, worker Turbopack thoát khi build trang chủ, còn `npm run build -- --webpack` hoàn tất |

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

**Load test k6** theo [runbook](load-test/README.md) mô phỏng 500 người dùng bấm "Mua ngay" gần như cùng một lúc, giành 100 suất.

| Lượt | Đơn tạo | Bị từ chối (409) | Lỗi 5xx | `sold` | p95 đặt hàng | Thời gian chạy |
|---|---|---|---|---|---|---|
| Mốc trước · 1 (JVM vừa khởi động) | 100 | 400 | 0 | 100/100 | 2,09 s | 2,9 s |
| Mốc trước · 2 | 100 | 400 | 0 | 100/100 | 1,92 s | 2,7 s |
| Nghiệm thu admin · 23/11/2026 | 100 | 400 | 0 | 100/100 | **1,09 s** | 1,4 s |

- Lượt nghiệm thu đạt mọi ngưỡng k6, gồm p95 dưới 2 giây và 1.008/1.008 kiểm tra thành công. Đối chiếu PostgreSQL cho thấy đúng 100 đơn và tồn kho giảm từ 120 xuống 20. Cột thời gian của lượt nghiệm thu ghi riêng pha đặt hàng, mất 9,7 giây khi tính cả chuẩn bị và đối chiếu của k6.
- **Cấu hình đo** gồm laptop Intel i5-11400H (12 luồng), RAM 16 GB, Windows 11, Docker Desktop (4 CPU) và một JVM backend với pool kết nối mặc định (10). Lượt nghiệm thu dùng k6 1.3.0 và PostgreSQL 16.15 qua Testcontainers.
- Các giao dịch cạnh tranh trên cùng một dòng `flash_sale_items`, nên độ trễ có thể tăng theo số người bấm cùng lúc.
- **Hướng mở rộng nếu cần chịu tải lớn hơn:** trừ suất trước trong Redis, hoặc đưa yêu cầu mua vào hàng đợi rồi ghi DB tuần tự. Ở quy mô của dự án, PostgreSQL một mình đã đủ đúng.

## Dữ liệu mẫu và nguồn ảnh

50 sản phẩm demo dùng tên hãng và model thật; giá và thông số chỉ để tham khảo, không phải bảng giá thật.
Ảnh minh họa theo loại sản phẩm (không phải ảnh đúng model) lấy từ [Unsplash](https://unsplash.com/license), danh sách ở [docs/seed-images.md](docs/seed-images.md).
