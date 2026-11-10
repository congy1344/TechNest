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
