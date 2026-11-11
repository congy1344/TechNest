# Phần 5: Thanh toán VNPay Implementation Plan

> **For agentic workers:** quy trình thực thi nằm trong `CLAUDE.md` (Claude chuẩn bị mọi thứ cần mạng, Codex code, Claude review và commit). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Khách chọn VNPay ở trang thanh toán, được chuyển sang cổng VNPay sandbox, thanh toán xong quay về TechNest và thấy đơn "Đã thanh toán".
- Đơn VNPay giữ hàng 15 phút; quá hạn chưa trả tiền thì tự hủy và trả lại kho.
- VNPay gọi lại nhiều lần, hoặc gọi lại cùng lúc với lúc trình duyệt quay về, thì đơn vẫn chỉ được ghi nhận thanh toán một lần.

**Architecture:**
- **Đặt đơn VNPay:** dùng lại luồng của phần 4 (khóa user, trừ kho có điều kiện, xóa giỏ), nhưng đơn ở trạng thái `PENDING_PAYMENT` và có `payment_expires_at = created_at + 15 phút`. Kho bị trừ ngay lúc đặt, đó chính là "giữ hàng".
- **Tạo link thanh toán:**
  - Gọi riêng `POST /api/orders/{code}/payment`, nên khách có thể thử trả lại từ trang đơn nếu lần đầu thất bại.
  - Link ký HMAC-SHA512, có `vnp_ExpireDate` bằng đúng hạn giữ hàng, để VNPay tự từ chối thanh toán sau hạn.
- **Xác nhận thanh toán:** có hai đường vào nhưng đi chung một hàm `VnpayService.confirm(params)`:
  - **IPN:** VNPay gọi thẳng server.
  - **Return:** trình duyệt quay về, frontend chuyển nguyên query cho backend.
  - Hàm này kiểm chữ ký, khóa dòng đơn (`select … for update`), kiểm số tiền, rồi mới chuyển `PENDING_PAYMENT → PAID`. Gọi lần hai thì thấy đơn đã `PAID` và trả "đã xử lý", không ghi lại.
  - Có đường Return vì IPN cần URL công khai, máy dev không nhận được IPN. Dữ liệu từ Return cũng do VNPay ký, nên an toàn ngang IPN.
- **Tự hủy đơn quá hạn:** job `@Scheduled` mỗi 60 giây hủy các đơn `PENDING_PAYMENT` quá hạn hơn 5 phút và cộng lại kho.
  - Job dùng `for update skip locked` nên không đụng đơn đang được xác nhận.
  - 5 phút ân hạn để IPN đến trễ vẫn kịp ghi nhận.
- **Thanh toán thất bại hoặc khách bấm hủy trên VNPay:** đơn vẫn `PENDING_PAYMENT` để khách thử lại cho tới khi hết hạn.

**Tech Stack:** Spring Boot (`@Scheduled`, `@ConfigurationProperties`, `@Lock(PESSIMISTIC_WRITE)`), `javax.crypto.Mac`, Flyway, Testcontainers; Next.js 16, TanStack Query.

**Spec:** `docs/superpowers/specs/2026-11-10-technest-design.md` (bài toán 2 và 3), `docs/plans/04-orders.md` (luồng trạng thái), `docs/design-system.md`

## Global Constraints

- Nhánh `feat/vnpay` từ `main`; commit theo task, Conventional Commits + trailer `Co-Authored-By`.
- **Cấu hình** (chỉ ở `.env`, cập nhật `.env.example` với giá trị rỗng):
  - `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`;
  - `VNPAY_PAY_URL` (mặc định `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html`);
  - `VNPAY_RETURN_URL` (mặc định `http://localhost:3000/payment/vnpay-return`).
  - Bind vào `app.vnpay.*`. Test dùng giá trị giả trong `src/test/resources/config/application.yml`.
- **Tham số link thanh toán** (VNPay 2.1.0):
  - `vnp_Version=2.1.0`, `vnp_Command=pay`, `vnp_TmnCode`;
  - `vnp_Amount = total × 100`, `vnp_CurrCode=VND`;
  - `vnp_TxnRef = "{code}-{epochSecond}"`, mỗi lần tạo link một giá trị mới. Mã đơn là phần trước dấu `-`.
  - `vnp_OrderInfo = "Thanh toan don hang {code}"` (không dấu), `vnp_OrderType=other`, `vnp_Locale=vn`;
  - `vnp_ReturnUrl`, `vnp_IpAddr` (`request.getRemoteAddr()`);
  - `vnp_CreateDate` và `vnp_ExpireDate` theo dạng `yyyyMMddHHmmss`, giờ `Asia/Ho_Chi_Minh`.
