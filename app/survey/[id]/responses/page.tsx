"use client";

import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Segmented } from "@/components/segmented";
import { SiteHeader } from "@/components/site-header";
import { ResultsSkeleton } from "@/components/skeletons";
import { NotFoundScreen } from "@/components/not-found-screen";
import { ShareDialog } from "@/components/share-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { csvFilename, downloadCsv, responsesToCsv } from "@/lib/csv";
import { pluralize, relativeTime } from "@/lib/format";
import {
  detailRows,
  individualRows,
  newestFirst,
  resultsStats,
  summarizeQuestions,
  type QuestionSummary,
} from "@/lib/results";
import { getSurveyById, getSurveyResponses } from "@/lib/survey";
import type { Survey, SurveyContent, SurveyResponse } from "@/types/survey";

export default function ResultsPage() {
  return (
    <Suspense fallback={<ResultsSkeleton />}>
      <Results />
    </Suspense>
  );
}

/**
 * Which results view is currently active.
 *
 * - `"summary"`: aggregated stats across all responses.
 * - `"individual"`: a single respondent's answers, navigated one at a time.
 */
type Tab = "summary" | "individual";

function Results() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";

  // undefined = still reading localStorage, null = confirmed missing
  const [survey, setSurvey] = useState<Survey | null | undefined>();
  const [responses, setResponses] = useState<SurveyResponse[]>([]);
  const [tab, setTab] = useState<Tab>("summary");
  const [detailIndex, setDetailIndex] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  // Doing this because localStorage is not available on the server
  useEffect(() => {
    const loaded = id ? (getSurveyById(id) ?? null) : null;
    setSurvey(loaded);
    setResponses(loaded ? getSurveyResponses(loaded.id) : []);
  }, [id]);

  // Results read the version respondents actually answered, falling back to the
  // draft for a survey that has never been published.
  const content: SurveyContent | undefined = survey?.published ?? survey?.draft;
  const ordered = useMemo(() => newestFirst(responses), [responses]);
  const summaries = useMemo(
    () => (content ? summarizeQuestions(content, ordered) : []),
    [content, ordered],
  );
  const rows = useMemo(() => (content ? individualRows(content, ordered) : []), [content, ordered]);

  if (survey === undefined) {
    return <ResultsSkeleton />;
  }
  if (survey === null || !content) {
    return <NotFoundScreen variant="missing" />;
  }

  const isPublished = survey.status === "published";
  const stats = resultsStats(content, ordered, relativeTime);
  const detail = detailIndex === null ? null : rows[detailIndex];

  const exportCsv = () => {
    downloadCsv(csvFilename(content.title), responsesToCsv(content, ordered));
    toast.success(`${pluralize(ordered.length, "response")} exported`);
  };

  return (
    <>
      <SiteHeader crumb={content.title || "Untitled survey"}>
        <Button variant="outline" asChild>
          <Link href={`/edit/${survey.id}`}>Edit survey</Link>
        </Button>
        {isPublished && <Button onClick={() => setShareOpen(true)}>Share</Button>}
      </SiteHeader>

      <main className="mx-auto max-w-[1000px] px-6 py-10 md:px-8">
        <div className="mb-9">
          <div className="mb-3 flex items-center gap-3">
            <StatusTag published={isPublished} />
            <span className="text-xs text-muted-foreground">
              {ordered.length
                ? `Collecting since ${new Date(survey.createdAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                  })}`
                : "No responses yet"}
            </span>
          </div>
          <h1 className="text-[clamp(26px,3.6vw,38px)] font-medium text-pretty">
            {content.title || "Untitled survey"}
          </h1>
        </div>

        <div className="mb-10 grid gap-4 sm:grid-cols-3">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-md bg-card p-6 shadow-xs">
              <div className="text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                {stat.label}
              </div>
              <div className="mt-2 font-heading text-[28px] leading-none">{stat.value}</div>
              <div className="mt-1 text-xs text-muted-foreground">{stat.note}</div>
            </div>
          ))}
        </div>

        <div className="mb-8 flex flex-wrap items-center gap-4">
          <Segmented
            label="Results view"
            value={tab}
            onChange={setTab}
            options={[
              { value: "summary", label: "Summary" },
              { value: "individual", label: "Individual" },
            ]}
          />
          <div className="flex-1" />
          {ordered.length > 0 && (
            <Button variant="outline" onClick={exportCsv}>
              <Download className="mr-2 h-3.5 w-3.5" />
              Export CSV
            </Button>
          )}
          {isPublished && (
            <Button variant="ghost" className="text-primary" asChild>
              <Link href={`/survey/${survey.id}?peek=1`}>Open respondent view</Link>
            </Button>
          )}
        </div>

        {ordered.length === 0 ? (
          <EmptyResults
            isPublished={isPublished}
            surveyId={survey.id}
            onShare={() => setShareOpen(true)}
          />
        ) : tab === "summary" ? (
          <div className="flex flex-col gap-6">
            {summaries.map((summary) => (
              <SummaryCard key={summary.question.id} summary={summary} />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg bg-card p-4 shadow-xs">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs tracking-[0.06em] text-muted-foreground uppercase">
                  <th className="px-3 py-2 font-normal">Respondent</th>
                  <th className="px-3 py-2 font-normal">Submitted</th>
                  <th className="px-3 py-2 font-normal">Completed</th>
                  <th className="px-3 py-2 font-normal">
                    <span className="sr-only">Open response</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr
                    key={row.response.id}
                    onClick={() => setDetailIndex(index)}
                    className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-foreground/5"
                  >
                    <td className="px-3 py-3 font-heading">{row.name}</td>
                    <td className="px-3 py-3 text-muted-foreground">{row.submitted}</td>
                    <td className="px-3 py-3 text-muted-foreground">{row.completion}</td>
                    <td className="px-3 py-3 text-right text-primary">View</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <ShareDialog surveyId={survey.id} open={shareOpen} onOpenChange={setShareOpen} />

      <Dialog open={detail !== null} onOpenChange={(open) => !open && setDetailIndex(null)}>
        <DialogContent className="max-h-[82vh] gap-4 overflow-auto sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>{detail?.name}</DialogTitle>
            <DialogDescription>{detail?.submitted}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            {detail &&
              detailRows(content, detail.response).map((row) => (
                <div key={row.key}>
                  <div className="mb-1 text-[13px] text-muted-foreground">{row.question}</div>
                  <div className="text-[15px] leading-relaxed">{row.answer}</div>
                </div>
              ))}
          </div>

          <div className="flex items-center gap-2 border-t pt-4">
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9"
              aria-label="Previous respondent"
              disabled={detailIndex === null || detailIndex === 0}
              onClick={() => setDetailIndex((current) => (current ?? 0) - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="min-w-14 text-center text-xs text-muted-foreground">
              {detailIndex !== null && `${detailIndex + 1} of ${rows.length}`}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9"
              aria-label="Next respondent"
              disabled={detailIndex === null || detailIndex >= rows.length - 1}
              onClick={() => setDetailIndex((current) => (current ?? 0) + 1)}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function StatusTag({ published }: { published: boolean }) {
  return published ? (
    <span className="rounded-full bg-primary/20 px-3 py-1 text-xs text-primary">Live</span>
  ) : (
    <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">Draft</span>
  );
}

function SummaryCard({ summary }: { summary: QuestionSummary }) {
  return (
    <div className="flex flex-col gap-4 rounded-lg bg-card p-6 shadow-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div className="text-base leading-snug text-pretty">
          {summary.question.text || "Untitled question"}
        </div>
        <div className="text-[11px] tracking-[0.06em] whitespace-nowrap text-muted-foreground uppercase">
          {summary.meta}
        </div>
      </div>

      {summary.average && (
        <div className="flex items-baseline gap-3">
          <span className="font-heading text-[32px] leading-none">{summary.average}</span>
          <span className="text-xs text-muted-foreground">average of 5</span>
        </div>
      )}

      {summary.bars.length > 0 && (
        <div className="flex flex-col gap-3">
          {summary.bars.map((bar) => (
            <div key={bar.label}>
              <div className="mb-1.5 flex justify-between gap-4 text-[13px]">
                <span>{bar.label}</span>
                <span className="whitespace-nowrap text-muted-foreground">
                  {bar.count} · {bar.percent}%
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-sm bg-foreground/10">
                <div
                  className="h-full rounded-sm bg-primary"
                  style={{ width: `${bar.widthPercent}%`, opacity: bar.opacity }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {summary.textAnswers && (
        <div className="flex max-h-65 flex-col gap-2 overflow-auto">
          {summary.textAnswers.map((answer, index) => (
            <div
              key={index}
              className="rounded-sm border-l-2 border-primary/45 bg-foreground/5 px-4 py-3 text-[13px] leading-relaxed"
            >
              {answer}
            </div>
          ))}
        </div>
      )}

      {summary.answeredCount === 0 && (
        <div className="text-[13px] text-muted-foreground">No answers to this question yet.</div>
      )}
    </div>
  );
}

function EmptyResults({
  isPublished,
  surveyId,
  onShare,
}: {
  isPublished: boolean;
  surveyId: string;
  onShare: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-lg bg-card px-8 py-20 text-center shadow-xs">
      <h3 className="text-xl font-medium">
        {isPublished ? "No responses yet" : "This survey is still a draft"}
      </h3>
      <p className="max-w-[44ch] text-muted-foreground text-pretty">
        {isPublished
          ? "The link is live. Share it and answers will appear here as they arrive."
          : "Publish it to get a shareable link. Nothing is collected until then."}
      </p>
      {isPublished ? (
        <Button onClick={onShare}>Copy share link</Button>
      ) : (
        <Button asChild>
          <Link href={`/edit/${surveyId}`}>Open the editor</Link>
        </Button>
      )}
    </div>
  );
}
