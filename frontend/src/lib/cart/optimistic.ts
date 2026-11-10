import type { components } from "../api/schema";

export type Cart = components["schemas"]["Cart"];
export type CartAction =
  | { type: "set"; variantId: number; quantity: number }
  | { type: "remove"; variantId: number };

export function applyOptimistic(cart: Cart, action: CartAction): Cart {
  const items = action.type === "remove"
    ? cart.items.filter((item) => item.variantId !== action.variantId)
    : cart.items.map((item) => {
      if (item.variantId !== action.variantId) return item;
      return {
        ...item,
        quantity: action.quantity,
        issue: item.stock === 0 ? "OUT_OF_STOCK" as const
          : action.quantity > item.stock ? "INSUFFICIENT_STOCK" as const : null,
      };
    });

  return {
    ...cart,
    items,
    totalQuantity: items.reduce((total, item) => total + item.quantity, 0),
    subtotal: items.reduce((total, item) => total + (item.issue ? 0 : item.price * item.quantity), 0),
    hasIssues: items.some((item) => item.issue !== null),
  };
}