- **Chữ ký:**
  - Sắp xếp tham số `vnp_*` theo tên (bỏ `vnp_SecureHash`, `vnp_SecureHashType` và giá trị rỗng).
  - Mỗi cặp là `tên=URLEncoder.encode(giá trị, US_ASCII)`, nối bằng `&`.
  - Ký HMAC-SHA512 bằng `VNPAY_HASH_SECRET`, ra chuỗi hex chữ thường.
  - Chuỗi đã ký dùng luôn làm query string, rồi nối `&vnp_SecureHash=…`.
  - Khi xác minh thì so sánh bằng `MessageDigest.isEqual`, không phân biệt hoa thường.
- **Thanh toán thành công** khi `vnp_ResponseCode = "00"` và `vnp_TransactionStatus = "00"`.
- **Phản hồi IPN** luôn là HTTP 200 kèm `{ "RspCode", "Message" }`:
  - `00` "Confirm Success";
  - `01` "Order not found";
  - `02` "Order already confirmed" (đơn không còn `PENDING_PAYMENT`);
  - `04` "Invalid amount";
  - `97` "Invalid signature";
  - `99` "Unknown error".
- **Thời gian:** `PAYMENT_TTL = 15 phút`, ân hạn của job hủy là 5 phút, job chạy `fixedDelay = 60s`. Job tắt được bằng `app.vnpay.expiry-job.enabled=false`, và tắt trong test.
- **Lỗi `ProblemDetail` tiếng Việt:**
  - tạo link khi đơn không còn chờ thanh toán → 409 `"Đơn hàng không còn chờ thanh toán"`;
  - tạo link khi đã quá hạn → 409 `"Đã hết thời gian thanh toán"`;
  - Return có chữ ký sai → 400 `"Chữ ký thanh toán không hợp lệ"`.
- **Phân quyền:** `/api/payments/vnpay/**` công khai (bảo vệ bằng chữ ký). `POST /api/orders/{code}/payment` bắt buộc đăng nhập và đúng chủ đơn (không phải thì 404).
- **Frontend:** chỉ dùng token màu; chữ tiếng Việt; vùng bấm ≥ 44px; `formatVnd`.

## API contract

| Method | Path | Body / query | Trả về |
|---|---|---|---|
| POST | `/api/orders` | `paymentMethod: "VNPAY"` giờ được chấp nhận | 201 `OrderDetail` (`status = "PENDING_PAYMENT"`) |
| POST | `/api/orders/{code}/payment` | | `{ paymentUrl }` |
| GET | `/api/payments/vnpay/ipn` | query của VNPay | `{ RspCode, Message }` |
| GET | `/api/payments/vnpay/return` | query của VNPay | `PaymentResult` |

- `OrderDetail` thêm `paymentExpiresAt: string | null` (chỉ có ở đơn VNPay).
- `PaymentResult = { orderCode, paid: boolean, message }`:
  - `paid` là trạng thái đơn **sau** khi xử lý, không phải chỉ mã của lần gọi này;
  - `message`: `"Thanh toán thành công"`; `"Bạn đã hủy thanh toán"` (mã `24`); hoặc `"Thanh toán không thành công"` (mã khác).

## Review Focus

1. **VNPay gọi IPN đúng lúc trình duyệt quay về** (hai request cùng một giao dịch, song song): đơn chuyển `PAID` đúng một lần, không có 500, không lỗi version. Test ở Task 2.
2. **IPN bị giả mạo hoặc sửa tham số** (đổi `vnp_Amount`, đổi `vnp_TxnRef`, sai chữ ký): trả `97` hoặc `04`, đơn không đổi. Test ở Task 2.
3. **Tiền về sau khi đơn đã bị hủy vì quá hạn:** trả `02`, đơn vẫn `CANCELLED`, ghi log `WARN` kèm mã giao dịch để đối soát hoàn tiền; không tự "hồi sinh" đơn vì kho có thể đã bán cho người khác. Test ở Task 2.
4. **Khách đóng tab VNPay rồi không quay lại:** sau hạn cộng 5 phút, đơn tự hủy và kho được cộng lại đúng một lần; đơn COD và đơn VNPay còn hạn không bị đụng tới. Test ở Task 3.
5. **Khách bấm "Hủy" trên trang VNPay rồi quay về:** thấy thông báo đã hủy thanh toán, có nút "Thử thanh toán lại", và đơn vẫn chờ thanh toán đến hết hạn. Test ở Task 2 (backend) và kiểm tra trên trình duyệt ở Task 5.

