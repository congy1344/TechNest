import { expect, test } from "vitest";
import { formatVnd } from "./format";

test("formats VND amounts", () => {
  expect(formatVnd(1990000)).toBe("1.990.000\u00a0₫");
  expect(formatVnd(0)).toBe("0\u00a0₫");
});
