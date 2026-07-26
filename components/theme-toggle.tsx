"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Binary light↔dark switch. Until it is clicked the theme follows the OS (`defaultTheme:
 * "system"`); the first click pins an explicit choice.
 */
export function ThemeToggle({ className, subtle }: { className?: string; subtle?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // The resolved theme is only known client-side; render an inert button until
  // then so the server and client markup agree.
  useEffect(() => setMounted(true), []);

  const isDark = resolvedTheme === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <Button
      variant={subtle ? "ghost" : "outline"}
      size="icon"
      className={cn(subtle ? "h-7 w-7 text-muted-foreground" : "h-9 w-9", className)}
      title={mounted ? label : undefined}
      aria-label={mounted ? label : "Toggle theme"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {mounted && (isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />)}
    </Button>
  );
}
