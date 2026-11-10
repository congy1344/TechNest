import { expect, test, vi } from "vitest";
import type { components } from "../api/schema";
import { createMergeOnce } from "./merge";

const cart: components["schemas"]["Cart"] = {
  items: [], subtotal: 0, totalQuantity: 0, hasIssues: false,
};
const lines = [{ variantId: 5, quantity: 2 }];

test("shares one pending merge and its result between concurrent calls", async () => {
  let resolve!: (value: typeof cart) => void;
  const fn = vi.fn(() => new Promise<typeof cart>((done) => { resolve = done; }));
  const mergeOnce = createMergeOnce(fn);
  const first = mergeOnce(lines);
  const second = mergeOnce(lines);

  expect(fn).toHaveBeenCalledTimes(1);
  expect(fn).toHaveBeenCalledWith(lines);
  expect(second).toBe(first);
  resolve(cart);
  const [firstResult, secondResult] = await Promise.all([first, second]);
  expect(firstResult).toBe(cart);
  expect(secondResult).toBe(firstResult);
});

test("runs a new merge after the previous call completes", async () => {
  const fn = vi.fn().mockResolvedValue(cart);
  const mergeOnce = createMergeOnce(fn);
  await mergeOnce(lines);
  await mergeOnce(lines);
  expect(fn).toHaveBeenCalledTimes(2);
});
