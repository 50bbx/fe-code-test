"use client";

import { useEffect, useState } from "react";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatShortcutKey, isApplePlatform } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

/**
 * A shortcut as key caps. Renders the Apple symbols on the first paint — that matches what the
 * server produced, so there is no hydration mismatch, and Apple users never see the labels change
 * under them.
 */
export function Shortcut({ keys, className }: { keys: readonly string[]; className?: string }) {
  const [apple, setApple] = useState(true);

  useEffect(() => setApple(isApplePlatform()), []);

  return (
    <span aria-hidden className={cn("inline-flex items-center gap-0.5", className)}>
      {keys.map((key) => (
        <Kbd key={key}>{formatShortcutKey(key, apple)}</Kbd>
      ))}
    </span>
  );
}

/**
 * Wraps a control so hovering or focusing it names the action and shows the keys that trigger it.
 * The trigger stays the caller's own element, so nothing about the button's accessible name
 * changes.
 */
export function ShortcutTooltip({
  label,
  keys,
  children,
}: {
  label: string;
  keys: readonly string[];
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent className="flex items-center gap-2">
        <span>{label}</span>
        <Shortcut keys={keys} className="text-muted-foreground" />
      </TooltipContent>
    </Tooltip>
  );
}
