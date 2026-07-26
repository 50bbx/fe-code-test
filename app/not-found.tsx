import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="container mx-auto flex min-h-svh flex-col items-center justify-center py-8 text-center">
      <FileQuestion className="mb-4 h-12 w-12 text-muted-foreground" />
      <h1 className="mb-2 text-3xl font-bold">Survey not found</h1>
      <p className="mb-8 max-w-prose text-muted-foreground">
        This survey doesn&apos;t exist, or it was created in a different browser — surveys are
        stored locally on the device that made them.
      </p>
      <Button asChild>
        <Link href="/">Back to all surveys</Link>
      </Button>
    </main>
  );
}
