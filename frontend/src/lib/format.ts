const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

export function formatVnd(amount: number | bigint): string {
  return vndFormatter.format(amount);
}
