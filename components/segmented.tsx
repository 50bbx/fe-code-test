"use client";

import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/**
 * The design's `.seg` control — used for Edit/Preview, respondent pacing, dashboard filters and the
 * Results tabs.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  label: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("inline-flex overflow-hidden rounded-md border", className)}
    >
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "px-3.5 py-1.5 text-[13px] transition-colors",
              index > 0 && "border-l",
              // Tinted fill only. A 1px inset ring would be drawn square
              // inside the container's rounded, clipped edge and read as a
              // cut-off border on the first and last segments.
              active ? "bg-primary/20 text-primary" : "hover:bg-foreground/5",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
