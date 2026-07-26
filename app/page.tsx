"use client";

import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Survey } from "@/types/survey";
import { deleteSurvey, getSurveys } from "@/lib/survey";
import { SurveyCard } from "@/components/survey/survey-card";
import { SiteHeader } from "@/components/site-header";
import { NavPending } from "@/components/nav-pending";
import { toast } from "sonner";

export default function Home() {
  const [surveys, setSurveys] = useState<Survey[]>([]);

  useEffect(() => {
    setSurveys(getSurveys());
  }, []);

  const handleDelete = (id: string) => {
    deleteSurvey(id);
    setSurveys(getSurveys());
    toast.success("Survey deleted");
  };

  return (
    <>
      <SiteHeader>
        <Button asChild>
          <Link href="/create">
            <Plus className="mr-2 h-4 w-4" />
            New survey
            <NavPending />
          </Link>
        </Button>
      </SiteHeader>

      <main className="mx-auto max-w-[1180px] px-6 py-10 md:px-8">
        <div className="mb-8 max-w-xl">
          <h1 className="text-3xl font-medium">Surveys</h1>
          <p className="mt-2 text-muted-foreground">
            Build a survey, share one link, and watch the answers arrive. Drafts stay private until
            you publish.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {surveys.map((survey) => (
            <SurveyCard key={survey.id} survey={survey} onDelete={handleDelete} />
          ))}
        </div>
      </main>
    </>
  );
}
