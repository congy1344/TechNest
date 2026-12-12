"use client";

import { useSyncExternalStore } from "react";
import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

const subscribe = () => () => {};

export function ThemeToggle() {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const { resolvedTheme, setTheme } = useTheme();
  const dark = mounted && resolvedTheme === "dark";

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="size-9 rounded-[4px]"
      aria-label={dark ? "Bật giao diện sáng" : "Bật giao diện tối"}
      disabled={!mounted}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {mounted && (dark ? <SunIcon weight="bold" aria-hidden="true" className="size-4 text-amber-400" /> : <MoonIcon weight="bold" aria-hidden="true" className="size-4" />)}
    </Button>
  );
}
