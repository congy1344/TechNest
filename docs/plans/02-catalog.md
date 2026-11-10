# Phần 2: Catalog Implementation Plan

> **For agentic workers:** quy trình thực thi nằm trong `CLAUDE.md` (Claude chuẩn bị mọi thứ cần mạng, Codex code, Claude review và commit). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Khách duyệt danh mục, tìm kiếm không dấu có gợi ý, lọc theo hãng/giá/thông số, xem chi tiết sản phẩm và chọn biến thể. Có trang chủ, có dark mode, có khoảng 50 sản phẩm mẫu.

**Architecture:**
- Đọc chi tiết dùng JPA. Danh sách, tìm kiếm và facet dùng SQL thuần qua `JdbcClient`, vì điều kiện lọc thay đổi động.
- Tìm kiếm bằng PostgreSQL full-text: cột `tsvector` sinh tự động từ một hàm `immutable_unaccent` bọc `unaccent` (hàm `unaccent` gốc không được phép dùng trong generated column), kèm GIN index.
- Thông số lưu `JSONB`, lọc bằng `specs @> jsonb_build_object(...)` để dùng GIN index (`jsonb_path_ops`).
- Giá "từ" của sản phẩm là giá biến thể rẻ nhất, tính khi truy vấn.
- Frontend: trang sản phẩm và danh sách là server component, gọi thẳng backend để render HTML sẵn cho SEO. Trạng thái lọc nằm trên URL.

**Tech Stack:** Spring Data JPA, `JdbcClient`, Flyway, Testcontainers; Next.js 16 (server components), `next/image`, `next-themes`, `lucide-react`, shadcn/ui.

**Spec:** `docs/superpowers/specs/2026-11-10-technest-design.md` (mục 4: danh sách, tìm kiếm, chi tiết; bài toán 5 và 6), `docs/design-system.md`

## Global Constraints

- Nhánh `feat/catalog` từ `main`; commit theo task, Conventional Commits + trailer `Co-Authored-By`.
- Mọi endpoint catalog là `GET` công khai (`permitAll` cho `GET /api/catalog/**`), lỗi trả `ProblemDetail` tiếng Việt.
- Tiền là `bigint` VND. Tồn kho `int` có `CHECK (stock >= 0)`.
- Không nối chuỗi SQL từ input người dùng: mọi giá trị đi qua tham số; khóa thông số chỉ nhận những khóa có trong `categories.filterable_specs`; `sort` chỉ nhận 4 giá trị cố định.
- `size` tối đa 48 (lớn hơn thì ép về 48), mặc định 24; `page` bắt đầu từ 0.
- Ảnh: `next/image`, chỉ cho phép host `images.unsplash.com` (ảnh Unsplash, giấy phép miễn phí; README ghi nguồn).
- Frontend chỉ dùng token màu; giao diện tiếng Việt; route `/`, `/products`, `/products/[slug]`.

## Dữ liệu mẫu (Claude chọn)

- 5 danh mục: `laptop` (Laptop), `dien-thoai` (Điện thoại), `tai-nghe` (Tai nghe), `dong-ho` (Đồng hồ thông minh), `phu-kien` (Phụ kiện).
- Hãng và tên model thật (Apple, Samsung, Dell, ASUS, Lenovo, Sony, Xiaomi, Anker, Logitech, …), thông số và giá tham khảo hợp lý tại thời điểm viết. Đây là dữ liệu demo, không phải bảng giá thật.
- Ảnh: ảnh Unsplash theo loại sản phẩm, **không phải ảnh đúng model**, để tránh dùng ảnh có bản quyền của hãng.
  Claude tìm và kiểm tra trước khoảng 30 URL còn sống, ghi vào `docs/seed-images.md`. Codex chỉ được dùng URL trong file đó.
- Khoảng 50 sản phẩm (8–12 mỗi danh mục), mỗi sản phẩm 1–6 biến thể. Có vài biến thể hết hàng và vài tổ hợp không tồn tại (ví dụ màu Đen không có bản 1TB) để demo giao diện.

## API contract (tất cả `GET`)

