# Deploy TechNest (Neon + Koyeb Free + Vercel Hobby)

Architecture for keeping JobRadar's Render Free quota untouched:
- **Database:** Neon PostgreSQL 16 (`aws-ap-southeast-1`, Singapore)
- **Backend:** Koyeb Free Web Service (Docker `backend/Dockerfile`, 512 MB RAM, Singapore)
- **Frontend:** Vercel Hobby (Next.js 16, Root Directory `frontend`, same-origin `/api/*` rewrite to Koyeb)

---

## 1. Neon PostgreSQL 16
Create project `technest` with database `technest` in `aws-ap-southeast-1`, then copy:
- `DB_HOST` (direct endpoint without `-pooler`, e.g. `ep-xxxx.ap-southeast-1.aws.neon.tech`)
- `DB_PORT` (`5432`)
- `DB_NAME` (`technest`)
- `DB_USER`
- `DB_PASSWORD`

---

## 2. Koyeb Backend Web Service
- **Repository:** `congy1344/TechNest` (branch `main`)
- **Builder:** `Dockerfile`
- **Dockerfile path:** `backend/Dockerfile`
- **Docker build context:** `backend`
- **Region:** Singapore (`sin`)
- **Instance:** Free (512 MB RAM / 0.1 vCPU)
- **Exposed Port:** `8081` (Koyeb also injects `PORT`, handled by `server.port: ${PORT:${SERVER_PORT:8081}}`)
- **Health check:** HTTP `GET /actuator/health` on port `8081`

### Environment Variables (Koyeb)

| Variable | Value |
|---|---|
| `DB_HOST` | `<neon-host>` |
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
If you attach Upstash Redis for distributed Lua flash-sale gating and login rate limiting:

| Variable | Value |
|---|---|
| `FLASH_SALE_REDIS_GATE_ENABLED` | `true` |
| `AUTH_REDIS_RATE_LIMIT_ENABLED` | `true` |
| `REDIS_HOST` | `<upstash-endpoint>` |
| `REDIS_PORT` | `6379` |
| `REDIS_PASSWORD` | `<upstash-password>` |
| `REDIS_SSL_ENABLED` | `true` |

---

## 3. Vercel Frontend
- **Import GitHub Repo:** `congy1344/TechNest`
- **Root Directory:** `frontend`
- **Framework Preset:** `Next.js`
- **Environment Variable (set BEFORE first build):**
  - `BACKEND_URL` = `https://<your-koyeb-app>.koyeb.app` (no trailing slash)

> Note: Next.js `rewrites()` in `next.config.ts` captures `BACKEND_URL` at build time. If you change `BACKEND_URL` later, trigger a Redeploy in Vercel.
