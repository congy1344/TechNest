# Phần 6: Flash sale Implementation Plan

> **For agentic workers:** quy trình thực thi nằm trong `CLAUDE.md` (Claude chuẩn bị mọi thứ cần mạng, Codex code, Claude review và commit). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Admin tạo chiến dịch flash sale: khung giờ, biến thể, giá sale, số suất, giới hạn mỗi người.
- Khách thấy flash sale ở trang chủ (đếm ngược, thanh "đã bán X/Y") và ở trang sản phẩm, bấm "Mua ngay" để đặt hàng giá sale (COD hoặc VNPay).
- **Không bao giờ bán quá số suất, quá tồn kho, hay quá giới hạn mỗi người**, kể cả khi hàng trăm người bấm cùng lúc.
  - Chứng minh bằng integration test 200 request song song.
  - Chứng minh thêm bằng load test k6; kết quả ghi vào README.

**Architecture:**
- **Không đi qua giỏ hàng:** flash sale là luồng "Mua ngay" một sản phẩm, tách khỏi giỏ.
  - Lý do: giá sale phụ thuộc số suất còn lại và hạn mức của từng người. Đưa vào giỏ thì giá trong giỏ có thể đổi bất cứ lúc nào.
  - `POST /api/orders` nhận thêm `flashSaleItemId` + `quantity`. Có hai trường này thì đơn được dựng từ đúng một dòng sale thay vì từ giỏ, giỏ giữ nguyên.
  - Phần địa chỉ, chống đặt trùng (`clientRequestId`), COD/VNPay, giữ hàng 15 phút dùng lại nguyên của phần 4–5.
- **Ba lớp chặn, mỗi lớp là một câu lệnh có điều kiện trong cùng transaction**, theo thứ tự khóa cố định để không deadlock (`users` → hạn mức → suất → tồn kho):
  1. **Hạn mức mỗi người:** upsert `flash_sale_usages` với điều kiện `quantity + :q <= per_user_limit`.
  2. **Số suất:** `update flash_sale_items set sold = sold + :q where id = :id and sold + :q <= quota`.
  3. **Tồn kho:** `update product_variants set stock = stock - :q where id = :id and stock >= :q`, như phần 4.

  Lớp nào trả về 0 dòng thì ném 409 và cả transaction rollback. DB còn có `CHECK (sold <= quota)` làm lưới an toàn cuối.
- **Hủy đơn** (khách hủy, admin hủy, hoặc job hết hạn VNPay) trả lại cả ba: tồn kho, `sold`, hạn mức. Đơn biết dòng nào là hàng flash nhờ cột `order_items.flash_sale_item_id`.
- **Hiển thị:**
  - Dữ liệu flash sale lấy phía client qua endpoint công khai, refetch mỗi 15 giây. Lý do: trang sản phẩm đang được cache 30 giây, còn số suất đổi liên tục.
  - Đồng hồ đếm ngược tính ở client từ `endsAt` / `startsAt`.

**Tech Stack:** Spring Boot, `JdbcClient`, Flyway, Testcontainers; k6 chạy bằng Docker image `grafana/k6` (không cài gì lên máy); Next.js 16, TanStack Query, Motion.

**Spec:** `docs/superpowers/specs/2026-11-10-technest-design.md` (mục 4 Trang chủ, Admin › Flash sale; bài toán 1), `docs/plans/04-orders.md`, `docs/plans/05-vnpay.md`, `docs/design-system.md`

## Global Constraints

- Nhánh `feat/flash-sale` từ `main`; commit theo task, Conventional Commits + trailer `Co-Authored-By`.
- **Một chiến dịch:**
  - `endsAt > startsAt`, dài tối đa 7 ngày, `endsAt` phải sau thời điểm tạo;
  - có 1–20 dòng, mỗi dòng một biến thể khác nhau;
  - `0 < salePrice < giá gốc của biến thể`;
  - `1 ≤ quota ≤ tồn kho hiện tại`;
  - `1 ≤ perUserLimit ≤ 5`.
