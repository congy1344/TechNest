import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { FlashSale } from "./use-flash-sales";
import { useFlashSaleClock, useFlashSales } from "./use-flash-sales";

const state = vi.hoisted(() => ({
  sales: [] as FlashSale[],
  refetch: vi.fn(),
  effects: [] as (() => (() => void))[],
  now: null as number | null,
  setNow: vi.fn(),
  options: null as null | { refetchInterval: number; queryFn(context: { signal: AbortSignal }): Promise<FlashSale[]> },
}));
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useEffect: (effect: () => () => void) => { state.effects.push(effect); },
  useState: () => [state.now, state.setNow],
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: NonNullable<typeof state.options>) => {
    state.options = options;
    return { data: state.sales, refetch: state.refetch };
  },
}));

const sale: FlashSale = {
  id: 1, name: "Giá sốc", status: "UPCOMING", items: [],
  startsAt: "2026-11-14T00:00:02Z", endsAt: "2026-11-14T00:00:04Z",
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-14T00:00:00Z"));
  vi.clearAllMocks();
  state.effects = [];
  state.sales = [sale];
  state.now = null;
});
afterEach(() => { vi.useRealTimers(); });

describe("flash sale timing", () => {
  test("polls every 15 seconds and refetches at both upcoming boundaries", () => {
    useFlashSales();
    expect(state.options?.refetchInterval).toBe(15_000);
    const cleanup = state.effects[0]();
    vi.advanceTimersByTime(1999);
    expect(state.refetch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(state.refetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    expect(state.refetch).toHaveBeenCalledTimes(2);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  test("clears the boundary timer on unmount or a data update", () => {
    useFlashSales();
    state.effects[0]()();
    vi.advanceTimersByTime(5000);
    expect(state.refetch).not.toHaveBeenCalled();
  });

  test("does not schedule a timer for an empty listing", () => {
    state.sales = [];
    useFlashSales();
    state.effects[0]();
    expect(vi.getTimerCount()).toBe(0);
  });

  test("ticks on the client and releases both timers on unmount", () => {
    useFlashSaleClock(sale);
    const cleanup = state.effects[0]();
    vi.advanceTimersByTime(0);
    expect(state.setNow).toHaveBeenLastCalledWith(Date.now());
    vi.advanceTimersByTime(1000);
    expect(state.setNow).toHaveBeenLastCalledWith(Date.now());
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  test("moves from upcoming to active to ended using client time even with stale API status", () => {
    state.now = Date.parse(sale.startsAt) - 1000;
    expect(useFlashSaleClock(sale)).toEqual({ upcoming: true, remaining: 1000, ended: false });
    state.now = Date.parse(sale.startsAt);
    expect(useFlashSaleClock(sale)).toEqual({ upcoming: false, remaining: 2000, ended: false });
    state.now = Date.parse(sale.endsAt);
    expect(useFlashSaleClock(sale)).toEqual({ upcoming: false, remaining: 0, ended: true });
  });
});
