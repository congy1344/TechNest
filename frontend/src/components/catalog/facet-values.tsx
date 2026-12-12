"use client";

import { useId, useState } from "react";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";

export function FacetValues({ options, selected, onToggle }: {
  options: { value: string; label: string; count: number }[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const hiddenCount = options.filter((option, index) => index >= 6 && !selected.includes(option.value)).length;

  return (
    <>
      {options.map((option, index) => (
        (expanded || index < 6 || selected.includes(option.value)) && (
          <Label key={option.value} htmlFor={`${id}-${index}`} className="-mx-2 flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-sm font-normal transition-colors hover:bg-secondary/70">
            <Checkbox id={`${id}-${index}`} checked={selected.includes(option.value)} onCheckedChange={() => onToggle(option.value)} />
            <span className="min-w-0 flex-1 font-medium">{option.label}</span>
            <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-xs font-medium text-muted-foreground tabular-nums">{option.count}</span>
          </Label>
        )
      ))}
      {options.length > 6 && (expanded || hiddenCount > 0) && (
        <Button type="button" variant="link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="min-h-10 px-0 text-xs font-semibold text-accent-foreground">
          {expanded ? "Thu gọn" : `Xem thêm (${hiddenCount})`}
        </Button>
      )}
    </>
  );
}
