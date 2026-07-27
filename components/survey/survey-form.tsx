"use client";

import { ChevronLeft, ChevronRight, CircleAlert, Eye } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { QuestionField } from "@/components/survey/question-field";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { pluralize } from "@/lib/format";
import { isAnswered, getMissingRequiredQuestions } from "@/lib/validation";
import type { Answer, AnswerMap, SurveyContent } from "@/types/survey";

/**
 * The respondent-facing form in both pacing modes. Used by the builder's Preview and by the respond
 * page, so the two can never drift apart.
 *
 * Error timing is the point: nothing is marked until an attempt is made — a submit in single-page
 * mode, a Next in one-per-page mode.
 */
export function SurveyForm({
  content,
  preview = false,
  authorPeek,
  headingId,
  submitHint,
  onSubmit,
}: {
  content: SurveyContent;
  preview?: boolean;
  /**
   * Set so the builder can move focus here when switching to Preview.
   */
  headingId?: string;
  /**
   * Set when the author opened the live link from inside the app.
   */
  authorPeek?: { exitHref: string };
  submitHint?: string;
  onSubmit?: (answers: AnswerMap) => void;
}) {
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [attempted, setAttempted] = useState(false);
  const [step, setStep] = useState(0);

  const stepper = content.displayMode === "one-per-page";
  const total = content.questions.length;
  const currentQuestion = content.questions[Math.min(step, Math.max(0, total - 1))];
  const stepRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLFieldSetElement>(null);

  const missing = getMissingRequiredQuestions(content, answers);
  const missingIds = new Set(missing.map((question) => question.id));
  const showSummary = !stepper && attempted && missing.length > 0;

  // One-per-page: focus the new step's first control so the keyboard flow holds.
  useEffect(() => {
    if (!stepper) {
      return;
    }
    stepRef.current
      ?.querySelector<HTMLElement>("input:not([type='hidden']), textarea, button, [role='radio']")
      ?.focus();
  }, [step, stepper]);

  const setAnswer = (questionId: string, value: Answer["value"]) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  };

  const submit = () => {
    if (preview) {
      toast.info("Preview only — nothing was recorded");
      return;
    }
    setAttempted(true);
    if (missing.length > 0) {
      const first = missing[0];
      if (first) {
        focusQuestion(first.id);
      }
      toast.error(errorSummaryTitle(missing.length));
      return;
    }
    onSubmit?.(answers);
  };

  const next = () => {
    if (currentQuestion?.required && !isAnswered(answers[currentQuestion.id])) {
      setAttempted(true);
      toast.error("Answer this question to continue");
      return;
    }
    if (step >= total - 1) {
      submit();
      return;
    }
    setAttempted(false);
    setStep((current) => current + 1);
  };

  const back = () => {
    setAttempted(false);
    setStep((current) => Math.max(0, current - 1));
  };

  // Enter advances the stepper, but never from inside a text answer. Bound
  // natively rather than in JSX: every focusable child is already interactive,
  // and this keeps the wrapper a plain grouping element.
  const advanceOnEnter = useRef(next);
  advanceOnEnter.current = next;
  useEffect(() => {
    if (!stepper) {
      return;
    }
    const root = rootRef.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      event.preventDefault();
      advanceOnEnter.current();
    };
    root?.addEventListener("keydown", onKeyDown);
    return () => root?.removeEventListener("keydown", onKeyDown);
  }, [stepper]);

  const visible = stepper && currentQuestion ? [currentQuestion] : content.questions;
  const answeredCount = content.questions.filter((q) => isAnswered(answers[q.id])).length;
  const percent =
    total === 0 ? 0 : Math.round(((stepper ? step + 1 : answeredCount) / total) * 100);
  const showProgress = (!preview || stepper) && total > 0;

  return (
    <fieldset ref={rootRef} className="min-w-0">
      {authorPeek && (
        <div className="-mx-6 mb-2 flex flex-wrap items-center gap-3 bg-primary/12 px-6 py-3 text-[13px] md:-mx-8 md:px-8">
          <Eye className="h-4 w-4 shrink-0 text-primary" />
          <span className="text-primary">
            You&apos;re viewing the live respondent link. A submission here is recorded like any
            other.
          </span>
          <div className="flex-1" />
          <Button variant="ghost" className="h-8 px-2 text-primary" asChild>
            <Link href={authorPeek.exitHref}>Exit respondent view</Link>
          </Button>
        </div>
      )}

      {showProgress && (
        <div className="sticky top-0 z-12 -mx-6 bg-background/92 px-6 pt-4 pb-3 backdrop-blur-md md:-mx-8 md:px-8">
          <div className="mb-3 flex items-center justify-between gap-4 text-xs text-muted-foreground">
            <span>
              {stepper
                ? `Question ${Math.min(step + 1, total)} of ${total}`
                : `${answeredCount} of ${total} answered`}
            </span>
            <div className="flex items-center gap-3">
              <span>{percent}%</span>
              <ThemeToggle subtle />
            </div>
          </div>
          <div className="h-[3px] overflow-hidden rounded-sm bg-foreground/12">
            <div
              className="h-full rounded-sm bg-primary transition-[width] duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-10 mb-10">
        <h1
          id={headingId}
          tabIndex={headingId ? -1 : undefined}
          className="text-[clamp(26px,3.6vw,36px)] font-medium text-pretty outline-hidden"
        >
          {content.title || "Untitled survey"}
        </h1>
        {content.description && (
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground text-pretty">
            {content.description}
          </p>
        )}
      </div>

      {showSummary && (
        <div className="mb-6 flex items-start gap-3 rounded-md bg-primary/15 p-4 shadow-xs">
          <CircleAlert className="mt-px h-4 w-4 shrink-0 text-primary" />
          <div>
            <div className="font-medium text-primary">{errorSummaryTitle(missing.length)}</div>
            <div className="mt-0.5 text-[13px] text-muted-foreground">
              Required questions are marked below.
            </div>
          </div>
        </div>
      )}

      <div ref={stepRef} className="flex flex-col gap-6">
        {visible.map((question) => {
          const index = content.questions.indexOf(question);
          const flagged = attempted && missingIds.has(question.id);
          return (
            <QuestionField
              key={question.id}
              question={question}
              index={index}
              value={answers[question.id]}
              onChange={(value) => setAnswer(question.id, value)}
              error={flagged ? "This question is required." : undefined}
            />
          );
        })}

        {total === 0 && (
          <div className="rounded-lg border border-dashed px-8 py-14 text-center text-muted-foreground">
            <h3 className="mb-2 text-[17px] font-medium text-foreground">Nothing to preview yet</h3>
            <p>Add a question in the editor and it will appear here.</p>
          </div>
        )}
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-4">
        {stepper ? (
          <>
            <Button variant="outline" onClick={back} disabled={step === 0}>
              <ChevronLeft className="mr-2 h-3.5 w-3.5" />
              Back
            </Button>
            <Button onClick={next} className="px-8 py-5 text-[15px]">
              {step >= total - 1 ? submitLabel(preview) : "Next question"}
              {step < total - 1 && <ChevronRight className="ml-2 h-3.5 w-3.5" />}
            </Button>
          </>
        ) : (
          <Button onClick={submit} className="px-8 py-5 text-[15px]">
            {submitLabel(preview)}
          </Button>
        )}
        {submitHint && <span className="text-xs text-muted-foreground">{submitHint}</span>}
      </div>
    </fieldset>
  );
}

function submitLabel(preview: boolean): string {
  return preview ? "Submit (disabled in preview)" : "Submit response";
}

function errorSummaryTitle(count: number): string {
  return `${pluralize(count, "required question")} still need${count === 1 ? "s" : ""} an answer`;
}

function focusQuestion(questionId: string) {
  const card = document.getElementById(`answer-${questionId}`);
  card?.scrollIntoView({ behavior: "smooth", block: "center" });
  card?.querySelector<HTMLElement>("input, textarea, button")?.focus();
}
