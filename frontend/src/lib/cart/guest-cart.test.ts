import { expect, test } from "vitest";
import { addGuestLine, readGuestCart, removeGuestLine } from "./guest-cart";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

test("returns an empty guest cart for invalid JSON", () => {
  const storage = memoryStorage();
  storage.setItem("technest.cart.v1", "không phải json");
  expect(readGuestCart(storage)).toEqual([]);
});

test("drops invalid lines, combines duplicates and caps quantities at ten", () => {
  const storage = memoryStorage();
  storage.setItem("technest.cart.v1", JSON.stringify([
    { variantId: "1", quantity: 2 },
    { variantId: 5, quantity: -1 },
    { variantId: 5, quantity: 999 },
    { variantId: 5, quantity: 3 },
    { variantId: 7, quantity: 2.5 },
  ]));
  expect(readGuestCart(storage)).toEqual([{ variantId: 5, quantity: 10 }]);
});

test("adds to an existing guest line and caps at ten", () => {
  expect(addGuestLine([{ variantId: 5, quantity: 9 }], 5, 3)).toEqual([
    { variantId: 5, quantity: 10 },
  ]);
});

test("removes only the requested guest line", () => {
  expect(removeGuestLine([
    { variantId: 5, quantity: 9 },
    { variantId: 7, quantity: 2 },
  ], 5)).toEqual([{ variantId: 7, quantity: 2 }]);
});
