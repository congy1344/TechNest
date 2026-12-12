"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import { useAuth } from "../auth/auth-provider";
import {
  addGuestLine, GUEST_CART_KEY, readGuestCart, removeGuestLine,
  setGuestLine, writeGuestCart, type CartLine,
} from "./guest-cart";
import { createMergeOnce } from "./merge";
import { applyOptimistic, type Cart, type CartAction } from "./optimistic";

type CartContextValue = {
  cart: Cart | undefined;
  isLoading: boolean;
  count: number;
  add(variantId: number, quantity: number): Promise<void>;
  setQuantity(variantId: number, quantity: number): Promise<void>;
  remove(variantId: number): Promise<void>;
  drawerOpen: boolean;
  setDrawerOpen(open: boolean): void;
};

const CartContext = createContext<CartContextValue | null>(null);
const UPDATE_ERROR = "Không thể cập nhật giỏ hàng";

function showError(error: unknown): void {
  toast.error(typeof error === "object" && error !== null &&
    "detail" in error && typeof error.detail === "string" ? error.detail : UPDATE_ERROR);
}

function cartResponse(result: { data?: Cart; error?: unknown; response: Response }): Cart {
  if (!result.response.ok || !result.data) throw result.error ?? new Error(UPDATE_ERROR);
  return result.data;
}

async function fetchCart(signal?: AbortSignal): Promise<Cart> {
  return cartResponse(await api.GET("/api/cart", { signal }));
}

