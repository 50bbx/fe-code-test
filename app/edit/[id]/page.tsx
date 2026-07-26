"use client";

import { CircleAlert, Eye } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { QuestionCard, seedOptions, TYPE_OPTIONS } from "@/components/builder/question-card";
import { Segmented } from "@/components/segmented";
import { SiteHeader } from "@/components/site-header";
import { BuilderSkeleton } from "@/components/skeletons";
import { NotFoundScreen } from "@/components/not-found-screen";
import { SurveyForm } from "@/components/survey/survey-form";
import { Button } from "@/components/ui/button";
import { pluralize, relativeTime } from "@/lib/format";
import { getSurveyById, publishSurvey, saveDraft } from "@/lib/survey";
import { issuesByQuestion, publishIssues, TITLE_ANCHOR } from "@/lib/validation";
import type { Question, QuestionType, Survey, SurveyContent } from "@/types/survey";

export default function BuilderPage() {
  return (
    <Suspense fallback={<BuilderSkeleton />}>
      <Builder />
    </Suspense>
  );
}

type Mode = "edit" | "preview";

function Builder() {
  const params = useParams();
  const router = useRouter();
  const id = typeof params.id === "string" ? params.id : "";

  // undefined = still reading localStorage, null = confirmed missing
  const [survey, setSurvey] = useState<Survey | null | undefined>();
  const [mode, setMode] = useState<Mode>("edit");
  const [showErrors, setShowErrors] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    setSurvey(id ? (getSurveyById(id) ?? null) : null);
  }, [id]);

  // ponytail: B2 replaces this write-through with a ~2s heartbeat. Persisting
  // on every keystroke is wrong for storage churn, not for correctness.
  const editDraft = useCallback((change: (draft: SurveyContent) => SurveyContent) => {
    setSurvey((current) => {
      if (!current) return current;
      const draft = change(current.draft);
      saveDraft(current.id, draft);
      setSavedAt(new Date().toISOString());
      return { ...current, draft };
    });
  }, []);

  if (survey === undefined) return <BuilderSkeleton />;
  if (survey === null) return <NotFoundScreen variant="missing" />;

  const draft = survey.draft;
  const issues = publishIssues(draft);
  const questionErrors = issuesByQuestion(issues);
  const dirty =
    survey.status === "published" && JSON.stringify(survey.published) !== JSON.stringify(draft);
  const publishedAgo = survey.publishedAt ? relativeTime(survey.publishedAt) : "";

  const addQuestion = (type: QuestionType) => {
    const question: Question = {
      id: crypto.randomUUID(),
      type,
      text: "",
      required: false,
    };
    const options = seedOptions(type);
    if (options) question.options = options;
    editDraft((current) => ({ ...current, questions: [...current.questions, question] }));
  };

  const updateQuestion = (updated: Question) =>
    editDraft((current) => ({
      ...current,
      questions: current.questions.map((q) => (q.id === updated.id ? updated : q)),
    }));

  const duplicateQuestion = (question: Question) =>
    editDraft((current) => {
      const copy: Question = {
        ...structuredClone(question),
        id: crypto.randomUUID(),
        text: `${question.text} (copy)`,
      };
      if (copy.options) copy.options = copy.options.map((o) => ({ ...o, id: crypto.randomUUID() }));
      const questions = [...current.questions];
      questions.splice(current.questions.indexOf(question) + 1, 0, copy);
      return { ...current, questions };
    });

  const deleteQuestion = (questionId: string) =>
    editDraft((current) => ({
      ...current,
      questions: current.questions.filter((q) => q.id !== questionId),
    }));

  // B3 layers the Update/Discard/Share dialogs and the change list on top.
  const handlePublish = () => {
    if (survey.status === "published" && !dirty) {
      router.push(`/survey/${survey.id}`);
      return;
    }
    if (issues.length > 0) {
      setShowErrors(true);
      setMode("edit");
      toast.error(issueLabel(issues.length));
      requestAnimationFrame(() => focusAnchor(issues[0]?.anchorId));
      return;
    }
    const published = publishSurvey(survey.id);
    if (published) setSurvey(published);
    setShowErrors(false);
    toast.success(
      survey.status === "published"
        ? "Live version updated"
        : "Published — respondents see this version",
    );
  };

  const primaryLabel =
    survey.status === "draft" ? "Publish" : dirty ? "Update live version" : "Share link";

  const meta = `${pluralize(draft.questions.length, "question")} · ${
    survey.status !== "published"
      ? "Draft — nothing is collected until you publish"
      : dirty
        ? `Editing your draft — respondents still see the version published ${publishedAgo}`
        : `Respondents see this version, published ${publishedAgo}`
  }`;

  return (
    <>
      <SiteHeader crumb={draft.title || "Untitled survey"}>
        {survey.status === "published" ? (
          <span className="rounded-full bg-primary/20 px-3 py-1 text-xs text-primary">Live</span>
        ) : (
          <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">Draft</span>
        )}
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
          {savedAt ? `Saved ${relativeTime(savedAt)}` : "All changes saved"}
        </span>
        <Segmented
          label="Builder mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "edit", label: "Edit" },
            { value: "preview", label: "Preview" },
          ]}
        />
        <Button variant="outline" asChild>
          <Link href={`/survey/${survey.id}/responses`}>Results</Link>
        </Button>
        <Button onClick={handlePublish}>{primaryLabel}</Button>
      </SiteHeader>

      <main className="mx-auto max-w-[820px] px-6 pt-10 pb-32 md:px-8">
        {mode === "edit" ? (
          <>
            <div className="mb-10">
              <input
                id={TITLE_ANCHOR}
                value={draft.title}
                onChange={(event) =>
                  editDraft((current) => ({ ...current, title: event.target.value }))
                }
                placeholder="Untitled survey"
                aria-label="Survey title"
                className="w-full border-b border-transparent bg-transparent py-2 font-heading text-[clamp(26px,3.6vw,36px)] tracking-tight outline-hidden hover:border-border focus:border-primary"
              />
              <textarea
                rows={2}
                value={draft.description}
                onChange={(event) =>
                  editDraft((current) => ({ ...current, description: event.target.value }))
                }
                placeholder="Add a short description — respondents see this first"
                aria-label="Survey description"
                className="w-full resize-none border-b border-transparent bg-transparent py-2 text-[15px] leading-relaxed text-muted-foreground outline-hidden hover:border-border focus:border-primary"
              />
              {showErrors && !draft.title.trim() && (
                <p className="mt-2 text-xs text-primary">
                  Give the survey a title before publishing.
                </p>
              )}
            </div>

            <div id="question-list" className="flex flex-col gap-6">
              {draft.questions.map((question, index) => (
                <QuestionCard
                  key={question.id}
                  question={question}
                  index={index}
                  error={showErrors ? questionErrors.get(question.id) : undefined}
                  onChange={updateQuestion}
                  onDuplicate={() => duplicateQuestion(question)}
                  onDelete={() => deleteQuestion(question.id)}
                />
              ))}

              {draft.questions.length === 0 && (
                <div className="rounded-lg border border-dashed px-8 py-14 text-center text-muted-foreground">
                  <h3 className="mb-2 text-[17px] font-medium text-foreground">No questions yet</h3>
                  <p className="text-pretty">
                    Pick a question type below to start. You can reorder, duplicate or change the
                    type at any time.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-10">
              <div className="mb-3 text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                Add a question
              </div>
              <div className="flex flex-wrap gap-2">
                {TYPE_OPTIONS.map((option) => (
                  <Button
                    key={option.value}
                    variant="outline"
                    className="h-9 text-[13px] shadow-xs"
                    onClick={() => addQuestion(option.value)}
                  >
                    + {option.label}
                  </Button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-3 rounded-md bg-primary/12 px-4 py-3 text-[13px]">
              <Eye className="h-4 w-4 shrink-0 text-primary" />
              <span className="text-primary">
                {dirty
                  ? `Preview of your draft — respondents still see the version published ${publishedAgo}.`
                  : "Preview — exactly what respondents see. Answers here are not recorded."}
              </span>
              <div className="flex-1" />
              <Button
                variant="ghost"
                className="h-8 px-2 text-primary"
                onClick={() => setMode("edit")}
              >
                Back to editing
              </Button>
            </div>
            <SurveyForm
              content={draft}
              preview
              submitHint={
                dirty
                  ? `This is your draft. Respondents still see the version published ${publishedAgo}.`
                  : "Publish, then share the link to collect real answers."
              }
            />
          </>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-15 border-t border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[820px] flex-wrap items-center gap-6 px-6 py-4 md:px-8">
          <span className="text-xs text-muted-foreground">{meta}</span>
          <div className="flex-1" />
          {showErrors && issues.length > 0 && (
            <span className="flex items-center gap-2 text-xs text-primary">
              <CircleAlert className="h-3.5 w-3.5" />
              {issueLabel(issues.length)}
            </span>
          )}
          <Button variant="outline" onClick={() => setMode(mode === "edit" ? "preview" : "edit")}>
            {mode === "edit" ? "Preview" : "Back to editing"}
          </Button>
          <Button onClick={handlePublish} className={issues.length > 0 ? "opacity-55" : undefined}>
            {primaryLabel}
          </Button>
        </div>
      </div>
    </>
  );
}

function issueLabel(count: number): string {
  return `${pluralize(count, "thing")} to fix before publishing`;
}

function focusAnchor(anchorId: string | undefined) {
  if (!anchorId) return;
  const element = document.getElementById(anchorId);
  element?.scrollIntoView({ behavior: "smooth", block: "center" });
  if (element instanceof HTMLInputElement) element.focus();
  else element?.querySelector<HTMLElement>("input, textarea, button")?.focus();
}