| Path | Query | Trả về |
|---|---|---|
| `/api/catalog/categories` | | `CategoryResponse[]` = `{slug, name, productCount}` |
| `/api/catalog/products` | `category`, `brand` (nhiều, cách nhau dấu phẩy), `minPrice`, `maxPrice`, `q`, `spec.<key>` (nhiều giá trị, phẩy), `sort` = `relevance`\|`newest`\|`price_asc`\|`price_desc`, `page`, `size` | `ProductPage` = `{items: ProductCard[], page, size, totalItems, totalPages}` |
| `/api/catalog/products/facets` | `category`, `q` | `Facets` = `{brands: [{slug, name, count}], specs: [{key, label, values: [{value, count}]}], priceMin, priceMax}` |
| `/api/catalog/products/suggest` | `q` | `ProductSuggestion[]` (tối đa 6) = `{slug, name, thumbnailUrl, priceFrom}` |
| `/api/catalog/products/{slug}` | | `ProductDetail` hoặc 404 `"Không tìm thấy sản phẩm"` |

- `ProductCard = {id, slug, name, brandName, thumbnailUrl, priceFrom, compareAtPrice: number | null, inStock}`.
  `compareAtPrice` là giá gốc của biến thể rẻ nhất; `inStock` = còn ít nhất một biến thể có hàng.
- `ProductDetail = {id, slug, name, brand: {slug, name}, category: {slug, name}, description, specs: [{key, label, value}], images: string[], variants: VariantResponse[]}`.
- `VariantResponse = {id, sku, name, attributes: {[k]: string}, price, compareAtPrice: number | null, stock}`, sắp xếp theo giá tăng dần.
- Facet tính trong phạm vi `category` + `q`, bỏ qua các bộ lọc khác. Ghi chú `ponytail:` nói rõ giới hạn này: số đếm không thu hẹp theo từng lựa chọn khác.
- `sort=relevance` khi không có `q` thì hành xử như `newest`.
- Lỗi 400: `sort` lạ, `minPrice`/`maxPrice` âm hoặc `minPrice > maxPrice` → `"Khoảng giá không hợp lệ"`; khóa `spec.*` không có trong danh mục thì bỏ qua.

## Review Focus

1. **Gõ có dấu, không dấu hay khác hoa thường** (`"Điện Thoại"`, `"dien thoai"`, `"DIEN"`) đều ra cùng kết quả. Test ở Task 3.
2. **Ký tự đặc biệt trong ô tìm kiếm** (`C++`, `'`, `:*`, `&|!`, chỉ toàn dấu cách) không được gây lỗi 500 do cú pháp `tsquery`: phải lọc input thành các từ chỉ gồm chữ và số. Test ở Task 3.
3. **Khoảng giá sai** (min > max, số âm, không phải số) trả 400 có thông báo, không phải 500. Test ở Task 3.
4. **URL biến thể lạ** `?variant=KHONG-CO` hoặc biến thể hết hàng: trang vẫn hiện, tự chọn biến thể rẻ nhất còn hàng. Nút mua bị vô hiệu khi biến thể đang chọn hết hàng. Test ở Task 6.
5. **Tổ hợp thuộc tính không tồn tại** (chọn màu chưa có bản dung lượng đó): chip dung lượng bị làm mờ và có `aria-disabled`, bấm vào thì chuyển sang biến thể gần nhất có thật, không để trạng thái rỗng. Test ở Task 6.

---

### Task 1: Schema và dữ liệu mẫu (backend)

**Files:**
- Create (Claude): `docs/seed-images.md` (khoảng 30 URL Unsplash đã kiểm tra, nhóm theo danh mục)
- Create: `backend/src/main/resources/db/migration/V4__catalog.sql`
- Create: `backend/src/main/resources/db/migration/V5__seed_catalog.sql`
- Test: `backend/src/test/java/com/technest/catalog/CatalogSchemaTest.java`

