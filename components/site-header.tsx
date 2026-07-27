"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Author chrome: sticky, translucent, Quorum mark on the left, route actions on the right. The
 * respondent pages deliberately do not use it.
 */
export function SiteHeader({ crumb, children }: { crumb?: string; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-6 gap-y-3 px-6 py-4 md:px-8">
        <Link href="/" title="Back to surveys" className="flex shrink-0 items-center gap-3">
          <span className="grid h-[22px] w-[22px] place-items-center rounded-md border border-primary">
            <span className="h-[7px] w-[7px] rounded-full bg-primary" />
          </span>
          <span className="font-heading text-base tracking-tight">Quorum</span>
        </Link>

        {/* The crumb absorbs the leftover width and truncates. Without it, a long
            title would push the actions off the row instead of giving way. */}
        {crumb ? <Crumb text={crumb} /> : <div className="flex-1" />}

        {/* ponytail: wraps instead of shrink-0 — on a phone the builder's actions
            are wider than the viewport and would otherwise run off the row. */}
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-3">
          <ThemeToggle />
          {children}
        </div>
      </div>
    </header>
  );
}

function Crumb({ text }: { text: string }) {
  const label = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);

  // Only offer the tooltip when the text is actually cut off — repeating a
  // title you can already read in full is just noise.
  useEffect(() => {
    const node = label.current;
    if (!node) {
      return;
    }
    const measure = () => setTruncated(node.scrollWidth > node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [text]);

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 text-sm text-muted-foreground">
      <span aria-hidden>/</span>
      <Tooltip>
        <TooltipTrigger asChild disabled={!truncated}>
          <span ref={label} className="truncate">
            {text}
          </span>
        </TooltipTrigger>
        {truncated && <TooltipContent className="max-w-sm">{text}</TooltipContent>}
      </Tooltip>
    </div>
  );
}
