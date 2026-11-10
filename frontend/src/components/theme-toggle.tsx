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
      variant="ghost"
      size="icon"
      className="size-11 rounded-full transition-none"
      aria-label={dark ? "Bật giao diện sáng" : "Bật giao diện tối"}
      disabled={!mounted}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {mounted && (dark ? <SunIcon weight="regular" aria-hidden="true" /> : <MoonIcon weight="regular" aria-hidden="true" />)}
    </Button>
  );
}
