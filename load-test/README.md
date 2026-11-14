# Load test flash sale bằng k6

Kịch bản kiểm tra nhiều khách tranh cùng một số suất: mặc định 500 tài khoản, mỗi tài khoản gửi đúng một yêu cầu mua COD cho chiến dịch có 100 suất, giới hạn một suất/người. `per-vu-iterations` cấp một tài khoản riêng cho từng VU; các VU bắt đầu cùng kịch bản, không chèn thời gian nghỉ.

Điều kiện đạt:

- Đúng `QUOTA` đơn trả HTTP 201; còn lại trả 409 và được đếm bằng `orders_rejected`.
- `http_req_failed` bằng 0. Callback chấp nhận 200, 201, 409 cho toàn bộ HTTP; các mã khác, kể cả 4xx khác và lỗi mạng, đều là lỗi. Check riêng khi đặt đơn chỉ chấp nhận 201 hoặc 409.
- p95 của riêng request có tên `place_order` nhỏ hơn 2.000 ms.
- Sau lượt mua, `GET /api/catalog/flash-sales` trả `sold = quota = QUOTA`. Threshold `checks: rate==1` khiến check thất bại, kể cả trong teardown, làm lượt chạy không đạt.

Đây là kiểm tra số suất và phản hồi khi tranh mua bằng nhiều tài khoản. Kịch bản không tự đối chiếu tồn kho sau lượt chạy hoặc kiểm tra nhiều request từ cùng một tài khoản; các trường hợp đó thuộc integration test. Chưa có kết quả chạy thực tế trong tài liệu này.

## Chuẩn bị

- Docker đang chạy, có image `grafana/k6:1.3.0` hoặc có mạng để Docker tải image.
- Backend chạy cổng **8081**, kết nối **DB dev** đã chạy migration flash sale; Docker truy cập được backend qua `host.docker.internal`.
- Có tài khoản thật mang quyền `ADMIN`; truyền email và mật khẩu qua môi trường, không ghi thông tin đăng nhập vào script.
- Trong trang catalog đầu tiên có biến thể `stock >= QUOTA`, `price > 2000`, không trùng khung giờ với chiến dịch khác. Script gọi `?size=50`; backend giới hạn còn tối đa 48 sản phẩm, đọc danh sách ở `items` và tồn kho ở `variants` của chi tiết sản phẩm.
- Dùng DB dev riêng cho lượt thử, không có khách/job khác thay đổi đơn hoặc tồn kho trong lúc đo. Dọn dữ liệu k6 cũ trước khi chạy lại để tránh chiến dịch trùng giờ và tồn kho đã bị trừ.

`setup()` đăng nhập admin, chọn biến thể, tạo chiến dịch tên `k6-<runId>` (bắt đầu trước một phút, kết thúc sau 30 phút, giá `floor(price * 0.7)`), rồi đăng ký tài khoản `k6-<runId>-<n>@loadtest.local`. Đăng ký theo lô tối đa 20 request với `http.batch`; setup có giới hạn 10 phút. Tổng tiền được lấy một lần từ `CheckoutSummary.total` trước lượt tranh mua, nên bao gồm phí vận chuyển của backend.

## Chạy từ thư mục gốc repo

Git Bash: xuất `ADMIN_EMAIL` và `ADMIN_PASSWORD` của tài khoản admin trong shell, rồi chạy đúng lệnh:

```bash
docker run --rm -i -e ADMIN_EMAIL -e ADMIN_PASSWORD grafana/k6:1.3.0 run - < load-test/flash-sale.js
```

PowerShell: đặt `$env:ADMIN_EMAIL` và `$env:ADMIN_PASSWORD` trước khi chạy. Dùng UTF-8 cho stdin để giữ nguyên địa chỉ tiếng Việt, kể cả trên Windows PowerShell 5.1:

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Get-Content -Raw -Encoding UTF8 load-test/flash-sale.js | docker run --rm -i -e ADMIN_EMAIL -e ADMIN_PASSWORD grafana/k6:1.3.0 run -
```

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `ADMIN_EMAIL` | Bắt buộc | Email tài khoản có quyền ADMIN |
| `ADMIN_PASSWORD` | Bắt buộc | Mật khẩu admin |
| `BASE_URL` | `http://host.docker.internal:8081` | Địa chỉ backend nhìn từ container k6 |
| `USERS` | `500` | Số tài khoản, VU và tổng request đặt đơn |
| `QUOTA` | `100` | Số suất chiến dịch, cũng là số đơn 201 bắt buộc |

`USERS` và `QUOTA` phải là số nguyên dương, `USERS >= QUOTA`; để có tranh mua và phản hồi 409, dùng `USERS > QUOTA`. Thiếu thông tin admin sẽ dừng ngay trước mọi request.

Muốn đổi cấu hình, thêm `-e BASE_URL=... -e USERS=... -e QUOTA=...` trước tên image Docker. Ví dụ Git Bash:

```bash
docker run --rm -i -e ADMIN_EMAIL -e ADMIN_PASSWORD -e USERS=200 -e QUOTA=10 grafana/k6:1.3.0 run - < load-test/flash-sale.js
```

Lưu output thật (số 201/409, p95, thời gian chạy, cấu hình máy) để cập nhật README ở gốc repo. Log setup có `runId`, `itemId`, `variantId`, tồn kho ban đầu; teardown in `sold/quota`.

## Dọn dữ liệu DB dev

Dừng backend và mọi lượt k6 trước khi dọn để tránh request/job ghi đồng thời. Kết nối PostgreSQL dev (mặc định `localhost:5434`, database/user `technest`, hoặc theo `.env`). Chỉ chạy SQL dưới đây trên DB dev dành cho load test: nó xóa **mọi** tài khoản có email kết thúc bằng `@loadtest.local` và chiến dịch tên bắt đầu bằng `k6-`, kể cả lượt chạy dở hoặc thất bại ở setup.

Hoàn kho trước khi xóa đơn theo tổng `order_items.quantity`; bỏ qua đơn `CANCELLED` vì luồng hủy đã hoàn kho. `order_items` được xóa cascade theo đơn; các dòng và usages của chiến dịch cũng được xóa cascade. Toàn bộ thao tác nằm trong một transaction; lỗi khóa ngoại (ví dụ khách khác đã mua chiến dịch k6) phải rollback và được xem xét trước khi chạy lại.

```sql
BEGIN;

UPDATE product_variants AS variant
SET stock = variant.stock + restored.quantity
FROM (
    SELECT item.variant_id, SUM(item.quantity)::integer AS quantity
    FROM order_items AS item
    JOIN orders AS ord ON ord.id = item.order_id
    JOIN users AS buyer ON buyer.id = ord.user_id
    WHERE buyer.email LIKE '%@loadtest.local'
      AND ord.status <> 'CANCELLED'
    GROUP BY item.variant_id
) AS restored
WHERE variant.id = restored.variant_id;

DELETE FROM orders
WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@loadtest.local');

DELETE FROM flash_sale_usages
WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@loadtest.local');

DELETE FROM cart_items
WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@loadtest.local');

DELETE FROM refresh_tokens
WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@loadtest.local');

DELETE FROM users WHERE email LIKE '%@loadtest.local';

DELETE FROM flash_sales WHERE name LIKE 'k6-%';

COMMIT;
```

Sau khi transaction thành công, chạy lại đoạn SQL không hoàn kho thêm vì các đơn k6 đã bị xóa. Khởi động lại backend khi cần chạy lượt tiếp theo.
