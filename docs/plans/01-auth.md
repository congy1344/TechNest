# Phần 1: Auth Implementation Plan

> **For agentic workers:** quy trình thực thi nằm trong `CLAUDE.md` (Claude cài dependency, Codex code, Claude review và commit). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Khách đăng ký, đăng nhập, giữ phiên đăng nhập an toàn qua refresh token xoay vòng; hệ thống phân quyền `CUSTOMER` / `ADMIN`.

**Architecture:** Backend phát access token JWT (HS256, 15 phút) bằng Spring Security OAuth2 Resource Server có sẵn (`NimbusJwtEncoder`/`Decoder`), không dùng thư viện JWT ngoài.
Refresh token là chuỗi ngẫu nhiên trong cookie httpOnly; DB chỉ lưu hash SHA-256, mỗi lần dùng thì xoay vòng. Token đã thu hồi mà bị dùng lại thì thu hồi cả "family" (dấu hiệu bị đánh cắp).
Frontend giữ access token trong bộ nhớ (không dùng localStorage). Khi tải trang thì gọi refresh, và tự refresh một lần khi gặp 401. Type của API sinh từ OpenAPI.

**Tech Stack:** Spring Security + `spring-boot-starter-security-oauth2-resource-server`, Flyway, Testcontainers; Next.js 16, `openapi-typescript` + `openapi-fetch`, React Hook Form + Zod, shadcn/ui.

**Spec:** `docs/superpowers/specs/2026-11-10-technest-design.md` (mục 4 và 5), `docs/design-system.md`

## Global Constraints

- Nhánh `feat/auth` từ `main`; commit theo từng task, Conventional Commits + trailer `Co-Authored-By`.
- Mọi lỗi API trả `ProblemDetail`; thông báo hiển thị cho người dùng bằng tiếng Việt.
- Mật khẩu: BCrypt, 8 đến 72 **byte** UTF-8 (giới hạn của BCrypt); email lưu dạng `trim().toLowerCase()`.
- Access token 15 phút; refresh token 7 ngày, cookie `refresh_token`: `HttpOnly; Secure; SameSite=Lax; Path=/api/auth`.
- Secret qua biến môi trường: `JWT_SECRET` (≥ 32 byte), `ADMIN_EMAIL`, `ADMIN_PASSWORD`; thêm giá trị dev vào `.env.example`.
- Frontend: không hard-code màu, theo `docs/design-system.md`; chữ trên giao diện bằng tiếng Việt; route `/login`, `/register`, `/account`.

## API contract

| Method | Path | Body | Thành công | Lỗi |
|---|---|---|---|---|
| POST | `/api/auth/register` | `{email, password, fullName}` | 201 `AuthResponse` + set cookie | 400 validation, 409 email đã dùng |
| POST | `/api/auth/login` | `{email, password}` | 200 `AuthResponse` + set cookie | 401 sai thông tin, 429 quá số lần |
| POST | `/api/auth/refresh` | (cookie) | 200 `AuthResponse` + cookie mới | 401 + xóa cookie |
| POST | `/api/auth/logout` | (cookie) | 204 + xóa cookie | luôn 204 |
| GET | `/api/me` | (bearer) | 200 `UserResponse` | 401 |

`AuthResponse = { accessToken: string, expiresIn: number /*giây*/, user: UserResponse }`
`UserResponse = { id: number, email: string, fullName: string, role: "CUSTOMER" | "ADMIN" }`
Lỗi validation: `ProblemDetail` có thêm `errors: { [field]: message }`.

## Review Focus

1. **Email khác hoa thường hoặc có khoảng trắng:** đăng ký `" An@Mail.com "` thì đăng nhập `an@mail.com` phải được; đăng ký lại `AN@mail.com` phải ra 409. Test ở Task 1.
2. **Mật khẩu tiếng Việt dài:** 30 ký tự "ệ" (90 byte) phải bị từ chối 400, không để BCrypt cắt ngầm. Test ở Task 1.
3. **Hai request refresh cùng lúc trong một tab** (vài query cùng gặp 401): nếu không gộp thì request thứ hai dùng token vừa bị xoay, kích hoạt thu hồi cả family và đá người dùng ra. Frontend phải gộp thành một refresh duy nhất. Test ở Task 4.
4. **Open redirect qua `?next=`:** `//evil.com`, `https://evil.com`, `/\evil.com` đều phải quay về `/`. Test ở Task 4.
5. **Dò mật khẩu:** lần sai thứ 6 trong 15 phút cho cùng email + IP trả 429, đăng nhập đúng thì reset bộ đếm. Test ở Task 3.

