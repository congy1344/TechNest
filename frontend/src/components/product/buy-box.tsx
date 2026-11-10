"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { HandbagIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { VariantPicker } from "@/components/product/variant-picker";
import type { components } from "@/lib/api/schema";
import { initialVariant, type Variant } from "@/lib/catalog/variants";
import { formatVnd } from "@/lib/format";

export function BuyBox({ product }: { product: components["schemas"]["ProductDetail"] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = initialVariant(product.variants, searchParams.get("variant"));
  const compareAt = current?.compareAtPrice;
  const discount = current && compareAt && compareAt > current.price
    ? Math.round((compareAt - current.price) / compareAt * 100)
    : null;

  function selectVariant(variant: Variant) {
    const query = new URLSearchParams(searchParams.toString());
    query.set("variant", variant.sku);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <p className="text-sm text-muted-foreground">{product.brand.name}</p>
        <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-[40px]">{product.name}</h1>
      </header>
      {current ? (
        <>
          <div aria-live="polite" aria-atomic="true" className="space-y-3">
            <p className="text-sm text-muted-foreground">{current.name}</p>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-[32px] leading-tight font-bold tabular-nums">{formatVnd(current.price)}</p>
              {discount !== null && <Badge className="rounded-full bg-accent px-3 py-1 text-accent-foreground transition-none">-{discount}%</Badge>}
            </div>
            {compareAt !== null && compareAt !== undefined && <p className="text-sm text-muted-foreground"><del className="tabular-nums">{formatVnd(compareAt)}</del></p>}
          </div>
          <Separator />
          <VariantPicker variants={product.variants} current={current} onSelect={selectVariant} />
          <Separator />
          <p role="status" className={`text-sm font-medium ${current.stock > 0 ? "text-success" : "text-destructive"}`}>
            {current.stock === 0 ? "Hết hàng" : current.stock <= 5 ? `Chỉ còn ${current.stock}` : "Còn hàng"}
          </p>
          <Button type="button" disabled={current.stock === 0} onClick={() => toast("Giỏ hàng sẽ có ở phiên bản tới")} className="h-11 w-full gap-2 rounded-full transition-none">
            <HandbagIcon weight="regular" aria-hidden="true" />
            Thêm vào giỏ
          </Button>
        </>
      ) : <p role="status" className="text-sm text-muted-foreground">Sản phẩm chưa có phiên bản để mua.</p>}
    </div>
  );
}
