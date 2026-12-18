"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import {
  ArrowRightIcon,
  DeviceMobileIcon,
  GaugeIcon,
  HandbagIcon,
  HeadphonesIcon,
  LaptopIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PackageIcon,
  ReceiptIcon,
  SunIcon,
  UserIcon,
  WatchIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useTheme } from "next-themes";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { useAuth } from "@/lib/auth/auth-provider";
import { formatVnd } from "@/lib/format";

type Suggestion = components["schemas"]["ProductSuggestion"];

const categories = [
  { href: "/products", label: "Tất cả sản phẩm", icon: PackageIcon },
  { href: "/products?category=laptop", label: "Laptop", icon: LaptopIcon },
  { href: "/products?category=dien-thoai", label: "Điện thoại", icon: DeviceMobileIcon },
  { href: "/products?category=tai-nghe", label: "Tai nghe", icon: HeadphonesIcon },
  { href: "/products?category=dong-ho", label: "Đồng hồ", icon: WatchIcon },
  { href: "/products?category=phu-kien", label: "Phụ kiện", icon: PackageIcon },
];

/**
 * Bảng lệnh điều hướng và tìm nhanh sản phẩm bằng phím tắt Cmd/Ctrl + K.
 * Mở và đóng tức thì, không dùng animation để giữ độ phản hồi tối đa khi thao tác bàn phím.
 */
export function CommandPalette() {
  const router = useRouter();
  const { user, status } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<{ query: string; items: Suggestion[] } | null>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
      }
    }
    function onOpenEvent() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("technest:open-command", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("technest:open-command", onOpenEvent);
    };
  }, [open]);

  const trimmedQuery = search.trim();
  const currentResult = trimmedQuery && result?.query === trimmedQuery ? result : null;
  const items = currentResult?.items ?? [];
  const loading = open && Boolean(trimmedQuery) && !currentResult;

  useEffect(() => {
    if (!open || !trimmedQuery) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.GET("/api/catalog/products/suggest", {
          params: { query: { q: trimmedQuery } },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResult({ query: trimmedQuery, items: data ?? [] });
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ query: trimmedQuery, items: [] });
        }
      }
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, trimmedQuery]);

  function go(href: string) {
    setOpen(false);
    setSearch("");
    setResult(null);
    router.push(href);
  }

  if (!open) return null;

  const isDark = resolvedTheme === "dark";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tìm nhanh sản phẩm và điều hướng"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 apple-frosted px-4 pt-[12vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <Command
        shouldFilter={!trimmedQuery}
        className="w-full max-w-xl overflow-hidden rounded-[18px] border border-border bg-popover text-popover-foreground shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          <MagnifyingGlassIcon weight="regular" aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <Command.Input
            autoFocus
            value={search}
            onValueChange={setSearch}
            placeholder="Tìm laptop, tai nghe, hoặc gõ tên trang…"
            className="h-12 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Đóng bảng lệnh"
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <XIcon weight="bold" aria-hidden="true" className="size-4" />
          </button>
        </div>

        <Command.List className="max-h-[60vh] overflow-y-auto p-2">
          <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
            {loading ? "Đang tìm sản phẩm…" : "Không tìm thấy kết quả phù hợp."}
          </Command.Empty>

          {items.length > 0 && (
            <Command.Group
              heading="Sản phẩm gợi ý"
              className="**:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
            >
              {items.map((item) => (
                <Command.Item
                  key={item.slug}
                  value={item.name}
                  onSelect={() => go(`/products/${encodeURIComponent(item.slug)}`)}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-secondary"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Image
                      src={item.thumbnailUrl}
                      alt=""
                      width={40}
                      height={40}
                      sizes="40px"
                      className="size-10 shrink-0 rounded-md bg-white object-contain p-1 ring-1 ring-border/60"
                    />
                    <span className="truncate font-medium">{item.name}</span>
                  </div>
                  <span className="tnum shrink-0 text-xs font-medium text-link">
                    {formatVnd(item.priceFrom)}
                  </span>
                </Command.Item>
              ))}
              <Command.Item
                value={`search-${search}`}
                onSelect={() => go(`/products?q=${encodeURIComponent(trimmedQuery)}`)}
                className="mt-1 flex cursor-pointer items-center justify-between rounded-[11px] px-2.5 py-2 text-xs font-medium text-link aria-selected:bg-secondary"
              >
                <span>Xem tất cả kết quả cho &ldquo;{trimmedQuery}&rdquo;</span>
                <ArrowRightIcon weight="bold" aria-hidden="true" className="size-3.5" />
              </Command.Item>
            </Command.Group>
          )}

          <Command.Group
            heading="Danh mục"
            className="mt-1 **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
          >
            {categories.map((cat) => {
              const Icon = cat.icon;
              return (
                <Command.Item
                  key={cat.href}
                  value={cat.label}
                  onSelect={() => go(cat.href)}
                  className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm aria-selected:bg-secondary"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon weight="regular" aria-hidden="true" className="size-4 text-muted-foreground" />
                    <span>{cat.label}</span>
                  </span>
                  <ArrowRightIcon weight="regular" aria-hidden="true" className="size-3.5 text-muted-foreground" />
                </Command.Item>
              );
            })}
          </Command.Group>

          <Command.Group
            heading="Thao tác nhanh"
            className="mt-1 **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
          >
            <Command.Item
              value="Giỏ hàng"
              onSelect={() => go("/cart")}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-secondary"
            >
              <HandbagIcon weight="regular" aria-hidden="true" className="size-4 text-muted-foreground" />
              <span>Giỏ hàng</span>
            </Command.Item>
            <Command.Item
              value="Tài khoản"
              onSelect={() => go("/account")}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-secondary"
            >
              <UserIcon weight="regular" aria-hidden="true" className="size-4 text-muted-foreground" />
              <span>Tài khoản</span>
            </Command.Item>
            <Command.Item
              value="Đơn hàng của tôi"
              onSelect={() => go("/account/orders")}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-secondary"
            >
              <ReceiptIcon weight="regular" aria-hidden="true" className="size-4 text-muted-foreground" />
              <span>Đơn hàng của tôi</span>
            </Command.Item>
            {status === "authenticated" && user?.role === "ADMIN" && (
              <Command.Item
                value="Quản trị cửa hàng"
                onSelect={() => go("/admin")}
                className="flex cursor-pointer items-center gap-2.5 rounded-[11px] px-2.5 py-2 text-sm font-medium text-link aria-selected:bg-secondary"
              >
                <GaugeIcon weight="regular" aria-hidden="true" className="size-4" />
                <span>Bảng điều khiển quản trị</span>
              </Command.Item>
            )}
            <Command.Item
              value="Đổi giao diện Sáng Tối"
              onSelect={() => {
                setTheme(isDark ? "light" : "dark");
                setOpen(false);
              }}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-secondary"
            >
              {isDark ? (
                <SunIcon weight="regular" aria-hidden="true" className="size-4 text-muted-foreground" />
              ) : (
                <MoonIcon weight="regular" aria-hidden="true" className="size-4 text-muted-foreground" />
              )}
              <span>{isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}</span>
            </Command.Item>
          </Command.Group>
        </Command.List>

        <div className="flex items-center justify-between border-t border-border bg-canvas-parchment px-4 py-2 text-xs text-muted-foreground">
          <span>↑↓ để chọn · Enter để mở</span>
          <span className="font-mono">ESC</span>
        </div>
      </Command>
    </div>
  );
}