- [ ] **Step 1 (Codex): test `CatalogSchemaTest`** (dùng `JdbcClient`):
  - `seedIsComplete`: có ≥ 40 sản phẩm; mỗi sản phẩm có ≥ 1 biến thể và ≥ 1 ảnh; mỗi danh mục có ≥ 8 sản phẩm.
  - `negativeStockRejected`: `update product_variants set stock = -1 where id = <bất kỳ>` ném `DataIntegrityViolationException`.
  - `searchVectorIgnoresAccents`: `select count(*) from products where search_vector @@ to_tsquery('simple', 'dien & thoai')` > 0.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3 (Codex): `V4__catalog.sql`**
  - `immutable_unaccent(text) returns text language sql immutable parallel safe as $$ select public.unaccent('public.unaccent'::regdictionary, $1) $$`.
  - `categories` (`id identity pk`, `slug varchar(60) unique not null`, `name varchar(100) not null`, `position int not null default 0`, `filterable_specs jsonb not null default '[]'`).
    Phần tử của `filterable_specs` là `{"key": "ram", "label": "RAM"}`.
  - `brands` (`id`, `slug unique`, `name`).
  - `products` (`id`, `slug varchar(160) unique not null`, `name varchar(200) not null`, `brand_id` fk, `category_id` fk, `description text not null`, `specs jsonb not null default '{}'`, `created_at timestamptz not null default now()`,
    `search_vector tsvector generated always as (to_tsvector('simple', immutable_unaccent(lower(name || ' ' || description)))) stored`).
  - `product_images` (`id`, `product_id` fk on delete cascade, `url text not null`, `position int not null`, unique (`product_id`, `position`)).
  - `product_variants` (`id`, `product_id` fk cascade, `sku varchar(60) unique not null`, `name varchar(120) not null`, `attributes jsonb not null`, `price bigint not null check (price > 0)`, `compare_at_price bigint check (compare_at_price is null or compare_at_price > price)`, `stock int not null check (stock >= 0)`).
  - Index: GIN trên `products.search_vector`; GIN `jsonb_path_ops` trên `products.specs`; btree `products(category_id)`, `products(brand_id)`, `product_variants(product_id, price)`.
- [ ] **Step 4 (Codex): `V5__seed_catalog.sql`** theo mục "Dữ liệu mẫu":
  - Khóa thông số mỗi danh mục:
    - laptop: `cpu`, `ram`, `storage`, `screen`, `gpu`
    - dien-thoai: `chip`, `ram`, `storage`, `screen`
    - tai-nghe: `type`, `anc`, `battery`
    - dong-ho: `screen`, `battery`, `gps`
    - phu-kien: `type`, `connection`
  - Giá trị lọc được viết thống nhất (ví dụ `"16GB"`, không lẫn `"16 GB"`).
  - Ảnh chỉ lấy từ `docs/seed-images.md`.
- [ ] **Step 5:** `./mvnw -q verify` → PASS. Commit `feat(catalog): schema, full-text search and seed data`.

### Task 2: Danh mục và chi tiết sản phẩm (backend)

**Files:**
- Create: `backend/src/main/java/com/technest/catalog/{Category.java, Brand.java, Product.java, ProductImage.java, ProductVariant.java, ProductRepository.java, CategoryRepository.java, CatalogController.java, CatalogDtos.java, ProductDetailService.java}`
- Modify: `backend/src/main/java/com/technest/config/SecurityConfig.java` (`permitAll` cho `GET /api/catalog/**`)
- Test: `backend/src/test/java/com/technest/catalog/ProductDetailTest.java`

**Interfaces:**
- Produces: entity `ProductVariant` (sẽ được phần Giỏ hàng/Đơn hàng dùng: `id`, `sku`, `price`, `stock`, `product`); `CatalogDtos` gồm mọi record trong API contract.

