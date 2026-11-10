# Phần 3: Giỏ hàng Implementation Plan

> **For agentic workers:** quy trình thực thi nằm trong `CLAUDE.md` (Claude chuẩn bị mọi thứ cần mạng, Codex code, Claude review và commit). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Khách chưa đăng nhập vẫn thêm được hàng vào giỏ (lưu ở trình duyệt). Khi đăng nhập, giỏ đó gộp vào giỏ trên server.
- Đã đăng nhập thì giỏ đồng bộ giữa các thiết bị.
- Có mini cart dạng drawer và trang `/cart`. Thao tác trên giỏ phản hồi ngay nhờ cập nhật lạc quan (optimistic update).

**Architecture:**
- **Lưu trữ:** mỗi user một giỏ, lưu trong bảng `cart_items` (khóa chính `(user_id, variant_id)`), không cần bảng `carts`.
- **Ghi dữ liệu:** dùng upsert nguyên tử của PostgreSQL (`INSERT … ON CONFLICT DO UPDATE`), nên hai tab cùng thêm một sản phẩm không gây lỗi trùng khóa.
- **Giá luôn do server tính** từ DB; client chỉ gửi `variantId` và `quantity`.
- **Giỏ của khách vãng lai:** chỉ lưu `[{variantId, quantity}]` trong `localStorage`. Để hiển thị, frontend gọi endpoint công khai `preview`, nên cả hai loại giỏ dùng chung một kiểu `Cart` và chung giao diện.
- **Tầng client:** TanStack Query lo cache, mutation và optimistic update.
- **Tồn kho:** chưa giữ hàng ở bước này, việc đó thuộc phần 4. Giỏ chỉ kiểm tra tồn kho tại thời điểm thêm hoặc sửa, và cảnh báo khi tồn kho giảm xuống dưới số lượng trong giỏ.

**Tech Stack:** Spring Boot, `JdbcClient`, Flyway, Testcontainers; Next.js 16, `@tanstack/react-query`, shadcn `Sheet`, sonner.

**Spec:** `docs/superpowers/specs/2026-11-10-technest-design.md` (mục 4: Giỏ hàng), `docs/design-system.md`

## Global Constraints

- Nhánh `feat/cart` từ `main`; commit theo task, Conventional Commits + trailer `Co-Authored-By`.
- Số lượng mỗi dòng từ 1 đến 10 (`MAX_PER_LINE = 10`), không vượt tồn kho. Giỏ tối đa 50 dòng.
- Lỗi trả `ProblemDetail` tiếng Việt:
  - biến thể không tồn tại → 404 `"Không tìm thấy sản phẩm"`;
  - hết hàng → 409 `"Sản phẩm đã hết hàng"`;
  - vượt tồn kho → 409 `"Chỉ còn N sản phẩm"`;
  - ngoài khoảng 1–10 → 400 `"Số lượng phải từ 1 đến 10"`;
  - quá 50 dòng → 409 `"Giỏ hàng tối đa 50 sản phẩm"`.
- `/api/cart/**` bắt buộc đăng nhập; `POST /api/catalog/cart/preview` công khai.
- Khóa `localStorage` là `technest.cart.v1`; chỉ lưu `variantId` và `quantity`, không lưu giá.
- Frontend chỉ dùng token màu; chữ trên giao diện bằng tiếng Việt; vùng bấm tối thiểu 44px.

## API contract

| Method | Path | Body | Trả về |
|---|---|---|---|
| GET | `/api/cart` | | `Cart` |
| PUT | `/api/cart/items/{variantId}` | `{quantity}` | `Cart` (đặt đúng số lượng, idempotent) |
| DELETE | `/api/cart/items/{variantId}` | | `Cart` (không có dòng đó thì vẫn 200) |
| POST | `/api/cart/merge` | `{items: [{variantId, quantity}]}` | `Cart` |
| POST | `/api/catalog/cart/preview` | `{items: [{variantId, quantity}]}` | `Cart` (không lưu gì) |

