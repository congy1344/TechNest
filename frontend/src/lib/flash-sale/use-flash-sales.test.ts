import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { FlashSale, FlashSaleItem } from "./use-flash-sales";
import { applyFlashSaleStockEvent, useFlashSaleClock, useFlashSales } from "./use-flash-sales";

const state = vi.hoisted(() => ({
  sales: [] as FlashSale[],
  refetch: vi.fn(),
  setQueryData: vi.fn((_key: unknown, updater: unknown) => {
    if (typeof updater === "function") {
      state.sales = (updater as (current: FlashSale[] | undefined) => FlashSale[])(state.sales);
    } else {
      state.sales = updater as FlashSale[];
    }
  }),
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
  useQueryClient: () => ({ setQueryData: state.setQueryData }),
}));

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  readonly url: string;
  readonly listeners = new Map<string, Set<(event: MessageEvent<string>) => void>>();
  closed = false;

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: MessageEvent<string>) => void) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  emit(type: string, payload: unknown) {
    const event = { data: JSON.stringify(payload) } as MessageEvent<string>;
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  close() {
    this.closed = true;
  }
}

const originalEventSource = globalThis.EventSource;

const item: FlashSaleItem = {
  id: 10, variantId: 2, productSlug: "dien-thoai", productName: "Điện thoại",
  variantName: "Bạc / 256GB", thumbnailUrl: null, originalPrice: 10_000_000,
  salePrice: 8_000_000, quota: 10, sold: 3, perUserLimit: 2,
};
const sale: FlashSale = {
  id: 1, name: "Giá sốc", status: "UPCOMING", items: [item],
  startsAt: "2026-11-14T00:00:02Z", endsAt: "2026-11-14T00:00:04Z",
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-14T00:00:00Z"));
  vi.clearAllMocks();
  FakeEventSource.instances = [];
  state.effects = [];
  state.sales = [sale];
  state.now = null;
});
afterEach(() => {
  vi.useRealTimers();
  if (originalEventSource) {
    globalThis.EventSource = originalEventSource;
  } else {
    Reflect.deleteProperty(globalThis, "EventSource");
  }
});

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

describe("flash sale SSE updates", () => {
  test("applyFlashSaleStockEvent updates matching item immutably and keeps reference when unchanged", () => {
    expect(applyFlashSaleStockEvent(undefined, { itemId: 10, sold: 4, quota: 10, remaining: 6 })).toBeUndefined();

    const unchanged = applyFlashSaleStockEvent([sale], { itemId: 10, sold: 3, quota: 10, remaining: 7 });
    expect(unchanged).toBeDefined();
    expect(unchanged?.[0]).toBe(sale);

    const unknown = applyFlashSaleStockEvent([sale], { itemId: 999, sold: 1, quota: 10, remaining: 9 });
    expect(unknown?.[0]).toBe(sale);

    const updated = applyFlashSaleStockEvent([sale], { itemId: 10, sold: 8, quota: 10, remaining: 2 });
    expect(updated).not.toBe([sale]);
    expect(updated?.[0].items[0].sold).toBe(8);
    expect(sale.items[0].sold).toBe(3);
  });

  test("shares a single EventSource, updates query cache on SSE events, and closes on last unmount", () => {
    globalThis.EventSource = FakeEventSource as unknown as typeof EventSource;

    useFlashSales();
    const unsub1 = state.effects[1]();
    useFlashSales();
    const unsub2 = state.effects[3]();

    expect(FakeEventSource.instances).toHaveLength(1);
    const source = FakeEventSource.instances[0];
    expect(source.url).toBe("/api/catalog/flash-sales/stream");
    expect(source.closed).toBe(false);

    source.emit("stock_update", { itemId: 10, sold: 9, quota: 10, remaining: 1 });
    expect(state.sales[0].items[0].sold).toBe(9);

    const replacement: FlashSale[] = [{
      ...sale,
      status: "ACTIVE",
      items: [{ ...item, sold: 10 }],
    }];
    source.emit("snapshot", replacement);
    expect(state.sales).toEqual(replacement);

    unsub1();
    expect(source.closed).toBe(false);
    unsub2();
    expect(source.closed).toBe(true);
  });
});
