"use client";

import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { QuestionField } from "@/components/survey/question-field";
import { Button } from "@/components/ui/button";
import { pluralize } from "@/lib/format";
import { unansweredRequired } from "@/lib/validation";
import type { Answer, AnswerMap, SurveyContent } from "@/types/survey";

/**
 * The respondent-facing form, single page. Used by the builder's Preview and
 * (from R1) by the real respond page.
 *
 * Error timing is the point: nothing is marked until a submit is attempted.
 */
export function SurveyForm({
  content,
  preview = false,
  submitHint,
  onSubmit,
}: {
  content: SurveyContent;
  preview?: boolean;
  submitHint?: string;
  onSubmit?: (answers: AnswerMap) => void;
}) {
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [attempted, setAttempted] = useState(false);

  const missing = unansweredRequired(content, answers);
  const showErrors = attempted && missing.length > 0;
  const missingIds = new Set(missing.map((question) => question.id));

  const setAnswer = (questionId: string, value: Answer["value"]) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  };

  const handleSubmit = () => {
    if (preview) {
      toast.info("Preview only — nothing was recorded");
      return;
    }
    setAttempted(true);
    if (missing.length > 0) {
      const first = missing[0];
      if (first) focusQuestion(first.id);
      toast.error(errorSummaryTitle(missing.length));
      return;
    }
    onSubmit?.(answers);
  };

  return (
    <div>
      <div className="mb-10 mt-6">
        <h1 className="text-[clamp(26px,3.6vw,36px)] font-medium text-pretty">
          {content.title || "Untitled survey"}
        </h1>
        {content.description && (
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground text-pretty">
            {content.description}
          </p>
        )}
      </div>

      {showErrors && (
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

      <div className="flex flex-col gap-6">
        {content.questions.map((question, index) => (
          <QuestionField
            key={question.id}
            question={question}
            index={index}
            value={answers[question.id]}
            onChange={(value) => setAnswer(question.id, value)}
            error={
              showErrors && missingIds.has(question.id) ? "This question is required." : undefined
            }
          />
        ))}

        {content.questions.length === 0 && (
          <div className="rounded-lg border border-dashed px-8 py-14 text-center text-muted-foreground">
            <h3 className="mb-2 text-[17px] font-medium text-foreground">Nothing to preview yet</h3>
            <p>Add a question in the editor and it will appear here.</p>
          </div>
        )}
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-4">
        <Button onClick={handleSubmit} className="px-8 py-5 text-[15px]">
          {preview ? "Submit (disabled in preview)" : "Submit response"}
        </Button>
        {submitHint && <span className="text-xs text-muted-foreground">{submitHint}</span>}
      </div>
    </div>
  );
}

function errorSummaryTitle(count: number): string {
  return `${pluralize(count, "required question")} still need${count === 1 ? "s" : ""} an answer`;
}

function focusQuestion(questionId: string) {
  const card = document.getElementById(`answer-${questionId}`);
  card?.scrollIntoView({ behavior: "smooth", block: "center" });
  card?.querySelector<HTMLElement>("input, textarea, button, [role='radio']")?.focus();
}