---

### Task 1: Ký và xác minh chữ ký VNPay

**Files:**
- Create: `backend/src/main/java/com/technest/payment/VnpayProperties.java` (`@ConfigurationProperties("app.vnpay")`: `tmnCode`, `hashSecret`, `payUrl`, `returnUrl`)
- Create: `backend/src/main/java/com/technest/payment/VnpaySigner.java`
- Modify: `backend/src/main/resources/application.yml`, `backend/src/test/resources/config/application.yml`, `.env.example`
- Test: `backend/src/test/java/com/technest/payment/VnpaySignerTest.java` (unit, không cần Spring)

**Interfaces:**
- Produces:
  - `VnpaySigner(String hashSecret)`
  - `String query(Map<String, String> params)` trả query đã sắp xếp và mã hóa, chưa có hash;
  - `String sign(Map<String, String> params)` trả hex HMAC-SHA512 của `query(params)`;
  - `boolean verify(Map<String, String> params)` lấy `vnp_SecureHash` trong `params` ra để so.

- [ ] **Step 1: Viết `VnpaySignerTest`**
  - `signsSortedEncodedQuery`: với `{vnp_TxnRef: "TN1-1", vnp_Amount: "3000000", vnp_OrderInfo: "Thanh toan don hang TN1"}`:
    - `query` bằng đúng `"vnp_Amount=3000000&vnp_OrderInfo=Thanh+toan+don+hang+TN1&vnp_TxnRef=TN1-1"`;
    - `sign` bằng HMAC-SHA512 của chuỗi đó, tính độc lập trong test bằng `javax.crypto.Mac`.
  - `skipsHashFieldsAndBlankValues`: `vnp_SecureHash`, `vnp_SecureHashType` và giá trị rỗng không có trong `query`.
  - `verifyAcceptsOwnSignatureInAnyCase`: thêm `vnp_SecureHash = sign(...)` thì `verify` true, kể cả khi hash viết hoa.
  - `verifyRejectsTampering`: đổi `vnp_Amount` sau khi ký thì false; thiếu `vnp_SecureHash` thì false; ký bằng secret khác thì false.
