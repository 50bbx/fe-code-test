import { cn } from "@/lib/utils";

function Bar({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-muted", className)} />;
}

/** Placeholder shown while a survey is being read out of localStorage. */
export function SurveySkeleton({ questions = 2 }: { questions?: number }) {
  return (
    <div className="container mx-auto py-8" aria-busy="true" aria-label="Loading survey">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-between">
          <div className="space-y-2">
            <Bar className="h-9 w-64" />
            <Bar className="h-5 w-40" />
          </div>
          <Bar className="h-10 w-24" />
        </div>
        <div className="space-y-6">
          {Array.from({ length: questions }, (_, i) => (
            <div key={i} className="space-y-4 rounded-lg border p-6">
              <Bar className="h-6 w-48" />
              <Bar className="h-10 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
