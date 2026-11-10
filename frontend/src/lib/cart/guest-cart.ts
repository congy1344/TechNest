export type CartLine = { variantId: number; quantity: number };

export const GUEST_CART_KEY = "technest.cart.v1";
const MAX_PER_LINE = 10;
const MAX_LINES = 50;

function validLine(variantId: number, quantity: number): boolean {
  return Number.isSafeInteger(variantId) && variantId > 0 &&
    Number.isInteger(quantity) && quantity > 0;
}

function cleanLines(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  const lines = new Map<number, CartLine>();
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const { variantId, quantity } = entry;
    if (!validLine(variantId, quantity)) continue;
    const previous = lines.get(variantId);
    if (!previous && lines.size >= MAX_LINES) continue;
    lines.set(variantId, {
      variantId,
      quantity: Math.min(MAX_PER_LINE, (previous?.quantity ?? 0) + quantity),
    });
  }
  return [...lines.values()];
}

export function readGuestCart(storage: Storage): CartLine[] {
  try {
    return cleanLines(JSON.parse(storage.getItem(GUEST_CART_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

export function writeGuestCart(storage: Storage, lines: CartLine[]): void {
  storage.setItem(GUEST_CART_KEY, JSON.stringify(cleanLines(lines)));
}

export function addGuestLine(lines: CartLine[], variantId: number, qty: number): CartLine[] {
  if (!validLine(variantId, qty)) throw new Error("Số lượng hoặc sản phẩm không hợp lệ");
  const previous = lines.find((line) => line.variantId === variantId);
  return setGuestLine(lines, variantId, Math.min(MAX_PER_LINE, (previous?.quantity ?? 0) + qty));
}

export function setGuestLine(lines: CartLine[], variantId: number, qty: number): CartLine[] {
  if (!validLine(variantId, qty)) throw new Error("Số lượng hoặc sản phẩm không hợp lệ");
  const quantity = Math.min(MAX_PER_LINE, qty);
  if (lines.some((line) => line.variantId === variantId)) {
    return lines.map((line) => line.variantId === variantId ? { variantId, quantity } : line);
  }
  if (lines.length >= MAX_LINES) throw new Error("Giỏ hàng tối đa 50 sản phẩm");
  return [{ variantId, quantity }, ...lines];
}

export function removeGuestLine(lines: CartLine[], variantId: number): CartLine[] {
  return lines.filter((line) => line.variantId !== variantId);
}
