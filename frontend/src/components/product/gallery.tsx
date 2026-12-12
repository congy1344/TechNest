"use client";

import { useState, ViewTransition } from "react";
import Image from "next/image";

export function Gallery({ images, name, slug }: { images: string[]; name: string; slug: string }) {
  const [active, setActive] = useState(0);

  return (
    <div
      role="region"
      aria-label={`Hình ảnh ${name}`}
      tabIndex={0}
      className="min-w-0 space-y-4 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      onKeyDown={(event) => {
        if (images.length < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        event.preventDefault();
        setActive((index) => (index + (event.key === "ArrowRight" ? 1 : -1) + images.length) % images.length);
      }}
    >
      <ViewTransition name={active === 0 && images[0] ? `product-image-${slug}` : undefined} share="product-image" default="none">
        <div className="surface-bezel">
          <div className="relative aspect-square overflow-hidden rounded-[22px] bg-card ring-1 ring-border/75">
            {images[active] ? <Image src={images[active]} alt={`${name} — ảnh ${active + 1}`} fill priority={active === 0} sizes="(max-width: 1023px) calc(100vw - 32px), (max-width: 1279px) 52vw, 640px" className="object-cover" /> : <p className="flex h-full items-center justify-center text-sm text-muted-foreground">Chưa có hình ảnh</p>}
          </div>
        </div>
      </ViewTransition>
      <div className="flex gap-3 overflow-x-auto p-1" aria-label="Chọn ảnh sản phẩm">
        {images.map((src, index) => (
          <button
            key={`${src}-${index}`}
            type="button"
            aria-label={`Xem ảnh ${index + 1} của ${name}`}
            aria-pressed={index === active}
            onClick={() => setActive(index)}
            className={`relative size-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 bg-card transition-[transform,border-color,opacity,box-shadow] duration-200 ease-(--ease-spring) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${index === active ? "border-accent-foreground shadow-sm ring-2 ring-accent-foreground/20" : "border-border/80 opacity-75 hover:opacity-100"}`}
          >
            <Image src={src} alt="" fill sizes="80px" className="object-cover" />
          </button>
        ))}
      </div>
      <p aria-live="polite" className="sr-only">{images.length > 0 ? `Ảnh ${active + 1} trên ${images.length}` : "Chưa có hình ảnh"}</p>
    </div>
  );
}
