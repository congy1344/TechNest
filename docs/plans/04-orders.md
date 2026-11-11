# Phần 4: Đặt hàng (COD) Implementation Plan

> **For agentic workers:** quy trình thực thi nằm trong `CLAUDE.md` (Claude chuẩn bị mọi thứ cần mạng, Codex code, Claude review và commit). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Khách đã đăng nhập đặt được đơn COD từ giỏ hàng: nhập địa chỉ giao hàng, xem tổng tiền kèm phí ship, bấm "Đặt hàng".
- Kho bị trừ đúng một lần, không bao giờ âm, kể cả khi nhiều người tranh món cuối cùng.
- Khách xem lịch sử đơn và chi tiết từng đơn (có dòng thời gian trạng thái), hủy được đơn chưa giao.
- Luồng trạng thái đơn hàng được kiểm soát ở tầng domain, chống ghi đè đồng thời bằng `@Version`.

**Architecture:**
- **Nguồn sự thật là giỏ trên server.** Client chỉ gửi địa chỉ, phương thức thanh toán, `clientRequestId` và `expectedTotal`. Server đọc giỏ, tính tiền, trừ kho, tạo đơn và xóa giỏ trong **một transaction**.
- **Trừ kho có điều kiện:** mỗi dòng chạy `update product_variants set stock = stock - :qty where id = :id and stock >= :qty`. Có dòng nào trả về 0 hàng thì ném lỗi, cả transaction rollback, không trừ dở dang. Các dòng được trừ theo `variant_id` tăng dần để hai đơn chồng biến thể không deadlock.
- **Chống đặt trùng:** khóa dòng `users` của người đặt (`select … for update`, dùng lại khóa của giỏ), rồi tìm đơn có cùng `(user_id, client_request_id)`. Có rồi thì trả lại đơn đó, không tạo đơn mới.
- **Đơn lưu ảnh chụp (snapshot):** tên, biến thể, SKU, ảnh, đơn giá tại lúc đặt. Admin đổi giá sau này không làm sai đơn cũ.
- **Trạng thái:** `Order` là entity JPA có `@Version`. Mọi chuyển trạng thái đi qua `Order.transitionTo(target, now)`, hàm này hỏi `OrderStatus.canTransitionTo` và ghi mốc thời gian tương ứng. Hủy đơn thì cộng lại kho trong cùng transaction.
- **Sổ địa chỉ:** chưa làm bảng riêng. Trang checkout điền sẵn địa chỉ của đơn gần nhất, đủ cho phần lớn trường hợp. Sổ địa chỉ đầy đủ để sau nếu cần.

**Tech Stack:** Spring Boot, Spring Data JPA (`@Version`), `JdbcClient`, Flyway, Testcontainers; Next.js 16, TanStack Query, React Hook Form + Zod, shadcn (`radio-group`, `textarea`, `alert-dialog`), Motion.

**Spec:** `docs/superpowers/specs/2026-11-10-technest-design.md` (mục 4: Thanh toán, Tài khoản; bài toán 1 và 4), `docs/design-system.md`

## Global Constraints