- Một biến thể không được nằm trong hai chiến dịch có khung giờ chồng nhau. Kiểm tra khi tạo, khóa các dòng `product_variants` liên quan (`for update`) để hai admin tạo cùng lúc không lọt.
- **"Đang diễn ra"** nghĩa là `startsAt <= now < endsAt`. Giờ lấy từ bean `Clock`.
- Số lượng mỗi lần mua flash từ 1 đến `perUserLimit`.
- **Lỗi `ProblemDetail` tiếng Việt:**
  - flash sale chưa bắt đầu hoặc đã kết thúc → 409 `"Flash sale chưa bắt đầu hoặc đã kết thúc"`;
  - vượt hạn mức → 409 `"Bạn chỉ được mua tối đa N sản phẩm trong flash sale này"`;
  - hết suất → 409 `"Đã hết suất flash sale"`;
  - hết tồn kho → 409 `"Sản phẩm đã hết hàng"`;
  - không thấy dòng sale → 404 `"Không tìm thấy sản phẩm flash sale"`;
  - `expectedTotal` lệch → 409 như phần 4;
  - lỗi khi admin tạo chiến dịch → 400 / 409 với thông báo cụ thể theo từng ràng buộc ở trên.
- **Phân quyền:** `GET /api/catalog/flash-sales` công khai (nằm dưới `GET /api/catalog/**`); `POST /api/admin/flash-sales` cần `ADMIN`.
- **Frontend:** chỉ dùng token màu; chữ tiếng Việt; vùng bấm ≥ 44px; `formatVnd`; tôn trọng `prefers-reduced-motion`.

## API contract

| Method | Path | Body / query | Trả về |
|---|---|---|---|
| POST | `/api/admin/flash-sales` | `CreateFlashSale` | 201 `FlashSale` |
| GET | `/api/catalog/flash-sales` | | `FlashSale[]` (đang diễn ra và sắp bắt đầu trong 24 giờ tới, sắp theo `startsAt`) |
| GET | `/api/checkout?flashSaleItemId=&quantity=` | | `CheckoutSummary`, trong đó `cart` chỉ có một dòng giá sale |
| POST | `/api/orders` | `PlaceOrderRequest` thêm `flashSaleItemId: number \| null`, `quantity: number \| null` | như phần 4 |

- `CreateFlashSale = { name, startsAt, endsAt, items: [{ variantId, salePrice, quota, perUserLimit }] }`.
- `FlashSale = { id, name, startsAt, endsAt, status: "ACTIVE" | "UPCOMING", items: FlashSaleItem[] }`.
- `FlashSaleItem = { id, variantId, productSlug, productName, variantName, thumbnailUrl, originalPrice, salePrice, quota, sold, perUserLimit }`.
- Ở `GET /api/checkout` chế độ flash:
  - `CartItem.price` là giá sale, `compareAtPrice` là giá gốc;
  - `maxQuantity` = hạn mức còn lại của user, chặn thêm bởi số suất còn lại và tồn kho;
  - `issue` khác `null` khi hết suất hoặc hết hàng;
  - `defaultAddress` như phần 4.

## Review Focus

1. **200 người cùng bấm "Mua ngay" khi chỉ có 10 suất:** đúng 10 đơn, `sold = 10`, tồn kho giảm đúng 10, không có lỗi 500 hay deadlock. Test ở Task 2 và k6 ở Task 3.
2. **Một người mở 20 tab bấm cùng lúc** (mỗi tab một `clientRequestId`, giới hạn 2): đúng 2 đơn thành công, còn lại 409 hạn mức. Test ở Task 2.
3. **Số suất lớn hơn tồn kho thật** (tồn kho bị bán qua giỏ thường trong lúc sale): tồn kho chặn trước, không âm, `sold` không tăng cho đơn thất bại. Test ở Task 2.
4. **Hủy đơn flash** (khách hủy, hoặc đơn VNPay hết hạn): suất, hạn mức và tồn kho được trả đúng một lần; người đó mua lại được. Test ở Task 2.
5. **Bấm "Mua ngay" đúng giây flash sale kết thúc, hoặc trước khi bắt đầu:** 409 rõ ràng, không bán giá sale ngoài khung giờ. Giao diện chuyển trạng thái khi đồng hồ về 0 mà không cần tải lại trang. Test ở Task 2 và Task 4.