- `Cart = { items: CartItem[], subtotal, totalQuantity, hasIssues: boolean }`.
- `CartItem = { variantId, sku, productSlug, productName, variantName, thumbnailUrl, price, compareAtPrice: number | null, quantity, stock, maxQuantity, issue: "OUT_OF_STOCK" | "INSUFFICIENT_STOCK" | null }`.
  - `maxQuantity` = `min(10, stock)`.
  - `issue` khác `null` khi `stock = 0` hoặc `quantity > stock`; `hasIssues` là OR của mọi dòng.
  - `subtotal` = tổng `price × quantity` của các dòng không có `issue`.
- Thứ tự dòng: sản phẩm thêm mới nhất nằm trên (`added_at desc`). Riêng `preview` giữ nguyên thứ tự gửi lên.
- `merge`: cộng số lượng với dòng đang có, chặn trên ở `min(10, stock)`. Biến thể lạ hoặc hết hàng thì bỏ qua (không báo lỗi), vì giỏ vãng lai có thể đã cũ.
- `preview`: bỏ qua biến thể lạ; giữ dòng hết hàng nhưng gắn `issue`, để giao diện báo cho khách biết.

## Review Focus

1. **`localStorage` hỏng hoặc bị sửa tay** (không phải JSON, `quantity` âm hoặc bằng 999, `variantId` là chuỗi, trùng `variantId`): đọc ra phải sạch (bỏ dòng sai, gộp dòng trùng, ép về khoảng 1–10), không làm sập trang. Test ở Task 2.
2. **Hai request cùng thêm một biến thể** (hai tab, bấm đúp): không bị lỗi 500 do trùng khóa, và kết quả là một dòng duy nhất. Test ở Task 1 (10 request song song).
3. **Gộp giỏ chạy hai lần** (StrictMode mount effect hai lần, hoặc đăng nhập ở hai tab) làm số lượng bị nhân đôi: phía client phải gộp các lần gọi đồng thời thành một, và xóa giỏ vãng lai ngay sau khi gộp thành công. Test ở Task 2.
4. **Tồn kho giảm sau khi đã thêm vào giỏ:** dòng đó hiện cảnh báo, không được tính vào tạm tính, và nút "Đặt hàng" bị vô hiệu cho tới khi khách sửa. Test ở Task 1 (cờ `issue`) và kiểm tra trên trình duyệt ở Task 4.
5. **Đăng xuất hoặc đổi tài khoản:** giỏ của người trước không được hiện lại. Cache của TanStack Query bị xóa khi `status` đổi. Kiểm tra trên trình duyệt ở Task 4.

---

### Task 0: Hiệu ứng chuyển động và bộ icon (làm trước để giao diện giỏ dùng luôn)

**Quyết định** (tìm hiểu ngày 2026-11-10, số sao GitHub và phiên bản npm lấy thực tế):
- **Chuyển trang:** dùng `<ViewTransition>` có sẵn trong React 19.3 / Next 16, không cần thêm thư viện. Cài skill `vercel-react-view-transitions` của Vercel để làm đúng mẫu.
- **Hiệu ứng trong trang:** dùng `motion` (Motion for React, 35k sao, MIT, bản 14.12) cho thêm/xóa dòng giỏ hàng (`AnimatePresence` + `layout`), badge nảy và drawer.
- **Icon:** đổi từ Lucide sang **Phosphor** (`@phosphor-icons/react` 2.1, MIT).
  - Lucide là mặc định của shadcn, nên dùng nó dễ trông giống template.
  - Phosphor có 6 độ đậm trong cùng một bộ, vì vậy trạng thái được chọn hay đang active dùng `fill`/`duotone` mà vẫn đồng nhất.
  - shadcn hỗ trợ `iconLibrary: "phosphor"`, nên icon bên trong các component cũng đổi theo.
- **Không dùng** (cố ý):
  - GSAP: mạnh cho trang kể chuyện theo cuộn, quá nặng cho một shop.
  - Lenis: cuộn mượt kiểu "chiếm quyền" thanh cuộn, hại accessibility và tạo cảm giác trễ khi mua sắm.
  - react-spring, auto-animate: trùng chức năng với Motion.
  - Magic UI: chỉ cân nhắc 1–2 component (Number Ticker, Shine Border) cho flash sale ở phần 6.

