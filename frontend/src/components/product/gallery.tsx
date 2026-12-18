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
      className="min-w-0 space-y-4 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      onKeyDown={(event) => {
        if (images.length < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        event.preventDefault();
        setActive((index) => (index + (event.key === "ArrowRight" ? 1 : -1) + images.length) % images.length);
      }}
    >
      <ViewTransition name={active === 0 && images[0] ? `product-image-${slug}` : undefined} share="product-image" default="none">
        <div className="relative aspect-square overflow-hidden rounded-[18px] bg-canvas-parchment p-6">
          <div className="relative size-full overflow-hidden rounded-[14px] bg-white">
            {images[active] ? (
              <Image
                src={images[active]}
                alt={`${name} — ảnh ${active + 1}`}
                fill
                priority={active === 0}
                sizes="(max-width: 1023px) calc(100vw - 32px), (max-width: 1279px) 52vw, 640px"
                className="object-contain p-4"
              />
            ) : (
              <p className="flex h-full items-center justify-center text-sm text-muted-foreground">Chưa có hình ảnh</p>
            )}
          </div>
        </div>
      </ViewTransition>
      <div className="flex gap-2.5 overflow-x-auto p-0.5" aria-label="Chọn ảnh sản phẩm">
        {images.map((src, index) => (
          <button
            key={`${src}-${index}`}
            type="button"
            aria-label={`Xem ảnh ${index + 1} của ${name}`}
            aria-pressed={index === active}
            onClick={() => setActive(index)}
            className={`relative size-20 shrink-0 cursor-pointer overflow-hidden rounded-[11px] border-2 bg-white p-1.5 transition-[border-color,opacity] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              index === active ? "border-primary opacity-100" : "border-border opacity-70 hover:opacity-100"
            }`}
          >
            <Image src={src} alt="" fill sizes="80px" className="object-contain p-1" />
          </button>
        ))}
      </div>
      <p aria-live="polite" className="sr-only">{images.length > 0 ? `Ảnh ${active + 1} trên ${images.length}` : "Chưa có hình ảnh"}</p>
    </div>
  );
}