- [ ] **Step 1 (Codex): test `ProductDetailTest`** (gọi không kèm token):
  - `categoriesListed`: 5 danh mục, đúng thứ tự `position`, `productCount` > 0.
  - `detailHasVariantsSortedByPrice`: lấy slug bất kỳ từ DB, gọi detail → 200, `variants` tăng dần theo `price`, `specs` có `label` lấy từ `filterable_specs` (khóa không có trong đó thì dùng chính khóa làm nhãn), `images` theo `position`.
  - `unknownSlugIs404`: 404, `detail` = `"Không tìm thấy sản phẩm"`.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3 (Codex): code.** Entity map JSONB bằng `@JdbcTypeCode(SqlTypes.JSON)`; cột `search_vector` không map. Detail tải trong một transaction read-only, không có N+1 (dùng `@EntityGraph` hoặc fetch join).
- [ ] **Step 4:** `./mvnw -q verify` → PASS. Commit `feat(catalog): categories and product detail endpoints`.

### Task 3: Danh sách, tìm kiếm, facet, gợi ý (backend)

**Files:**
- Create: `backend/src/main/java/com/technest/catalog/{ProductSearchService.java, ProductQuery.java, SearchText.java}`
- Modify: `CatalogController.java`
- Test: `backend/src/test/java/com/technest/catalog/ProductSearchTest.java`, `backend/src/test/java/com/technest/catalog/SearchTextTest.java`

**Interfaces:**
- Produces: `SearchText.toPrefixTsQuery(String raw): Optional<String>`: chuẩn hóa về chữ thường không dấu, tách các từ chỉ gồm `[a-z0-9]`, nối bằng `&`, thêm `:*` cho từ cuối (`"Điện thoại ga"` → `"dien & thoai & ga:*"`); không còn từ nào thì trả `Optional.empty()`.
  Bỏ dấu bằng `Normalizer` NFD rồi xóa dấu kết hợp; riêng `đ`/`Đ` không tách dấu được nên phải đổi tay thành `d`.
  `ProductQuery` (record đã validate, dựng từ request params).

- [ ] **Step 1 (Codex): test**
  - `SearchTextTest` (unit, không cần Spring): `"Điện Thoại"` → `"dien & thoai:*"`; `"C++"` → `"c:*"`; `"  "`, `":*&|!'"` → empty; `"iPhone 16 Pro"` → `"iphone & 16 & pro:*"`.
  - `ProductSearchTest` (Testcontainers). Test tự chèn dữ liệu riêng vào danh mục `test-cat` với `filterable_specs` `[{"key":"ram","label":"RAM"}]`, gồm:
    - `Điện thoại Alpha` (hãng `brand-a`, ram `8GB`, biến thể giá 10.000.000 và 12.000.000)
    - `Máy Beta` (hãng `brand-b`, ram `16GB`, giá 20.000.000, tồn kho 0)
    - `Máy Gamma` (hãng `brand-a`, ram `16GB`, giá 15.000.000)
    - `accentInsensitive`: `q` = `"dien thoai"`, `"ĐIỆN THOẠI"`, `"alph"` đều chỉ ra Alpha.
    - `specialCharactersAreSafe`: `q` = `"C++"`, `"'"`, `":*"`, `"&|!"` → 200 (không 500).
    - `filtersCombine`: `category=test-cat&brand=brand-a&spec.ram=16GB` → chỉ Gamma; `spec.ram=8GB,16GB` → cả 3; `minPrice=11000000&maxPrice=16000000` → Alpha (biến thể 12tr) và Gamma.
    - `sortByPrice`: `price_asc` → Alpha, Gamma, Beta; `price_desc` → ngược lại; `priceFrom` của Alpha = 10.000.000.
    - `inStockFlag`: Beta có `inStock` = false.
    - `paginationAndSizeCap`: `size=2` → `totalItems` = 3, `totalPages` = 2; `size=1000` → `size` trả về = 48.
    - `badRequests`: `sort=hack` → 400; `minPrice=-1` → 400; `minPrice=5&maxPrice=1` → 400 `"Khoảng giá không hợp lệ"`; `spec.unknown=x` → 200 (bị bỏ qua).
    - `facets`: `category=test-cat` → brands `brand-a` count 2 và `brand-b` count 1; spec `ram` có `8GB` (1) và `16GB` (2); `priceMin` = 10.000.000, `priceMax` = 20.000.000.
    - `suggest`: `q=gam` → phần tử đầu là Gamma, tối đa 6 phần tử.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3 (Codex): code**
  - `ProductSearchService` dùng `JdbcClient`: CTE tính `price_from` = `min(price)` từ biến thể, kèm `compare_at_price` của biến thể rẻ nhất và `in_stock` = `bool_or(stock > 0)`.
  - Điều kiện lọc giá áp lên giá biến thể: tồn tại biến thể có giá trong khoảng.
  - Nhiều giá trị cho một khóa thông số thì nối bằng `OR` các mệnh đề `specs @> jsonb_build_object(:k, :v)`.
  - Tìm kiếm: `search_vector @@ to_tsquery('simple', :tsq)`; `relevance` xếp theo `ts_rank`.
  - Đếm tổng bằng một câu `count(*)` riêng dùng cùng điều kiện.
  - Ghi chú `// ponytail: price_from tính lúc truy vấn; thêm cột denormalized khi catalog lên hàng chục nghìn sản phẩm`.
