"use client";

import { useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowsClockwiseIcon, HandbagIcon, SealCheckIcon, ShieldCheckIcon } from "@phosphor-icons/react";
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
  const submitting = useRef(false);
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
      <header className="space-y-2.5">
        <Badge variant="secondary" className="text-[11px] font-semibold tracking-wider uppercase">{product.brand.name}</Badge>
        <h1 className="text-[32px] leading-[1.15] font-bold tracking-tight md:text-[40px]">{product.name}</h1>
      </header>
      {current ? (
        <>
          <div aria-live="polite" aria-atomic="true" className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">{current.name}</p>
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-mono text-[32px] leading-tight font-bold tracking-tight tabular-nums">{formatVnd(current.price)}</p>
              {discount !== null && <Badge variant="discount" className="font-mono">-{discount}%</Badge>}
            </div>
            {compareAt !== null && compareAt !== undefined && <p className="font-mono text-sm text-muted-foreground"><del className="tabular-nums">{formatVnd(compareAt)}</del></p>}
          </div>
          <Separator />
          <VariantPicker variants={product.variants} current={current} onSelect={selectVariant} />
          {offer && <FlashSaleBox key={offer.item.id} sale={offer.sale} item={offer.item} />}
          <Separator />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge
              role="status"
              variant={current.stock === 0 ? "destructive" : current.stock <= 5 ? "warning" : "success"}
              className="gap-2 px-3 py-1"
            >
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${current.stock === 0 ? "bg-red-500" : current.stock <= 5 ? "bg-amber-500" : "bg-emerald-500"}`}
              />
              {current.stock === 0 ? "Hết hàng" : current.stock <= 5 ? `Chỉ còn ${current.stock}` : "Còn hàng"}
            </Badge>
            <QuantityStepper quantity={quantity} maxQuantity={maxQuantity} disabled={pending || current.stock === 0 || status === "loading"} onChange={(next) => setSelection({ variantId: current.id, quantity: next })} />
          </div>
          <Button type="button" disabled={pending || current.stock === 0 || status === "loading"} aria-busy={pending} onClick={() => { void addToCart(); }} className="h-12 w-full gap-2.5 rounded-full text-sm font-semibold">
            <HandbagIcon weight="duotone" aria-hidden="true" className="size-5" />
            {pending ? "Đang thêm…" : "Thêm vào giỏ"}
          </Button>
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border/80 bg-secondary/50 p-3 text-center text-xs text-muted-foreground">
            <div className="flex flex-col items-center gap-1.5">
              <SealCheckIcon weight="duotone" aria-hidden="true" className="size-4 text-accent-foreground" />
              <span className="font-medium text-foreground">Chính hãng 100%</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <ShieldCheckIcon weight="duotone" aria-hidden="true" className="size-4 text-emerald-600 dark:text-emerald-400" />
              <span className="font-medium text-foreground">Bảo hành 24T</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <ArrowsClockwiseIcon weight="duotone" aria-hidden="true" className="size-4 text-muted-foreground" />
              <span className="font-medium text-foreground">Đổi trả 30 ngày</span>
            </div>
          </div>
        </>
      ) : <p role="status" className="text-sm text-muted-foreground">Sản phẩm chưa có phiên bản để mua.</p>}
    </div>
  );
}
