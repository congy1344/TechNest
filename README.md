# TechNest

[![CI](https://github.com/congy1344/TechNest/actions/workflows/ci.yml/badge.svg)](https://github.com/congy1344/TechNest/actions/workflows/ci.yml)
![Java 21](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)
![Spring Boot 4.1](https://img.shields.io/badge/Spring_Boot-4.1-6DB33F?logo=springboot&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis 7](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)

Full-stack e-commerce platform for tech products built with **Java / Spring Boot 4.1**, **Next.js 16**, **PostgreSQL 16**, and **Redis 7**.  
Core engineering focus: **preventing overselling under high-concurrency flash sales** using a two-layer defense—an atomic **Redis Lua gate** to offload sold-out rejections before hitting the DB pool, backed by **PostgreSQL conditional SQL updates**, lock ordering, `CHECK` constraints, and automated **k6** + **Testcontainers** verification.

[Architecture](#architecture-overview) · [Tech Stack](#tech-stack) · [UI Preview](#ui-preview) · [Oversell Prevention](#flash-sale-oversell-prevention) · [Quick Start](#quick-start) · [Deployment](#deployment)

---

## Architecture Overview

```mermaid
flowchart LR
  User["Customer / Admin Browser"] -->|"SSR & App Router"| Next["Next.js 16 + TypeScript\n(Tailwind CSS, Base UI, OpenAPI Client)"]
  Next -->|"REST JSON / httpOnly Cookies"| API["Spring Boot 4.1 REST API\n(Auth, Catalog/FTS, Cart, Orders, Flash Sale, Admin)"]
  API <-->|"Lua Gate & Rate Limit"| Redis["Redis 7\n(Atomic Lua Scripts, Graceful Fallback)"]
  API -->|"JPA + Conditional SQL\n(Flyway V1-V13)"| PG["PostgreSQL 16\n(GIN Full-Text Search, JSONB, CHECK Constraints)"]
  API <-->|"HMAC-SHA512 Payment & IPN"| VNPay["VNPay Sandbox"]
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | Java 21, Spring Boot 4.1, Spring Security, Spring Data JPA, Spring Data Redis, Flyway (13 migrations), Springdoc OpenAPI |
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Base UI / shadcn, Phosphor Icons, TanStack Query, `openapi-typescript` |
| **Database & Cache** | PostgreSQL 16 (`unaccent` + `tsvector` + GIN indexes, JSONB attribute filtering), Redis 7 (atomic Lua scripts) |
| **Observability** | Spring Boot Actuator, Micrometer + Prometheus (`/actuator/prometheus`), Grafana (pre-provisioned dashboard) |
| **Testing & CI** | JUnit 5, Testcontainers (PostgreSQL + Redis), Vitest, Playwright, k6 (`grafana/k6:1.3.0`), GitHub Actions |

---

## Key Features

- **Authentication & Security:** User registration/login, 15-minute JWT access tokens, httpOnly refresh-token rotation with reuse detection (revoking the full token family on replay), distributed Redis-backed login brute-force throttling (`rate_limit_increment.lua` with automatic in-memory fallback), and customer/admin RBAC.
- **Catalog & Accent-Insensitive Vietnamese Search:** PostgreSQL full-text search (`unaccent` + `tsvector` + GIN) with live autocomplete, brand/price/JSONB spec filters, SSR product detail pages, stock-aware variant selection, and dark mode.
- **Cart:** Guest cart stored in browser storage and automatically merged into the server cart on login (without duplicating quantities), backed by optimistic updates.
- **Orders & VNPay Sandbox Integration:** Conditional stock decrements, `clientRequestId` request idempotency, domain state machine + `@Version` concurrency control, HMAC-SHA512 signed VNPay links, row-locked idempotent IPN callbacks, and automatic 15-minute expiry cancellation with stock release.
- **Verified-Purchase Reviews:** Customers with delivered orders can submit a 1–5 star rating and review per product (shared across variants), aggregated into product rating summaries.
- **Flash Sale & Real-Time Stock:** Scheduled flash sale campaigns with per-user purchase limits, oversell-proof checkout, and live remaining-slot updates pushed to the storefront over **Server-Sent Events** (`GET /api/catalog/flash-sales/stream`).
- **Admin Console (`/admin`):** Revenue and low-stock dashboard, order status transitions, product/variant CRUD with idempotent stock adjustments, and flash sale campaign scheduling & monitoring.

---

## UI Preview

| Storefront & Live Flash Sale | Catalog Search & Filters |
|---|---|
| ![TechNest Storefront Home](docs/screenshots/storefront-home.png) | ![TechNest Catalog Filters](docs/screenshots/products-catalog.png) |
| **Product Detail & Flash Sale Box** | **Admin Revenue & Inventory Dashboard** |
| ![TechNest Product Detail](docs/screenshots/product-detail.png) | ![TechNest Admin Dashboard](docs/screenshots/admin-dashboard.png) |

---

## Database Schema (ERD)

Managed with **13 Flyway migrations** (`V1–V13`), enforcing integrity directly in PostgreSQL (`CHECK (stock >= 0)`, `CHECK (sold <= quota)`, unique `(product_id, user_id)` reviews, `tsvector` GIN search, and `JSONB` attributes):

```mermaid
erDiagram
  users ||--o{ refresh_tokens : "rotates"
  users ||--o{ cart_items : "owns"
  users ||--o{ orders : "places"
  users ||--o{ flash_sale_usages : "tracks"
  users ||--o{ product_reviews : "writes"

  categories ||--o{ products : "classifies"
  brands ||--o{ products : "manufactures"
  products ||--o{ product_images : "displays"
  products ||--o{ product_variants : "offers"
  products ||--o{ product_reviews : "receives"

  product_variants ||--o{ stock_adjustments : "audits"
  product_variants ||--o{ cart_items : "in_cart"
  product_variants ||--o{ order_items : "purchased_in"
  product_variants ||--o{ flash_sale_items : "discounted_in"

  orders ||--|{ order_items : "contains"
  flash_sales ||--|{ flash_sale_items : "includes"
  flash_sale_items ||--o{ flash_sale_usages : "caps"
  flash_sale_items ||--o{ order_items : "applied_to"
```

---

## Flash Sale Oversell Prevention

TechNest uses a **two-layer flash-sale defense** to handle burst contention without overselling or exhausting PostgreSQL connections:

1. **Pre-Transaction Redis Lua Gate (`FlashSaleRedisGate`):** Before opening a PostgreSQL transaction or acquiring a HikariCP connection, `OrderService.place(...)` executes an atomic Lua script (`flash_sale_reserve.lua`, lazily seeded via `flash_sale_seed.lua`) to validate idempotent replay keys, campaign window, per-user limit, remaining quota, and remaining stock. Sold-out or over-limit requests immediately return `409 Conflict`, and any subsequent DB rollback or order cancellation/expiry atomically restores counters (`flash_sale_release.lua`). If Redis is unreachable, the gate fails safely to PostgreSQL.
2. **Authoritative PostgreSQL Guard:** Winning requests proceed into a single PostgreSQL transaction containing three conditional statements. If any statement affects `0` rows, the entire transaction rolls back:

```sql
-- 1. Enforce per-user purchase limit
INSERT INTO flash_sale_usages ...
ON CONFLICT (flash_sale_item_id, user_id) DO UPDATE
  SET quantity = flash_sale_usages.quantity + EXCLUDED.quantity
  WHERE flash_sale_usages.quantity + EXCLUDED.quantity <= :per_user_limit;

-- 2. Claim flash sale quota
UPDATE flash_sale_items
SET sold = sold + :q
WHERE id = :id AND sold + :q <= quota;

-- 3. Decrement real variant stock
UPDATE product_variants
SET stock = stock - :q
WHERE id = :id AND stock >= :q;
```

- **Hard DB Guarantees:** `CHECK (sold <= quota)` and `CHECK (stock >= 0)` prevent negative inventory or overselling even under unexpected code paths.
- **Deadlock Prevention & Hot-Row Optimization:** Locks are acquired in a deterministic order, keeping high-contention quota and stock row locks until the end of the transaction right before commit.
- **Consistent Rollback & Restock:** Order cancellations (customer-initiated or expired unpaid VNPay orders) and admin stock edits synchronize Redis after DB commit and atomically restore quota, per-user usage, and variant stock once.

### Concurrency Integration Tests (`FlashSalePurchaseTest` & `FlashSaleRedisGateTest` — Testcontainers PostgreSQL + Redis)

- **200 concurrent buyers / 10 flash-sale slots:** Exactly **10** orders created, `sold = 10`, variant stock reduced by **10**.
- **1 buyer / 20 concurrent requests / per-user limit 2:** Exactly **2** orders created.
- **Quota higher than physical stock:** Variant stock check blocks before overselling; stock never drops below `0`.
- **Redis gate lifecycle & fallback:** Verifies atomic Lua quota/per-user enforcement, rollback release, order cancellation restock, and graceful fallback to PostgreSQL when Redis is unavailable.

### k6 Load Test Benchmark (500 Concurrent VUs vs. 100 Slots)

Executed with [load-test/flash-sale.js](load-test/flash-sale.js) ([runbook](load-test/README.md)) simulating **500 distinct users** sending simultaneous *"Buy Now"* requests for **100 flash-sale slots** (limit 1 per user).

#### A/B Benchmark: PostgreSQL-Only Baseline vs. Redis Lua Gate (`2026-12-12`)

Measured back-to-back on the same packaged JAR (`FLASH_SALE_REDIS_GATE_ENABLED=false` vs. `true`), cleaning dev DB and flushing Redis between runs:

| Configuration (Warm JVM) | Created (201) | Rejected (409) | 5xx / Failed | `sold` | `place_order` avg | `place_order` med | `place_order` p95 | Rush Phase |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Baseline** (`redis-gate=false`) | 100 | 400 | 0 | 100 / 100 | 684.19 ms | 730.45 ms | 785.50 ms | 1.3 s |
| **Redis Lua Gate** (`redis-gate=true`) | **100** | **400** | **0** | **100 / 100** | **243.43 ms** (`-64.4%`) | **132.64 ms** (`-81.8%`) | **783.50 ms** | **1.1 s** (`-15.4%`) |

*(Cold JVM Run 1 — Baseline: `avg 986.29 ms`, `med 1.04 s`, `p95 1.15 s`, `1.7 s`; Redis Lua Gate with cold lazy-seed: `avg 872.35 ms`, `med 782.69 ms`, `p95 1.37 s`, `1.7 s`.)*

- **Why `avg` & `med` drop sharply while `p95` stays ~784 ms:** 80% of requests (400 `409` rejections) short-circuit in Redis Lua (~133 ms median) without acquiring a HikariCP connection, while the top 20% (100 winning `201` orders) still execute full PostgreSQL order persistence.
- **Acceptance & historical baseline:** Passed all k6 thresholds (`p95 < 2s`, `1,008 / 1,008` checks passed, `0 / 1,006` failed requests). Post-run PostgreSQL verification confirmed `100` created orders and inventory decremented cleanly from `120` to `20`. *(Earlier single-run PostgreSQL baseline on `2026-11-23`: `p95 1.09 s`, `1.4 s` phase).*
- **Hardware / environment:** Intel i5-11400H (12 threads), 16 GB RAM, Windows 11, Docker Desktop, single backend JVM (default HikariCP pool of 10), `grafana/k6:1.3.0`, PostgreSQL 16 + Redis 7.

---

## Automated Verification Summary

| Suite | Result |
|---|---|
| Backend (`./mvnw -B verify` with Testcontainers PostgreSQL + Redis) | **146 / 146** tests passing |
| Frontend (`eslint`, `tsc --noEmit`, `vitest run`) | **133 / 133** tests passing across 22 files |
| Browser E2E (`npm run test:e2e` with Playwright Chromium) | **3 / 3** E2E specs passing (guest cart merge + COD checkout, flash sale + live SSE, admin dashboard/order lifecycle) |
| OpenAPI Contract Sync | Generated TypeScript schema matches all endpoints cleanly (including 13 admin routes) |
| Production Build | `npm run build` (Next.js 16.4.6 Turbopack) completes cleanly across all 24 routes |

---

## Quick Start

### Option A — Full-Stack Docker Compose (1 Command)

**Prerequisites:** Docker Desktop / Docker Engine

```bash
cp .env.example .env
docker compose up --build
```

Starts PostgreSQL 16, Redis 7, Spring Boot 4 API (`:8081`), and Next.js 16 standalone storefront (`:3000`) with healthcheck ordering.

### Option B — Local Development

**Prerequisites:** Docker, JDK 21+, Node.js 22+

```bash
cp .env.example .env
docker compose up -d --wait db redis
cd backend && ./mvnw spring-boot:run
cd frontend && npm install && npm run dev
```

- Storefront: `http://localhost:3000`
- Swagger / OpenAPI UI: `http://localhost:8081/swagger-ui.html`
- **Admin Demo:** Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before starting the backend, then sign in and navigate to `/admin` (supports creating products/variants, scheduling flash sales, managing orders, and viewing revenue analytics).
- **Observability Stack (Optional):** Run `docker compose --profile observability up -d` to launch Prometheus (`http://localhost:9090`) and Grafana (`http://localhost:3001`, default `admin` / `admin`) with the pre-provisioned **TechNest — Flash Sale & API Observability** dashboard (`POST /api/orders` `201` vs. `409` rate, `p50`/`p95`/`p99` latency, Redis gate decisions, HikariCP pool saturation, JVM/CPU).

*(50 seeded tech products use real brand/model names with illustrative pricing and model-specific product packshots applied via `V13__accurate_product_images.sql`.)*

---

## Repository Structure

```text
TechNest/
├── backend/          # Spring Boot 4.1 API, Flyway V1–V13 migrations, Redis Lua scripts, JUnit/Testcontainers tests
├── frontend/         # Next.js 16 App Router storefront & /admin console, OpenAPI types, Vitest + Playwright E2E
├── load-test/        # k6 500-VU flash-sale concurrency script and benchmark runbook
├── observability/    # Prometheus scrape config and provisioned Grafana dashboard
├── docs/             # Architecture spec, phase implementation plans, deployment guide, UI screenshots
├── .github/          # GitHub Actions CI workflow (backend, frontend, Playwright E2E)
├── docker-compose.yml
└── .env.example
```

---

## Deployment

TechNest supports cloud deployment split across managed free tiers:

- **Database:** Neon PostgreSQL 16 (`DB_SSLMODE=require`)
- **Backend:** Render Web Service using `backend/Dockerfile` (`Root Directory: backend`, health check `/actuator/health`), with optional Upstash Redis (`REDIS_SSL_ENABLED=true`)
- **Frontend:** Vercel Next.js deployment (`Root Directory: frontend`) with `BACKEND_URL` pointing to the Render service URL for SSR and same-origin `/api/*` + SSE rewrites
- **VNPay Return URL:** Set `VNPAY_RETURN_URL=https://<your-vercel-domain>/payment/vnpay-return` on the backend service

Full step-by-step instructions and environment variable tables are in [docs/deploy-render-vercel.md](docs/deploy-render-vercel.md).

---

## Documentation

- [Design Specification](docs/superpowers/specs/2026-11-10-technest-design.md)
- [Phase Implementation Plans](docs/plans)
- [Cloud Deployment Guide (Neon + Render + Vercel)](docs/deploy-render-vercel.md)
- [k6 Flash Sale Load-Test Runbook](load-test/README.md)
