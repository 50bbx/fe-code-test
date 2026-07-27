import { SiteHeader } from "@/components/site-header";
import { BuilderSkeleton } from "@/components/skeletons";

/**
 * Route-level fallback, prefetched with the parent segment so it can render while the builder's own
 * chunk is still downloading — the skeleton inside page.tsx cannot, since it ships in that chunk.
 */
export default function Loading() {
  return (
    <>
      <SiteHeader />
      <BuilderSkeleton />
    </>
  );
}
