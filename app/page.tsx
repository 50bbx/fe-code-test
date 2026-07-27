"use client";

import { ClipboardList, Plus, SearchX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useEffect } from "react";
import { toast } from "sonner";
import { Segmented } from "@/components/segmented";
import { SiteHeader } from "@/components/site-header";
import { DashboardSkeleton } from "@/components/skeletons";
import { SurveyCard } from "@/components/survey/survey-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SORT_LABELS, visibleSurveys, type SurveyFilter, type SurveySort } from "@/lib/dashboard";
import { createDraftSurvey, deleteSurvey, getAllResponses, getSurveys } from "@/lib/survey";
import type { Survey } from "@/types/survey";

export default function Dashboard() {
  const router = useRouter();

  // undefined = still reading localStorage
  const [surveys, setSurveys] = useState<Survey[] | undefined>();
  const [responseCounts, setResponseCounts] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SurveyFilter>("all");
  const [sort, setSort] = useState<SurveySort>("newest");

  const load = () => {
    setSurveys(getSurveys());
    const counts: Record<string, number> = {};
    for (const response of getAllResponses()) {
      counts[response.surveyId] = (counts[response.surveyId] ?? 0) + 1;
    }
    setResponseCounts(counts);
  };

  useEffect(load, []);

  const responseCount = (id: string) => responseCounts[id] ?? 0;
  const visible = useMemo(
    () =>
      surveys
        ? visibleSurveys(surveys, {
            query,
            filter,
            sort,
            responseCount: (id) => responseCounts[id] ?? 0,
          })
        : [],
    [surveys, responseCounts, query, filter, sort],
  );

  const newSurvey = () => router.push(`/edit/${createDraftSurvey().id}`);

  const handleDelete = (id: string) => {
    deleteSurvey(id);
    load();
    toast.success("Survey deleted");
  };

  const clearFilters = () => {
    setQuery("");
    setFilter("all");
  };

  if (surveys === undefined) {
    return (
      <>
        <SiteHeader />
        <DashboardSkeleton />
      </>
    );
  }

  const noSurveysAtAll = surveys.length === 0;

  return (
    <>
      <SiteHeader>
        <Button onClick={newSurvey}>
          <Plus className="mr-2 h-4 w-4" />
          New survey
        </Button>
      </SiteHeader>

      <main className="mx-auto max-w-[1180px] px-6 py-12 md:px-8">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-8">
          <div className="max-w-[46ch]">
            <h1 className="text-[clamp(30px,4vw,42px)] font-medium">Surveys</h1>
            <p className="mt-3 text-muted-foreground text-pretty">
              Build a survey, share one link, and watch the answers arrive. Drafts stay private
              until you publish.
            </p>
          </div>

          {!noSurveysAtAll && (
            <div className="flex flex-wrap items-center gap-4">
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search surveys"
                aria-label="Search surveys"
                className="h-9 w-[180px]"
              />
              <Select value={sort} onValueChange={(next: SurveySort) => setSort(next)}>
                <SelectTrigger className="h-9 w-auto text-[13px]" aria-label="Sort surveys">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(SORT_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Segmented
                label="Filter surveys"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: "All" },
                  { value: "live", label: "Live" },
                  { value: "draft", label: "Drafts" },
                ]}
              />
            </div>
          )}
        </div>

        {visible.length > 0 ? (
          <div className="grid gap-6 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
            {visible.map((survey) => (
              <SurveyCard
                key={survey.id}
                survey={survey}
                responseCount={responseCount(survey.id)}
                onDelete={handleDelete}
              />
            ))}
            <button
              type="button"
              onClick={newSurvey}
              className="flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-lg border border-dashed p-6 text-muted-foreground transition-colors hover:border-primary hover:text-primary"
            >
              <Plus className="h-11 w-11" strokeWidth={1.2} />
              <span className="font-heading text-base">New survey</span>
              <span className="max-w-[24ch] text-center text-xs">Starts as a private draft</span>
            </button>
          </div>
        ) : (
          <EmptyState noSurveysAtAll={noSurveysAtAll} onCreate={newSurvey} onClear={clearFilters} />
        )}
      </main>
    </>
  );
}

function EmptyState({
  noSurveysAtAll,
  onCreate,
  onClear,
}: {
  noSurveysAtAll: boolean;
  onCreate: () => void;
  onClear: () => void;
}) {
  return (
    <div
      className={`flex flex-col items-center gap-4 rounded-lg px-8 py-20 text-center ${
        noSurveysAtAll ? "bg-card shadow-xs" : ""
      }`}
    >
      <div className="grid h-[46px] w-[46px] place-items-center rounded-md border border-primary text-primary">
        {noSurveysAtAll ? (
          <ClipboardList className="h-5 w-5" strokeWidth={1.6} />
        ) : (
          <SearchX className="h-5 w-5" strokeWidth={1.6} />
        )}
      </div>
      <h2 className="text-xl font-medium">
        {noSurveysAtAll ? "No surveys yet" : "Nothing matches that"}
      </h2>
      <p className="max-w-[42ch] text-muted-foreground text-pretty">
        {noSurveysAtAll
          ? "A survey starts as a draft. Add questions, preview it as a respondent, then publish to get a shareable link."
          : "Try a different search, or switch the filter back to All."}
      </p>
      <Button onClick={noSurveysAtAll ? onCreate : onClear}>
        {noSurveysAtAll ? "Create your first survey" : "Clear search and filters"}
      </Button>
    </div>
  );
}
