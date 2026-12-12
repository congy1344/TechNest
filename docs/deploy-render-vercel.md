# Deploy TechNest (Neon + Render Free + Vercel Hobby)

Architecture for sharing one Render Free account safely alongside JobRadar (750 free instance hours/month total):
- **Database:** Neon PostgreSQL 16 (`aws-ap-southeast-1`, Singapore)
- **Backend:** Render Free Web Service (Docker `backend/Dockerfile`, 512 MB RAM, Singapore)
- **Frontend:** Vercel Hobby (Next.js 16, Root Directory `frontend`, same-origin `/api/*` rewrite to Render)

---

## 1. Keep Render Free Quota Safe (Cron-Job Schedule)
Render Free counts **750 active hours/month across all services combined**:
- Keeping JobRadar awake 24/7 consumes ~744h/month, leaving no room for a second service.
- Adjust JobRadar's keep-alive cron-job to **Vietnam business hours (08:00–18:50 GMT+7, Mon–Fri)**:
  - UTC cron expression: `*/10 1-11 * * 1-5` (~240h/month)
  - Optional: ping TechNest on the same schedule (or let TechNest wake on demand in ~30–60s; total stays well under 750h/month).

---

## 2. Neon PostgreSQL 16
Project `technest` (`aws-ap-southeast-1`, PostgreSQL 16):
- `DB_HOST` (direct endpoint without `-pooler`, e.g. `ep-xxxx.ap-southeast-1.aws.neon.tech`)
- `DB_PORT` (`5432`)
- `DB_NAME` (`technest`)
- `DB_USER`
- `DB_PASSWORD`

---

## 3. Render Backend Web Service
1. **New → Web Service → GitHub `congy1344/TechNest`** (branch `main`).
2. Settings:
   - **Root Directory:** `backend`
   - **Language / Runtime:** `Docker` *(automatically uses `backend/Dockerfile`)*
   - **Region:** `Singapore`
   - **Instance Type:** `Free` (512 MB RAM)
   - **Health Check Path:** `/actuator/health`
3. **Environment Variables:**

| Key | Value |
|---|---|
| `DB_HOST` | `<neon-direct-host>` |
| `DB_PORT` | `5432` |
| `DB_NAME` | `technest` |
| `DB_USER` | `<neon-user>` |
| `DB_PASSWORD` | `<neon-password>` |
| `DB_SSLMODE` | `require` |
| `DB_POOL_SIZE` | `5` |
| `JWT_SECRET` | `<random-32+-char-secret>` |
| `ADMIN_EMAIL` | `admin@technest.local` |
| `ADMIN_PASSWORD` | `<strong-admin-password>` |
| `FLASH_SALE_REDIS_GATE_ENABLED` | `false` *(or `true` with Upstash Redis below)* |
| `AUTH_REDIS_RATE_LIMIT_ENABLED` | `false` *(or `true` with Upstash Redis below)* |
| `REDIS_HEALTH_ENABLED` | `false` |
| `MANAGEMENT_ENDPOINTS_INCLUDE` | `health` |
| `VNPAY_TMN_CODE` | `<optional-vnpay-tmn-code>` |
| `VNPAY_HASH_SECRET` | `<optional-vnpay-hash-secret>` |
| `VNPAY_RETURN_URL` | `https://<your-vercel-app>.vercel.app/payment/vnpay-return` |

#### Optional: Upstash Redis (Free Tier)
To enable distributed Redis Lua flash-sale gating and login rate limiting on Render:
- `FLASH_SALE_REDIS_GATE_ENABLED=true`, `AUTH_REDIS_RATE_LIMIT_ENABLED=true`
- `REDIS_HOST=<upstash-endpoint>`, `REDIS_PORT=6379`, `REDIS_PASSWORD=<upstash-password>`, `REDIS_SSL_ENABLED=true`

---

## 4. Vercel Hobby Frontend
1. Import **`congy1344/TechNest`** on Vercel with **Root Directory** = `frontend` (`Next.js`).
2. Add Environment Variable **before** the first build:
   - `BACKEND_URL` = `https://<your-render-service>.onrender.com` *(no trailing slash)*
3. If `BACKEND_URL` changes later, trigger a **Redeploy** in Vercel so `next.config.ts` rewrites pick up the new backend URL.