- [ ] **Step 4:** `./mvnw -q verify` → PASS. Commit `feat(catalog): product search, filters, facets and suggestions`.

### Task 4: Nền frontend: dark mode, client phía server, ô tìm kiếm

**Files:**
- Claude: chạy backend, `npm run gen:api`; `npx shadcn add checkbox select sheet skeleton badge separator`.
- Modify: `frontend/next.config.ts` (`images.remotePatterns` cho `images.unsplash.com`)
- Create: `frontend/src/lib/api/server.ts`
- Create: `frontend/src/lib/catalog/filters.ts`, `frontend/src/lib/catalog/filters.test.ts`
- Create: `frontend/src/components/theme-provider.tsx`, `frontend/src/components/theme-toggle.tsx`
- Create: `frontend/src/components/search/search-box.tsx`
- Modify: `frontend/src/app/layout.tsx` (`suppressHydrationWarning`, `ThemeProvider attribute="class" defaultTheme="system" enableSystem`), `frontend/src/components/site-header.tsx`

**Interfaces:**
- Produces: `serverApi` (`createClient<paths>` với `baseUrl` = `process.env.BACKEND_URL ?? "http://localhost:8081"`, chỉ import ở server);
  `type CatalogFilters = { category?: string; brands: string[]; minPrice?: number; maxPrice?: number; q?: string; specs: Record<string, string[]>; sort: "relevance" | "newest" | "price_asc" | "price_desc"; page: number }`;
  `parseFilters(params: URLSearchParams): CatalogFilters`, `toSearchParams(f: CatalogFilters): URLSearchParams` (bỏ giá trị mặc định; khóa thông số dạng `spec.<key>`);
  `toggleValue(list: string[], value: string): string[]`.

