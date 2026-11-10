import type { CartLine } from "./guest-cart";
import type { Cart } from "./optimistic";

export function createMergeOnce(fn: (lines: CartLine[]) => Promise<Cart>): (lines: CartLine[]) => Promise<Cart> {
  let pending: Promise<Cart> | null = null;
  return (lines) => {
    if (pending) return pending;
    pending = fn(lines).finally(() => { pending = null; });
    return pending;
  };
}
