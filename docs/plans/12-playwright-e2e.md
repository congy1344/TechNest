# Phase 12: CI Browser E2E (Playwright + GitHub Actions)

## Goal
Add automated Playwright browser E2E tests covering TechNest's core end-to-end workflows (guest cart merge & COD checkout, flash sale buy-now with live SSE stock updates, and admin RBAC/dashboard/order lifecycle) and run them in GitHub Actions CI.

## Scope
- **Tooling & Config (`frontend/`):**
  - `package.json`: add `@playwright/test` devDependency and `"test:e2e": "playwright test"` script.
  - `playwright.config.ts`: single-worker Chromium E2E runner targeting `http://localhost:3000` (`e2e/`).
  - `vitest.config.mts`, `eslint.config.mjs`, `.gitignore`: exclude `e2e/` from Vitest and ignore `playwright-report/` + `test-results/`.
- **E2E Specs (`frontend/e2e/`):**
  - `helpers.ts`: shared API discovery (`findInStockProduct`, `loginAdminApi`), unique email generator, and checkout address form helper.
  - `checkout.spec.ts`: guest add-to-cart on product detail page → `/cart` → login redirect → register account → guest cart auto-merge → COD checkout → order confirmation.
  - `flash-sale.spec.ts`: admin creates active flash sale via API → Watcher browser context opens `/` (`Đã bán 0/2`, connected to `/api/catalog/flash-sales/stream`) → Buyer browser context registers & places flash-sale order → Watcher context automatically updates to `Đã bán 1/2` over SSE without reloading.
  - `admin.spec.ts`: guest accesses `/admin` → login redirect → admin signs in → dashboard loads → transitions customer COD order `CONFIRMED` → `SHIPPING` → `DELIVERED`.
- **CI (`.github/workflows/ci.yml`):**
  - Add `e2e` job with `postgres:16-alpine` and `redis:7-alpine` service containers, building backend + frontend, launching both servers, running `npm run test:e2e`, and uploading Playwright report artifacts on failure.

## Verification
- `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`
- Live local run against PostgreSQL + Redis + Spring Boot + Next.js: `cd frontend && npm run test:e2e` (`3 / 3` specs passing).