---

### Task 1: Người dùng, đăng ký, đăng nhập, JWT (backend)

**Files:**
- Modify: `backend/pom.xml` (Claude thêm `spring-boot-starter-security-oauth2-resource-server` và bản `-test`)
- Create: `backend/src/main/resources/db/migration/V2__users.sql`
- Create: `backend/src/main/java/com/technest/user/{User.java, Role.java, UserRepository.java, UserResponse.java, MeController.java}`
- Create: `backend/src/main/java/com/technest/auth/{AuthController.java, AuthService.java, TokenService.java, AuthDtos.java}`
- Create: `backend/src/main/java/com/technest/common/{ApiException.java, GlobalExceptionHandler.java}`
- Modify: `backend/src/main/java/com/technest/config/SecurityConfig.java`, `backend/src/main/resources/application.yml`, `.env.example`
- Test: `backend/src/test/java/com/technest/auth/AuthFlowTest.java`

**Interfaces:**
- Produces: `User` (id `Long`, email, fullName, passwordHash, role `Role`, createdAt `Instant`); `enum Role { CUSTOMER, ADMIN }`;
  `TokenService.issueAccessToken(User): String` (claims `sub` = id, `email`, `role`); `ApiException(HttpStatus status, String detail)`;
  `AuthService.register(RegisterRequest): User`, `AuthService.authenticate(LoginRequest): User`.
- Records trong `AuthDtos`: `RegisterRequest(email, password, fullName)`, `LoginRequest(email, password)`, `AuthResponse(accessToken, expiresIn, user)`.

- [ ] **Step 1 (Claude):** tạo nhánh `feat/auth`, thêm dependency, `./mvnw -q -DskipTests package` để tải về cache.
- [ ] **Step 2 (Codex): test `AuthFlowTest`** (`@SpringBootTest(RANDOM_PORT)` + `TestcontainersConfiguration` + `RestTestClient`, mỗi test dùng email ngẫu nhiên):
  - `registerReturnsTokenAndUser`: 201, `user.role` = `CUSTOMER`, `accessToken` không rỗng, header `Set-Cookie` chứa `refresh_token=`, `HttpOnly`, `Path=/api/auth`.
  - `emailIsNormalized`: đăng ký `" An@Mail.com "`, đăng nhập `"an@mail.com"` → 200; đăng ký lại `"AN@mail.com"` → 409.
  - `validationErrorsAreReported`: password `"short"` → 400 và `errors.password` có giá trị; email `"abc"` → 400 và `errors.email` có giá trị.
  - `passwordOver72BytesRejected`: password = `"ệ".repeat(30)` → 400 và `errors.password` có giá trị.
  - `wrongPasswordIs401`: 401, `detail` = `"Email hoặc mật khẩu không đúng"`; email không tồn tại cũng trả đúng chuỗi đó.
  - `meRequiresToken`: `GET /api/me` không token → 401; có `Authorization: Bearer <accessToken>` → 200 với đúng email.
