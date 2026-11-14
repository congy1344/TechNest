import { expect, test } from "vitest";
import { formatRemaining } from "./countdown";

test.each([
  [0, "00:00"],
  [61_000, "01:01"],
  [-5, "00:00"],
  [15 * 60_000, "15:00"],
  [3_723_000, "1:02:03"],
])("formats %i milliseconds as %s", (ms, expected) => {
  expect(formatRemaining(ms)).toBe(expected);
});