- [ ] **Step 1 (Codex): test `filters.test.ts`**
  - Round-trip `parseFilters(toSearchParams(f))` bằng `f` với một bộ lọc đầy đủ.
  - `parseFilters` bỏ `page` âm hoặc không phải số (về 0); `sort` lạ thì về `"relevance"` khi có `q`, ngược lại `"newest"`; `minPrice=abc` thì bị bỏ.
  - `toSearchParams` của bộ lọc mặc định là chuỗi rỗng; khi đổi bất kỳ bộ lọc nào thì trang về 0 (hàm `withFilter(f, patch)` reset `page`).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3 (Codex): code**
  - `ThemeToggle`: nút icon (`Sun`/`Moon` của lucide), `aria-label` là "Bật giao diện tối" hoặc "Bật giao diện sáng", vùng bấm 44px, không render icon trước khi mount (tránh lệch hydration).
  - `SearchBox` (client, trong header; desktop là ô rộng, mobile là nút icon mở ô):
    - ARIA combobox (`role="combobox"`, `aria-expanded`, `aria-activedescendant`, listbox `role="option"`).
    - Debounce 200ms, gọi `/api/catalog/products/suggest`, hủy request cũ bằng `AbortController`.
    - Phím ↑/↓ để chọn, Enter mở sản phẩm đang chọn hoặc đi tới `/products?q=…`, Esc để đóng.
    - Mỗi gợi ý có ảnh nhỏ, tên, giá (`formatVnd`). Không có kết quả thì hiện "Không tìm thấy sản phẩm phù hợp".
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm test` → PASS. Commit `feat(frontend): dark mode, catalog filters and search suggestions`.

### Task 5: Trang chủ và trang danh sách

**Files:**
- Create: `frontend/src/components/catalog/product-card.tsx`, `frontend/src/components/catalog/product-grid.tsx`, `frontend/src/components/catalog/filter-panel.tsx`, `frontend/src/components/catalog/sort-select.tsx`, `frontend/src/components/catalog/active-filters.tsx`, `frontend/src/components/catalog/pagination.tsx`
- Create: `frontend/src/app/products/page.tsx`, `frontend/src/app/products/loading.tsx`
- Modify: `frontend/src/app/page.tsx`

**Interfaces:**
- Consumes: `serverApi`, `parseFilters`, `toSearchParams`, `withFilter`, `toggleValue`, `formatVnd`.
- Produces: `<ProductCard product={ProductCard} priority?: boolean />` (phần sau dùng lại cho flash sale).

- [ ] **Step 1 (Codex): giao diện** theo `docs/design-system.md`:
  - **Trang chủ:**
    - Hero bento: ô lớn với tiêu đề "Công nghệ chính hãng. Giá minh bạch." và nút "Khám phá" → `/products`; hai ô phụ "Trả góp 0%" và "Bảo hành 24 tháng". Flash sale là phần 6, chưa làm.
    - Lưới 5 danh mục (icon lucide, tên, số sản phẩm) dẫn tới `/products?category=…`.
    - Mục "Mới về": 8 sản phẩm mới nhất.
  - **`ProductCard`:**
    - Ảnh vuông trên nền `muted`, `next/image` có `sizes`; hover thì ảnh `scale(1.03)` với `--duration-base`.
    - Hiện tên hãng, tên sản phẩm (tối đa 2 dòng), giá "từ" (nếu có nhiều mức giá thì tiền tố "Từ").
    - Có `compareAtPrice` thì hiện giá gạch ngang và badge `-x%`. Hết hàng thì ảnh mờ và có nhãn "Hết hàng".
    - Toàn bộ thẻ là một link duy nhất.
  - **`/products`:**
    - Tiêu đề là tên danh mục, hoặc `Kết quả cho "…"`, hoặc "Tất cả sản phẩm"; kèm tổng số sản phẩm.
    - Desktop có sidebar `FilterPanel`: hãng (checkbox kèm số đếm), khoảng giá (hai ô số + 4 mức có sẵn: dưới 5 triệu, 5–15 triệu, 15–30 triệu, trên 30 triệu), từng nhóm thông số từ facets.
    - Mobile có nút "Bộ lọc" mở `Sheet` từ dưới lên.
    - Có `SortSelect`, `ActiveFilters` (chip có nút ×, cùng "Xóa tất cả") và `Pagination` (link thật `?page=`, có `aria-current`).
    - Đổi bộ lọc thì dùng `router.replace` trong `useTransition`; lưới kết quả mờ đi trong lúc chờ.
    - Không có kết quả thì hiện thông báo kèm gợi ý xóa bộ lọc.
    - `loading.tsx` là skeleton đúng kích thước lưới.
  - Server component gọi `serverApi`; đọc `searchParams` theo đúng cách Next 16 yêu cầu (`cacheComponents` đang bật, đọc `node_modules/next/dist/docs`).
- [ ] **Step 2 (Claude):** `npm run lint && npm run typecheck && npm test && npm run build` → PASS. Commit `feat(frontend): home page and product listing with filters`.

### Task 6: Trang chi tiết sản phẩm

**Files:**
- Create: `frontend/src/lib/catalog/variants.ts`, `frontend/src/lib/catalog/variants.test.ts`
- Create: `frontend/src/app/products/[slug]/page.tsx`, `frontend/src/app/products/[slug]/not-found.tsx`
- Create: `frontend/src/components/product/gallery.tsx`, `frontend/src/components/product/variant-picker.tsx`, `frontend/src/components/product/spec-table.tsx`, `frontend/src/components/product/buy-box.tsx`

**Interfaces:**
- Produces:
  - `attributeOptions(variants): { key: string; values: string[] }[]` (giữ thứ tự xuất hiện);
  - `initialVariant(variants, sku: string | null): Variant` (sku hợp lệ thì dùng nó, ngược lại lấy biến thể rẻ nhất còn hàng, ngược lại lấy biến thể đầu tiên);
  - `selectAttribute(variants, current: Variant, key, value): Variant` (ưu tiên biến thể giữ nguyên các thuộc tính khác, nếu không có thì lấy biến thể rẻ nhất có `key = value`);
  - `isCombinationAvailable(variants, current, key, value): boolean`.

- [ ] **Step 1 (Codex): test `variants.test.ts`** với dữ liệu gồm 4 biến thể: `{color: Bạc, storage: 256GB}` 20tr tồn 5; `{Bạc, 512GB}` 25tr tồn 0; `{Đen, 256GB}` 21tr tồn 3; `{Đen, 512GB}` không tồn tại (không có trong mảng).
  - `initialVariant(v, null)` → Bạc/256GB; `initialVariant(v, "KHONG-CO")` → Bạc/256GB; `initialVariant(v, sku của Bạc/512GB)` → Bạc/512GB (sku hợp lệ thì vẫn chọn dù hết hàng).
  - `isCombinationAvailable(v, Đen/256GB, "storage", "512GB")` = false.
  - `selectAttribute(v, Đen/256GB, "storage", "512GB")` → Bạc/512GB.
  - `attributeOptions` → `[{key: "color", values: ["Bạc", "Đen"]}, {key: "storage", values: ["256GB", "512GB"]}]`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3 (Codex): code**
  - Trang server: `generateMetadata` (title = tên sản phẩm, description = 160 ký tự đầu); `notFound()` khi gặp 404; breadcrumb Trang chủ / Danh mục / Sản phẩm.
  - `Gallery`: ảnh lớn cộng hàng thumbnail; bàn phím ←/→ đổi ảnh; ảnh đầu dùng `priority`.
  - `BuyBox` (client): tên, hãng, giá, giá gạch ngang và `-x%` theo biến thể đang chọn.
    - `VariantPicker`: chip theo từng thuộc tính; tổ hợp không có thật thì chip mờ, có `aria-disabled` và tooltip "Không có phiên bản này".
    - Đổi biến thể thì cập nhật `?variant=<sku>` bằng `router.replace(…, { scroll: false })`.
    - Tình trạng: "Còn hàng" (`text-success`), "Chỉ còn N" (khi N ≤ 5), hoặc "Hết hàng" (`text-destructive`).
    - Nút "Thêm vào giỏ" (`rounded-full h-11`, primary) bị vô hiệu khi hết hàng. Phần 3 mới nối giỏ hàng, nên tạm thời bấm vào chỉ hiện toast "Giỏ hàng sẽ có ở phiên bản tới".
  - `SpecTable`: bảng `dl` hai cột, nền xen kẽ `muted`.
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm test && npm run build` → PASS. Commit `feat(frontend): product detail page with variant picker`.

### Task 7: Kiểm tra thật và merge (Claude)

- [ ] Backend `./mvnw -q verify` xanh; frontend đủ 4 lệnh xanh.
- [ ] Browser pane, kiểm tra ở cả desktop, mobile 375px, light và dark:
  - trang chủ → danh mục Laptop → lọc hãng + RAM + giá → đổi sắp xếp → sang trang 2 → F5 vẫn giữ nguyên bộ lọc;
  - tìm `"dien thoai"` có gợi ý và dùng được phím ↑/↓/Enter;
  - mở chi tiết → đổi màu và dung lượng (URL đổi theo) → chọn tổ hợp không tồn tại → chọn biến thể hết hàng.
- [ ] README thêm mục "Nguồn ảnh: Unsplash". Merge `feat/catalog` vào `main` bằng `--no-ff`.
