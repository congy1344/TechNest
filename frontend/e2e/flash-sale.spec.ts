import { expect, test } from "@playwright/test";
import { API_URL, fillCheckoutAddress, findInStockProduct, loginAdminApi, uniqueEmail } from "./helpers";

test("flash sale buy-now updates storefront watcher in real time via SSE", async ({ browser, request }) => {
  const adminToken = await loginAdminApi(request);

  const activeSalesRes = await request.get(`${API_URL}/api/catalog/flash-sales`);
  expect(activeSalesRes.ok()).toBeTruthy();
  const activeSales = (await activeSalesRes.json()) as Array<{
    items: Array<{ variantId: number }>;
  }>;
  const activeVariants = new Set(activeSales.flatMap((sale) => sale.items.map((item) => item.variantId)));

  const product = await findInStockProduct(request, { minStock: 5, excludeVariantIds: activeVariants });
  const now = Date.now();
  const campaignName = `E2E Flash Sale ${now}`;
  const salePrice = Math.floor(product.price * 0.7);

  const createSaleRes = await request.post(`${API_URL}/api/admin/flash-sales`, {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: {
      name: campaignName,
      startsAt: new Date(now - 60_000).toISOString(),
      endsAt: new Date(now + 10 * 60_000).toISOString(),
      items: [
        {
          variantId: product.variantId,
          salePrice,
          quota: 2,
          perUserLimit: 1,
        },
      ],
    },
  });
  expect(createSaleRes.status()).toBe(201);
  const createdSale = (await createSaleRes.json()) as {
    id: number;
    items: Array<{ id: number }>;
  };
  const flashSaleItemId = createdSale.items[0].id;

  const watcherContext = await browser.newContext();
  const buyerContext = await browser.newContext();

  try {
    const watcherPage = await watcherContext.newPage();
    await watcherPage.goto("/");
    const saleSection = watcherPage.locator("section", { hasText: campaignName });
    await expect(saleSection).toBeVisible();
    await expect(saleSection.getByText("Đã bán 0/2")).toBeVisible();

    const buyerPage = await buyerContext.newPage();
    await buyerPage.goto("/register");
    await buyerPage.locator("#register-email").fill(uniqueEmail("flashsale"));
    await buyerPage.locator("#register-name").fill("Người Mua Flash Sale");
    await buyerPage.locator("#register-password").fill("E2ePass@123");
    await buyerPage.locator("#register-confirm-password").fill("E2ePass@123");
    await buyerPage.getByRole("button", { name: "Tạo tài khoản" }).click();
    await expect(buyerPage).toHaveURL(/\/$/);

    await buyerPage.goto(
      `/products/${encodeURIComponent(product.slug)}?variant=${encodeURIComponent(product.sku)}`,
    );
    const offerBox = buyerPage.getByRole("region", { name: "Ưu đãi flash sale" });
    await expect(offerBox).toBeVisible();
    await expect(offerBox.getByText("Đã bán 0/2")).toBeVisible();

    await offerBox.getByRole("button", { name: "Mua ngay giá sốc" }).click();
    await expect(buyerPage).toHaveURL(new RegExp(`/checkout\\?flashSaleItemId=${flashSaleItemId}&quantity=1`));

    await fillCheckoutAddress(buyerPage);
    await buyerPage.getByRole("button", { name: "Đặt hàng" }).click();

    await expect(buyerPage).toHaveURL(/\/account\/orders\/TN[A-Z0-9]+/);
    await expect(buyerPage.getByRole("heading", { level: 2, name: "Đặt hàng thành công" })).toBeVisible();

    // Watcher receives real-time SSE stock_update without reloading the page.
    await expect(saleSection.getByText("Đã bán 1/2")).toBeVisible({ timeout: 10_000 });
  } finally {
    await Promise.all([watcherContext.close(), buyerContext.close()]);
  }
});