- [ ] **Step 3:** `./mvnw -q verify` → FAIL.
- [ ] **Step 4 (Codex): code**
  - `V2__users.sql`: bảng `users` (`id bigint generated always as identity primary key`, `email varchar(254) not null`, `full_name varchar(100) not null`, `password_hash varchar(100) not null`, `role varchar(20) not null check (role in ('CUSTOMER','ADMIN'))`, `created_at timestamptz not null default now()`), unique index trên `email` (đã chuẩn hóa ở app).
  - Validation request: email `@Email @NotBlank @Size(max=254)`, fullName `@NotBlank @Size(max=100)`, password `@NotBlank @Size(min=8)` và kiểm tra ≤ 72 byte UTF-8 trong `AuthService` (ném lỗi validation cho field `password`).
  - `TokenService`: `NimbusJwtEncoder` với `ImmutableSecret` từ `app.auth.jwt-secret` (HS256), TTL `app.auth.access-ttl` = `PT15M`. Bean `JwtDecoder` dùng cùng secret.
  - `SecurityConfig`: `oauth2ResourceServer(jwt)`, converter map claim `role` → authority `ROLE_<role>`; `permitAll` thêm `/api/auth/**`; `/api/admin/**` `hasRole("ADMIN")`; vẫn trả 401 khi thiếu hoặc sai token.
  - `GlobalExceptionHandler` (`@RestControllerAdvice`): `MethodArgumentNotValidException` → 400 kèm `errors`; `ApiException` → status + detail; trùng email → 409 `"Email đã được sử dụng"`.
  - `application.yml`: `app.auth.jwt-secret: ${JWT_SECRET}`, `app.auth.access-ttl: PT15M`, `app.auth.refresh-ttl: P7D`. `.env.example` thêm `JWT_SECRET` (chuỗi dev 48 ký tự), `ADMIN_EMAIL=admin@technest.local`, `ADMIN_PASSWORD=Admin@12345`.
    Test đặt `JWT_SECRET` qua `@SpringBootTest(properties = …)` hoặc `src/test/resources/application.yml`.
- [ ] **Step 5:** `./mvnw -q verify` → PASS. Commit `feat(auth): register, login and jwt access tokens`.

### Task 2: Refresh token xoay vòng và đăng xuất (backend)

**Files:**
- Create: `backend/src/main/resources/db/migration/V3__refresh_tokens.sql`
- Create: `backend/src/main/java/com/technest/auth/{RefreshToken.java, RefreshTokenRepository.java, RefreshTokenService.java}`
- Modify: `AuthController.java`, `AuthService.java`
- Test: `backend/src/test/java/com/technest/auth/RefreshFlowTest.java`

**Interfaces:**
- Consumes: `User`, `TokenService.issueAccessToken`.
- Produces: `RefreshTokenService.issue(User): String` (trả token thô), `RefreshTokenService.rotate(String raw): Rotation(User user, String newRaw)`, `RefreshTokenService.revoke(String raw): void`.

- [ ] **Step 1 (Codex): test `RefreshFlowTest`**
  - `refreshRotatesCookie`: login, gọi refresh với cookie → 200, cookie mới khác cookie cũ, `accessToken` mới dùng được cho `/api/me`.
  - `reusedTokenRevokesFamily`: login (cookie A) → refresh (nhận B) → refresh lại bằng A → 401; sau đó refresh bằng B → 401.
  - `logoutRevokes`: login → logout → 204, `Set-Cookie` có `Max-Age=0`; refresh bằng cookie cũ → 401.
  - `missingOrGarbageCookieIs401`: không cookie → 401; cookie `"abc"` → 401.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3 (Codex): code**
  - `V3__refresh_tokens.sql`: `refresh_tokens` (`id bigint identity pk`, `user_id bigint not null references users on delete cascade`, `token_hash char(64) not null unique`, `family_id uuid not null`, `expires_at timestamptz not null`, `revoked_at timestamptz`, `created_at timestamptz not null default now()`), index trên `family_id`.
  - Token thô: 32 byte `SecureRandom`, Base64 URL không padding. Hash: SHA-256 hex.
  - `rotate`: tìm theo hash; không thấy hoặc hết hạn → 401. Đã `revoked_at` → thu hồi mọi token cùng `family_id` → 401. Hợp lệ → đánh dấu revoked, tạo token mới cùng family, trong một transaction.
  - Cookie dựng bằng `ResponseCookie` theo Global Constraints; khi xóa thì `maxAge(0)`. Refresh lỗi 401 cũng xóa cookie.
- [ ] **Step 4:** `./mvnw -q verify` → PASS. Commit `feat(auth): rotating refresh tokens with reuse detection`.

### Task 3: Chống dò mật khẩu, tài khoản admin, phân quyền (backend)