---

### Task 1: Schema và admin tạo chiến dịch

**Files:**
- Create: `backend/src/main/resources/db/migration/V10__flash_sale.sql`
- Create: `backend/src/main/java/com/technest/flashsale/FlashSaleService.java`, `FlashSaleAdminController.java`, `FlashSaleController.java`, `FlashSaleDtos.java`
- Test: `backend/src/test/java/com/technest/flashsale/FlashSaleAdminTest.java`

**Migration `V10__flash_sale.sql`:**
- `flash_sales`:
  - `id bigserial pk`, `name varchar(100) not null`;
  - `starts_at`, `ends_at` kiểu `timestamptz not null`, `check (ends_at > starts_at)`;
  - `created_at timestamptz not null default now()`.
- `flash_sale_items`:
  - `id bigserial pk`, `flash_sale_id … references flash_sales on delete cascade`, `variant_id … references product_variants`;
  - `sale_price bigint check (> 0)`, `quota int check (> 0)`;
  - `sold int not null default 0 check (sold >= 0 and sold <= quota)`;
  - `per_user_limit int check (between 1 and 5)`;
  - `unique (flash_sale_id, variant_id)`, index trên `variant_id`.
- `flash_sale_usages`:
  - `flash_sale_item_id … references flash_sale_items on delete cascade`, `user_id … references users`;
  - `quantity int not null check (quantity >= 0)`;
  - primary key `(flash_sale_item_id, user_id)`.
- `alter table order_items add flash_sale_item_id bigint references flash_sale_items`.

**Interfaces:**
- Produces:
  - `FlashSaleService.create(CreateFlashSale request): FlashSale`
  - `FlashSaleService.listCurrent(): List<FlashSale>`
  - `FlashSaleService.findActiveItem(long itemId, Instant now): ActiveItem`, với `ActiveItem(long itemId, long variantId, long salePrice, long originalPrice, int quota, int sold, int perUserLimit)`. Không thấy thì 404; ngoài khung giờ thì 409.
  - Các record theo API contract trong `FlashSaleDtos`.

- [ ] **Step 1: Viết `FlashSaleAdminTest`**
  - `adminCreatesSale`: 201; body có `status` (`"ACTIVE"` khi `startsAt` ở quá khứ gần), `sold = 0`, `originalPrice` đúng giá biến thể.
  - `listShowsActiveAndUpcomingOnly`:
    - đang diễn ra → có, `ACTIVE`;
    - bắt đầu sau 2 giờ → có, `UPCOMING`;
    - bắt đầu sau 2 ngày → không có;
    - đã kết thúc → không có.
    - Gọi không cần token.
  - `rejectsInvalidSales`, mỗi trường hợp 400 hoặc 409 kèm thông báo:
    - `endsAt <= startsAt`, hoặc dài hơn 7 ngày;
    - `salePrice >= giá gốc`;
    - `quota > tồn kho`;
    - `perUserLimit = 6`;
    - trùng biến thể trong cùng request;
    - 0 dòng.
  - `rejectsOverlappingSaleForSameVariant`: chiến dịch thứ hai chồng giờ với cùng biến thể → 409; khác biến thể thì được.
  - `customerCannotCreate`: token khách → 403.
- [ ] **Step 2:** Codex chạy `./mvnw -o -q test-compile`; Claude chạy `./mvnw -q verify -Dtest=FlashSaleAdminTest`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết migration, service, hai controller.
- [ ] **Step 4:** Claude chạy `./mvnw -q verify`. Kỳ vọng: xanh toàn bộ.
- [ ] **Step 5:** Commit `feat(flashsale): campaign schema, admin creation and public listing`.

### Task 2: Mua flash sale không oversell

**Files:**
- Modify: `order/OrderDtos.java`: `PlaceOrderRequest` thêm `flashSaleItemId`, `quantity`, cả hai nullable.
- Modify: `order/OrderService.java`:
  - `checkoutSummary(userId, flashSaleItemId, quantity)`;
  - `place` rẽ nhánh flash (thứ tự 1–3 ở Architecture), tạo `OrderItem` có `flashSaleItemId` và giá sale;
  - không đụng giỏ.
