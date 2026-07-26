"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { NotFoundScreen } from "@/components/not-found-screen";
import { FormSkeleton } from "@/components/skeletons";
import { SurveyForm } from "@/components/survey/survey-form";
import { Button } from "@/components/ui/button";
import { answerFilled } from "@/lib/validation";
import { getSurveyById, saveSurveyResponse } from "@/lib/survey";
import type { AnswerMap, Survey } from "@/types/survey";

// The share-link destination. Respondent-only: no author chrome anywhere here,
// except the explicit author-peek banner when the author opened it themselves.
export default function RespondPage() {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <Respond />
    </Suspense>
  );
}

function Respond() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = typeof params.id === "string" ? params.id : "";
  const peeking = searchParams.get("peek") === "1";

  // undefined = still reading localStorage, null = confirmed missing
  const [survey, setSurvey] = useState<Survey | null | undefined>();
  const [submitted, setSubmitted] = useState(false);
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    setSurvey(id ? (getSurveyById(id) ?? null) : null);
  }, [id]);

  if (survey === undefined) {
    return <FormSkeleton />;
  }
  if (survey === null) {
    return <NotFoundScreen variant="missing" />;
  }

  // The invariant: respondents only ever read the published snapshot.
  const content = survey.published;
  if (!content) {
    return (
      <NotFoundScreen
        variant="unpublished"
        {...(peeking && { action: { href: `/edit/${survey.id}`, label: "Back to the editor" } })}
      />
    );
  }

  const handleSubmit = (answers: AnswerMap) => {
    saveSurveyResponse({
      id: crypto.randomUUID(),
      surveyId: survey.id,
      answers: Object.entries(answers)
        .filter(([, value]) => answerFilled(value))
        .map(([questionId, value]) => ({ questionId, value: value as never })),
      submittedAt: new Date().toISOString(),
    });
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <main className="grid min-h-[78vh] place-items-center px-6 py-10">
        <div className="flex max-w-[460px] flex-col items-center gap-4 text-center">
          <div className="grid h-[54px] w-[54px] place-items-center rounded-full border border-primary text-primary">
            <Check className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h1 className="text-3xl font-medium">Thanks — that&apos;s in.</h1>
          <p className="text-muted-foreground text-pretty">
            Your answers were recorded for “{content.title}”. You can close this tab.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setSubmitted(false);
                setFormKey((key) => key + 1);
              }}
            >
              Submit another response
            </Button>
            {/* Real respondents have no dashboard to go back to. */}
            {peeking && (
              <Button variant="ghost" className="text-primary" asChild>
                <Link href="/">Back to my surveys</Link>
              </Button>
            )}
          </div>
          {!peeking && (
            <p className="mt-6 text-[11px] tracking-[0.06em] text-muted-foreground/70 uppercase">
              Powered by Quorum
            </p>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[720px] px-6 pb-24 md:px-8">
      <SurveyForm
        key={formKey}
        content={content}
        onSubmit={handleSubmit}
        submitHint="You can submit once — answers cannot be edited afterwards."
        {...(peeking && { authorPeek: { exitHref: `/survey/${survey.id}/responses` } })}
      />
      <p className="mt-16 border-t pt-6 text-[11px] tracking-[0.06em] text-muted-foreground/70 uppercase">
        Powered by Quorum
      </p>
    </main>
  );
}
