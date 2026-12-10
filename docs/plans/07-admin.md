# 07 · Quản trị TechNest

## Mục tiêu chính

Nhân viên cửa hàng đăng nhập và sử dụng `/admin` để xử lý đơn, quản lý sản phẩm và tồn kho, tạo chiến dịch flash sale và xem số liệu bán hàng. Mốc bàn giao đầu tiên là xử lý trọn vòng đời đơn từ màn hình quản trị.

`main` tại `c0ccbe3` đã merge phần 6. Backend có API đổi trạng thái đơn và tạo chiến dịch nhưng frontend chưa có màn hình admin. Phạm vi bám theo [đặc tả chức năng admin](../superpowers/specs/2026-11-10-technest-design.md#admin). Thứ tự đề xuất là đơn hàng → sản phẩm → flash sale → dashboard. Dashboard tận dụng dữ liệu và luồng vận hành đã kiểm chứng ở các mốc trước.

## Bước 0 · Đối chiếu tài liệu và chốt đường cơ sở

Bước này xác định các API có thể dùng lại để nhân viên quản trị thao tác theo đúng quy tắc hiện có.

| Nguồn | Mẫu áp dụng |
|---|---|
| [SecurityConfig.java](../../backend/src/main/java/com/technest/config/SecurityConfig.java#L53) và [UserResponse.java](../../backend/src/main/java/com/technest/user/UserResponse.java#L3) | Backend đã kiểm tra vai trò `ADMIN` cho `/api/admin/**`. Phiên frontend đã có `user.role`. |
| [OrderAdminController.java](../../backend/src/main/java/com/technest/order/OrderAdminController.java#L18), [OrderStatus.java](../../backend/src/main/java/com/technest/order/OrderStatus.java#L6) và [OrderService.java](../../backend/src/main/java/com/technest/order/OrderService.java#L105) | `PATCH /api/admin/orders/{code}/status` nhận `StatusRequest(OrderStatus status)`. `adminTransition(String, OrderStatus)` thực hiện cập nhật và hoàn kho khi hủy. |
| [FlashSaleAdminController.java](../../backend/src/main/java/com/technest/flashsale/FlashSaleAdminController.java#L21), [FlashSaleService.java](../../backend/src/main/java/com/technest/flashsale/FlashSaleService.java#L37) và [phần 6](06-flash-sale.md) | `POST /api/admin/flash-sales` nhận `CreateFlashSale`, trả `201 FlashSale`. Dùng lại kiểm tra lịch, giá, biến thể, quota và giới hạn mỗi khách. |
| [Trang lịch sử đơn](../../frontend/src/app/account/orders/page.tsx), [CancelOrderButton](../../frontend/src/components/orders/cancel-order-button.tsx) và [API client](../../frontend/src/lib/api/client.ts) | Dùng `useAuth()`, `api.GET`/`api.PATCH`/`api.POST`, `ApiError` và TanStack Query theo mẫu hiện có. Tạo kiểu từ OpenAPI bằng `npm run gen:api` khi backend chạy ở cổng 8081 theo [package.json](../../frontend/package.json#L12). |
| [frontend/AGENTS.md](../../frontend/AGENTS.md) và [design system](../design-system.md) | Đã đối chiếu tài liệu Next.js cài trong `node_modules/next/dist/docs`, mục *Layouts and Pages* và *useSearchParams*. Dùng layout lồng, segment `[code]` và `Suspense` quanh Client Component gọi `useSearchParams` trên trang render tĩnh. Dùng token giao diện sẵn có. |

- [ ] Trước khi code, ghi kết quả `mvnw.cmd -q verify` với Docker và các lệnh frontend hiện có để có mốc so sánh. Kiểm tra OpenAPI của backend local và xác nhận các route trong bảng. Đường cơ sở hiện tại được đối chiếu từ source và tài liệu.

## Bước 1 · Khung quản trị và xử lý đơn hàng

Sau bước này, admin mở được đơn của khách, lọc theo trạng thái và cập nhật quá trình giao hàng trên web.

**Backend**

- Mở rộng `OrderAdminController`, `OrderService`, `OrderRepository` và `OrderDtos`. Tận dụng cách ánh xạ chi tiết từ `OrderDtos.detail`. Danh sách dùng DTO tóm tắt riêng để truy vấn theo trang và giới hạn dữ liệu người nhận ở màn chi tiết.
- Dùng thứ tự `createdAt DESC, id DESC`. Trang đánh số từ 0, 20 đơn mỗi trang. Kiểm tra kế hoạch truy vấn với dữ liệu đại diện trước khi thêm chỉ mục. Lát này không yêu cầu migration chức năng.

| HTTP | Route | Kết quả |
|---|---|---|
| GET | `/api/admin/orders?page=0&status=CONFIRMED` | `200 AdminOrderPage {items,page,totalPages}`. Mỗi dòng có `code`, `status`, `paymentMethod`, `total`, `createdAt`. `status` tùy chọn, `page` mặc định 0. Trang ngoài giới hạn truy vấn hoặc trạng thái sai trả `400`. |
| GET | `/api/admin/orders/{code}` | `200 OrderDetail` hoặc `404`. |
| PATCH | `/api/admin/orders/{code}/status` | API hiện có nhận `{status}`, trả `OrderDetail`. Trạng thái đích sai trả `400`, mã đơn sai trả `404`, xung đột trạng thái trả `409`. |

**Frontend và kiểm chứng**

- Tạo `frontend/src/app/admin/layout.tsx`, `admin/page.tsx`, `admin/orders/page.tsx`, `admin/orders/[code]/page.tsx`. `/admin` dẫn tới danh sách đơn trước khi có dashboard. Chỉ hiển thị liên kết admin cho `user.role === "ADMIN"`. Chờ khôi phục phiên, đưa khách chưa đăng nhập tới login rồi trở lại URL quản trị, hiển thị từ chối cho `CUSTOMER` và chỉ nạp dữ liệu sau khi xác nhận vai trò.
- Dùng mẫu danh sách/chi tiết ở `app/account/orders`, `OrderStatusBadge`, `OrderTimeline`, `formatVnd` và mẫu `AlertDialog` khi hủy. Giữ bộ lọc, trang trên URL. Tách cache admin theo ID phiên đăng nhập, làm mới danh sách và chi tiết sau cập nhật hoặc `409` để thao tác kế tiếp dựa trên dữ liệu mới.
- Hiển thị `PENDING_PAYMENT → CANCELLED`, `CONFIRMED → SHIPPING/CANCELLED`, `PAID → SHIPPING`, `SHIPPING → DELIVERED`. `DELIVERED` và `CANCELLED` chỉ xem. Quy tắc quyết định vẫn nằm trong domain. Luồng `PAID` tiếp tục xuất phát từ VNPay.
- [x] Mở rộng `OrderLifecycleTest` để kiểm tra danh sách, bộ lọc/phân trang, chi tiết của nhiều khách, `401` khi chưa đăng nhập, `403` với khách và `404` khi mã đơn không tồn tại. Giữ các ca đổi trạng thái sai, hủy đồng thời và hoàn kho một lần.
- [x] Tạo đơn COD bằng tài khoản khách, xử lý giao hàng bằng admin, xác nhận dòng thời gian cập nhật khi khách mở lại đơn. Thử thêm đơn VNPay đã thanh toán bằng callback giả lập và trường hợp hai tab cập nhật cùng một đơn.

## Bước 2 · Sản phẩm, biến thể và tồn kho

Admin có thể đưa sản phẩm lên cửa hàng, sửa thông tin và điều chỉnh hàng có sẵn mà vẫn giữ lịch sử mua hàng.

- Thêm `GET/POST /api/admin/products`, `GET/PATCH/DELETE /api/admin/products/{id}`, `POST /api/admin/products/{id}/variants` và `PATCH /api/admin/products/{id}/variants/{variantId}`. Danh sách phân trang, tìm theo tên hoặc SKU. Tạo trả `201`, cập nhật trả `200`, lưu trữ trả `204`. Dùng DTO có Bean Validation, lỗi dữ liệu `400`, bản ghi không tồn tại `404`, trùng SKU/slug và xung đột nghiệp vụ `409` theo `ProblemDetail`.
- Tái sử dụng [schema catalog](../../backend/src/main/resources/db/migration/V4__catalog.sql), mẫu truy vấn và DTO trong package `catalog`. Giữ slug ổn định sau khi tạo. Cho phép quản lý tên, mô tả, hãng, danh mục, thông số, biến thể, giá và thứ tự ảnh. Form dùng URL ảnh từ host đã cấu hình trong [next.config.ts](../../frontend/next.config.ts). Upload tệp là mốc riêng theo kho lưu trữ local trong đặc tả.
- Dùng migration Flyway kế tiếp cho cờ lưu trữ sản phẩm, mặc định sản phẩm cũ vẫn hoạt động. `DELETE` đánh dấu lưu trữ để giữ khóa ngoại của `order_items` và `flash_sale_items`. Áp dụng cờ cho tìm kiếm, gợi ý, chi tiết, giỏ, checkout và chọn biến thể tạo flash sale. Chặn lưu trữ khi có chiến dịch đang hoặc sắp chạy. Kiểm tra điều kiện lưu trữ cùng transaction với cập nhật để checkout và tạo chiến dịch đồng thời vẫn có kết quả nhất quán.
- Điều chỉnh tồn qua `POST /api/admin/products/{id}/variants/{variantId}/stock-adjustments`, nhận `{delta, clientRequestId}` và trả tồn kho đã ghi nhận. Dùng câu lệnh cộng/trừ có điều kiện với `bigint` ở biểu thức kiểm tra biên `int`, cùng transaction với bản ghi chống lặp theo `variantId/clientRequestId`. Retry cùng nội dung trả kết quả cũ, cùng mã với nội dung khác trả `409`, tồn âm hoặc vượt giới hạn trả `409`. Luồng chỉnh sửa metadata đặt giá/tên riêng với điều chỉnh tồn kho để tránh ghi đè số lượng khi khách mua.
- Tạo `app/admin/products` gồm danh sách, form thêm/sửa và phần quản lý biến thể. Hiển thị lỗi theo trường và yêu cầu xác nhận khi lưu trữ. Đối chiếu thời hạn cache trang chi tiết sản phẩm khi nghiệm thu. Checkout luôn kiểm tra trạng thái sản phẩm và tồn trên backend tại thời điểm mua.
- [x] Test với PostgreSQL thật cho SKU/slug trùng, lưu trữ có đơn lịch sử, chặn mua từ giỏ cũ, danh mục/chi tiết/gợi ý chỉ còn sản phẩm bán được và khóa khi có lịch flash sale. Chạy điều chỉnh tồn song song với checkout, thử gửi lại cùng mã và đối chiếu tồn cuối không âm, không mất cập nhật. Xác nhận đơn cũ giữ ảnh chụp tên, SKU và giá.
- [x] Thử trên trình duyệt với dữ liệu mẫu, từ tạo sản phẩm và biến thể, nhập tồn, sửa giá đến tìm theo SKU và lưu trữ. API công khai áp dụng trạng thái mới sau khi giao dịch lưu trữ hoàn tất. Trang chi tiết storefront dùng cache hiện có với lịch làm mới 30 giây.

## Bước 3 · Quản trị flash sale

Admin có thể lên lịch chiến dịch từ giao diện và theo dõi số suất bán theo từng biến thể.

- Bổ sung `GET /api/admin/flash-sales?page=0&status=UPCOMING` (có thể bỏ `status`) và `GET /api/admin/flash-sales/{id}`. Danh sách có 20 chiến dịch mỗi trang, sắp xếp theo giờ bắt đầu và ID giảm dần, lấy item theo lô. DTO admin thêm SKU, tồn kho hiện tại và trạng thái lưu trữ vào DTO item. Dùng `Clock` trong `FlashSaleService` để phân loại `UPCOMING`, `ACTIVE`, `ENDED`. Giữ API `POST` và danh sách công khai hiện có.
- Tạo `app/admin/flash-sales` gồm danh sách, chi tiết và form tạo. Form tìm biến thể bằng `GET /api/admin/products/variants/search?q=…&page=0`, API lọc sản phẩm đã lưu trữ. Nhập giờ theo `Asia/Ho_Chi_Minh`, gửi ISO 8601 với offset, so sánh theo `Instant` ở backend. Hiển thị giá sale, `sold/quota`, tồn và giới hạn mỗi khách. Hiển thị giải thích khi tồn thực tế làm chiến dịch hết hàng trước khi dùng hết quota.
- Hỗ trợ đổi tên chiến dịch qua `PATCH /api/admin/flash-sales/{id}` với `{name}`. Hoãn chỉnh lịch, giá và quota sau khi tạo tới khi chốt nghiệp vụ. Hiện `order_items` tham chiếu trực tiếp `flash_sale_items` và luồng hủy dùng các dòng này để hoàn quota. Nếu cần thao tác xóa khỏi màn quản trị, thiết kế lưu trữ chiến dịch đã kết thúc trong một lát riêng, giữ liên kết lịch sử.
- [x] Mở rộng `FlashSaleAdminTest` cho phân quyền, lọc, phân trang, chi tiết, đổi tên và biến thể đã lưu trữ. Giữ các ca chồng lịch và chạy lại `FlashSalePurchaseTest` để kiểm tra mua đồng thời và hoàn tồn, quota và hạn mức khi hủy đơn.
- [x] Thử trên trình duyệt với dữ liệu mẫu. Tạo chiến dịch đang chạy và sắp tới bằng giờ Việt Nam, đổi tên, lọc trạng thái, mở lại form tạo mới và đối chiếu bộ đếm trên cửa hàng.

## Bước 4 · Dashboard vận hành

Khi mở `/admin`, admin thấy tình hình bán hàng và biết biến thể nào cần bổ sung tồn.

- Thêm `GET /api/admin/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD&groupBy=day`. `from`/`to` là ngày địa phương `Asia/Ho_Chi_Minh`, tính tới hết ngày cuối theo khoảng nửa mở trong UTC. Trả số đơn phát sinh, doanh thu, chuỗi thời gian (gồm mốc bằng 0), top 5 biến thể bán chạy và danh sách biến thể tồn thấp. Cho phép nhóm `day` hoặc `month`, mặc định 30 ngày gần nhất, giới hạn 366 ngày và trả `400` khi ngày hoặc cách nhóm sai.
- `ordersPlaced` đếm đơn theo `created_at` ở mọi trạng thái. Doanh thu tính tổng `total` của đơn `DELIVERED` theo `delivered_at`, gồm phí giao hàng. API trả `revenue` và doanh thu từng mốc dưới dạng chuỗi số nguyên VND để giữ độ chính xác. Top bán chạy tính số lượng từ cùng tập đơn theo SKU trong `order_items`. Danh sách tồn thấp lấy tồn hiện tại `≤ 5` của biến thể đang bán. Truy vấn dùng [schema đơn hàng](../../backend/src/main/resources/db/migration/V8__orders.sql) và schema catalog hiện có.
- Thay màn mặc định `app/admin/page.tsx` bằng tổng quan dùng token thiết kế hiện có. Hiển thị bộ lọc ngày, biểu đồ theo ngày/tháng và giá trị đọc được bằng bàn phím. Có trạng thái trống, đang tải và lỗi.
- [x] Test PostgreSQL đối chiếu COD/VNPay, đơn giao khác ngày đặt, đơn hủy, ngày/tháng không doanh thu, mốc nửa đêm Việt Nam và biến thể đã lưu trữ. Kiểm tra giới hạn kỳ, quyền admin và độ chính xác tổng VND lớn.
- [x] Thử trên trình duyệt với đơn COD mẫu. Kiểm tra đổi nhóm ngày/tháng, di chuyển cột bằng phím mũi tên, kỳ trống và lỗi khoảng ngày.

## Bước 5 · Nghiệm thu

Các luồng quản trị chỉ được coi là xong khi quyền truy cập, dữ liệu cửa hàng và các bảo đảm về kho đều được kiểm chứng.

- [x] Chạy backend `mvn verify` với Docker (135/135 test). Sinh lại kiểu OpenAPI, đối chiếu 13 đường dẫn API quản trị, chạy lint, typecheck và Vitest (131/131 test). `npm run build` đạt trên Linux với Node.js 22 theo [.github/workflows/ci.yml](../../.github/workflows/ci.yml). Trên Windows, production build đạt với Webpack sau khi worker Turbopack thoát khi build trang chủ.
- [x] Duyệt luồng demo trên hai phiên admin/khách, từ tạo SKU, thêm tồn và tạo flash sale đến giao hai đơn COD/VNPay và hủy một đơn COD. VNPay dùng cổng giả lập local có callback IPN và kiểm tra chữ ký. Đối chiếu số liệu, tồn kho và lịch sử đơn. Kiểm tra responsive, bàn phím và dark mode.
- [x] Chạy lại k6 theo [runbook](../../load-test/README.md) trên dữ liệu riêng. Với 500 lượt tranh 100 suất, xác nhận đúng 100 đơn, 400 phản hồi `409`, 0 lỗi `5xx`, `sold = 100`, tồn giảm từ 120 xuống 20 và p95 đạt 1,09 giây.
- [x] Cập nhật [README](../../README.md#demo-quản-trị) với luồng demo admin, kết quả kiểm chứng và cấu hình đo k6.

Sau phần 7, tiếp tục phần 8 (đánh giá sao của người đã mua) rồi phần 9 (Playwright, Docker Compose toàn hệ thống, ảnh chụp và deploy).
