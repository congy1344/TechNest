# Phần 0: Setup Implementation Plan

> **For agentic workers:** quy trình thực thi nằm trong `CLAUDE.md`: Claude chạy generator và lệnh cài đặt (cần mạng), Codex viết code, Claude review rồi commit. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dựng khung monorepo TechNest: chạy được Postgres bằng Docker, backend Spring Boot và frontend Next.js đều build và test xanh, có CI.

**Architecture:** Monorepo gồm `backend/` (Spring Boot 4.1.2, Maven, Java 21) và `frontend/` (Next.js App Router, TypeScript). Frontend gọi backend qua rewrite `/api/*` để cookie refresh token cùng origin. Postgres 16 chạy trong Docker cho dev; test backend dùng Testcontainers.

**Tech Stack:** Java 21, Spring Boot 4.1.2, Flyway, PostgreSQL 16, Testcontainers, Next.js, Tailwind, shadcn/ui, Vitest, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-11-10-technest-design.md`

## Global Constraints

- Java target 21 (máy dev có JDK 23, CI dùng Temurin 21). Spring Boot 4.1.2.
- groupId `com.technest`, package gốc `com.technest`, artifactId `backend`.
- PostgreSQL 16 (`postgres:16-alpine`) cho cả docker compose và Testcontainers.
- Schema chỉ thay đổi qua Flyway; `spring.jpa.hibernate.ddl-auto=validate`.
- Secret chỉ ở `.env` (gitignore); commit `.env.example`.
- Giao diện `lang="vi"`, tiền tệ VND.
- Commit theo Conventional Commits, kèm trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Làm trên nhánh `chore/setup`, merge `--no-ff` vào `main` khi mọi kiểm tra xanh.

## Review Focus

1. Clone trên Linux/CI: `mvnw` bị đổi sang CRLF khi checkout từ Windows thì CI fail. `.gitattributes` ép `eol=lf` cho `mvnw` và `*.sh`.
2. Máy đã có Postgres chiếm cổng 5432: compose phải đọc `DB_PORT` từ `.env`, mặc định 5434 (máy dev đã dùng 5432 và 5433).
3. Docker chưa bật mà chạy test backend: Testcontainers báo lỗi rõ ràng, README ghi "cần Docker".
4. `.env` thật bị commit: `.gitignore` phải chặn `.env` nhưng cho phép `.env.example`. Kiểm bằng `git check-ignore`.
5. Tìm kiếm tiếng Việt: extension `unaccent` phải có sẵn từ migration đầu tiên. Task 2 có test `unaccent('Điện thoại') = 'Dien thoai'`.

---

### Task 1: Nền repo (Claude)

**Files:**
- Create: `.gitignore`, `.gitattributes`, `.env.example`, `docker-compose.yml`

- [ ] `git init -b main`, tạo nhánh `chore/setup`.
- [ ] `.gitignore`: `.env`, `node_modules/`, `target/`, `.next/`, `*.log`, `.idea/`, `.vscode/`, `.claude/settings.local.json`; giữ `!.env.example`.
- [ ] `.gitattributes`: `* text=auto`, `mvnw text eol=lf`, `*.sh text eol=lf`, `*.cmd text eol=crlf`.
- [ ] `.env.example`: `DB_PORT=5434`, `DB_NAME=technest`, `DB_USER=technest`, `DB_PASSWORD=technest`.
- [ ] `docker-compose.yml`: service `db` image `postgres:16-alpine`, env từ `.env`, port `${DB_PORT:-5432}:5432`, volume `pgdata`, healthcheck `pg_isready`.
- [ ] Kiểm: `cp .env.example .env && docker compose up -d db`, chờ healthy; `git check-ignore .env` in ra `.env`.
- [ ] Commit `chore: init monorepo with postgres compose` (gồm cả spec và plan trong `docs/`).

### Task 2: Backend skeleton

**Files:**
- Generate (Claude): `backend/` từ start.spring.io với deps `web,security,data-jpa,validation,flyway,postgresql,actuator,testcontainers`
- Modify (Codex): `backend/pom.xml` (thêm springdoc-openapi bản tương thích Boot 4)
- Create (Codex): `backend/src/main/resources/application.yml` (thay `application.properties`)
- Create (Codex): `backend/src/main/resources/db/migration/V1__extensions.sql`
- Create (Codex): `backend/src/main/java/com/technest/config/SecurityConfig.java`
- Test (Codex): `backend/src/test/java/com/technest/SmokeTest.java`

**Interfaces:**
- Produces: bean `SecurityFilterChain` trong `SecurityConfig` (phần 1 sẽ sửa); test base dùng `@Testcontainers` + `@ServiceConnection PostgreSQLContainer("postgres:16-alpine")`, phần sau tái dùng mẫu này.

- [ ] **Step 1 (Claude): generate và build thử** `./mvnw -q -DskipTests package` để tải dependency về cache local.
- [ ] **Step 2 (Codex): viết test `SmokeTest`** (`@SpringBootTest(webEnvironment = RANDOM_PORT)`):
  - `healthIsUp`: `GET /actuator/health` → 200, JSON `status` = `"UP"`.
  - `unaccentExtensionInstalled`: `jdbcTemplate.queryForObject("select unaccent('Điện thoại')", String.class)` = `"Dien thoai"`.
  - `apiDocsArePublic`: `GET /v3/api-docs` → 200.
  - `otherEndpointsRequireAuth`: `GET /api/anything` → 401.
- [ ] **Step 3: chạy** `./mvnw -q verify`, kỳ vọng FAIL (chưa có cấu hình).
- [ ] **Step 4 (Codex): cấu hình**
  - `application.yml`: datasource `jdbc:postgresql://localhost:${DB_PORT:5434}/${DB_NAME:technest}`, user/password từ `DB_USER`/`DB_PASSWORD` mặc định `technest`; `jpa.hibernate.ddl-auto: validate`; `jpa.open-in-view: false`; `spring.mvc.problemdetails.enabled: true`; actuator chỉ expose `health`; `spring.config.import: optional:file:../.env[.properties]` để đọc `.env` ở gốc repo.
  - `V1__extensions.sql`: `CREATE EXTENSION IF NOT EXISTS unaccent;`
  - `SecurityConfig`: stateless, tắt CSRF (API dùng bearer token), `permitAll` cho `/actuator/health`, `/v3/api-docs/**`, `/swagger-ui/**`, `/swagger-ui.html`; còn lại `authenticated()`; trả 401 (không redirect login) khi chưa xác thực.