- [ ] **Step 2:** Chạy `./mvnw -o -q test -Dtest=VnpaySignerTest`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `VnpayProperties`, `VnpaySigner` và cấu hình. Bật `@ConfigurationPropertiesScan` hoặc `@EnableConfigurationProperties`.
- [ ] **Step 4:** Chạy `./mvnw -o -q test -Dtest=VnpaySignerTest`. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat(payment): VNPay HMAC-SHA512 signer`.

### Task 2: Đặt đơn VNPay, tạo link và xác nhận thanh toán

**Files:**
- Create: `backend/src/main/resources/db/migration/V9__vnpay.sql`:
  - `alter table orders add payment_expires_at timestamptz, add payment_transaction_no varchar(20)`;
  - index một phần `on orders (payment_expires_at) where status = 'PENDING_PAYMENT'`.
- Modify: `order/Order.java`:
  - thêm hai field trên;
  - constructor nhận thêm `paymentExpiresAt`;
  - thêm `markPaid(String transactionNo, Instant now)`, gọi `transitionTo(PAID, now)`.
- Modify: `order/OrderRepository.java`: thêm `@Lock(PESSIMISTIC_WRITE) Optional<Order> findWithLockByCode(String code)`.
- Modify: `order/OrderService.java`: `place` nhận `VNPAY`, tạo đơn `PENDING_PAYMENT` có `paymentExpiresAt`; bỏ lỗi "chưa hỗ trợ".
- Modify: `order/OrderDtos.java`: thêm `paymentExpiresAt` vào `OrderDetail`.
- Create: `payment/VnpayService.java`, `payment/PaymentController.java`, `payment/PaymentDtos.java`
- Modify: `order/OrderController.java`: thêm `POST /api/orders/{code}/payment`, gọi `VnpayService.paymentUrl`.
- Modify: `config/SecurityConfig.java`: thêm `permitAll` cho `/api/payments/vnpay/**`.
- Modify: `order/CheckoutTest.java`: test `vnpayNotYetSupported` đổi thành `vnpayOrderAwaitsPayment`.
- Test: `backend/src/test/java/com/technest/payment/VnpayPaymentTest.java`

**Interfaces:**
- Consumes: `VnpaySigner`, `VnpayProperties` (Task 1); `OrderRepository`, `Order.transitionTo`, `OrderService` (phần 4).
- Produces:
  - `VnpayService.paymentUrl(long userId, String code, String clientIp): String`
  - `VnpayService.confirm(Map<String, String> params): ConfirmOutcome`, với `ConfirmOutcome(String rspCode, String message, String orderCode, boolean paid, String customerMessage)`
  - `OrderDtos.PAYMENT_TTL = Duration.ofMinutes(15)`

**Thứ tự trong `confirm` (một transaction):**
1. Chữ ký sai thì trả `97`.
2. Tách mã đơn từ `vnp_TxnRef` rồi `findWithLockByCode`; không thấy thì trả `01`.
3. `vnp_Amount` khác `total × 100` thì trả `04`.
4. Đơn không ở `PENDING_PAYMENT` thì trả `02`. Nếu đơn đã `CANCELLED` mà giao dịch thành công thì log `WARN` kèm mã đơn và `vnp_TransactionNo`.
5. Giao dịch thành công thì `markPaid`.
6. Trả `00`.

- `PaymentController`:
  - IPN trả `PaymentDtos.IpnResponse(@JsonProperty("RspCode") String rspCode, @JsonProperty("Message") String message)`.
  - Return ném 400 khi kết quả là `97`; `01` trả 404 `"Không tìm thấy đơn hàng"`; còn lại trả `PaymentResult`.
- Tạo URL trong test: một helper `signedCallback(code, amount, responseCode, transactionStatus)` dùng `VnpaySigner` với secret giả trong cấu hình test.

- [ ] **Step 1: Viết `VnpayPaymentTest`**
  - `vnpayOrderHoldsStock`:
    - POST VNPAY trả 201, `status = "PENDING_PAYMENT"`, `paymentExpiresAt = createdAt + 15 phút`, `cancellable = true`.
    - Kho đã trừ; giỏ trống.
  - `paymentUrlIsSignedAndExpiresWithTheOrder`: parse URL trả về và kiểm:
    - bắt đầu bằng `payUrl`;
    - `vnp_Amount = total*100`, `vnp_TxnRef` bắt đầu bằng `code + "-"`;
    - `vnp_ExpireDate` là `paymentExpiresAt` theo giờ +07:00;
    - `vnp_ReturnUrl` đúng cấu hình;
    - `VnpaySigner.verify` trên các tham số là true.
  - `ipnSuccessMarksPaid`: callback `00/00` → `{RspCode:"00"}`; đơn `PAID`, `paidAt` khác null; `payment_transaction_no` được lưu.
  - `ipnIsIdempotent`: gửi lại đúng callback đó → `{RspCode:"02"}`, đơn vẫn `PAID`, kho không đổi.
  - `ipnRejectsTampering`:
    - sửa `vnp_Amount` sau khi ký → `97`;
    - ký đúng nhưng số tiền sai → `04`;
    - mã đơn không tồn tại → `01`;
    - đơn vẫn `PENDING_PAYMENT` trong cả ba trường hợp.
  - `concurrentIpnAndReturn`: lặp 5 lần, mỗi lần một đơn mới, gọi IPN và Return song song cùng callback thành công.
    - Không response nào 5xx; đơn `PAID`.
    - Đúng một lần IPN được `00`: hoặc IPN trả `00`, hoặc IPN trả `02` còn Return báo `paid = true`.
  - `cancelledOnVnpayKeepsOrderPending`: callback mã `24`.
    - IPN trả `00`, đơn vẫn `PENDING_PAYMENT`.
    - Return trả `paid = false`, `message = "Bạn đã hủy thanh toán"`.
  - `paidAfterCancellationIsNotRevived`: hủy đơn (khách tự hủy), rồi IPN thành công → `02`; đơn vẫn `CANCELLED`; kho không bị trừ lại.
  - `paymentUrlRules`:
    - đơn COD → 409 `"Đơn hàng không còn chờ thanh toán"`;
    - đơn VNPay đã quá hạn (sửa `payment_expires_at` bằng SQL) → 409 `"Đã hết thời gian thanh toán"`;
    - đơn của người khác → 404.
  - `returnRejectsBadSignature`: 400 `"Chữ ký thanh toán không hợp lệ"`.
  - `callbacksArePublic`: IPN và Return không cần token (không ra 401).
- [ ] **Step 2:** Chạy `./mvnw -o -q test-compile` (Codex). Claude chạy `./mvnw -q verify -Dtest=VnpayPaymentTest`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết migration, cập nhật entity, repository, service, controller và security như trên.
- [ ] **Step 4:** Claude chạy `./mvnw -q verify`. Kỳ vọng: xanh toàn bộ, kể cả test phần 4.
- [ ] **Step 5:** Commit `feat(payment): VNPay payment link and idempotent IPN/return confirmation`.

### Task 3: Tự hủy đơn quá hạn thanh toán

**Files:**
- Create: `backend/src/main/java/com/technest/order/OrderExpiryJob.java` (`@Scheduled(fixedDelayString = "PT60S")`, `@ConditionalOnProperty(name = "app.vnpay.expiry-job.enabled", havingValue = "true", matchIfMissing = true)`)
- Modify: `OrderService.java`: thêm `int cancelExpired(Instant cutoff)`.
  - Chọn `id` các đơn `PENDING_PAYMENT` có `payment_expires_at < :cutoff`, dùng `for update skip locked`, tối đa 100 đơn mỗi lần.
  - Mỗi đơn đi qua chuyển trạng thái `CANCELLED` và cộng kho như khi hủy.
  - Trả về số đơn đã hủy.
- Modify: bật `@EnableScheduling` (trên `BackendApplication` hoặc một class config).
- Modify: `backend/src/test/resources/config/application.yml`: `app.vnpay.expiry-job.enabled: false`.
- Test: `backend/src/test/java/com/technest/order/OrderExpiryTest.java`

**Interfaces:**
- Consumes: `OrderService` (Task 2).
- Produces: `OrderExpiryJob.run()` gọi `cancelExpired(clock.instant().minus(5 phút))` và log số đơn khi khác 0.

- [ ] **Step 1: Viết `OrderExpiryTest`**
  - `cancelsOnlyExpiredPendingOrders`:
    - Chuẩn bị đơn A (VNPay, `payment_expires_at = now - 10 phút`), đơn B (VNPay, còn hạn), đơn C (COD).
    - `cancelExpired(now - 5 phút)` trả 1.
    - A là `CANCELLED`, có `cancelledAt`, kho của A được cộng lại. B và C không đổi.
  - `runningTwiceRestocksOnce`: gọi `cancelExpired` hai lần → lần hai trả 0; kho chỉ cộng một lần.
  - `graceKeepsLatePaymentPossible`: đơn quá hạn 2 phút, `cancelExpired(now - 5 phút)` trả 0. Sau đó IPN thành công → `00`, đơn `PAID`.
- [ ] **Step 2:** Claude chạy `./mvnw -q verify -Dtest=OrderExpiryTest`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết job, method và cấu hình.
- [ ] **Step 4:** Claude chạy `./mvnw -q verify`. Kỳ vọng: xanh toàn bộ.
- [ ] **Step 5:** Commit `feat(order): auto-cancel unpaid VNPay orders and restock`.

### Task 4: Frontend VNPay

**Claude chuẩn bị:** chạy backend mới, rồi `npm run gen:api`.

**Files:**
- Modify: `frontend/src/components/checkout/address-form.tsx`: thêm lựa chọn "VNPay" (ATM, QR, thẻ quốc tế) với icon Phosphor `CreditCard`.
- Modify: `frontend/src/app/checkout/page.tsx`:
  - Với VNPay: đặt đơn, rồi `POST /api/orders/{code}/payment`, rồi `window.location.assign(paymentUrl)`.
  - Nếu bước lấy link lỗi: `router.replace("/account/orders/{code}")` và toast `"Không tạo được link thanh toán, bạn có thể thử lại trong đơn hàng"`.
- Create: `frontend/src/app/payment/vnpay-return/page.tsx`
- Create: `frontend/src/lib/orders/countdown.ts`, `countdown.test.ts`
- Create: `frontend/src/components/orders/pay-now.tsx` (khối đếm ngược và nút "Thanh toán ngay")
- Modify: `frontend/src/lib/orders/status.ts` và `status.test.ts`: thêm dòng thời gian cho đơn VNPay.
- Modify: `frontend/src/app/account/orders/[code]/page.tsx`: hiện `PayNow` khi `status === "PENDING_PAYMENT"`.

**Interfaces:**
- Produces:
  - `formatRemaining(ms: number): string`, dạng `"mm:ss"`, âm thì về `"00:00"`;
  - `timelineSteps` với đơn VNPay: "Đặt hàng" → "Đã thanh toán" (`paidAt`) → "Đang giao" → "Đã giao".

**Hành vi:**
- **`/payment/vnpay-return`:**
  - Khi mount: `fetch("/api/payments/vnpay/return" + window.location.search)`; trong lúc chờ hiện "Đang xác nhận thanh toán…" (`role="status"`).
  - `paid` là true: `router.replace("/account/orders/{orderCode}?placed=1")`.
  - `paid` là false: hiện `message`, nút "Thử thanh toán lại" (gọi lấy link mới rồi chuyển trang) và link "Xem đơn hàng".
  - Lỗi 400 hoặc 404: hiện "Không xác nhận được giao dịch" kèm link về `/account/orders`.
  - Dùng `useRef` để StrictMode không gọi hai lần. Nếu có gọi hai lần thì backend vẫn idempotent.
- **`PayNow`:**
  - Đếm ngược tới `paymentExpiresAt`, cập nhật mỗi giây, có `aria-live="polite"` nhưng chỉ đọc theo phút.
  - Hết giờ thì nút bị khóa và hiện "Đã hết thời gian thanh toán, đơn sẽ tự hủy".
  - Bấm nút thì lấy link rồi chuyển trang; lỗi 409 thì toast detail và refetch đơn.

- [ ] **Step 1: Viết test**
  - `countdown.test.ts`: `formatRemaining(0) = "00:00"`, `formatRemaining(61_000) = "01:01"`, `formatRemaining(-5) = "00:00"`, `formatRemaining(15*60_000) = "15:00"`.
  - `status.test.ts`:
    - Đơn VNPay mới: 4 bước, chỉ bước đầu `done`.
    - Đã thanh toán: `["done", "done", "upcoming", "upcoming"]`.
    - Hủy khi chưa thanh toán: bước cuối "Đã hủy".
    - Các test COD cũ vẫn xanh.
- [ ] **Step 2:** Chạy `npm test`. Kỳ vọng: FAIL ở các test mới.
- [ ] **Step 3:** Viết code theo mô tả trên.
- [ ] **Step 4:** Chạy `npm run lint && npm run typecheck && npm test`. Kỳ vọng: xanh. Claude chạy `npm run build`.
- [ ] **Step 5:** Commit `feat(frontend): VNPay checkout, return page and pay-now countdown`.

### Task 5: Kiểm tra với VNPay sandbox và merge (Claude, cần bạn hỗ trợ)

- [ ] **Bạn:** đăng ký merchant sandbox tại `https://sandbox.vnpayment.vn/devreg/`, rồi điền `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET` vào `.env` (tôi không đọc hay in secret ra chat).
- [ ] Đặt đơn VNPay, sang trang sandbox, trả bằng thẻ test công khai của VNPay (ngân hàng NCB), quay về trang đơn thấy "Đã thanh toán".
- [ ] Đặt đơn khác, bấm "Hủy" trên VNPay: trang quay về báo đã hủy; "Thử thanh toán lại" tạo được link mới.
- [ ] Sửa `payment_expires_at` của một đơn chờ thanh toán về quá khứ: trong vòng 1 phút đơn tự hủy, kho được cộng lại.
- [ ] Mobile 375px: trang return và khối đếm ngược không tràn ngang, nút ≥ 44px.
- [ ] Dọn dữ liệu test, chạy đủ bộ kiểm tra trong `CLAUDE.md`, merge `--no-ff` vào `main`.

## Ngoài phạm vi

- **Nhận IPN thật trên máy dev:** cần URL công khai (ngrok hoặc khi deploy ở phần 9). Hiện Return đảm nhận việc xác nhận khi chạy local.
- **Hoàn tiền cho trường hợp "tiền về sau khi đơn đã hủy":** chỉ ghi log `WARN` để đối soát, chưa gọi API hoàn tiền của VNPay.
- **Truy vấn trạng thái giao dịch** (`querydr`) cho đơn không nhận được IPN: chưa cần, vì job hết hạn đã xử lý.
- **Đếm lần thử thanh toán và giới hạn số lần tạo link:** chưa cần.
