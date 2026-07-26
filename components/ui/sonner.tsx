"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/**
 * The design's toast: one bottom-centre pill for every message — an accent
 * dot, the text, and a ghost accent action behind a hairline divider. No
 * red/green variants; this palette has no place for them, and the severity
 * here is carried by the words.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme();

  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position="bottom-center"
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast !w-auto !gap-3 !rounded-full !px-6 !py-3 !text-[13px] !shadow-lg" +
            // The accent dot the design puts before every message.
            " before:h-1.5 before:w-1.5 before:shrink-0 before:rounded-full before:bg-primary before:content-['']",
          title: "!font-normal",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "!ml-1 !border-l !bg-transparent !pl-3 !font-medium !text-primary hover:!text-primary/80",
          closeButton: "group-[.toast]:border-border",
        },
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
