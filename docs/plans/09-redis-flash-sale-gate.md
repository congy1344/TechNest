# Phase 9: Redis Lua Flash Sale Gate & Distributed Rate Limiting

## Goal
Offload high-contention flash sale rejections (`409`) and distributed login rate limiting from PostgreSQL / JVM memory to atomic Redis Lua scripts while preserving PostgreSQL conditional SQL + `CHECK` constraints as the final source of truth.

## Scope & Architecture
- **Infrastructure & Config:**
  - `docker-compose.yml`: added `redis:7-alpine` service with healthcheck.
  - `.env.example` & `application.yml`: added `REDIS_HOST`, `REDIS_PORT`, `app.flash-sale.redis-gate.enabled`, `app.auth.redis-rate-limit.enabled`.
  - `TestcontainersConfiguration`: added `redis:7-alpine` `@ServiceConnection(name = "redis")` container.
- **Redis Key Schema:**
  - `technest:fs:item:{itemId}:meta` (Hash): `quotaRemaining`, `stockRemaining`, `perUserLimit`, `startsAtMs`, `endsAtMs`
  - `technest:fs:item:{itemId}:users` (Hash): `{userId} -> quantity`
  - `technest:fs:variant:{variantId}:items` (Set): active `itemId`s referencing `variantId` for stock-mutation eviction
  - `technest:fs:req:{userId}:{clientRequestId}` (String, 24h TTL): idempotent replay guard
  - `technest:auth:login-fail:{email}|{ip}` (String, 15m TTL): failed login counter
- **Lua Scripts (`backend/src/main/resources/redis/`):**
  - `flash_sale_seed.lua`: lazy one-time seeding with existing `flash_sale_usages` snapshot
  - `flash_sale_reserve.lua`: atomic check of replay, window, per-user limit, quota, and stock before DB transaction
  - `flash_sale_release.lua`: restores counters on DB rollback (`deleteReqFlag=1`) or order cancellation/expiry (`deleteReqFlag=0`)
  - `rate_limit_increment.lua`: atomic `INCR` + first-hit `PEXPIRE`
- **Transaction Lifecycle (`OrderService` & `AdminCatalogService`):**
  - `OrderService.place(...)` runs `FlashSaleRedisGate.tryReserve(...)` *before* opening a `TransactionTemplate` PostgreSQL transaction so sold-out requests never acquire a HikariCP connection.
  - DB failures roll back PostgreSQL and immediately call `releaseOnRollback(..., true)`.
  - Regular orders, order cancellations, VNPay expiry cancellations, and admin stock adjustments synchronize Redis after DB commit (`afterCommit`).
  - If Redis is unreachable, `FlashSaleRedisGate` and `LoginAttemptService` fail safely to PostgreSQL / in-memory fallback.

## Verification
- Backend unit & Testcontainers integration suite (PostgreSQL + Redis):
  `cd backend && ./mvnw -B verify`
- Load test A/B comparison (`load-test/flash-sale.js`, 500 VUs vs. 100 slots):
  1. Baseline: `FLASH_SALE_REDIS_GATE_ENABLED=false`
  2. Redis Gate: `FLASH_SALE_REDIS_GATE_ENABLED=true`
