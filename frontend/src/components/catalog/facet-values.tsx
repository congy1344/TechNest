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
          <Label key={option.value} htmlFor={`${id}-${index}`} className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-sm font-normal">
            <Checkbox id={`${id}-${index}`} checked={selected.includes(option.value)} onCheckedChange={() => onToggle(option.value)} className="transition-none data-checked:border-accent-foreground data-checked:bg-accent data-checked:text-accent-foreground" />
            <span className="min-w-0 flex-1">{option.label}</span>
            <span className="text-muted-foreground tabular-nums">{option.count}</span>
          </Label>
        )
      ))}
      {options.length > 6 && (expanded || hiddenCount > 0) && (
        <Button type="button" variant="link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="min-h-11 px-0 text-accent-foreground transition-none">
          {expanded ? "Thu gọn" : `Xem thêm (${hiddenCount})`}
        </Button>
      )}
    </>
  );
}
