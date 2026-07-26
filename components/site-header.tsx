import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Author chrome: sticky, translucent, Quorum mark on the left, route actions on
 * the right. The respondent pages deliberately do not use it.
 */
export function SiteHeader({ crumb, children }: { crumb?: string; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-6 px-6 py-4 md:px-8">
        <Link href="/" title="Back to surveys" className="flex items-center gap-3">
          <span className="grid h-[22px] w-[22px] place-items-center rounded-md border border-primary">
            <span className="h-[7px] w-[7px] rounded-full bg-primary" />
          </span>
          <span className="font-heading text-base tracking-tight">Quorum</span>
        </Link>

        {crumb && (
          <div className="flex min-w-0 items-center gap-3 text-sm text-muted-foreground">
            <span aria-hidden>/</span>
            <span className="truncate max-w-[40vw]">{crumb}</span>
          </div>
        )}

        <div className="flex-1" />

        <div className="flex items-center gap-3">
          <ThemeToggle />
          {children}
        </div>
      </div>
    </header>
  );
}