**Files:**
- Create: `backend/src/main/java/com/technest/auth/LoginAttemptService.java`
- Create: `backend/src/main/java/com/technest/user/AdminBootstrap.java`
- Modify: `AuthService.java`
- Test: `backend/src/test/java/com/technest/auth/SecurityRulesTest.java`

**Interfaces:**
- Produces: `LoginAttemptService.check(String key)` (ném `ApiException` 429), `onFailure(String key)`, `onSuccess(String key)`; key = `email + "|" + clientIp`.

- [ ] **Step 1 (Codex): test `SecurityRulesTest`**
  - `sixthFailedLoginIs429`: 5 lần sai → đều 401; lần 6 (kể cả đúng mật khẩu) → 429, `detail` = `"Bạn đã nhập sai quá nhiều lần. Thử lại sau 15 phút."`.
  - `successResetsCounter`: 4 lần sai, 1 lần đúng, 4 lần sai nữa → vẫn 401 (không 429).
  - `adminBootstrapped`: đăng nhập bằng `ADMIN_EMAIL`/`ADMIN_PASSWORD` của test → `user.role` = `ADMIN`.
  - `customerForbiddenOnAdmin`: token customer gọi `GET /api/admin/ping` → 403; token admin → không phải 401/403 (404 là đúng vì chưa có endpoint).
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3 (Codex): code**
  - `LoginAttemptService`: `ConcurrentHashMap<String, Attempts>`, tối đa 5 lần sai trong cửa sổ 15 phút, dùng `Clock` inject để test được.
    Ghi chú `// ponytail: in-memory, per instance; chuyển sang bảng Postgres hoặc Redis khi chạy nhiều instance`.
    `clientIp` = `request.getRemoteAddr()`. Khi đi qua proxy của Next thì đây là IP của proxy, nên thực tế giới hạn theo email. Lúc deploy sẽ bật `server.forward-headers-strategy` với proxy tin cậy (ghi chú `ponytail:` tại chỗ).
  - `AdminBootstrap` (`ApplicationRunner`): nếu `app.admin.email` có giá trị và chưa có user đó thì tạo user role `ADMIN`. Không log mật khẩu.
- [ ] **Step 4:** `./mvnw -q verify` → PASS. Commit `feat(auth): login throttling, admin bootstrap and role rules`.

### Task 4: Client API và trạng thái đăng nhập (frontend)

**Files:**
- Claude: cài `openapi-fetch`, `openapi-typescript` (dev), `react-hook-form`, `zod`, `@hookform/resolvers`; `npx shadcn add button input label sonner`; chạy backend rồi sinh type.
- Modify: `frontend/package.json` (script `"gen:api": "openapi-typescript http://localhost:8080/v3/api-docs -o src/lib/api/schema.d.ts"`)
- Create: `frontend/src/lib/api/schema.d.ts` (sinh tự động, có commit)
- Create: `frontend/src/lib/api/client.ts`, `frontend/src/lib/api/client.test.ts`
- Create: `frontend/src/lib/auth/safe-next.ts`, `frontend/src/lib/auth/safe-next.test.ts`
- Create: `frontend/src/lib/auth/schemas.ts`, `frontend/src/lib/auth/schemas.test.ts`
- Create: `frontend/src/lib/auth/auth-provider.tsx`

**Interfaces:**
- Produces: `api` (`createClient<paths>({ baseUrl: "" })` có middleware gắn `Authorization` và tự refresh một lần khi 401);
  `setAccessToken(token: string | null): void`; `refreshSession(): Promise<AuthResponse | null>` (gộp các lần gọi đồng thời thành một promise);
  `safeNext(next: string | null): string`; `loginSchema`, `registerSchema` (Zod);
  `AuthProvider`, `useAuth(): { user: UserResponse | null; status: "loading" | "authenticated" | "guest"; login(input): Promise<void>; register(input): Promise<void>; logout(): Promise<void> }`.