**Files:**
- Claude:
  - `npm i motion @phosphor-icons/react`;
  - đổi `components.json` → `"iconLibrary": "phosphor"`;
  - thêm lại các component shadcn đang dùng bằng `--overwrite`, rồi xem diff để chỉ giữ thay đổi về icon;
  - cài skill view transitions (cần người dùng đồng ý vì là code bên thứ ba);
  - sau khi Codex làm xong thì `npm uninstall lucide-react`.
- Create: `frontend/src/lib/motion.ts` (`durations` = `{fast: 0.15, base: 0.25, slow: 0.4}`, `easeOutSoft` = `[0.2, 0.8, 0.2, 1]`, khớp token CSS)
- Modify: mọi file đang import `lucide-react` (đổi sang Phosphor; trong server component import từ `@phosphor-icons/react/ssr` nếu bản cài có đường dẫn đó), `frontend/src/components/catalog/product-card.tsx`, `frontend/src/components/product/gallery.tsx`, `frontend/src/app/globals.css`, `docs/design-system.md` (thêm mục Icon và Chuyển động)

- [ ] **Step 1 (Codex): đổi icon**
  - Mặc định `weight="regular"`, cỡ 20px khi đi cùng chữ, 24px khi đứng riêng.
  - Trạng thái chọn hoặc active dùng `weight="fill"`; ô danh mục và trạng thái rỗng dùng `weight="duotone"`.
  - Icon chỉ để trang trí thì có `aria-hidden`.
- [ ] **Step 2 (Codex): view transitions**
  - Ảnh của `ProductCard` và ảnh đầu của `Gallery` dùng chung `name` `product-image-{slug}`, nên khi mở chi tiết ảnh sẽ biến hình liền mạch.
  - Lưới `/products` crossfade từ skeleton sang nội dung.
  - `globals.css` tắt mọi `::view-transition-*` khi `prefers-reduced-motion: reduce`.
- [ ] **Step 3 (Claude):** `npm run lint && npm run typecheck && npm test && npm run build` → PASS; `grep -r lucide-react src` rỗng. Kiểm tra trên trình duyệt: click thẻ sản phẩm thấy ảnh biến hình. Commit `feat(frontend): phosphor icons, motion and view transitions`.

### Task 1: API giỏ hàng (backend)

**Files:**
- Create: `backend/src/main/resources/db/migration/V7__cart.sql`
- Create: `backend/src/main/java/com/technest/cart/{CartController.java, CartPreviewController.java, CartService.java, CartDtos.java}`
- Modify: `backend/src/main/java/com/technest/config/SecurityConfig.java` (`permitAll` cho `POST /api/catalog/cart/preview`)
- Test: `backend/src/test/java/com/technest/cart/CartApiTest.java`

**Interfaces:**
- Produces:
  - `CartService.get(long userId): Cart`;
  - `setQuantity(long userId, long variantId, int quantity): Cart`;
  - `remove(long userId, long variantId): Cart`;
  - `merge(long userId, List<CartLine> lines): Cart`;
  - `preview(List<CartLine> lines): Cart`;
  - record `CartLine(long variantId, int quantity)`.

  Phần 4 (đặt hàng) sẽ dùng `get` và `clear(long userId)`.
- User id lấy từ claim `sub` của JWT (`@AuthenticationPrincipal Jwt jwt` → `Long.parseLong(jwt.getSubject())`).

