import "./globals.css";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";

const inter = Inter({ subsets: ["latin"] });

// ponytail: static title only — per-survey titles would need generateMetadata,
// which cannot read localStorage. Revisit if surveys move server-side.
export const metadata: Metadata = {
  title: "Survey Builder",
  description: "Build custom surveys, share them, and collect responses.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        {children}
        <Toaster richColors />
      </body>
    </html>
  );
}
