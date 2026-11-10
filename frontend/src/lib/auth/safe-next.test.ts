import { expect, test } from "vitest";
import { safeNext } from "./safe-next";

test.each([
  ["/account", "/account"],
  ["/products?q=a", "/products?q=a"],
  [null, "/"],
  ["//evil.com", "/"],
  ["https://evil.com", "/"],
  ["/\\evil.com", "/"],
])("safeNext(%s) returns %s", (next, expected) => {
  expect(safeNext(next)).toBe(expected);
});
