"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { formatVnd } from "@/lib/format";

type Suggestion = components["schemas"]["ProductSuggestion"];

export function SearchBox() {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const listbox = useRef<HTMLUListElement>(null);
  const [value, setValue] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [result, setResult] = useState<{
    query: string;
    items: Suggestion[];
    failed: boolean;
  } | null>(null);
  const query = value.trim();
  const currentResult = result?.query === query ? result : null;
  const suggestions = currentResult?.items ?? [];
  const expanded = open && query.length > 0;
  const activeId = expanded && suggestions[activeIndex] ? `${id}-option-${activeIndex}` : undefined;

  useEffect(() => {
    if (!open || !query) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const { data, response } = await api.GET("/api/catalog/products/suggest", {
          params: { query: { q: query } },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResult({ query, items: data ?? [], failed: !response.ok });
          setActiveIndex(-1);
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ query, items: [], failed: true });
          setActiveIndex(-1);
        }
      }
    }, 200);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [open, query]);

  useEffect(() => {
    if (mobileOpen) input.current?.focus();
  }, [mobileOpen]);

  useEffect(() => {
    if (activeId) {
      listbox.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    }
  }, [activeId]);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
    if (mobileOpen) {
      setMobileOpen(false);
      mobileButton.current?.focus();
    }
  }

  function navigate(suggestion?: Suggestion) {
    const href = suggestion
      ? `/products/${encodeURIComponent(suggestion.slug)}`
      : `/products${query ? `?${new URLSearchParams({ q: query })}` : ""}`;
    close();
    router.push(href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (suggestions.length) {
        setActiveIndex((index) => event.key === "ArrowDown"
          ? (index + 1) % suggestions.length
          : (index <= 0 ? suggestions.length : index) - 1);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      navigate(expanded ? suggestions[activeIndex] : undefined);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  return (
    <>
      <Button
        ref={mobileButton}
        type="button"
        variant="outline"
        size="icon"
        className="ml-auto size-8 rounded-full md:hidden"
        aria-label="Tìm kiếm"
        aria-expanded={mobileOpen}
        aria-controls={`${id}-form`}
        onClick={() => mobileOpen ? close() : setMobileOpen(true)}
      >
        <MagnifyingGlassIcon weight="regular" aria-hidden="true" className="size-4" />
      </Button>
      <form
        id={`${id}-form`}
        role="search"
        aria-label="Tìm sản phẩm"
        className={`${mobileOpen ? "block" : "hidden"} relative order-last mt-3 w-full md:order-none md:mt-0 md:block md:max-w-xs lg:max-w-sm md:flex-1`}
        onSubmit={(event) => {
          event.preventDefault();
          navigate();
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setOpen(false);
            setActiveIndex(-1);
          }
        }}
      >
        <div className="relative">
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            className="absolute top-0 left-0 size-8 rounded-full text-muted-foreground hover:bg-transparent hover:text-foreground"
            aria-label="Tìm kiếm sản phẩm"
          >
            <MagnifyingGlassIcon weight="regular" aria-hidden="true" className="size-4" />
          </Button>
          <Input
            ref={input}
            type="search"
            role="combobox"
            aria-label="Tìm kiếm sản phẩm"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? `${id}-listbox` : undefined}
            aria-activedescendant={activeId}
            autoComplete="off"
            placeholder="Tìm kiếm sản phẩm…"
            className="h-8 rounded-full border-border bg-card/90 pr-9 pl-9 text-[13px] shadow-none hover:border-input focus-visible:border-primary [&::-webkit-search-cancel-button]:appearance-none"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setActiveIndex(-1);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
          />
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hidden size-6 rounded-full text-muted-foreground hover:text-foreground md:inline-flex md:absolute md:top-1 md:right-1"
              aria-label="Xóa từ khóa"
              onClick={() => {
                setValue("");
                setResult(null);
                setActiveIndex(-1);
                input.current?.focus();
              }}
            >
              <XIcon weight="bold" aria-hidden="true" className="size-3.5" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-0 right-0 size-8 rounded-full md:hidden"
            aria-label="Đóng tìm kiếm"
            onClick={close}
          >
            <XIcon weight="bold" aria-hidden="true" className="size-4" />
          </Button>
        </div>
        {expanded && (
          <div className="absolute top-full z-50 mt-2 w-full overflow-hidden rounded-[18px] border border-border bg-popover text-popover-foreground shadow-xl">
            <ul ref={listbox} id={`${id}-listbox`} role="listbox" aria-label="Gợi ý sản phẩm" className="max-h-[60vh] divide-y divide-border overflow-y-auto">
              {suggestions.map((suggestion, index) => (
                <li
                  id={`${id}-option-${index}`}
                  key={suggestion.slug}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={`flex min-h-16 cursor-pointer items-center gap-3 p-2.5 transition-colors hover:bg-secondary ${index === activeIndex ? "bg-secondary" : ""}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => navigate(suggestion)}
                >
                  <Image src={suggestion.thumbnailUrl} alt="" width={48} height={48} sizes="48px" className="size-12 shrink-0 rounded-lg bg-white object-contain p-1 ring-1 ring-border/50" />
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm font-medium">{suggestion.name}</p>
                    <p className="tnum text-xs font-medium text-link">{formatVnd(suggestion.priceFrom)}</p>
                  </div>
                </li>
              ))}
            </ul>
            {!suggestions.length && (
              <p role="status" className="p-4 text-sm text-muted-foreground">
                {!currentResult ? "Đang tìm kiếm…" : currentResult.failed
                  ? "Không thể tải gợi ý. Nhấn Enter để tìm kiếm."
                  : "Không tìm thấy sản phẩm phù hợp"}
              </p>
            )}
          </div>
        )}
      </form>
    </>
  );
}