- Modify: `order/OrderItem.java`: thêm field `flashSaleItemId` (nullable).
- Modify: `order/OrderService.java`, chỗ hoàn kho khi `CANCELLED`: dòng có `flashSaleItemId` thì trừ `sold` và trừ hạn mức, cùng chỗ cộng tồn kho.
- Modify: `order/OrderController.java`: `GET /api/checkout` nhận thêm hai query param tùy chọn.
- Test: `backend/src/test/java/com/technest/flashsale/FlashSalePurchaseTest.java`

**Interfaces:**
- Consumes: `FlashSaleService.findActiveItem` (Task 1); `CartService.lockUser`; luồng `place`, `transition` của phần 4–5.
- Produces: `POST /api/orders` chế độ flash, `GET /api/checkout` chế độ flash.

- [ ] **Step 1: Viết `FlashSalePurchaseTest`** (tạo sale bằng API admin như Task 1, user bằng register)
  - `buysAtSalePriceWithoutTouchingCart`:
    - user có sẵn một dòng khác trong giỏ; mua flash 1 sản phẩm → 201;
    - `unitPrice = salePrice`, `total = salePrice + 30000`;
    - `sold = 1`, tồn kho −1;
    - giỏ vẫn còn dòng cũ.
  - `checkoutSummaryForFlashItem`: `cart.items` có đúng 1 dòng, `price = salePrice`, `compareAtPrice = giá gốc`, `total` đúng, `maxQuantity` đúng theo hạn mức.
  - `twoHundredBuyersTenSlots`:
    - `quota = 10`, tồn kho 50, 200 user mỗi người mua 1, chạy song song (`ExecutorService` 200 luồng + `CountDownLatch`).
    - Đúng 10 response 201, 190 response 409 `"Đã hết suất flash sale"`, không có 5xx.
    - `sold = 10`, tồn kho = 40, có 10 đơn, tổng hạn mức đã dùng = 10.
  - `oneUserManyTabs`: `perUserLimit = 2`, quota 10; một user gửi 20 request song song (mỗi request một `clientRequestId`) → đúng 2 response 201, còn lại 409 hạn mức; `sold = 2`.
  - `stockBindsBeforeQuota`: `quota = 10` nhưng hạ tồn kho xuống 3 bằng SQL; 20 user song song → đúng 3 response 201; tồn kho = 0; `sold = 3`.
  - `outsideWindowIs409`: sale bắt đầu sau 1 giờ → 409; sửa `ends_at` về quá khứ → 409; `sold` không đổi.
  - `limitAndQuantityValidation`: `quantity = 3` khi giới hạn 2 → 409 hạn mức; `quantity = 0` → 400.
  - `cancelReturnsSlotOnce`:
    - mua đủ hạn mức, rồi hủy một đơn → `sold` −1, hạn mức −1, tồn kho +1;
    - hủy lần hai → 409 và không trả thêm;
    - mua lại được 1.
  - `expiredVnpayFlashOrderReturnsSlot`: mua flash bằng VNPay, sửa `payment_expires_at` về quá khứ, gọi `cancelExpired` → `sold` và hạn mức được trả.
  - `replayedRequestDoesNotDoubleCount`: hai request song song cùng `clientRequestId` → một response 201, một response 200; `sold = 1`.
- [ ] **Step 2:** Codex chạy `./mvnw -o -q test-compile`; Claude chạy `./mvnw -q verify -Dtest=FlashSalePurchaseTest`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết code như trên. Các câu lệnh có điều kiện dùng `JdbcClient`; số dòng trả về khác 1 thì ném `ApiException` 409.
- [ ] **Step 4:** Claude chạy `./mvnw -q verify`. Kỳ vọng: xanh toàn bộ, kể cả test phần 4–5.
- [ ] **Step 5:** Commit `feat(flashsale): oversell-proof flash sale purchase`.

### Task 3: Load test k6 và README

