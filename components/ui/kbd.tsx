import { cn } from "@/lib/utils";

/**
 * A single key cap. Set in the body font rather than the browser's default monospace, since this
 * design system has no mono face.
 */
export function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border border-current/40 px-1 font-sans text-[11px] leading-none font-medium",
        className,
      )}
      {...props}
    />
  );
}
