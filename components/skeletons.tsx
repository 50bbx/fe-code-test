import { Skeleton } from "@/components/ui/skeleton";

/**
 * Shown only while the client is genuinely not ready — localStorage is synchronous, so these cover
 * hydration, not an artificial delay.
 */

const CARD = "rounded-lg border bg-card p-6 shadow-xs";

function repeat(count: number) {
  return Array.from({ length: count }, (_, i) => i);
}

export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-[1180px] px-6 py-10 md:px-8">
      <Skeleton className="mb-10 h-9 w-44" />
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {repeat(3).map((i) => (
          <div key={i} className={`${CARD} flex flex-col gap-4`}>
            <Skeleton className="h-[18px] w-14 rounded-full" />
            <Skeleton className="h-5 w-[78%]" />
            <Skeleton className="h-3 w-full bg-foreground/7" />
            <Skeleton className="h-3 w-3/5 bg-foreground/7" />
            <div className="mt-1 flex gap-6">
              <Skeleton className="h-8 w-13" />
              <Skeleton className="h-8 w-13" />
            </div>
            <div className="h-px bg-border" />
            <div className="flex gap-2">
              <Skeleton className="h-8 w-14" />
              <Skeleton className="h-8 w-17" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BuilderSkeleton() {
  return (
    <div className="mx-auto flex max-w-[820px] flex-col gap-6 px-6 py-10 md:px-8">
      <Skeleton className="h-9 w-[62%]" />
      <Skeleton className="mb-6 h-3.5 w-4/5 bg-foreground/7" />
      {repeat(3).map((i) => (
        <div key={i} className={`${CARD} flex flex-col gap-4`}>
          <div className="flex items-center gap-3">
            <Skeleton className="h-[22px] w-[22px] rounded-full" />
            <Skeleton className="h-8 w-42" />
          </div>
          <Skeleton className="h-10 w-full bg-foreground/7" />
        </div>
      ))}
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-6 px-6 py-10 md:px-8">
      <Skeleton className="h-[3px] w-full rounded-sm" />
      <Skeleton className="mt-6 h-8 w-[58%]" />
      <Skeleton className="mb-4 h-3.5 w-[86%] bg-foreground/7" />
      {repeat(3).map((i) => (
        <div key={i} className={`${CARD} flex flex-col gap-4`}>
          <Skeleton className="h-4 w-[70%]" />
          <Skeleton className="h-9 w-full bg-foreground/7" />
        </div>
      ))}
    </div>
  );
}

export function ResultsSkeleton() {
  return (
    <div className="mx-auto max-w-[1000px] px-6 py-10 md:px-8">
      <Skeleton className="mb-10 h-8 w-[46%]" />
      <div className="mb-10 grid gap-4 sm:grid-cols-3">
        {repeat(3).map((i) => (
          <div key={i} className={`${CARD} flex flex-col gap-2`}>
            <Skeleton className="h-2.5 w-3/5" />
            <Skeleton className="h-6 w-2/5" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-6">
        {repeat(2).map((i) => (
          <div key={i} className={`${CARD} flex flex-col gap-3`}>
            <Skeleton className="h-4 w-[54%]" />
            <Skeleton className="h-1.5 w-full rounded-sm" />
            <Skeleton className="h-1.5 w-[82%] rounded-sm" />
            <Skeleton className="h-1.5 w-[64%] rounded-sm" />
          </div>
        ))}
      </div>
    </div>
  );
}