**Files:**
- Create: `load-test/flash-sale.js`, `load-test/README.md`
- Modify: `README.md`: thêm mục "Flash sale không oversell", gồm cách chống, test, bảng kết quả k6, lệnh chạy lại.

**Kịch bản `flash-sale.js`:**
- `BASE_URL` mặc định `http://host.docker.internal:8081`. Admin lấy từ biến môi trường `ADMIN_EMAIL` / `ADMIN_PASSWORD`, không hard-code.
- **`setup()`:**
  - Đăng nhập admin; đặt tồn kho đủ bằng cách chọn một biến thể có tồn kho ≥ 100.
  - Tạo sale bắt đầu ngay, `quota = 100`, `perUserLimit = 1`.
  - Đăng ký `USERS` tài khoản (mặc định 500, email `k6-<runId>-<n>@loadtest.local`), trả về danh sách token.
- **Kịch bản chính:** `scenarios.rush` kiểu `shared-iterations`, 500 VU × 1 lần. Mỗi VU:
  - `GET /api/checkout?flashSaleItemId=…&quantity=1` để lấy `total`;
  - rồi `POST /api/orders` COD.
  - `check`: status ∈ {201, 409}.
- **Metric:** `Counter` riêng cho số 201 và số 409.
- **`teardown()`:** đọc `GET /api/catalog/flash-sales` để lấy `sold`.
- **Threshold:**
  - `orders_created == 100` (dùng `count==100`);
  - `http_req_failed` chỉ tính 5xx: đặt `responseCallback: http.expectedStatuses(200, 201, 409)`, threshold `rate==0`;
  - `p(95)` của `POST /api/orders` < 2000 ms.
- **Lệnh chạy (ghi vào `load-test/README.md`):**

  ```bash
  docker run --rm -i -e ADMIN_EMAIL -e ADMIN_PASSWORD grafana/k6:<bản cụ thể> run - < load-test/flash-sale.js
  ```

  Claude chọn đúng phiên bản image khi chạy.

- [ ] **Step 1:** Codex viết script và tài liệu (không chạy được vì cần mạng/Docker).
- [ ] **Step 2:** Claude pull image, chạy backend, chạy k6 trên DB dev. Kỳ vọng: threshold đều đạt, `sold = 100`, tồn kho giảm đúng 100.
- [ ] **Step 3:** Claude ghi kết quả thật (số request, 201/409, p95, thời gian chạy, cấu hình máy) vào `README.md`, rồi dọn dữ liệu k6 khỏi DB dev (user `@loadtest.local`, đơn, chiến dịch; trả tồn kho).
- [ ] **Step 4:** Commit `test(flashsale): k6 load test and README results`.

### Task 4: Giao diện flash sale

**Claude chuẩn bị:** chạy backend mới, `npm run gen:api`.

**Files:**
- Modify: `frontend/src/lib/orders/countdown.ts` và test: `formatRemaining` hiển thị giờ khi ≥ 1 giờ (`"1:02:03"`); dưới 1 giờ giữ `"mm:ss"` như cũ.
- Create: `frontend/src/lib/flash-sale/use-flash-sales.ts`
  - Hook TanStack Query cho `GET /api/catalog/flash-sales`: `refetchInterval: 15_000`, refetch khi một mốc `startsAt`/`endsAt` trôi qua.
  - `findFlashItem(sales, variantId)`: trả dòng `ACTIVE` của biến thể đó, không có thì `null`.
- Create: `frontend/src/lib/flash-sale/flash-sale.test.ts`
- Create: `frontend/src/components/flash-sale/flash-sale-section.tsx` (trang chủ):
  - tiêu đề "Flash sale", đồng hồ tới `endsAt` (đang diễn ra) hoặc "Bắt đầu sau" tới `startsAt`;
  - lưới thẻ: ảnh, tên, giá sale, giá gốc gạch ngang, `-X%`, thanh "Đã bán X/Y" (Motion animate width, tắt khi reduced motion), hết suất thì "Đã hết suất";
  - thẻ link tới trang sản phẩm `?variant=`;
  - không có sale thì không render gì.