- [ ] **Step 1 (Codex): test `CartApiTest`.** Mỗi test đăng ký một user mới. Lấy biến thể có tồn kho ≥ 5 bằng truy vấn trên seed; tự tạo biến thể tồn kho 2 và tồn kho 0 bằng `JdbcClient` (gắn vào một sản phẩm seed, SKU riêng của test).
  - `requiresAuth`: `GET /api/cart` không kèm token → 401.
  - `setGetRemove`:
    - PUT quantity 2 → `totalQuantity` = 2 và `subtotal` = `price × 2`;
    - PUT lại quantity 3 → vẫn 1 dòng, quantity = 3;
    - DELETE → `items` rỗng;
    - DELETE lần nữa → 200.
  - `validation`:
    - quantity 0 và 11 → 400;
    - biến thể `999999999` → 404;
    - biến thể tồn kho 0 → 409 `"Sản phẩm đã hết hàng"`;
    - quantity 3 với biến thể tồn kho 2 → 409 `"Chỉ còn 2 sản phẩm"`.
  - `pricesComeFromDatabase`: body PUT gửi thừa `{"quantity":1,"price":1}` → `price` trả về bằng giá trong DB.
  - `concurrentAddsDoNotFail`: 10 PUT song song (cùng user, cùng biến thể, quantity 1) → tất cả 200, giỏ có đúng 1 dòng.
  - `mergeSumsAndCaps`:
    - đã có dòng A quantity 4; merge `[{A, 9}, {biến thể tồn kho 2, 5}, {999999999, 1}, {biến thể tồn kho 0, 1}]`;
    - kết quả: A = 10 (chặn trên), biến thể tồn kho 2 = 2, hai dòng còn lại bị bỏ qua.
  - `stockDropFlagsIssue`:
    - PUT quantity 2 vào biến thể tồn kho 2, rồi `update stock = 1`;
    - GET → `issue` = `"INSUFFICIENT_STOCK"`, `hasIssues` = true, dòng đó không tính vào `subtotal`.
  - `cartsAreIsolated`: user B không thấy dòng của user A.
  - `previewIsPublic`:
    - không kèm token, gửi `[{A, 2}, {999999999, 1}, {tồn kho 0, 1}]` → 200;
    - có 2 dòng (A và dòng hết hàng có `issue` = `"OUT_OF_STOCK"`), thứ tự giữ nguyên như khi gửi.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3 (Codex): code**
  - `V7__cart.sql`: `cart_items` gồm:
    - `user_id bigint not null references users on delete cascade`;
    - `variant_id bigint not null references product_variants on delete cascade`;
    - `quantity int not null check (quantity between 1 and 10)`;
    - `added_at timestamptz not null default now()`;
    - `primary key (user_id, variant_id)`.
  - `setQuantity`:
    - kiểm tra khoảng 1–10;
    - đọc biến thể (404), kiểm tra tồn kho (409);
    - đếm số dòng nếu đây là dòng mới (409 khi đã có 50 dòng);
    - `insert … on conflict (user_id, variant_id) do update set quantity = excluded.quantity` (giữ nguyên `added_at` cũ).
  - `merge`:
    - một transaction, mỗi dòng hợp lệ chạy `insert … on conflict do update set quantity = least(cart_items.quantity + excluded.quantity, 10, :stock)`;
    - dòng mới cũng bị chặn ở `least(:qty, 10, :stock)`.
  - Đọc giỏ bằng một câu SQL join `product_variants`, `products` và ảnh đầu tiên.
  - `CartController` (`/api/cart`) và `CartPreviewController` (`/api/catalog/cart/preview`) dùng chung `CartService`.
  - Thêm `@Schema(nullable = true)` cho `compareAtPrice` và `issue`.
- [ ] **Step 4:** `./mvnw -q verify` → PASS. Commit `feat(cart): cart api with atomic upserts, merge and preview`.

### Task 2: Trạng thái giỏ hàng (frontend)

**Files:**
- Claude: `npm i @tanstack/react-query`; chạy backend, `npm run gen:api`.
- Create: `frontend/src/lib/cart/guest-cart.ts`, `frontend/src/lib/cart/guest-cart.test.ts`
- Create: `frontend/src/lib/cart/optimistic.ts`, `frontend/src/lib/cart/optimistic.test.ts`
- Create: `frontend/src/lib/cart/cart-provider.tsx`, `frontend/src/lib/cart/merge.ts`, `frontend/src/lib/cart/merge.test.ts`
- Create: `frontend/src/components/query-provider.tsx`
- Modify: `frontend/src/app/layout.tsx` (bọc `QueryProvider` bên ngoài `AuthProvider`, rồi tới `CartProvider`)

