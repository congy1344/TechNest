"use client";

import { useRef, useState } from "react";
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
      <header className="space-y-2">
        <p className="font-mono text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">{product.brand.name}</p>
        <h1 className="text-[32px] leading-[1.1] font-bold tracking-tight md:text-[40px]">{product.name}</h1>
      </header>
      {current ? (
        <>
          <div aria-live="polite" aria-atomic="true" className="space-y-1.5">
            <p className="text-sm text-muted-foreground">{current.name}</p>
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-mono text-[32px] leading-tight font-bold tracking-tight tabular-nums">{formatVnd(current.price)}</p>
              {discount !== null && <Badge variant="flash">-{discount}%</Badge>}
            </div>
            {compareAt !== null && compareAt !== undefined && <p className="font-mono text-sm text-muted-foreground"><del className="tabular-nums">{formatVnd(compareAt)}</del></p>}
          </div>
          <Separator />
          <VariantPicker variants={product.variants} current={current} onSelect={selectVariant} />
          {offer && <FlashSaleBox key={offer.item.id} sale={offer.sale} item={offer.item} />}
          <Separator />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p
              role="status"
              className={`inline-flex items-center gap-2 font-mono text-xs font-semibold tracking-wider uppercase ${
                current.stock === 0 ? "text-destructive" : current.stock <= 5 ? "text-amber-700 dark:text-amber-400" : "text-success"
              }`}
            >
              <span aria-hidden="true" className="size-2 rounded-[1px] bg-current" />
              {current.stock === 0 ? "Hết hàng" : current.stock <= 5 ? `Chỉ còn ${current.stock}` : "Còn hàng"}
            </p>
            <QuantityStepper quantity={quantity} maxQuantity={maxQuantity} disabled={pending || current.stock === 0 || status === "loading"} onChange={(next) => setSelection({ variantId: current.id, quantity: next })} />
          </div>
          <Button type="button" disabled={pending || current.stock === 0 || status === "loading"} aria-busy={pending} onClick={() => { void addToCart(); }} className="h-12 w-full gap-2.5 rounded-[4px] text-sm font-semibold">
            <HandbagIcon weight="bold" aria-hidden="true" className="size-4" />
            {pending ? "Đang thêm…" : "Thêm vào giỏ"}
          </Button>
          <div className="grid grid-cols-3 divide-x divide-border rounded-[4px] border border-border bg-secondary/40 text-center font-mono text-[11px] font-medium text-foreground">
            <div className="px-2 py-2.5">Chính hãng 100%</div>
            <div className="px-2 py-2.5">Bảo hành 24T</div>
            <div className="px-2 py-2.5">Đổi trả 30 ngày</div>
          </div>
        </>
      ) : <p role="status" className="text-sm text-muted-foreground">Sản phẩm chưa có phiên bản để mua.</p>}
    </div>
  );
}
