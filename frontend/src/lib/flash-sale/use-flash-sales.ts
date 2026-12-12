"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { components } from "../api/schema";
import { ApiError } from "../auth/auth-provider";

export type FlashSale = components["schemas"]["FlashSale"];
export type FlashSaleItem = components["schemas"]["FlashSaleItem"];

export interface FlashSaleStockEvent {
  itemId: number;
  sold: number;
  quota: number;
  remaining: number;
}

interface StreamListener {
  onStockUpdate(event: FlashSaleStockEvent): void;
  onSnapshot(snapshot: FlashSale[]): void;
}

const streamListeners = new Set<StreamListener>();
let sharedEventSource: EventSource | null = null;

function subscribeFlashSaleStream(listener: StreamListener): () => void {
  if (typeof EventSource === "undefined") {
    return () => {};
  }
  streamListeners.add(listener);
  if (!sharedEventSource) {
    const source = new EventSource("/api/catalog/flash-sales/stream");
    source.addEventListener("stock_update", (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent<string>).data) as FlashSaleStockEvent;
        for (const entry of streamListeners) entry.onStockUpdate(parsed);
      } catch {
        // Bỏ qua payload SSE không hợp lệ để không làm gián đoạn luồng nhận sự kiện.
      }
    });
    source.addEventListener("snapshot", (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent<string>).data) as FlashSale[];
        for (const entry of streamListeners) entry.onSnapshot(parsed);
      } catch {
        // Bỏ qua snapshot không hợp lệ; cơ chế polling 15 giây vẫn đồng bộ lại dữ liệu.
      }
    });
    sharedEventSource = source;
  }

  return () => {
    streamListeners.delete(listener);
    if (streamListeners.size === 0 && sharedEventSource) {
      sharedEventSource.close();
      sharedEventSource = null;
    }
  };
}

export function applyFlashSaleStockEvent(
  sales: FlashSale[] | undefined,
  event: FlashSaleStockEvent,
): FlashSale[] | undefined {
  if (!sales) return sales;
  let changed = false;
  const next = sales.map((sale) => {
    let saleChanged = false;
    const items = sale.items.map((item) => {
      if (item.id !== event.itemId || (item.sold === event.sold && item.quota === event.quota)) {
        return item;
      }
      saleChanged = true;
      changed = true;
      return { ...item, sold: event.sold, quota: event.quota };
    });
    return saleChanged ? { ...sale, items } : sale;
  });
  return changed ? next : sales;
}

export function useFlashSales() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["flash-sales"],
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/catalog/flash-sales", { signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    refetchInterval: 15_000,
  });
  const { data, refetch } = query;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      const now = Date.now();
      const next = data?.flatMap((sale) => [Date.parse(sale.startsAt), Date.parse(sale.endsAt)])
        .filter((time) => time > now).sort((a, b) => a - b)[0];
      if (next === undefined) return;
      timer = setTimeout(() => {
        void refetch();
        schedule();
      }, next - now);
    }
    schedule();
    return () => clearTimeout(timer);
  }, [data, refetch]);

  useEffect(() => {
    return subscribeFlashSaleStream({
      onStockUpdate: (event) => {
        queryClient.setQueryData<FlashSale[]>(["flash-sales"], (current) =>
          applyFlashSaleStockEvent(current, event),
        );
      },
      onSnapshot: (snapshot) => {
        queryClient.setQueryData<FlashSale[]>(["flash-sales"], snapshot);
      },
    });
  }, [queryClient]);

  return query;
}

export function findFlashItem(sales: FlashSale[] | undefined, variantId: number): FlashSaleItem | null {
  for (const sale of sales ?? []) {
    if (sale.status !== "ACTIVE") continue;
    const item = sale.items.find((item) => item.variantId === variantId);
    if (item) return item;
  }
  return null;
}

export function soldPercent(item: Pick<FlashSaleItem, "sold" | "quota">): number {
  return item.quota > 0 ? Math.max(0, Math.min(100, Math.floor(item.sold / item.quota * 100))) : 0;
}

export function useFlashSaleClock(sale: FlashSale) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const initial = setTimeout(update, 0);
    const interval = setInterval(update, 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, []);

  const upcoming = now === null ? sale.status === "UPCOMING" : now < Date.parse(sale.startsAt);
  const remaining = now === null ? null : Math.max(0, Date.parse(upcoming ? sale.startsAt : sale.endsAt) - now);
  const ended = now !== null && now >= Date.parse(sale.endsAt);
  return { upcoming, remaining, ended };
}
