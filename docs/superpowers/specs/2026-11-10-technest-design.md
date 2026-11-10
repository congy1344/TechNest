# TechNest: thiết kế dự án e-commerce đồ công nghệ (project CV)

> Ngày: 2026-11-10 · Trạng thái: chờ duyệt
> Tên "TechNest" là đề xuất của Claude, đổi được.

## 1. Mục đích

Project cá nhân để đưa vào CV, ứng tuyển vị trí **Fullstack (Java + TypeScript + PostgreSQL)**.
Nhà tuyển dụng mở link và trong vài phút phải thấy được hai điều:

1. **Kỹ thuật tốt:** đủ kiến thức trọng tâm, và có ít nhất một bài toán khó được giải hẳn hoi để kể khi phỏng vấn.
2. **Giao diện mượt, đẹp:** thể hiện kỹ năng UX/UI, không giống template admin có sẵn.

Chủ đề e-commerce rất phổ biến, nên điểm khác biệt nằm ở **độ sâu và độ chỉn chu**, không nằm ở ý tưởng.

**Vấn đề cụ thể được giải quyết:** cửa hàng đồ công nghệ chạy flash sale. Hàng nghìn người cùng mua vài chục sản phẩm giảm giá, và hệ thống
**không được bán quá số hàng tồn kho** (overselling), không treo, không trừ tiền rồi hết hàng.

## 2. Quyết định đã chốt (của người dùng)

| Mục | Lựa chọn |
|---|---|
| Loại project | E-commerce, làm sâu |
| Mặt hàng | Đồ công nghệ (laptop, điện thoại, tai nghe, phụ kiện) |
| Thanh toán | VNPay sandbox + COD |
| Ngôn ngữ giao diện | Tiếng Việt, giá VND |
| Cách làm | Claude lên plan từng chức năng → gọi Codex code → Claude review, test → commit chuẩn |

## 3. Mục tiêu / Không làm / Thất bại

**Mục tiêu**
- Có link demo chạy thật, cùng tài khoản demo cho khách và admin.
- Chứng minh được việc không oversell bằng test đồng thời và số liệu load test ghi trong README.
- Toàn bộ chạy được bằng một lệnh `docker compose up`.
- Repo sạch: README có sơ đồ kiến trúc, ERD, ảnh chụp màn hình; CI xanh; commit history dễ đọc.

**Không làm** (cố ý, có thể nói khi phỏng vấn là "tôi đã cân nhắc và chọn không làm")
- Microservices, Kafka, Redis: PostgreSQL đủ sức xử lý ở quy mô này. Giải thích lý do trong README.
- App mobile, marketplace nhiều người bán, tích hợp vận chuyển thật, đa ngôn ngữ.
- Wishlist, mã giảm giá, gửi email thật. Có thể thêm sau nếu còn thời gian.

**Thất bại dù vẫn chạy được**
- Giao diện trông như template hoặc admin theme mua sẵn.
- Toàn CRUD nông, không có bài toán nào đáng kể.
- Link demo chết, hoặc phải đọc 2 trang README mới chạy được.
- Commit lộ secret (key VNPay, mật khẩu DB).

## 4. Chức năng

### Khách hàng
- **Trang chủ:** banner flash sale có đồng hồ đếm ngược, danh mục, sản phẩm nổi bật (bento grid).
- **Danh sách sản phẩm:** lọc theo hãng, khoảng giá, thông số (RAM, dung lượng, …), sắp xếp, phân trang, giữ trạng thái lọc trên URL.
- **Tìm kiếm:** gõ không dấu vẫn ra kết quả ("dien thoai" tìm ra "điện thoại"), gợi ý khi đang gõ.
- **Chi tiết sản phẩm:** chọn biến thể (màu, dung lượng) đổi giá và tồn kho tương ứng, gallery ảnh, bảng thông số, đánh giá.
- **Giỏ hàng:** khách chưa đăng nhập lưu ở trình duyệt, tự gộp vào giỏ trên server khi đăng nhập; cập nhật lạc quan (optimistic).
- **Thanh toán:** địa chỉ giao hàng, chọn COD hoặc VNPay. Phải đăng nhập mới đặt hàng được (Claude chọn; khách vãng lai vẫn xem hàng và thêm vào giỏ). Phí ship cố định.
- **Tài khoản:** đăng ký, đăng nhập, sổ địa chỉ, lịch sử và trạng thái đơn hàng.
- **Đánh giá:** chỉ người đã mua và nhận hàng mới được đánh giá sao và viết nhận xét.

