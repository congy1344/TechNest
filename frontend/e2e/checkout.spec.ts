import { expect, test } from "@playwright/test";
import { fillCheckoutAddress, findInStockProduct, uniqueEmail } from "./helpers";

test("guest adds to cart, registers, merges cart, and completes COD checkout", async ({ page, request }) => {
  const product = await findInStockProduct(request, { minStock: 2 });

  await page.goto(`/products/${encodeURIComponent(product.slug)}?variant=${encodeURIComponent(product.sku)}`);
  await expect(page.getByRole("heading", { level: 1, name: product.name })).toBeVisible();

  await page.getByRole("button", { name: "Thêm vào giỏ" }).click();
  await expect(page.getByText("Đã thêm vào giỏ")).toBeVisible();

  await page.goto("/cart");
  await expect(page.getByRole("heading", { level: 1, name: "Giỏ hàng" })).toBeVisible();
  await expect(page.getByText(product.name).first()).toBeVisible();

  await page.getByRole("button", { name: "Đặt hàng" }).click();
  await expect(page).toHaveURL(/\/login\?next=(%2F|\/)checkout/);

  await page.getByRole("link", { name: "Chưa có tài khoản? Đăng ký" }).click();
  await expect(page).toHaveURL(/\/register\?next=(%2F|\/)checkout/);

  await page.locator("#register-email").fill(uniqueEmail("checkout"));
  await page.locator("#register-name").fill("Khách E2E");
  await page.locator("#register-password").fill("E2ePass@123");
  await page.locator("#register-confirm-password").fill("E2ePass@123");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();

  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByRole("heading", { name: "Tóm tắt đơn hàng" }).first()).toBeVisible();
  await expect(page.getByText(product.name).first()).toBeVisible();

  await fillCheckoutAddress(page);
  await page.getByRole("button", { name: "Đặt hàng" }).click();

  await expect(page).toHaveURL(/\/account\/orders\/TN[A-Z0-9]+/);
  await expect(page.getByRole("heading", { level: 2, name: "Đặt hàng thành công" })).toBeVisible();
});
