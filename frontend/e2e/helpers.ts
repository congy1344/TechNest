import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const API_URL = process.env.E2E_API_URL ?? "http://localhost:8081";
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@technest.local";
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "Admin@12345";

export interface CatalogProductOption {
  slug: string;
  name: string;
  variantId: number;
  sku: string;
  price: number;
  stock: number;
}

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@e2e.local`;
}

export async function loginAdminApi(request: APIRequestContext): Promise<string> {
  const response = await request.post(`${API_URL}/api/auth/login`, {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as { accessToken: string };
  return body.accessToken;
}

export async function findInStockProduct(
  request: APIRequestContext,
  options: { minStock?: number; excludeVariantIds?: Set<number> } = {},
): Promise<CatalogProductOption> {
  const minStock = options.minStock ?? 1;
  const exclude = options.excludeVariantIds ?? new Set<number>();

  const listResponse = await request.get(`${API_URL}/api/catalog/products?size=20`);
  expect(listResponse.ok()).toBeTruthy();
  const list = (await listResponse.json()) as {
    items: Array<{ slug: string; name: string }>;
  };

  for (const product of list.items) {
    const detailResponse = await request.get(
      `${API_URL}/api/catalog/products/${encodeURIComponent(product.slug)}`,
    );
    expect(detailResponse.ok()).toBeTruthy();
    const detail = (await detailResponse.json()) as {
      slug: string;
      name: string;
      variants: Array<{ id: number; sku: string; price: number; stock: number }>;
    };
    const variant = detail.variants.find(
      (entry) => entry.stock >= minStock && entry.price > 2000 && !exclude.has(entry.id),
    );
    if (variant) {
      return {
        slug: detail.slug,
        name: detail.name,
        variantId: variant.id,
        sku: variant.sku,
        price: variant.price,
        stock: variant.stock,
      };
    }
  }

  throw new Error(`No in-stock product variant found with stock >= ${minStock}`);
}

export async function fillCheckoutAddress(page: Page): Promise<void> {
  await page.locator("#checkout-recipientName").fill("Nguyễn E2E");
  await page.locator("#checkout-phone").fill("0912345678");
  await page.locator("#checkout-province").click();
  await page.getByRole("option", { name: "Hà Nội", exact: true }).click();
  await page.locator("#checkout-ward").fill("Phường Ba Đình");
  await page.locator("#checkout-addressLine").fill("12 Nguyễn Thái Học");
}