- [ ] **Step 1 (Codex): test**
  - `safe-next.test.ts`: `safeNext("/account")` = `"/account"`; `safeNext("/products?q=a")` = `"/products?q=a"`; `safeNext(null)`, `safeNext("//evil.com")`, `safeNext("https://evil.com")`, `safeNext("/\\evil.com")` đều = `"/"`.
  - `schemas.test.ts`: `registerSchema` từ chối password 7 ký tự với message `"Mật khẩu tối thiểu 8 ký tự"`, từ chối `"ệ".repeat(30)` với message `"Mật khẩu quá dài"`, từ chối `confirmPassword` khác với message `"Mật khẩu nhập lại không khớp"`, chấp nhận input hợp lệ.
  - `client.test.ts`: mock `fetch` (`vi.stubGlobal`), hai lần gọi `refreshSession()` đồng thời chỉ phát ra đúng **một** request `POST /api/auth/refresh` và cả hai nhận cùng kết quả.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3 (Codex): code**
  - `safeNext`: chỉ nhận chuỗi bắt đầu bằng `/` nhưng không bắt đầu bằng `//` hoặc `/\`.
  - `registerSchema` có các field `email`, `fullName`, `password`, `confirmPassword`; giới hạn byte đo bằng `new TextEncoder().encode(p).length <= 72`.
  - Client: access token giữ trong biến module (không localStorage). Middleware: gặp 401 ở request không phải `/api/auth/*` thì `await refreshSession()` rồi thử lại đúng một lần.
  - `AuthProvider` (client component): khi mount gọi `refreshSession()` để khôi phục phiên → `status` thành `authenticated` hoặc `guest`.
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm test` → PASS. Commit `feat(frontend): typed api client and auth state`.

### Task 5: Màn hình đăng nhập, đăng ký, tài khoản (frontend)

**Files:**
- Create: `frontend/src/app/(auth)/layout.tsx`, `frontend/src/app/(auth)/login/page.tsx`, `frontend/src/app/(auth)/register/page.tsx`
- Create: `frontend/src/components/auth/password-input.tsx`, `frontend/src/components/site-header.tsx`
- Create: `frontend/src/app/account/page.tsx`
- Modify: `frontend/src/app/layout.tsx` (bọc `AuthProvider`, thêm `SiteHeader`, `Toaster`)

**Interfaces:**
- Consumes: `useAuth`, `safeNext`, `loginSchema`, `registerSchema` (Task 4).

- [ ] **Step 1 (Codex): giao diện**
  - `(auth)/layout.tsx`: desktop chia 2 cột, trái là form (rộng tối đa 400px, căn giữa), phải là tile `bg-muted rounded-2xl` với slogan "Công nghệ chính hãng. Giá minh bạch."; mobile chỉ còn form.
  - Form: label hiển thị rõ (không dùng placeholder thay label), lỗi hiện ngay dưới field (`text-destructive`, gắn `aria-describedby`), nút submit full-width `rounded-full h-11` có trạng thái "Đang xử lý…" và không gửi hai lần.
    `PasswordInput` có nút hiện/ẩn mật khẩu với `aria-label` "Hiện mật khẩu" / "Ẩn mật khẩu".
  - Lỗi server: 409 gắn vào field email; 401 và 429 hiện thông báo phía trên nút submit (`role="alert"`).
  - Thành công: chuyển tới `safeNext(searchParams.get("next"))`. Trang đọc `searchParams` phải theo cách Next 16 yêu cầu (xem `node_modules/next/dist/docs`).
  - `SiteHeader`: logo "TechNest" bên trái; bên phải là link "Đăng nhập" khi `guest`, tên người dùng (link `/account`) và nút "Đăng xuất" khi `authenticated`, skeleton cùng kích thước khi `loading`.
  - `/account`: `guest` thì chuyển tới `/login?next=/account`; `authenticated` thì hiện họ tên, email, vai trò.
- [ ] **Step 2 (Claude):** `npm run lint && npm run typecheck && npm test && npm run build` → PASS.
- [ ] **Step 3 (Claude): kiểm tra thật** với backend đang chạy, trong browser pane:
  đăng ký → về trang chủ, header hiện tên → F5 vẫn đăng nhập (nhờ refresh) → vào `/account` → đăng xuất → `/account` chuyển về `/login?next=/account` → đăng nhập → quay lại `/account`.
  Xem cả light/dark và bề rộng mobile (375px).
- [ ] **Step 4:** commit `feat(frontend): login, register and account pages`; merge `feat/auth` vào `main` bằng `--no-ff`.
