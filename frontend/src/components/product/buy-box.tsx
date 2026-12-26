"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { HandbagIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { QuantityStepper } from "@/components/cart/quantity-stepper";
import { FlashSaleBox } from "@/components/flash-sale/flash-sale-box";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { VariantPicker } from "@/components/product/variant-picker";
import type { components } from "@/lib/api/schema";
import { initialVariant, type Variant } from "@/lib/catalog/variants";
import { formatVnd } from "@/lib/format";
import { useAuth } from "@/lib/auth/auth-provider";
import { useCart } from "@/lib/cart/cart-provider";
import { findFlashItem, useFlashSales, type FlashSale, type FlashSaleItem } from "@/lib/flash-sale/use-flash-sales";

export function BuyBox({ product }: { product: components["schemas"]["ProductDetail"] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = initialVariant(product.variants, searchParams.get("variant"));
  const { add } = useCart();
  const { status } = useAuth();
  const { data: sales } = useFlashSales();
  const flashItem = findFlashItem(sales, current?.id ?? 0);
  const sale = sales?.find((sale) => sale.items.some((item) => item.id === flashItem?.id));
  const [lastOffer, setLastOffer] = useState<{ sale: FlashSale; item: FlashSaleItem } | null>(null);
  // Keep the ended offer visible when the public listing drops it at expiry.
  if (sale && flashItem && (lastOffer?.item !== flashItem || lastOffer.sale !== sale)) {
    setLastOffer({ sale, item: flashItem });
  }
  const offer = lastOffer?.item.variantId === current?.id ? lastOffer : null;
  const [selection, setSelection] = useState({ variantId: current?.id, quantity: 1 });
  const [pending, setPending] = useState(false);
  const [showStickyBar, setShowStickyBar] = useState(false);
  const submitting = useRef(false);
  const buyActionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = buyActionRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyBar(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [current?.id]);
  const maxQuantity = Math.min(10, current?.stock ?? 0);
  const quantity = Math.max(1, Math.min(maxQuantity, selection.variantId === current?.id ? selection.quantity : 1));
  const compareAt = current?.compareAtPrice;
  const discount = current && compareAt && compareAt > current.price
    ? Math.round((compareAt - current.price) / compareAt * 100)
    : null;

  function selectVariant(variant: Variant) {
    const query = new URLSearchParams(searchParams.toString());
    query.set("variant", variant.sku);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  }

  async function addToCart() {
    if (!current || current.stock === 0 || status === "loading" || submitting.current) return;
    submitting.current = true;
    setPending(true);
    try {
      await add(current.id, quantity);
      toast.success("Đã thêm vào giỏ");
    } catch {
      // The cart provider displays the API error.
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">{product.brand.name}</p>
        <h1 className="text-[32px] leading-[1.12] font-semibold tracking-[-0.02em] md:text-[40px]">{product.name}</h1>
      </header>
      {current ? (
        <>
          <div aria-live="polite" aria-atomic="true" className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-sm text-muted-foreground">{current.name}</p>
              <span className="tnum font-mono text-xs text-muted-foreground/80">SKU {current.sku}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="tnum text-[30px] leading-tight font-semibold tracking-tight md:text-[32px]">{formatVnd(current.price)}</p>
              {discount !== null && <Badge variant="discount">-{discount}%</Badge>}
            </div>
            {compareAt !== null && compareAt !== undefined && <p className="tnum text-sm text-muted-foreground"><del>{formatVnd(compareAt)}</del></p>}
          </div>
          <Separator />
          <VariantPicker variants={product.variants} current={current} onSelect={selectVariant} />
          {offer && <FlashSaleBox key={offer.item.id} sale={offer.sale} item={offer.item} />}
          <Separator />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p
              role="status"
              className={`text-sm font-medium ${
                current.stock === 0 ? "text-destructive" : current.stock <= 5 ? "text-amber-700 dark:text-amber-400" : "text-success"
              }`}
            >
              {current.stock === 0 ? "Hết hàng" : current.stock <= 5 ? `Chỉ còn ${current.stock}` : "Còn hàng"}
            </p>
            <QuantityStepper quantity={quantity} maxQuantity={maxQuantity} disabled={pending || current.stock === 0 || status === "loading"} onChange={(next) => setSelection({ variantId: current.id, quantity: next })} />
          </div>
          <div ref={buyActionRef}>
            <Button type="button" disabled={pending || current.stock === 0 || status === "loading"} aria-busy={pending} onClick={() => { void addToCart(); }} className="h-12 w-full gap-2 rounded-full text-[15px] font-medium">
              <HandbagIcon weight="regular" aria-hidden="true" className="size-5" />
              {pending ? "Đang thêm…" : "Thêm vào giỏ"}
            </Button>
          </div>
          <div className="grid grid-cols-3 divide-x divide-border rounded-[14px] bg-canvas-parchment text-center text-xs font-medium text-ink-secondary">
            <div className="px-2 py-3">Chính hãng 100%</div>
            <div className="px-2 py-3">Bảo hành 24 tháng</div>
            <div className="px-2 py-3">Đổi trả 30 ngày</div>
          </div>

          <div
            aria-hidden={!showStickyBar}
            className={`fixed inset-x-0 bottom-0 z-30 border-t border-border/80 bg-background/88 apple-frosted transition-[transform,opacity] duration-200 ease-(--ease-out-expo) ${
              showStickyBar ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-full opacity-0"
            }`}
          >
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 md:px-8">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{product.name}</p>
                <p className="truncate text-xs text-muted-foreground">{current.name}</p>
              </div>
              <div className="flex shrink-0 items-center gap-3 sm:gap-4">
                <p className="tnum hidden text-base font-semibold text-foreground sm:block">{formatVnd(current.price)}</p>
                <Button
                  type="button"
                  size="sm"
                  tabIndex={showStickyBar ? 0 : -1}
                  disabled={pending || current.stock === 0 || status === "loading"}
                  aria-busy={pending}
                  onClick={() => { void addToCart(); }}
                  className="h-9 gap-1.5 rounded-full px-4 text-xs font-medium sm:text-sm"
                >
                  <HandbagIcon weight="regular" aria-hidden="true" className="size-4" />
                  <span>{pending ? "Đang thêm…" : "Thêm vào giỏ"}</span>
                </Button>
              </div>
            </div>
          </div>
        </>
      ) : <p role="status" className="text-sm text-muted-foreground">Sản phẩm chưa có phiên bản để mua.</p>}
    </div>
  );
}
