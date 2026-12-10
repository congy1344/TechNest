# TechNest

[![CI](https://github.com/congy1344/TechNest/actions/workflows/ci.yml/badge.svg)](https://github.com/congy1344/TechNest/actions/workflows/ci.yml)

Full-stack e-commerce platform for tech products built with **Java / Spring Boot 4**, **Next.js 16**, and **PostgreSQL 16**.  
Core engineering focus: **preventing overselling under high-concurrency flash sales** using atomic conditional SQL updates, lock ordering, database constraints, and automated **k6** + **Testcontainers** verification.

> Design & plans: [Design Specification](docs/superpowers/specs/2026-11-10-technest-design.md) | [Phase Plans](docs/plans)

---

## Architecture Overview

```mermaid
flowchart LR
  User["Customer / Admin Browser"] -->|"SSR & App Router"| Next["Next.js 16 + TypeScript\n(Tailwind CSS, shadcn/ui, OpenAPI Client)"]
  Next -->|"REST JSON / httpOnly Cookies"| API["Spring Boot 4 REST API\n(Auth, Catalog/FTS, Cart, Orders, Flash Sale, Admin)"]
  API -->|"JPA + Conditional SQL\n(Flyway V1-V12)"| PG["PostgreSQL 16\n(GIN Full-Text Search, JSONB, CHECK Constraints)"]
  API <-->|"HMAC-SHA512 Payment & IPN"| VNPay["VNPay Sandbox"]
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | Java, Spring Boot 4, Spring Security, Spring Data JPA, Flyway (12 migrations), Springdoc OpenAPI |
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, `openapi-typescript` |
| **Database** | PostgreSQL 16 (`unaccent` + `tsvector` + GIN indexes, JSONB attribute filtering) |
| **Testing & CI** | JUnit 5, Testcontainers (PostgreSQL), Vitest, k6 (`grafana/k6:1.3.0`), GitHub Actions |

---

## Key Features

- **Authentication & Security:** User registration/login, 15-minute JWT access tokens, httpOnly refresh-token rotation with reuse detection (revoking the full token family on replay), brute-force throttling, and customer/admin RBAC.
- **Catalog & Accent-Insensitive Vietnamese Search:** PostgreSQL full-text search (`unaccent` + `tsvector` + GIN) with live autocomplete, brand/price/JSONB spec filters, SSR product detail pages, stock-aware variant selection, and dark mode.
- **Cart:** Guest cart stored in browser storage and automatically merged into the server cart on login (without duplicating quantities), backed by optimistic updates.
- **Orders & VNPay Sandbox Integration:** Conditional stock decrements, `clientRequestId` request idempotency, domain state machine + `@Version` concurrency control, HMAC-SHA512 signed VNPay links, row-locked idempotent IPN callbacks, and automatic 15-minute expiry cancellation with stock release.
- **Verified-Purchase Reviews:** Customers with delivered orders can submit a 1–5 star rating and review per product (shared across variants), aggregated into product rating summaries.
- **Admin Console (`/admin`):** Revenue and low-stock dashboard, order status transitions, product/variant CRUD with idempotent stock adjustments, and flash sale campaign scheduling & monitoring.

---

## Flash Sale Oversell Prevention

Each flash-sale *"Buy Now"* request executes inside a single database transaction containing three conditional statements. If any statement affects `0` rows, the entire transaction rolls back:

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
- **Consistent Rollback & Restock:** Order cancellations (customer-initiated or expired unpaid VNPay orders) atomically restore quota, per-user usage, and variant stock once.

### Concurrency Integration Tests (`FlashSalePurchaseTest` — Testcontainers PostgreSQL)

- **200 concurrent buyers / 10 flash-sale slots:** Exactly **10** orders created, `sold = 10`, variant stock reduced by **10**.
- **1 buyer / 20 concurrent requests / per-user limit 2:** Exactly **2** orders created.
- **Quota higher than physical stock:** Variant stock check blocks before overselling; stock never drops below `0`.

### k6 Load Test Benchmark (500 Concurrent VUs vs. 100 Slots)

Executed with [load-test/flash-sale.js](load-test/flash-sale.js) ([runbook](load-test/README.md)) simulating **500 distinct users** sending simultaneous *"Buy Now"* requests for **100 flash-sale slots** (limit 1 per user):

| Run | Orders Created (201) | Rejected (409) | 5xx Errors | `sold` | `place_order` p95 | Phase Duration |
|---|---:|---:|---:|---:|---:|---:|
| Baseline Run 1 (cold JVM) | 100 | 400 | 0 | 100 / 100 | 2.09 s | 2.9 s |
| Baseline Run 2 | 100 | 400 | 0 | 100 / 100 | 1.92 s | 2.7 s |
| Acceptance Run (2026-11-23) | **100** | **400** | **0** | **100 / 100** | **1.09 s** | **1.4 s** |

- **Acceptance details:** Passed all k6 thresholds (`p95 < 2s`, `1,008 / 1,008` checks passed, `0` failed requests). Post-run PostgreSQL verification confirmed `100` created orders and inventory decremented cleanly from `120` to `20`. *(Setup + teardown included took 9.7s total).*
- **Hardware / environment:** Intel i5-11400H (12 threads), 16 GB RAM, Windows 11, Docker Desktop (4 CPUs), single backend JVM (default HikariCP pool of 10), `grafana/k6:1.3.0`, PostgreSQL 16.15 via Testcontainers.

---

## Automated Verification Summary

| Suite | Result |
|---|---|
| Backend (`./mvnw -B verify` with Testcontainers) | **135 / 135** tests passing |
| Frontend (`eslint`, `tsc --noEmit`, `vitest run`) | **131 / 131** tests passing across 22 files |
| OpenAPI Contract Sync | Generated TypeScript schema matches all endpoints cleanly (including 13 admin routes) |
| Production Build | `npm run build` (Turbopack) passes on Linux (`Node 22`); on Windows, `npm run build -- --webpack` completes cleanly |

---

## Quick Start (Local)

**Prerequisites:** Docker, JDK 21+, Node.js 22+

```bash
cp .env.example .env
docker compose up -d --wait db
cd backend && ./mvnw spring-boot:run
cd frontend && npm install && npm run dev
```

- Storefront: `http://localhost:3000`
- Swagger / OpenAPI UI: `http://localhost:8081/swagger-ui.html`
- **Admin Demo:** Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before starting the backend, then sign in and navigate to `/admin` (supports creating products/variants, scheduling flash sales, managing orders, and viewing revenue analytics).

*(50 demo tech products use real brand/model names with illustrative pricing and placeholder photography documented in [docs/seed-images.md](docs/seed-images.md).)*

---

## Planned Roadmap

- [ ] **Redis Lua Flash-Sale Gate + Rate Limiting:** Offload sold-out `409` rejections to an atomic Redis Lua script and publish a Before/After k6 benchmark.
- [ ] **Observability Stack:** Export Micrometer metrics to Prometheus & Grafana (`p95`/`p99` latency, HikariCP pool saturation, `201` vs. `409` rate).
- [ ] **Real-Time Flash Sale Stock:** Stream live remaining slots to the Next.js storefront via Server-Sent Events (SSE).
- [ ] **CI Browser E2E:** Add Playwright end-to-end checks for core checkout, flash sale, and admin workflows in GitHub Actions.