- Nhánh `feat/orders` từ `main`; commit theo task, Conventional Commits + trailer `Co-Authored-By`.
- Phí ship cố định `SHIPPING_FEE = 30_000` VND, chỉ khai báo ở backend; frontend lấy từ API.
- Phần này chỉ có `COD`. Cột `payment_method` và enum đã có sẵn `VNPAY` cho phần 5, nhưng request `VNPAY` lúc này trả 400 `"Phương thức thanh toán chưa hỗ trợ"`.
- Đơn COD tạo ra ở trạng thái `CONFIRMED`.
- Mã đơn: `"TN"` + 8 ký tự ngẫu nhiên (`SecureRandom`) từ bảng `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, cột `unique`. URL dùng mã đơn, không dùng `id`.
- Địa chỉ:
  - `recipientName` 2–100 ký tự;
  - `phone` khớp `^0\d{9}$` (frontend bỏ khoảng trắng trước khi gửi);
  - `province` 1–100 ký tự, frontend chọn từ danh sách 34 tỉnh/thành;
  - `ward` 1–100 ký tự;
  - `addressLine` 5–200 ký tự;
  - `note` tùy chọn, tối đa 500 ký tự.
- Lỗi trả `ProblemDetail` tiếng Việt:
  - giỏ trống → 409 `"Giỏ hàng đang trống"`;
  - giỏ có dòng lỗi, hoặc trừ kho thất bại → 409 `"Một số sản phẩm không đủ hàng, vui lòng kiểm tra lại giỏ"`;
  - `expectedTotal` khác tổng server tính → 409 `"Giá sản phẩm vừa thay đổi, vui lòng xem lại đơn hàng"`;
  - không thấy đơn, hoặc đơn của người khác → 404 `"Không tìm thấy đơn hàng"`;
  - chuyển trạng thái không hợp lệ → 409 `"Không thể chuyển đơn hàng sang trạng thái này"`;
  - xung đột `@Version` (`ObjectOptimisticLockingFailureException`) → 409 `"Đơn hàng vừa được cập nhật, vui lòng tải lại"`;
  - số điện thoại sai → 400 `"Số điện thoại không hợp lệ"`.
- `/api/checkout` và `/api/orders/**` bắt buộc đăng nhập; `/api/admin/**` cần `ADMIN` (đã có trong `SecurityConfig`).
- Frontend chỉ dùng token màu; chữ trên giao diện bằng tiếng Việt; vùng bấm tối thiểu 44px; định dạng tiền bằng `formatVnd`.

## Luồng trạng thái

| Từ | Được sang | Ai làm |
|---|---|---|
| `PENDING_PAYMENT` | `PAID`, `CANCELLED` | thanh toán (phần 5), khách hoặc job hết hạn |
| `PAID` | `SHIPPING` | admin |
| `CONFIRMED` | `SHIPPING`, `CANCELLED` | admin; khách chỉ được hủy |
| `SHIPPING` | `DELIVERED` | admin |
| `DELIVERED`, `CANCELLED` | (kết thúc) | |

- Khách chỉ hủy được khi đơn ở `CONFIRMED` hoặc `PENDING_PAYMENT`.
- Đơn đã `PAID` không cho hủy (cần hoàn tiền, ngoài phạm vi).
- Endpoint admin chỉ nhận đích `SHIPPING`, `DELIVERED`, `CANCELLED`. Đích khác trả 400 `"Trạng thái không hợp lệ"`.
- Mốc thời gian: `shipped_at`, `delivered_at`, `cancelled_at`, `paid_at`, được ghi khi vào trạng thái tương ứng.

## API contract

| Method | Path | Body | Trả về |
|---|---|---|---|
| GET | `/api/checkout` | | `CheckoutSummary` |
| POST | `/api/orders` | `PlaceOrderRequest` | 201 `OrderDetail`; gửi lại cùng `clientRequestId` → 200 cùng đơn đó |
| GET | `/api/orders?page=0` | | `OrderPage` (10 đơn/trang, mới nhất trước) |
| GET | `/api/orders/{code}` | | `OrderDetail` |
| POST | `/api/orders/{code}/cancel` | | `OrderDetail` |
| PATCH | `/api/admin/orders/{code}/status` | `{status}` | `OrderDetail` |

- `ShippingAddress = { recipientName, phone, province, ward, addressLine }`.
- `CheckoutSummary = { cart: Cart, shippingFee, total, defaultAddress: ShippingAddress | null }`.
  - `total` = `cart.subtotal + shippingFee`.
  - `defaultAddress` lấy từ đơn mới nhất của user.
- `PlaceOrderRequest = { clientRequestId: uuid, paymentMethod: "COD" | "VNPAY", shippingAddress, note: string | null, expectedTotal }`.
- `OrderItem = { variantId, productSlug, productName, variantName, sku, thumbnailUrl, unitPrice, quantity, lineTotal }`.
- `OrderDetail = { code, status, paymentMethod, items: OrderItem[], subtotal, shippingFee, total, shippingAddress, note, createdAt, paidAt, shippedAt, deliveredAt, cancelledAt, cancellable }`.
  - Các mốc thời gian có thể `null`.
  - `cancellable` = khách được hủy theo bảng luồng trạng thái.
- `OrderSummary = { code, status, total, itemCount, thumbnailUrl, createdAt }`, với `itemCount` là tổng số lượng.
- `OrderPage = { items: OrderSummary[], page, totalPages }`.

## Review Focus

1. **Bấm "Đặt hàng" hai lần, hoặc mạng chậm làm request bị gửi lại:** chỉ có một đơn, và cả hai lần đều nhận về cùng mã đơn. Test ở Task 2 (hai request song song cùng `clientRequestId`).
2. **Nhiều người tranh món cuối cùng:** đúng một đơn thành công, `stock` về 0 và không âm. Hai đơn chồng biến thể theo thứ tự khác nhau không gây lỗi 500 do deadlock. Test ở Task 2 (20 request song song).
3. **Đổi mã đơn trên URL để xem đơn người khác:** trả 404 giống như mã không tồn tại, không lộ là đơn có thật. Test ở Task 3.
4. **Khách hủy đúng lúc admin chuyển sang giao hàng, hoặc khách bấm hủy hai lần:** một bên thắng, bên kia nhận 409; kho chỉ được cộng lại một lần. Test ở Task 3.
5. **Giá hoặc tồn kho đổi giữa lúc mở trang checkout và lúc bấm đặt:** trả 409 rõ lý do, giỏ còn nguyên, kho không bị trừ; giao diện tải lại tổng tiền và báo cho khách. Test ở Task 2, kiểm tra trên trình duyệt ở Task 6.

---

### Task 1: Schema và domain đơn hàng

**Files:**
- Create: `backend/src/main/resources/db/migration/V8__orders.sql`
- Create: `backend/src/main/java/com/technest/order/OrderStatus.java`, `PaymentMethod.java`, `Order.java`, `OrderItem.java`, `OrderRepository.java`
- Modify: `backend/src/main/resources/application.yml` (thêm `spring.jpa.properties.hibernate.default_batch_fetch_size: 50` để danh sách đơn không bị N+1)
- Test: `backend/src/test/java/com/technest/order/OrderStatusTest.java` (unit, không cần Spring)

**Interfaces:**
- Produces:
  - `enum OrderStatus { PENDING_PAYMENT, PAID, CONFIRMED, SHIPPING, DELIVERED, CANCELLED; boolean canTransitionTo(OrderStatus target); boolean customerCancellable(); }`
  - `enum PaymentMethod { COD, VNPAY }`
  - `Order.transitionTo(OrderStatus target, Instant now)` ném `ApiException(409, "Không thể chuyển đơn hàng sang trạng thái này")` nếu không hợp lệ.
  - `OrderRepository`: `Optional<Order> findByCodeAndUserId(String code, long userId)`, `Optional<Order> findByCode(String code)`, `Optional<Order> findByUserIdAndClientRequestId(long userId, UUID id)`, `Page<Order> findByUserIdOrderByCreatedAtDescIdDesc(long userId, Pageable pageable)`, `Optional<Order> findFirstByUserIdOrderByCreatedAtDescIdDesc(long userId)`.

**Migration `V8__orders.sql`:**
- Bảng `orders`:
  - cột: `id bigserial pk`, `code varchar(10) not null unique`, `user_id bigint not null references users(id)`;
  - `status varchar(20) not null`, `payment_method varchar(10) not null`, mỗi cột có `check (… in (…))` theo enum;
  - `subtotal`, `shipping_fee`, `total` kiểu `bigint not null`, `check (subtotal >= 0 and shipping_fee >= 0 and total = subtotal + shipping_fee)`;
  - `recipient_name varchar(100)`, `phone varchar(10)`, `province varchar(100)`, `ward varchar(100)`, `address_line varchar(200)`, đều `not null`; `note varchar(500)` cho phép null;
  - `client_request_id uuid not null`, `version bigint not null default 0`;
  - `created_at timestamptz not null default now()`, các mốc `paid_at`, `shipped_at`, `delivered_at`, `cancelled_at` kiểu `timestamptz` cho phép null;
  - `unique (user_id, client_request_id)`; index `(user_id, created_at desc)`.
- Bảng `order_items`:
  - `id bigserial pk`, `order_id bigint not null references orders(id) on delete cascade`, `variant_id bigint not null references product_variants(id)`;
  - snapshot: `product_slug`, `product_name`, `variant_name`, `sku`, `thumbnail_url`;
  - `unit_price bigint not null check (unit_price >= 0)`, `quantity int not null check (quantity between 1 and 10)`;
  - `unique (order_id, variant_id)`.

- [ ] **Step 1: Viết `OrderStatusTest`**
  - `allowedTransitions`: kiểm tra đủ 6×6 cặp theo bảng luồng trạng thái (bảng kỳ vọng viết thẳng trong test).
  - `customerCancellableOnlyBeforeShippingAndUnpaid`: chỉ `CONFIRMED` và `PENDING_PAYMENT` trả `true`.
  - `transitionSetsTimestamp`: `CONFIRMED → SHIPPING` ghi `shippedAt = now`; `CONFIRMED → CANCELLED` ghi `cancelledAt`.
  - `invalidTransitionThrows409`: `DELIVERED → CANCELLED` ném `ApiException` có status 409, trạng thái không đổi.
- [ ] **Step 2:** Chạy `./mvnw -o -q test -Dtest=OrderStatusTest`. Kỳ vọng: FAIL vì chưa có class.
- [ ] **Step 3:** Viết migration, enum, entity (`@Version long version`, `@OneToMany(mappedBy, cascade = ALL)` cho `items`, enum lưu `@Enumerated(STRING)`), repository.
- [ ] **Step 4:** Chạy `./mvnw -o -q verify`. Kỳ vọng: toàn bộ test xanh, `CatalogSchemaTest` không vỡ, Hibernate `validate` khớp schema.
- [ ] **Step 5:** Commit `feat(order): order schema and status state machine`.

### Task 2: Đặt hàng

**Files:**
- Create: `backend/src/main/java/com/technest/order/OrderService.java`, `OrderController.java`, `OrderDtos.java`, `OrderCodes.java`
- Modify: `backend/src/main/java/com/technest/cart/CartService.java` (đổi `lockCart` thành `public void lockUser(long userId)`, các chỗ gọi cũ giữ nguyên hành vi)
- Test: `backend/src/test/java/com/technest/order/CheckoutTest.java`

**Interfaces:**
- Consumes: `CartService.get(userId)`, `CartService.clear(userId)`, `CartService.lockUser(userId)`; `OrderRepository`, `Order`, `OrderStatus` từ Task 1.
- Produces:
  - `OrderService.checkoutSummary(long userId): CheckoutSummary`
  - `OrderService.place(long userId, PlaceOrderRequest request): PlaceResult(OrderDetail order, boolean created)`
  - `OrderDtos.SHIPPING_FEE = 30_000L`, các record theo API contract, `OrderDtos.detail(Order order): OrderDetail`
  - `OrderCodes.next(): String`

**Thứ tự trong `place` (một transaction):**
1. Khóa user bằng `lockUser`.
2. Có đơn trùng `clientRequestId` thì trả đơn đó với `created = false`.
3. Đọc giỏ. Giỏ trống thì báo 409; có `hasIssues` thì báo 409.
4. So `expectedTotal` với tổng server tính.
5. Trừ kho có điều kiện theo `variant_id` tăng dần.
6. Lưu đơn kèm snapshot.
7. Xóa giỏ.

- [ ] **Step 1: Viết `CheckoutTest`** (Testcontainers + `RestTestClient`, tạo user và token giống `CartApiTest`)
  - `placesCodOrderAndClearsCart`:
    - Giỏ có 2 dòng; POST trả 201, `status = "CONFIRMED"`, `total = subtotal + 30000`, mã khớp `^TN[2-9A-HJKMNP-Z]{8}$`.
    - Kho mỗi biến thể giảm đúng số lượng; `GET /api/cart` rỗng.
  - `checkoutSummaryPrefillsLatestAddress`: lần đầu `defaultAddress = null`; sau một đơn, `defaultAddress` bằng địa chỉ vừa dùng.
  - `sameClientRequestIdReturnsSameOrder`: hai POST song song cùng `clientRequestId` → một 201 và một 200, cùng `code`; DB chỉ có 1 đơn; kho chỉ trừ một lần.
  - `lastUnitSoldOnce`:
    - `stock = 1`; 20 user, mỗi người có biến thể đó (số lượng 1) trong giỏ; 20 POST song song (`ExecutorService` + `CountDownLatch`).
    - Đúng 1 response 201, 19 response 409; `stock = 0`; có 1 đơn.
    - Giỏ của 19 người thua vẫn còn nguyên.
  - `overlappingOrdersDoNotDeadlock`: user A thêm v1 rồi v2, user B thêm v2 rồi v1, kho dư; chạy song song 10 vòng; mọi response là 201, không có 500.
  - `rejectsStaleTotal`: `expectedTotal` lệch 1 đồng → 409 với detail đúng; giỏ và kho không đổi.
  - `rejectsCartWithIssues`: hạ `stock` xuống dưới số lượng trong giỏ → 409; giỏ không đổi.
  - `rejectsEmptyCart`: 409 `"Giỏ hàng đang trống"`.
  - `validatesAddress`: `phone = "12345"` → 400 `"Số điện thoại không hợp lệ"`.
  - `vnpayNotYetSupported`: `paymentMethod = "VNPAY"` → 400.
  - `requiresLogin`: không có token → 401.
- [ ] **Step 2:** Chạy `./mvnw -o -q verify -Dtest=CheckoutTest`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `OrderService.place`, `checkoutSummary`, `OrderController`.
  - Trừ kho dùng `JdbcClient` với câu `update` có điều kiện; số hàng trả về khác 1 thì ném 409 (transaction rollback).
  - Controller trả `ResponseEntity.status(created ? 201 : 200)`.
- [ ] **Step 4:** Chạy `./mvnw -o -q verify`. Kỳ vọng: xanh toàn bộ.
- [ ] **Step 5:** Commit `feat(order): place COD orders with conditional stock decrement`.

### Task 3: Xem, hủy và chuyển trạng thái đơn

**Files:**
- Modify: `OrderService.java`, `OrderController.java`
- Create: `backend/src/main/java/com/technest/order/OrderAdminController.java`
- Modify: `backend/src/main/java/com/technest/common/GlobalExceptionHandler.java` (thêm handler `ObjectOptimisticLockingFailureException` → 409)
- Test: `backend/src/test/java/com/technest/order/OrderLifecycleTest.java`

**Interfaces:**
- Produces:
  - `OrderService.list(long userId, int page): OrderPage`
  - `OrderService.get(long userId, String code): OrderDetail`
  - `OrderService.cancel(long userId, String code): OrderDetail`
  - `OrderService.adminTransition(String code, OrderStatus target): OrderDetail`
- Hủy đơn:
  - gọi `transitionTo(CANCELLED)`, rồi `saveAndFlush` để xung đột `@Version` lộ ra trước;
  - sau đó cộng kho bằng `update product_variants set stock = stock + :qty where id = :id` cho từng dòng.
  - Admin chuyển sang `CANCELLED` cũng cộng kho như vậy.

- [ ] **Step 1: Viết `OrderLifecycleTest`**
  - `listsOwnOrdersNewestFirst`: user có 3 đơn → trang 0 có 3 dòng, đơn mới nhất trước; `itemCount` đúng; user khác thấy danh sách rỗng.
  - `otherUsersOrderIs404`: user B GET và cancel mã đơn của user A → 404, detail giống hệt khi gọi mã không tồn tại.
  - `cancelRestoresStock`: hủy → `status = "CANCELLED"`, `cancelledAt` khác null, `cancellable = false`, kho trở về như trước khi đặt.
  - `cancelTwiceIs409AndRestocksOnce`: hủy lần 2 → 409; kho không bị cộng lần 2.
  - `adminFlowToDelivered`: admin PATCH `SHIPPING` rồi `DELIVERED` → 200, có `shippedAt` và `deliveredAt`; khách hủy sau đó → 409.
  - `adminRejectsSkippingStates`: `CONFIRMED → DELIVERED` → 409; đích `PAID` → 400.
  - `customerCannotUseAdminEndpoint`: token khách gọi PATCH → 403.
  - `concurrentCancelAndShip`: lặp 5 lần, mỗi lần một đơn mới, khách hủy và admin chuyển `SHIPPING` song song.
    - Đúng một response 200, một response 409.
    - Kho bằng giá trị trước đặt (hủy thắng) hoặc trước đặt trừ số lượng (giao thắng), không bao giờ cộng hai lần.
- [ ] **Step 2:** Chạy `./mvnw -o -q verify -Dtest=OrderLifecycleTest`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết các method service, controller và handler như trên.
- [ ] **Step 4:** Chạy `./mvnw -o -q verify`. Kỳ vọng: xanh toàn bộ.
- [ ] **Step 5:** Commit `feat(order): order history, cancellation and admin status transitions`.

### Task 4: Trang thanh toán (frontend)

**Claude chuẩn bị trước khi giao Codex (cần mạng hoặc backend đang chạy):**
- Chạy backend mới, rồi `npm run gen:api`.
- Chạy `npx.cmd shadcn@latest add radio-group textarea alert-dialog`, sau đó kiểm tra icon trong các component mới là Phosphor.

**Files:**
- Create: `frontend/src/lib/checkout/provinces.ts`, `frontend/src/lib/checkout/schema.ts`, `frontend/src/lib/checkout/schema.test.ts`
- Create: `frontend/src/app/checkout/page.tsx`, `frontend/src/components/checkout/address-form.tsx`, `frontend/src/components/checkout/order-summary.tsx`
- Modify: `frontend/src/components/cart/cart-summary.tsx` (bỏ toast "Thanh toán sẽ có…"; nút "Đặt hàng" thành link `/checkout`, khách chưa đăng nhập thì đi `/login?next=/checkout`)

**Interfaces:**
- Produces:
  - `PROVINCES: readonly string[]`, gồm 34 tỉnh/thành sau sáp nhập 2025, theo đúng thứ tự: Hà Nội, TP. Hồ Chí Minh, Hải Phòng, Đà Nẵng, Cần Thơ, Huế, An Giang, Bắc Ninh, Cà Mau, Cao Bằng, Đắk Lắk, Điện Biên, Đồng Nai, Đồng Tháp, Gia Lai, Hà Tĩnh, Hưng Yên, Khánh Hòa, Lai Châu, Lâm Đồng, Lạng Sơn, Lào Cai, Nghệ An, Ninh Bình, Phú Thọ, Quảng Ngãi, Quảng Ninh, Quảng Trị, Sơn La, Tây Ninh, Thái Nguyên, Thanh Hóa, Tuyên Quang, Vĩnh Long.
  - `checkoutSchema` (Zod) khớp ràng buộc địa chỉ ở Global Constraints. `phone` được bỏ khoảng trắng trước khi kiểm tra.

**Hành vi trang `/checkout`:**
- **Truy cập:**
  - `status === "guest"` thì `router.replace("/login?next=/checkout")`.
  - Đang tải thì hiện skeleton đúng bố cục: form bên trái, tóm tắt đơn bên phải (`lg`); trên mobile tóm tắt nằm trên form.
- **Trạng thái giỏ:**
  - Giỏ trống thì hiện trạng thái rỗng với link "Tiếp tục mua sắm" về `/products`.
  - `cart.hasIssues` thì hiện thông báo với link "Xem lại giỏ hàng" về `/cart`; không hiện nút đặt.
- **Form:**
  - Điền sẵn từ `defaultAddress`. Tỉnh/thành dùng `Select`.
  - Phương thức thanh toán dùng `RadioGroup`, hiện chỉ có "Thanh toán khi nhận hàng (COD)" và đã chọn sẵn.
  - Ghi chú dùng `Textarea`.
  - Lỗi hiện dưới từng ô, có `aria-describedby`.
- **Tóm tắt đơn:** danh sách dòng (ảnh, tên, biến thể, `số lượng × giá`), tạm tính, phí ship, tổng.
- **Gửi đơn:**
  - `clientRequestId` tạo một lần cho mỗi lần vào trang: `useState(() => crypto.randomUUID())`.
  - Gửi kèm `expectedTotal = summary.total`. Nút bị khóa khi đang gửi và có `aria-busy`.
- **Kết quả:**
  - Thành công: đặt cache giỏ thành rỗng và invalidate query giỏ (query key trong `cart-provider.tsx`), rồi `router.replace("/account/orders/{code}?placed=1")`.
  - Lỗi 409: `toast.error(detail)`, refetch checkout summary và giỏ; giữ nguyên dữ liệu khách đã nhập.

- [ ] **Step 1: Viết `schema.test.ts`**
  - Địa chỉ hợp lệ thì pass.
  - `"0912 345 678"` pass và ra `"0912345678"`.
  - `"12345"` và `"+84912345678"` bị từ chối với thông báo `"Số điện thoại không hợp lệ"`.
  - Tỉnh không thuộc `PROVINCES` thì bị từ chối.
  - `note` dài 501 ký tự thì bị từ chối.
  - `PROVINCES.length === 34` và không có tên trùng.
- [ ] **Step 2:** Chạy `npm test -- schema`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết schema, danh sách tỉnh, trang và component theo mô tả trên.
- [ ] **Step 4:** Chạy `npm run lint && npm run typecheck && npm test`. Kỳ vọng: xanh. Claude chạy `npm run build`.
- [ ] **Step 5:** Commit `feat(frontend): checkout page with COD`.

### Task 5: Lịch sử và chi tiết đơn (frontend)

**Files:**
- Create: `frontend/src/lib/orders/status.ts`, `frontend/src/lib/orders/status.test.ts`
- Create: `frontend/src/app/account/orders/page.tsx`, `frontend/src/app/account/orders/[code]/page.tsx`
- Create: `frontend/src/components/orders/order-status-badge.tsx`, `order-timeline.tsx`, `cancel-order-button.tsx`
- Modify: `frontend/src/app/account/page.tsx` (thêm link "Đơn hàng của tôi")

**Interfaces:**
- Produces:
  - `statusLabel(status): string`, với nhãn: `PENDING_PAYMENT` "Chờ thanh toán", `PAID` "Đã thanh toán", `CONFIRMED` "Đã xác nhận", `SHIPPING` "Đang giao", `DELIVERED` "Đã giao", `CANCELLED` "Đã hủy".
  - `timelineSteps(order: OrderDetail): { label: string; at: string | null; state: "done" | "current" | "upcoming" | "cancelled" }[]`.
    - Đơn COD: "Đặt hàng" (`createdAt`) → "Đang giao" (`shippedAt`) → "Đã giao" (`deliveredAt`).
    - Đơn đã hủy: các bước đã xong, rồi một bước "Đã hủy" (`cancelledAt`), không có bước sắp tới.

**Hành vi:**
- **Truy cập:** cả hai trang chuyển khách chưa đăng nhập tới `/login?next=<đường dẫn hiện tại>`.
- **`/account/orders`:**
  - Mỗi đơn là một thẻ: mã đơn, ngày (định dạng `vi-VN`), badge trạng thái, số sản phẩm, tổng tiền, ảnh đầu tiên. Cả thẻ là link tới trang chi tiết.
  - Phân trang trước/sau bằng `?page=`.
  - Chưa có đơn thì hiện trạng thái rỗng với link về `/products`.
- **`/account/orders/[code]`:**
  - Khi có `?placed=1`: hiện khối "Đặt hàng thành công" với icon check vẽ dần bằng Motion (tắt khi `prefers-reduced-motion`), rồi `router.replace` để bỏ query. Tải lại trang thì khối này không hiện lại.
  - Nội dung: dòng thời gian, danh sách sản phẩm (link về trang sản phẩm), địa chỉ nhận hàng, ghi chú, tạm tính, phí ship, tổng.
  - `cancellable` thì hiện nút "Hủy đơn" mở `AlertDialog` để xác nhận. Hủy xong thì cập nhật dữ liệu đơn. Lỗi 409 thì toast detail và refetch.
  - Mã sai hoặc đơn của người khác (404) thì hiện "Không tìm thấy đơn hàng" với link về `/account/orders`.

- [ ] **Step 1: Viết `status.test.ts`**
  - Đủ 6 nhãn.
  - COD mới đặt: `["done", "upcoming", "upcoming"]`, trong đó bước đầu có `at = createdAt`.
  - Đang giao: `["done", "current", "upcoming"]`.
  - Đã hủy khi đang `CONFIRMED`: bước cuối là "Đã hủy" ở trạng thái `cancelled`, không có bước `upcoming`.
- [ ] **Step 2:** Chạy `npm test -- status`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết helper, trang và component.
- [ ] **Step 4:** Chạy `npm run lint && npm run typecheck && npm test`. Kỳ vọng: xanh. Claude chạy `npm run build`.
- [ ] **Step 5:** Commit `feat(frontend): order history and order detail pages`.

### Task 6: Kiểm tra trên trình duyệt và merge (Claude)

- [ ] Chạy backend và frontend; đi trọn luồng: khách thêm hàng, đăng nhập ở `/checkout`, giỏ được gộp, đặt COD, tới trang đơn có khối thành công, giỏ trống, kho trong DB giảm.
- [ ] Mở trang checkout, hạ giá một biến thể trong DB rồi bấm đặt: phải có toast giá đổi, tổng tiền cập nhật, đặt lại thì thành công.
- [ ] Hủy đơn qua `AlertDialog`: kho trong DB trở lại như cũ.
- [ ] Dùng admin chuyển `SHIPPING` rồi `DELIVERED` (gọi API): dòng thời gian cập nhật, nút hủy biến mất.
- [ ] Đổi mã đơn trên URL thành đơn của tài khoản khác: hiện "Không tìm thấy đơn hàng".
- [ ] Mobile 375px: trang checkout và trang đơn không tràn ngang, mọi nút ≥ 44px; kiểm tra thêm dark mode.
- [ ] Trả dữ liệu test trong DB về như cũ. Chạy đủ bộ kiểm tra trong `CLAUDE.md`, rồi merge `--no-ff` vào `main`.

## Ngoài phạm vi (ghi lại để không quên)

- VNPay, đơn `PENDING_PAYMENT` và job tự hủy sau 15 phút: phần 5.
- Giao diện admin quản lý đơn: phần 7. Phần này chỉ có endpoint.
- Sổ địa chỉ nhiều địa chỉ: chưa cần, vì đã điền sẵn địa chỉ đơn gần nhất.
- Đơn COD giữ kho tới khi bị hủy. Nếu có người lạm dụng (đặt nhiều đơn rồi bỏ), có thể giới hạn số đơn COD đang mở cho mỗi user.
