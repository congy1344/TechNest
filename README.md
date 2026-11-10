# TechNest

Cửa hàng đồ công nghệ trực tuyến: Spring Boot, Next.js, PostgreSQL.
Bài toán trọng tâm: flash sale với hàng nghìn người mua cùng lúc mà không bán quá số hàng tồn kho.

> Đang xây dựng. Thiết kế: [docs/superpowers/specs](docs/superpowers/specs/2026-11-10-technest-design.md) · Plan: [docs/plans](docs/plans)

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Backend | Java 21, Spring Boot 4, Spring Security, Spring Data JPA, Flyway |
| Frontend | Next.js 16, TypeScript, Tailwind CSS, shadcn/ui |
| Database | PostgreSQL 16 |
| Test & CI | JUnit 5, Testcontainers, Vitest, GitHub Actions |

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

## Dữ liệu mẫu và nguồn ảnh

50 sản phẩm demo dùng tên hãng và model thật; giá và thông số chỉ để tham khảo, không phải bảng giá thật.
Ảnh minh họa theo loại sản phẩm (không phải ảnh đúng model) lấy từ [Unsplash](https://unsplash.com/license), danh sách ở [docs/seed-images.md](docs/seed-images.md).
