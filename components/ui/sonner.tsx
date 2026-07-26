"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/**
 * Sonner as it ships — default position, default shape, its own animations.
 * The only thing we do is point its theming variables at our tokens, which is
 * exactly what they are for.
 */
const Toaster = (props: ToasterProps) => {
  const { resolvedTheme } = useTheme();

  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      toastOptions={{
        // Sonner has no variable for the action button — it inverts the text
        // colour instead — so this goes through classNames, its styling hook.
        // The important flags are to clear its own 0,3,0 selector.
        classNames: { actionButton: "!bg-primary !text-primary-foreground" },
      }}
      style={
        {
          "--normal-bg": "var(--card)",
          "--normal-text": "var(--card-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
