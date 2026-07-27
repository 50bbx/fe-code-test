import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

const COPY = {
  missing: {
    title: "This survey doesn't exist on this device",
    body: "Quorum keeps surveys in this browser, so a link only opens where it was made. Ask the author to resend it from the device they built it on.",
  },
  unpublished: {
    title: "This survey isn't accepting responses",
    body: "The author hasn't published it yet, so there's nothing to answer here. Check back once they share the link.",
  },
} as const;

/**
 * The one dead-end screen, in its two honest flavours: the id is unknown here, or it exists but has
 * never been published.
 */
export function NotFoundScreen({
  variant = "missing",
  action,
}: {
  variant?: keyof typeof COPY;
  action?: { href: string; label: string };
}) {
  const { title, body } = COPY[variant];

  return (
    <main className="grid min-h-[82vh] place-items-center px-6 py-10">
      <div className="flex max-w-[440px] flex-col items-center gap-4 text-center">
        <div className="mb-2 flex items-center gap-3">
          <span className="grid h-5 w-5 place-items-center rounded-md border border-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          </span>
          <span className="font-heading text-[15px]">Quorum</span>
        </div>
        <div className="grid h-[46px] w-[46px] place-items-center rounded-full border text-muted-foreground">
          <Lock className="h-5 w-5" strokeWidth={1.5} />
        </div>
        <h1 className="text-[26px] font-medium text-pretty">{title}</h1>
        <p className="text-muted-foreground text-pretty">{body}</p>
        {action ? (
          <Button variant="outline" asChild>
            <Link href={action.href}>{action.label}</Link>
          </Button>
        ) : (
          <Link href="/" className="text-sm text-primary hover:underline">
            Go to Quorum home
          </Link>
        )}
      </div>
    </main>
  );
}
