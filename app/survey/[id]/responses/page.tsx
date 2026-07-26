"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getSurveyById, getSurveyResponses } from "@/lib/survey";
import type { Answer, Survey, SurveyResponse } from "@/types/survey";
import { ArrowLeft } from "lucide-react";
import { notFound, useParams } from "next/navigation";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { SurveySkeleton } from "@/components/survey/survey-skeleton";

// The static shell prerenders; the params-dependent responses stream in.
export default function SurveyResponsesPage() {
  return (
    <Suspense fallback={<SurveySkeleton />}>
      <SurveyResponses />
    </Suspense>
  );
}

function SurveyResponses() {
  const params = useParams();
  // undefined = still reading localStorage, null = confirmed missing
  const [survey, setSurvey] = useState<Survey | null | undefined>();
  const [responses, setResponses] = useState<SurveyResponse[]>([]);

  useEffect(() => {
    if (params.id) {
      const loadedSurvey = getSurveyById(params.id as string);
      setSurvey(loadedSurvey ?? null);
      if (loadedSurvey) {
        setResponses(getSurveyResponses(loadedSurvey.id));
      }
    }
  }, [params.id]);

  if (survey === undefined) {
    return <SurveySkeleton />;
  }

  if (survey === null) {
    notFound();
  }

  // Results read the published snapshot — the version respondents actually
  // answered — falling back to the draft for a survey never published.
  const content = survey.published ?? survey.draft;

  const formatAnswer = (questionId: string, value: Answer["value"]) => {
    const question = content.questions.find((q) => q.id === questionId);
    if (!question) return String(value);

    if (Array.isArray(value)) {
      return question.options
        ?.filter((opt) => value.includes(opt.id))
        .map((opt) => opt.text)
        .join(", ");
    } else if (question.options) {
      return question.options.find((opt) => opt.id === value)?.text || value;
    }
    return value;
  };

  return (
    <div className="container mx-auto py-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Button variant="outline" asChild>
            <Link href="/">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold">{content.title} - Responses</h1>
            <p className="text-muted-foreground">
              {responses.length} total {responses.length === 1 ? "response" : "responses"}
            </p>
          </div>
        </div>

        <div className="space-y-6">
          {responses.length === 0 ? (
            <Card className="p-6">
              <p className="text-muted-foreground text-center">No responses yet</p>
            </Card>
          ) : (
            responses.map((response) => (
              <Card key={response.id} className="p-6">
                <div className="text-sm text-muted-foreground mb-4">
                  Submitted on{" "}
                  {new Date(response.submittedAt).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
                <div className="space-y-4">
                  {content.questions.map((question) => {
                    const answer = response.answers.find((a) => a.questionId === question.id);
                    return (
                      <div key={question.id}>
                        <div className="font-medium">{question.text}</div>
                        <div className="text-muted-foreground">
                          {answer ? formatAnswer(question.id, answer.value) : "Not answered"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
