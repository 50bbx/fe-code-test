import "./globals.css";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Instrument_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "next-themes";
import { CommandPalette } from "@/components/command-palette";

const display = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-display",
});

const body = Geist({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-body",
});

// ponytail: static title only — per-survey titles would need generateMetadata,
// which cannot read localStorage. Revisit if surveys move server-side.
export const metadata: Metadata = {
  title: "Quorum",
  description: "Build a survey, share one link, and watch the answers arrive.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${display.variable} ${body.variable}`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          {/* Renders nothing until ⌘K, but reads the router — keep it out of
              the layout's prerender path. */}
          <Suspense fallback={null}>
            <CommandPalette />
          </Suspense>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