function storedLines(): CartLine[] {
  try {
    return readGuestCart(window.localStorage);
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const queryClient = useQueryClient();
  const userId = status === "authenticated" ? user?.id : undefined;
  const currentUser = useRef<number | undefined>(undefined);
  const merger = useRef<{ owner: number; run: ReturnType<typeof createMergeOnce> } | null>(null);
  const [lines, setLines] = useState<CartLine[]>(storedLines);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const cartKey = ["cart", userId] as const;

  useEffect(() => {
    if (currentUser.current !== undefined && currentUser.current !== userId) {
      queryClient.removeQueries({
        queryKey: userId === undefined ? ["cart"] : ["cart", currentUser.current],
      });
    }
    currentUser.current = userId;
  }, [userId, queryClient]);

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if ((event.key === GUEST_CART_KEY || event.key === null) &&
        event.storageArea === window.localStorage) setLines(storedLines());
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const serverCart = useQuery({
    queryKey: cartKey,
    queryFn: ({ signal }) => fetchCart(signal),
    enabled: userId !== undefined,
  });
  const preview = useQuery({
    queryKey: ["cart-preview", lines],
    queryFn: async ({ signal }) => cartResponse(await api.POST("/api/catalog/cart/preview", {
      body: { items: lines }, signal,
    })),
    enabled: status === "guest",
  });

  useEffect(() => {
    if (userId === undefined) return;
    const guestLines = storedLines();
    if (!guestLines.length) return;
    if (merger.current?.owner !== userId) {
      merger.current = { owner: userId, run: createMergeOnce(async () => {
        async function mergeStoredCart(): Promise<Cart> {
          if (currentUser.current !== userId) throw new Error(UPDATE_ERROR);
          // Re-read under the lock: another tab may already have merged and cleared it.
          const items = readGuestCart(window.localStorage);
          if (!items.length) return fetchCart();
          const merged = cartResponse(await api.POST("/api/cart/merge", { body: { items } }));
          window.localStorage.removeItem(GUEST_CART_KEY);
          setLines(storedLines());
          return merged;
        }
        if (navigator.locks) return navigator.locks.request(GUEST_CART_KEY, mergeStoredCart);
        // shortcut: browsers without Web Locks only deduplicate merges within this provider.
        return mergeStoredCart();
      }) };
    }
    let active = true;
    void merger.current.run(guestLines).then(async (merged) => {
      if (!active) return;
      const queryKey = ["cart", userId];
      await queryClient.cancelQueries({ queryKey });
      if (!active) return;
      setLines(storedLines());
      queryClient.setQueryData(queryKey, merged);
      void queryClient.invalidateQueries({ queryKey: ["checkout", userId] });
    }).catch((error: unknown) => {
      if (active) showError(error);
    });
    return () => { active = false; };
  }, [userId, queryClient]);

  const mutation = useMutation({
    mutationFn: async ({ action, owner }: { action: CartAction; owner: number }) => {
      if (currentUser.current !== owner) throw new Error(UPDATE_ERROR);
      const params = { path: { variantId: action.variantId } };
      return cartResponse(action.type === "set"
        ? await api.PUT("/api/cart/items/{variantId}", { params, body: { quantity: action.quantity } })
        : await api.DELETE("/api/cart/items/{variantId}", { params }));
    },
    onMutate: async ({ action, owner }) => {
      const queryKey = ["cart", owner];
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Cart>(queryKey);
      if (previous && currentUser.current === owner) {
        queryClient.setQueryData(queryKey, applyOptimistic(previous, action));
      }
      return { previous, queryKey };
    },
    onError: (error, { owner }, context) => {
      if (currentUser.current !== owner) return;
      if (context?.previous) queryClient.setQueryData(context.queryKey, context.previous);
      showError(error);
    },
    onSettled: (_data, _error, { owner }) => {
      if (currentUser.current === owner) {
        return queryClient.invalidateQueries({ queryKey: ["cart", owner] });
      }
    },
  });

  const activeQuery = status === "authenticated" ? serverCart : preview;
  const queryError = status === "loading" ? null : activeQuery.error;
  useEffect(() => { if (queryError) showError(queryError); }, [queryError]);

  function updateGuest(update: (previous: CartLine[]) => CartLine[]): void {
    try {
      if (status !== "guest") throw new Error(UPDATE_ERROR);
      const next = update(readGuestCart(window.localStorage));
      writeGuestCart(window.localStorage, next);
      setLines(next);
    } catch (error) {
      showError(error);
      throw error;
    }
  }

  async function setQuantity(variantId: number, quantity: number): Promise<void> {
    if (userId !== undefined) {
      await mutation.mutateAsync({ action: { type: "set", variantId, quantity }, owner: userId });
    } else {
      updateGuest((previous) => setGuestLine(previous, variantId, quantity));
    }
  }

  async function remove(variantId: number): Promise<void> {
    if (userId !== undefined) {
      await mutation.mutateAsync({ action: { type: "remove", variantId }, owner: userId });
    } else {
      updateGuest((previous) => removeGuestLine(previous, variantId));
    }
  }

  async function add(variantId: number, quantity: number): Promise<void> {
    if (userId !== undefined) {
      let cart = queryClient.getQueryData<Cart>(cartKey);
      if (!cart) {
        try {
          cart = await queryClient.fetchQuery<Cart>({ queryKey: cartKey, queryFn: ({ signal }) => fetchCart(signal) });
        } catch (error) {
          showError(error);
          throw error;
        }
      }
      const existing = cart.items.find((item) => item.variantId === variantId);
      if (existing?.maxQuantity === 0) {
        const error = { detail: "Sản phẩm đã hết hàng" };
        showError(error);
        throw error;
      }
      await setQuantity(variantId, Math.min(existing?.maxQuantity ?? 10, (existing?.quantity ?? 0) + quantity));
      if (currentUser.current !== userId) return;
    } else {
      updateGuest((previous) => addGuestLine(previous, variantId, quantity));
    }
    setDrawerOpen(true);
  }

  const cart = status === "loading" ? undefined : activeQuery.data;
  return (
    <CartContext.Provider value={{
      cart,
      isLoading: status === "loading" || activeQuery.isLoading,
      count: cart?.totalQuantity ?? 0,
      add, setQuantity, remove, drawerOpen, setDrawerOpen,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart phải được dùng trong CartProvider");
  return context;
}
