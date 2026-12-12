import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ADMIN_EMAIL, ADMIN_PASSWORD, API_URL, findInStockProduct, uniqueEmail } from "./helpers";

test("admin signs in, views dashboard, and transitions customer order to delivered", async ({ page, request }) => {
  const product = await findInStockProduct(request, { minStock: 2 });

  const registerRes = await request.post(`${API_URL}/api/auth/register`, {
    data: {
      email: uniqueEmail("admin-order"),
      password: "E2ePass@123",
      fullName: "Khách Đơn Hàng E2E",
    },
  });
  expect(registerRes.status()).toBe(201);
  const buyerAuth = (await registerRes.json()) as { accessToken: string };
  const buyerHeaders = { Authorization: `Bearer ${buyerAuth.accessToken}` };

  const addCartRes = await request.put(`${API_URL}/api/cart/items/${product.variantId}`, {
    headers: buyerHeaders,
    data: { quantity: 1 },
  });
  expect(addCartRes.ok()).toBeTruthy();

  const summaryRes = await request.get(`${API_URL}/api/checkout`, { headers: buyerHeaders });
  expect(summaryRes.ok()).toBeTruthy();
  const summary = (await summaryRes.json()) as { total: number };

  const orderRes = await request.post(`${API_URL}/api/orders`, {
    headers: buyerHeaders,
    data: {
      clientRequestId: randomUUID(),
      paymentMethod: "COD",
      shippingAddress: {
        recipientName: "Khách Đơn Hàng E2E",
        phone: "0912345678",
        province: "Hà Nội",
        ward: "Phường Ba Đình",
        addressLine: "12 Nguyễn Thái Học",
      },
      note: null,
      expectedTotal: summary.total,
      flashSaleItemId: null,
      quantity: null,
    },
  });
  expect(orderRes.status()).toBe(201);
  const order = (await orderRes.json()) as { code: string };

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);

  await page.locator("#login-email").fill(ADMIN_EMAIL);
  await page.locator("#login-password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập" }).click();

  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1, name: "Tổng quan vận hành" })).toBeVisible();
  await expect(page.getByText("Doanh thu giao thành công")).toBeVisible();

  await page.goto(`/admin/orders/${encodeURIComponent(order.code)}`);
  await expect(page.getByRole("heading", { level: 1, name: `Đơn hàng ${order.code}` })).toBeVisible();
  await expect(page.getByText("Đã xác nhận").first()).toBeVisible();

  await page.getByRole("button", { name: "Chuyển sang đang giao" }).click();
  const deliverBtn = page.getByRole("button", { name: "Xác nhận đã giao" });
  await expect(deliverBtn).toBeVisible();

  await deliverBtn.click();
  await expect(page.getByText("Đã giao").first()).toBeVisible();
  await expect(deliverBtn).toBeHidden();
});
