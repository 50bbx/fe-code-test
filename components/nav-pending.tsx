"use client";

import { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";

/**
 * Spinner that appears while the enclosing <Link> navigation is pending.
 * Must be rendered as a descendant of the <Link> it reports on.
 */
export function NavPending() {
  const { pending } = useLinkStatus();

  if (!pending) {
    return null;
  }

  return <Loader2 className="ml-2 h-4 w-4 animate-spin" aria-label="Loading" />;
}
