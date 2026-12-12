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
          <Label key={option.value} htmlFor={`${id}-${index}`} className="-mx-1.5 flex min-h-9 cursor-pointer items-center gap-2.5 rounded-[3px] px-1.5 py-1 text-sm font-normal transition-colors hover:bg-secondary">
            <Checkbox id={`${id}-${index}`} checked={selected.includes(option.value)} onCheckedChange={() => onToggle(option.value)} />
            <span className="min-w-0 flex-1 font-medium">{option.label}</span>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">{option.count}</span>
          </Label>
        )
      ))}
      {options.length > 6 && (expanded || hiddenCount > 0) && (
        <Button type="button" variant="link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="min-h-9 px-0 font-mono text-xs font-semibold">
          {expanded ? "Thu gọn" : `Xem thêm (${hiddenCount})`}
        </Button>
      )}
    </>
  );
}