- Create: `frontend/src/components/flash-sale/flash-sale-box.tsx` (trong buy box trang sản phẩm, theo biến thể đang chọn):
  - giá sale, đồng hồ, thanh tiến độ, "Mỗi khách tối đa N";
  - nút "Mua ngay giá sốc" dẫn tới `/checkout?flashSaleItemId=…&quantity=1`; khách chưa đăng nhập đi qua `/login?next=…`;
  - hết suất hoặc hết giờ thì nút bị khóa kèm lý do.
- Modify: `frontend/src/app/page.tsx`: chèn `FlashSaleSection` ngay dưới hero.
- Modify: `frontend/src/components/product/buy-box.tsx`: hiện `FlashSaleBox` khi `findFlashItem` khác `null`.
- Modify: `frontend/src/app/checkout/page.tsx`:
  - đọc `flashSaleItemId` và `quantity` từ URL, truyền vào query và body;
  - chế độ flash thì không đụng cache giỏ khi đặt xong;
  - stepper số lượng 1..`maxQuantity`;
  - lỗi 409 thì toast + refetch như cũ.

**Interfaces:**
- Produces:
  - `useFlashSales(): UseQueryResult<FlashSale[]>`
  - `findFlashItem(sales: FlashSale[] | undefined, variantId: number): FlashSaleItem | null`
  - `soldPercent(item): number`, trong khoảng 0–100, làm tròn xuống.

- [ ] **Step 1: Viết test**
  - `countdown.test.ts` thêm: `formatRemaining(3_723_000) = "1:02:03"`; các case cũ giữ nguyên.
  - `flash-sale.test.ts`:
    - `findFlashItem` chỉ trả dòng của sale `ACTIVE`, bỏ `UPCOMING`;
    - `variantId` lạ hoặc `sales` là `undefined` → `null`;
    - `soldPercent({sold: 3, quota: 7}) = 42`;
    - `soldPercent({sold: 7, quota: 7}) = 100`.
- [ ] **Step 2:** Chạy `npm test`. Kỳ vọng: FAIL ở các test mới.
- [ ] **Step 3:** Viết code theo mô tả trên.
- [ ] **Step 4:** Chạy `npm run lint && npm run typecheck && npm test`. Kỳ vọng: xanh. Claude chạy `npm run build`.
- [ ] **Step 5:** Commit `feat(frontend): flash sale section, product box and buy-now checkout`.

### Task 5: Kiểm tra trên trình duyệt và merge (Claude)

- [ ] Tạo một sale qua API admin (đang diễn ra, có một biến thể quota 3, giới hạn 1).
- [ ] Trang chủ: hiện mục Flash sale, đồng hồ chạy, thanh "Đã bán 0/3".
- [ ] Trang sản phẩm: khối flash hiện đúng biến thể; đổi sang biến thể khác thì khối biến mất.
- [ ] Mua ngay bằng COD: đơn giá sale, giỏ cũ vẫn còn, thanh tiến độ lên 1/3 sau lần refetch.
- [ ] Mua lần hai cùng tài khoản: báo hạn mức. Hủy đơn đầu: mua lại được.
- [ ] Sửa `ends_at` về vài giây tới: đồng hồ về 0 thì khối flash chuyển trạng thái, không cần tải lại trang.
- [ ] Mobile 375px: không tràn ngang, nút ≥ 44px; kiểm tra thêm dark mode.
- [ ] Dọn dữ liệu test, chạy đủ bộ kiểm tra trong `CLAUDE.md`, merge `--no-ff` vào `main`.

## Ngoài phạm vi

- **Giao diện admin quản lý flash sale** (danh sách, sửa, xóa): phần 7. Phần này chỉ có API tạo.
- **Đặt hàng flash qua giỏ:** cố ý không làm (lý do ở mục Architecture).
- **Hàng đợi hoặc cache Redis cho flash sale lưu lượng rất lớn:** câu lệnh có điều kiện trên PostgreSQL đủ cho quy mô này. Số liệu k6 sẽ cho biết giới hạn thực tế. Ghi nhận trong README như hướng mở rộng.
