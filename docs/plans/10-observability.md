# Phase 10: Observability Stack (Micrometer + Prometheus + Grafana)

## Goal
Export Micrometer metrics (HTTP request latency histograms, HikariCP connection pool saturation, JVM/CPU metrics, and custom flash-sale gate & order placement counters) to Prometheus and visualize them in a pre-provisioned Grafana dashboard.

## Scope
- **Backend Metrics & Security:**
  - `backend/pom.xml`: add `org.springframework.boot:spring-boot-starter-micrometer-metrics`, `io.micrometer:micrometer-registry-prometheus`, and `org.springframework.boot:spring-boot-starter-micrometer-metrics-test` (test scope; versions managed by Spring Boot parent BOM).
  - `backend/src/main/resources/application.yml`: expose `health,prometheus` endpoints, attach `application=backend` common tag, and enable `http.server.requests` percentile histograms + SLO buckets (`50ms, 100ms, 250ms, 500ms, 1s, 2s`).
  - `backend/src/main/java/com/technest/config/SecurityConfig.java`: permit `/actuator/prometheus` alongside `/actuator/health` for local/Docker scraping *(in production, restrict via internal management port or reverse proxy)*.
  - `backend/src/main/java/com/technest/flashsale/FlashSaleRedisGate.java`: record `technest.flash_sale.gate.decisions` counter tagged by `outcome` (`reserved`, `replay`, `rejected_limit`, `rejected_quota`, `rejected_window`, `rejected_stock`, `bypassed`, `fallback_error`).
  - `backend/src/main/java/com/technest/order/OrderService.java`: record `technest.orders.place` counter tagged by `channel` (`flash_sale`, `regular`), `payment_method`, and `outcome` (`created`, `replay`, `conflict`, `error`).
  - `backend/src/test/java/com/technest/observability/ObservabilityTest.java`: verify `/actuator/prometheus` exports HTTP histograms, HikariCP, JVM, and custom flash-sale / order counters.
- **Prometheus & Grafana Provisioning:**
  - `observability/prometheus/prometheus.yml`: scrape `host.docker.internal:8081/actuator/prometheus` every 5s.
  - `observability/grafana/provisioning/datasources/prometheus.yml`: auto-provision Prometheus datasource (`uid: prometheus`).
  - `observability/grafana/provisioning/dashboards/dashboards.yml` & `observability/grafana/dashboards/technest-flash-sale.json`: auto-provision the `TechNest — Flash Sale & API Observability` dashboard (6 panels: `POST /api/orders` 201 vs 409 vs 5xx rate, `p50`/`p95`/`p99` latency, Redis gate decisions, order placement by channel/outcome, HikariCP pool, JVM heap & process CPU).
  - `docker-compose.yml` & `.env.example`: add `prometheus` and `grafana` under `profiles: ["observability"]` so `docker compose up -d --wait db redis` stays lightweight by default.

## Verification
1. Backend suite: `cd backend && ./mvnw -B verify` (all tests green including `ObservabilityTest`).
2. Live observability smoke test:
   - `docker compose --profile observability up -d db redis prometheus grafana`
   - Run backend JAR and trigger a k6 burst (`USERS=50`, `QUOTA=10`).
   - Confirm Prometheus target `technest-backend` is `up`, query `technest_flash_sale_gate_decisions_total`, `technest_orders_place_total`, and `hikaricp_connections_max`, and verify Grafana API returns the provisioned `technest-flash-sale` dashboard.