- [ ] **Step 5: chạy** `./mvnw -q verify` → PASS (cần Docker đang chạy).
- [ ] **Step 6: commit** `feat(backend): spring boot skeleton with flyway, security and smoke tests`

### Task 3: Frontend skeleton

**Files:**
- Generate (Claude): `frontend/` bằng `create-next-app@latest` (`--ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`), `shadcn init`, cài `vitest`
- Create (Codex): `frontend/src/lib/format.ts`, `frontend/src/lib/format.test.ts`
- Modify (Codex): `frontend/package.json` (scripts), `frontend/next.config.ts`, `frontend/src/app/layout.tsx`, `frontend/src/app/page.tsx`

**Interfaces:**
- Produces: `formatVnd(amount: number): string` trong `@/lib/format`, dùng cho mọi chỗ hiển thị giá.

- [ ] **Step 1 (Codex): test** `format.test.ts`: `formatVnd(1990000)` = `"1.990.000 ₫"`; `formatVnd(0)` = `"0 ₫"`.
- [ ] **Step 2: chạy** `npm test` → FAIL.
- [ ] **Step 3 (Codex): code**
  - `formatVnd` dùng `Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })`, tạo một lần ở module scope.
  - scripts: `"test": "vitest run"`, `"typecheck": "tsc --noEmit"`.
  - `next.config.ts`: rewrite `/api/:path*` → `${process.env.BACKEND_URL ?? 'http://localhost:8080'}/api/:path*`.
  - `layout.tsx`: `<html lang="vi">`, metadata title `TechNest`. `page.tsx`: trang chờ đơn giản (giao diện thật làm ở Task 6).
- [ ] **Step 4: chạy** `npm run lint && npm run typecheck && npm test && npm run build` → tất cả PASS.
- [ ] **Step 5: commit** `feat(frontend): next.js skeleton with tailwind, shadcn and vitest`

### Task 4: CI (Codex)

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] Trigger `push` và `pull_request`. Job `backend` (`working-directory: backend`): `actions/setup-java` Temurin 21 có cache maven, `./mvnw -B verify`. Job `frontend` (`working-directory: frontend`): `actions/setup-node` 22 có cache npm, `npm ci`, `lint`, `typecheck`, `test`, `build`.
- [ ] Kiểm: Claude đọc lại YAML; CI thật chạy khi người dùng push lên GitHub.
- [ ] Commit `ci: build and test backend and frontend`

### Task 5: Quy trình làm việc (Claude)

**Files:**
- Create: `CLAUDE.md`, `README.md` (bản tối thiểu: giới thiệu, yêu cầu Docker/JDK/Node, lệnh chạy)

- [ ] `CLAUDE.md` ghi quy trình Plan → Codex → Review → Commit (mục 6 của spec), lệnh gọi Codex chuẩn, lệnh kiểm tra của từng phía.
- [ ] Commit `docs: add workflow rules and readme`

### Task 6: Design system (Claude + người dùng)

**Files:**
- Modify: `frontend/src/app/globals.css` (design tokens), `frontend/src/app/layout.tsx` (font)
- Create: `docs/design-system.md`

- [ ] Tìm và cài skill UI/UX phù hợp (bên cạnh `frontend-design` đã có).
- [ ] Dựng 2–3 hướng mockup trang chủ "premium tech" trong browser để người dùng chọn.
- [ ] Chốt tokens (màu light/dark, font hỗ trợ tiếng Việt, radius, spacing, shadow) vào `globals.css` và ghi lại trong `docs/design-system.md`.
- [ ] Kiểm: `npm run build` xanh; xem trang chờ ở cả light và dark.
- [ ] Commit `feat(frontend): design system tokens`, sau đó merge `chore/setup` vào `main` bằng `--no-ff`.
