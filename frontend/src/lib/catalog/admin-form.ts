export function parseCatalogObject(source: string): Record<string, unknown> {
  if (!source.trim()) return {};
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error("Nhập JSON hợp lệ, ví dụ {\"màu\": \"Bạc\"}.");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Nhập một đối tượng JSON gồm các cặp khóa và giá trị.");
  }
  return value as Record<string, unknown>;
}

export function parseVariantAttributes(source: string): Record<string, string> {
  const entries = Object.entries(parseCatalogObject(source));
  if (entries.some(([key, value]) => !key.trim() || typeof value !== "string" || !value.trim())) {
    throw new Error("Tên và giá trị thuộc tính phải là văn bản có nội dung.");
  }
  return Object.fromEntries(entries) as Record<string, string>;
}

export function adminProductsHref(page: number, query: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page) params.set("page", String(page));
  const search = params.toString();
  return search ? `/admin/products?${search}` : "/admin/products";
}
