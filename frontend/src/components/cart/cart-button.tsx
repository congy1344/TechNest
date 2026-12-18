"use client";

import { useEffect, useRef } from "react";
import { HandbagIcon } from "@phosphor-icons/react";
import { motion, useAnimationControls, useReducedMotion } from "motion/react";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart/cart-provider";
import { durations, easeOutSoft } from "@/lib/motion";

export function CartButton() {
  const { count, drawerOpen, setDrawerOpen } = useCart();
  const previousCount = useRef(count);
  const reducedMotion = useReducedMotion();
  const controls = useAnimationControls();

  useEffect(() => {
    if (count > previousCount.current && !reducedMotion) {
      void controls.start({ scale: [1, 1.2, 1], transition: { duration: durations.base, ease: easeOutSoft } });
    } else {
      controls.stop();
      controls.set({ scale: 1 });
    }
    previousCount.current = count;
  }, [count, reducedMotion, controls]);

  return (
    <>
      <Button type="button" variant="outline" size="icon" className="relative size-8 rounded-full" aria-label={`Giỏ hàng, ${count} sản phẩm`} aria-haspopup="dialog" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}>
        <HandbagIcon weight={drawerOpen ? "fill" : "regular"} aria-hidden="true" className="size-4" />
        {count > 0 && <motion.span aria-hidden="true" initial={false} animate={controls} className="absolute -top-1.5 -right-1.5"><Badge className="tnum min-h-4 min-w-4 rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground ring-2 ring-background">{count > 9 ? "9+" : count}</Badge></motion.span>}
      </Button>
      <CartDrawer />
    </>
  );
}