**Interfaces:**
- Produces:
  - `readGuestCart(storage: Storage): CartLine[]`, `writeGuestCart(storage, lines)`, `addGuestLine(lines, variantId, qty): CartLine[]` (cộng dồn, chặn ở 10), `setGuestLine(lines, variantId, qty)`, `removeGuestLine(lines, variantId)`;
  - `applyOptimistic(cart: Cart, action: {type: "set"; variantId; quantity} | {type: "remove"; variantId}): Cart` (tính lại `totalQuantity` và `subtotal` từ giá đang có trong cart);
  - `createMergeOnce(fn: (lines) => Promise<Cart>): (lines) => Promise<Cart>` (lời gọi trùng khi lời gọi trước chưa xong thì dùng lại cùng promise);
  - `useCart(): { cart: Cart | undefined; isLoading; count: number; add(variantId, quantity): Promise<void>; setQuantity(variantId, quantity): Promise<void>; remove(variantId): Promise<void>; drawerOpen: boolean; setDrawerOpen(open: boolean): void }`.

- [ ] **Step 1 (Codex): test**
  - `guest-cart.test.ts`:
    - storage chứa `"không phải json"` → `[]`;
    - chứa `[{"variantId":"1","quantity":2}, {"variantId":5,"quantity":-1}, {"variantId":5,"quantity":999}, {"variantId":5,"quantity":3}, {"variantId":7,"quantity":2.5}]` → `[{variantId: 5, quantity: 10}]` (dòng trùng được gộp rồi chặn ở 10; bỏ id chuỗi, số âm và số lẻ);
    - `addGuestLine([{5, 9}], 5, 3)` → `[{5, 10}]`;
    - `removeGuestLine` xóa đúng dòng.
  - `optimistic.test.ts`: cart có 2 dòng (giá 100 × 1 và 200 × 2, `subtotal` 500) → `set` dòng 1 lên 3 → `subtotal` 700, `totalQuantity` 5; `remove` dòng 2 → `subtotal` 100.
  - `merge.test.ts`: hai lời gọi đồng thời → hàm gốc chạy đúng một lần, cả hai nhận cùng kết quả; khi lời gọi đầu xong thì lời gọi tiếp theo chạy lại hàm gốc.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3 (Codex): code**
  - `QueryProvider`: tạo `QueryClient` một lần bằng `useState`; `staleTime` 30 giây.
  - `CartProvider` (client):
    - **Đã đăng nhập:**
      - query key `["cart", user.id]`, gọi `GET /api/cart`;
      - mutation `setQuantity`/`remove`: `onMutate` hủy query đang chạy, chụp lại dữ liệu cũ, áp `applyOptimistic`; `onError` khôi phục và hiện toast bằng `detail` của lỗi; `onSettled` gọi `invalidate`.
    - **Khách vãng lai:** dòng giỏ nằm trong state đồng bộ với `localStorage` (lắng nghe sự kiện `storage` để đồng bộ giữa các tab); query key `["cart-preview", lines]` gọi `preview`.
    - **Khi `status` chuyển sang `authenticated`:** giỏ vãng lai còn dòng thì gọi `mergeOnce`, thành công thì xóa `localStorage` rồi set cache. Lỗi thì giữ giỏ vãng lai và hiện toast.
    - **Khi `status` chuyển sang `guest` sau khi đã đăng nhập:** `queryClient.removeQueries({ queryKey: ["cart"] })`.
    - **`add`:**
      - đã đăng nhập: quantity mới = số đang có + quantity, chặn ở `maxQuantity` khi đã biết;
      - vãng lai: dùng `addGuestLine`;
      - thành công thì mở drawer.
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm test` → PASS. Commit `feat(frontend): cart state with guest storage, merge and optimistic updates`.

### Task 3: Giao diện giỏ hàng (frontend)

**Files:**
- Create: `frontend/src/components/cart/cart-button.tsx`, `frontend/src/components/cart/cart-drawer.tsx`, `frontend/src/components/cart/cart-line.tsx`, `frontend/src/components/cart/quantity-stepper.tsx`, `frontend/src/components/cart/cart-summary.tsx`
- Create: `frontend/src/app/cart/page.tsx`
- Modify: `frontend/src/components/site-header.tsx` (thêm `CartButton` vào cụm bên phải), `frontend/src/components/product/buy-box.tsx` (stepper số lượng + nối `add`)

**Interfaces:**
- Consumes: `useCart`, `formatVnd`, type `Cart`/`CartItem` từ `schema.d.ts`.

- [ ] **Step 1 (Codex): giao diện** theo `docs/design-system.md`:
  - Chuyển động dùng `motion` và hằng số trong `@/lib/motion`:
    - thêm hoặc xóa dòng giỏ thì trượt và mờ dần (`AnimatePresence`), các dòng còn lại dồn lên mượt (`layout`);
    - số tạm tính đổi bằng crossfade.
  - **`CartButton`:** icon `Handbag` (Phosphor), badge số lượng (ẩn khi 0, hiện `9+` khi lớn hơn 9). `aria-label` = `"Giỏ hàng, N sản phẩm"`. Khi số lượng tăng, badge nảy nhẹ một lần (`scale`, `--duration-base`, tắt khi `prefers-reduced-motion`). Bấm thì mở drawer.
  - **`CartDrawer`** (`Sheet` bên phải; mobile chiếm toàn bộ chiều rộng):
    - tiêu đề "Giỏ hàng (N)", danh sách `CartLine` dạng gọn;
    - chân drawer có tạm tính và nút "Xem giỏ hàng" → `/cart`;
    - giỏ rỗng thì hiện icon, dòng "Giỏ hàng đang trống" và nút "Tiếp tục mua sắm" → `/products`.
  - **`CartLine`:** ảnh 64px (`alt=""`), tên sản phẩm (link tới `/products/{slug}?variant={sku}`), tên biến thể, đơn giá, `QuantityStepper`, thành tiền và nút xóa (`aria-label` "Xóa {tên}").
    - Xóa thì hiện toast "Đã xóa {tên}" kèm nút "Hoàn tác" (đặt lại số lượng cũ).
    - Có `issue` thì hiện dòng cảnh báo `text-destructive`: "Sản phẩm đã hết hàng" hoặc "Chỉ còn N sản phẩm, vui lòng giảm số lượng".
  - **`QuantityStepper`:** nút − / + (44px, `aria-label` "Giảm số lượng" / "Tăng số lượng"), giữa là số (`aria-live="polite"`). Bị vô hiệu ở biên `1` và `maxQuantity`. Có prop `disabled`.
  - **`/cart`:**
    - desktop 2 cột: danh sách bên trái, `CartSummary` bên phải (sticky);
    - `CartSummary`: Tạm tính, "Phí vận chuyển: Tính ở bước thanh toán", nút "Đặt hàng" (`rounded-full h-11`). Nút bị vô hiệu khi `hasIssues` hoặc giỏ rỗng, kèm chữ giải thích bên dưới. Phần 4 mới làm checkout, nên tạm thời bấm vào chỉ hiện toast "Thanh toán sẽ có ở phiên bản tới";
    - khách vãng lai thấy thêm dòng "Đăng nhập để lưu giỏ hàng trên mọi thiết bị" kèm link `/login?next=/cart`;
    - đang tải thì hiện skeleton; giỏ rỗng dùng lại giao diện rỗng của drawer.
  - **`BuyBox`:** thêm `QuantityStepper` trước nút "Thêm vào giỏ" (giới hạn `min(10, stock)`); bấm "Thêm vào giỏ" thì gọi `add`, nút hiện "Đang thêm…" trong lúc chờ, toast "Đã thêm vào giỏ" và mở drawer. Bỏ toast tạm "Giỏ hàng sẽ có ở phiên bản tới".
- [ ] **Step 2 (Claude):** `npm run lint && npm run typecheck && npm test && npm run build` → PASS. Commit `feat(frontend): cart drawer, cart page and add-to-cart`.

### Task 4: Kiểm tra thật và merge (Claude)

- [ ] Backend `./mvnw -q verify`, frontend đủ 4 lệnh, tất cả xanh.
- [ ] Browser, ở desktop và mobile 375px:
  - vãng lai: thêm 2 sản phẩm → F5 vẫn còn → mở tab thứ hai cũng thấy → sửa số lượng → xóa rồi bấm "Hoàn tác";
  - đăng nhập: giỏ vãng lai được gộp, `localStorage` bị xóa, số lượng không bị nhân đôi;
  - đặt tồn kho thấp hơn số lượng trong giỏ bằng SQL → `/cart` hiện cảnh báo và nút "Đặt hàng" bị khóa;
  - đăng xuất: giỏ trên header về 0;
  - đăng nhập tài khoản khác: không thấy giỏ của người trước.
- [ ] Merge `feat/cart` vào `main` bằng `--no-ff`.
