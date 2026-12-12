# Deploy TechNest (Neon + Hugging Face Docker Space + Vercel)

Free-tier architecture keeping JobRadar's Render quota untouched:
- **Database:** Neon PostgreSQL 16 (`aws-ap-southeast-1`, Singapore)
- **Backend:** Hugging Face Docker Space (`CPU basic`, free 2 vCPU / 16 GB RAM)
- **Frontend:** Vercel Hobby (Next.js 16, Root Directory `frontend`, same-origin `/api/*` rewrite to Hugging Face Space)

---

## 1. Neon PostgreSQL 16
Create project `technest` with database `technest` in `aws-ap-southeast-1` and copy:
- `DB_HOST` (direct endpoint without `-pooler`, e.g. `ep-xxxx.ap-southeast-1.aws.neon.tech`)
- `DB_PORT` (`5432`)
- `DB_NAME` (`technest`)
- `DB_USER`
- `DB_PASSWORD`

---

## 2. Hugging Face Docker Space (Backend)
1. Create a new Space on Hugging Face:
   - **SDK:** `Docker` → **Blank**
   - **Hardware:** `CPU basic · 2 vCPU · 16 GB` (Free)
2. Ensure the Space `README.md` YAML frontmatter has:
   ```yaml
   ---
   title: TechNest API
   sdk: docker
   app_port: 7860
   ---
   ```
3. Add `Dockerfile` in the Space root:
   ```dockerfile
   FROM maven:3.9-eclipse-temurin-21-alpine AS builder
   WORKDIR /build
   RUN apk add --no-cache git \
       && git clone --depth 1 --branch main https://github.com/congy1344/TechNest.git repo
   WORKDIR /build/repo/backend
   RUN mvn -B -DskipTests package

   FROM eclipse-temurin:21-jre-alpine
   RUN adduser -D -u 1000 appuser
   WORKDIR /app
   COPY --from=builder /build/repo/backend/target/backend-*.jar /app/app.jar
   RUN chown appuser:appuser /app/app.jar
   USER 1000
   ENV PORT=7860
   EXPOSE 7860
   ENTRYPOINT ["java", "-XX:MaxRAMPercentage=65.0", "-jar", "/app/app.jar"]
   ```
4. In Space **Settings → Variables and secrets**:
   - **Variables:**
     - `DB_HOST` = `<neon-direct-host>`
     - `DB_PORT` = `5432`
     - `DB_NAME` = `technest`
     - `DB_USER` = `<neon-user>`
     - `DB_SSLMODE` = `require`
     - `DB_POOL_SIZE` = `5`
     - `ADMIN_EMAIL` = `admin@technest.local`
     - `FLASH_SALE_REDIS_GATE_ENABLED` = `false` *(or `true` with Upstash Redis below)*
     - `AUTH_REDIS_RATE_LIMIT_ENABLED` = `false`
     - `REDIS_HEALTH_ENABLED` = `false`
     - `MANAGEMENT_ENDPOINTS_INCLUDE` = `health`
   - **Secrets:**
     - `DB_PASSWORD` = `<neon-password>`
     - `JWT_SECRET` = `<random-32+-char-secret>`
     - `ADMIN_PASSWORD` = `<strong-admin-password>`
5. Once the Space shows **Running**, test `https://<your-hf-user>-<space-name>.hf.space/` and `/actuator/health`.

#### Optional: Upstash Redis (Free Tier)
To enable distributed Redis Lua flash-sale gating and login rate limiting on Hugging Face:
- **Variables:** `FLASH_SALE_REDIS_GATE_ENABLED=true`, `AUTH_REDIS_RATE_LIMIT_ENABLED=true`, `REDIS_HOST=<upstash-endpoint>`, `REDIS_PORT=6379`, `REDIS_SSL_ENABLED=true`
- **Secret:** `REDIS_PASSWORD=<upstash-password>`

---

## 3. Vercel Hobby (Frontend)
1. Import **`congy1344/TechNest`** on Vercel with **Root Directory** = `frontend` (`Next.js`).
2. Add Environment Variable **before** the first build:
   - `BACKEND_URL` = `https://<your-hf-user>-<space-name>.hf.space` *(no trailing slash)*
3. If configuring VNPay sandbox later, set `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, and `VNPAY_RETURN_URL=https://<your-vercel-app>.vercel.app/payment/vnpay-return` in the Hugging Face Space secrets/variables.