### Admin
- **Dashboard:** doanh thu theo ngày/tháng (biểu đồ), số đơn, sản phẩm bán chạy, sản phẩm sắp hết hàng.
- **Sản phẩm:** thêm/sửa/xóa, quản lý biến thể, tồn kho, upload ảnh.
- **Đơn hàng:** xem, lọc, chuyển trạng thái theo đúng luồng cho phép.
- **Flash sale:** tạo chiến dịch (khung giờ, sản phẩm, giá sale, số lượng, giới hạn mỗi người).

### Bài toán kỹ thuật trọng tâm
1. **Flash sale không oversell:** trừ kho bằng một câu lệnh có điều kiện (`UPDATE … SET stock = stock - :qty WHERE id = :id AND stock >= :qty`) trong transaction.
   Kiểm chứng bằng integration test chạy hàng trăm request song song (Testcontainers) và script load test k6, kết quả đưa vào README.
2. **Giữ hàng chờ thanh toán:** đơn VNPay chưa thanh toán sau 15 phút thì tự hủy và trả lại kho (scheduled job).
3. **Thanh toán an toàn:** xác thực chữ ký HMAC-SHA512 của VNPay; endpoint IPN idempotent (VNPay gọi lại nhiều lần cũng chỉ xử lý một lần).
4. **Luồng trạng thái đơn hàng:** `PENDING_PAYMENT → PAID → SHIPPING → DELIVERED`, COD: `CONFIRMED → SHIPPING → DELIVERED`, có `CANCELLED`.
   Chặn chuyển trạng thái sai ở tầng domain, chống ghi đè đồng thời bằng optimistic locking (`@Version`).
5. **Tìm kiếm tiếng Việt:** PostgreSQL full-text search (`unaccent` + `tsvector` + GIN index), không cần Elasticsearch.
6. **Thông số linh hoạt theo danh mục:** laptop và tai nghe có bộ thông số khác nhau, lưu bằng `JSONB` có GIN index để lọc.

## 5. Kiến trúc và công nghệ (Claude chọn, người dùng có thể đổi)

```
technest/
├── backend/        Spring Boot (Maven)
├── frontend/       Next.js (TypeScript)
├── docs/           spec, plan từng chức năng, ảnh README
├── load-test/      script k6
├── docker-compose.yml
├── .github/workflows/ci.yml
└── CLAUDE.md       quy trình làm việc Claude + Codex
```

**Backend:** Java 21 (LTS; máy đang có JDK 23 vẫn build được), Spring Boot bản ổn định mới nhất, Spring Web, Spring Security,
Spring Data JPA, Bean Validation, Flyway, springdoc-openapi, JUnit 5 + Testcontainers.
- Chia package theo chức năng (`auth`, `catalog`, `cart`, `order`, `payment`, `flashsale`, `admin`), không chia theo tầng.
- Lỗi trả về theo chuẩn `ProblemDetail` (RFC 9457), có một handler chung.
- Xác thực: access token JWT ngắn hạn, refresh token trong cookie httpOnly, xoay vòng mỗi lần dùng và lưu hash trong DB. Mật khẩu băm BCrypt. Hai vai trò `CUSTOMER` và `ADMIN`.

**Database:** PostgreSQL 16. Thay đổi schema chỉ qua migration Flyway. Tiền lưu bằng số nguyên VND (`bigint`), không dùng số thực. Dùng ràng buộc ở DB (`CHECK stock >= 0`, unique, foreign key) để chặn dữ liệu sai, không chỉ dựa vào code.

