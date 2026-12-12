# Phase 11: Real-Time Flash Sale Stock (Server-Sent Events)

## Goal
Stream live flash sale stock updates (`sold`, `quota`, `remaining`) and campaign snapshots to the Next.js storefront over Server-Sent Events (`GET /api/catalog/flash-sales/stream`).

## Scope
- **Backend (`com.technest.flashsale` & `com.technest.order`):**
  - `FlashSaleDtos.FlashSaleStockEvent`: payload `{ itemId, sold, quota, remaining }`.
  - `FlashSaleSseHub`: thread-safe `SseEmitter` registry, single-thread daemon broadcaster, 25s keepalive heartbeat, `ContextClosedEvent` + `@PreDestroy` cleanup (preventing graceful shutdown stalls on open SSE streams), and Micrometer metrics (`technest.flash_sale.sse.connections`, `technest.flash_sale.sse.events`).
  - `FlashSaleController`: public SSE endpoint `GET /api/catalog/flash-sales/stream` (`text/event-stream`, `Cache-Control: no-cache`, `X-Accel-Buffering: no`) emitting an immediate `snapshot` event on connect.
  - `OrderService`: `RETURNING sold, quota` on flash sale purchase & cancellation, broadcasting `stock_update` via `afterCommit`.
  - `FlashSaleService`: broadcasting `snapshot` via `afterCommit` when a new flash sale campaign is created and subscribers exist.
  - `FlashSaleSseTest`: Testcontainers integration test verifying `snapshot` on connect, `stock_update` on purchase (`sold=1`), and `stock_update` on order cancellation (`sold=0`).
- **Frontend (`frontend/src/`):**
  - `app/api/catalog/flash-sales/stream/route.ts`: Next.js 16 unbuffered SSE proxy Route Handler forwarding `/api/catalog/flash-sales/stream` to backend.
  - `lib/flash-sale/use-flash-sales.ts`: module-level ref-counted `EventSource` client + pure `applyFlashSaleStockEvent` helper updating TanStack Query `["flash-sales"]` cache in real time while preserving 15s fallback polling and boundary timers.
  - `lib/flash-sale/use-flash-sales.test.ts`: Vitest unit tests covering `applyFlashSaleStockEvent`, `stock_update`/`snapshot` cache updates, and ref-counted shared `EventSource` lifecycle.

## Verification
- Backend: `cd backend && ./mvnw.cmd -B verify`
- Frontend: `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`