**Frontend:** Next.js (App Router; trang sản phẩm render phía server để tốt cho SEO), TypeScript strict, Tailwind CSS, shadcn/ui
(dựng trên Radix, đảm bảo accessibility), TanStack Query, React Hook Form + Zod, Motion cho hiệu ứng.
- **Type-safe end-to-end:** sinh type TypeScript từ OpenAPI của backend (`openapi-typescript`), backend đổi API thì frontend báo lỗi khi build.
- UX: skeleton khi tải, optimistic update, trạng thái rỗng và lỗi được thiết kế riêng, dark mode, mobile-first, điều hướng được bằng bàn phím, độ tương phản đạt chuẩn WCAG AA.

**Phong cách giao diện:** hướng "premium tech": nền trung tính, một màu nhấn, ảnh sản phẩm lớn, bento grid, chuyển động tinh tế.
Ở bước setup sẽ cài skill thiết kế UI và đưa ra 2–3 hướng mockup để người dùng chọn, rồi chốt thành design system (màu, font, khoảng cách, component).

**Chất lượng**
- Backend: unit test cho domain (luồng trạng thái, tính tiền), integration test với PostgreSQL thật qua Testcontainers.
- Frontend: Vitest cho logic, một bài Playwright e2e cho luồng mua hàng chính.
- CI (GitHub Actions): build, test, lint, typecheck cho cả hai phía.
- Seed khoảng 50 sản phẩm công nghệ có ảnh và thông số thật để demo.
- Secret chỉ để trong `.env` (đã gitignore), commit sẵn `.env.example`.

## 6. Quy trình làm việc Claude + Codex

Ghi vào `CLAUDE.md` của repo để mọi phiên Claude sau đều tự làm theo:

1. **Plan:** Claude viết `docs/plans/NN-<chức-năng>.md`, gồm phạm vi, file cần tạo/sửa, migration, API contract, tiêu chí hoàn thành, test cần có.
2. **Code:** Claude gọi Codex (`codex exec -s workspace-write`) với yêu cầu tự đủ ý, trỏ vào file plan đó.
3. **Review:** Claude đọc `git diff`, chạy test, lint, build. Sai thì tự sửa hoặc gửi lại Codex kèm lỗi cụ thể.
4. **Commit:** mỗi chức năng một nhánh `feat/<tên>`, commit nhỏ theo Conventional Commits (`feat(cart): …`, `test(order): …`, `fix(payment): …`),
   kèm trailer `Co-Authored-By`. Test xanh mới merge vào `main`. Chỉ push khi người dùng bảo.

Người dùng đã cho phép Claude tự commit trong repo này. Điều này ghi đè quy tắc "không tự commit" trong skill codex toàn cục.

## 7. Thứ tự làm (mỗi phần sẽ có plan riêng)

| # | Phần | Kết quả |
|---|---|---|
| 0 | Setup | git, khung monorepo, Docker Postgres, skeleton Spring Boot + Next.js, CI, CLAUDE.md, skill UI, chốt design system |
| 1 | Auth | đăng ký, đăng nhập, JWT + refresh, phân quyền |
| 2 | Catalog | danh mục, sản phẩm, biến thể, JSONB thông số, tìm kiếm, lọc, seed data |
| 3 | Giỏ hàng | giỏ guest + server, gộp khi đăng nhập |
| 4 | Đặt hàng (COD) | checkout, trừ kho có điều kiện, luồng trạng thái |
| 5 | VNPay | tạo link thanh toán, return URL, IPN idempotent, tự hủy đơn quá hạn |
| 6 | Flash sale | chiến dịch, giới hạn mỗi người, test đồng thời, load test k6 |
| 7 | Admin | dashboard biểu đồ, quản lý sản phẩm, đơn hàng, flash sale |
| 8 | Đánh giá | đánh giá sao, chỉ người đã mua |
| 9 | Hoàn thiện | Playwright e2e, README, ảnh chụp, deploy |

## 8. Để lại cho lúc làm

- **Nơi deploy** (ví dụ Vercel + Render/Railway + Neon): chọn ở phần 9.
- **Lưu ảnh:** volume local trước, chuyển Cloudinary/S3 khi deploy nếu cần.
- **Tài khoản VNPay sandbox:** người dùng tự đăng ký trước phần 5 rồi điền key vào `.env`.
- **GitHub remote:** người dùng tạo repo khi muốn push.
- Chi tiết schema, API và component nằm trong plan của từng phần.
