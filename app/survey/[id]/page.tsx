"use client";

import { Button } from "@/components/ui/button";
import { QuestionDisplay } from "@/components/survey/question-display";
import { generateShareableLink, getSurveyById, saveSurveyResponse } from "@/lib/survey";
import type { Survey } from "@/types/survey";
import { Share2 } from "lucide-react";
import { notFound, useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { SurveySkeleton } from "@/components/survey/survey-skeleton";

// The static shell prerenders; the params-dependent survey streams in.
export default function SurveyPreviewPage() {
  return (
    <Suspense fallback={<SurveySkeleton />}>
      <SurveyPreview />
    </Suspense>
  );
}

function SurveyPreview() {
  const params = useParams();
  // undefined = still reading localStorage, null = confirmed missing
  const [survey, setSurvey] = useState<Survey | null | undefined>();
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const router = useRouter();

  useEffect(() => {
    if (params.id) {
      setSurvey(getSurveyById(params.id as string) ?? null);
    }
  }, [params.id]);

  if (survey === undefined) {
    return <SurveySkeleton />;
  }

  if (survey === null) {
    notFound();
  }

  // The invariant: respondents only ever read the published snapshot.
  const content = survey.published;
  if (!content) {
    return (
      <div className="container mx-auto py-8">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-3xl font-bold mb-2">This survey isn&apos;t accepting responses</h1>
          <p className="text-muted-foreground">
            The author hasn&apos;t published it yet, so there&apos;s nothing to answer here. Check
            back once they share the link.
          </p>
        </div>
      </div>
    );
  }

  const handleShare = () => {
    const link = generateShareableLink(survey!.id);
    navigator.clipboard.writeText(link);
    toast.success("Link copied to clipboard!");
  };

  const handleSubmit = () => {
    // Validate required questions
    const unansweredRequired = content.questions
      .filter((q) => q.required)
      .filter((q) => !answers[q.id]);

    if (unansweredRequired.length > 0) {
      toast.error("Please answer all required questions");
      return;
    }

    // Format answers for submission
    const formattedAnswers = Object.entries(answers).map(([questionId, value]) => ({
      questionId,
      value,
    }));

    // Create and save response
    const response = {
      id: crypto.randomUUID(),
      surveyId: survey.id,
      answers: formattedAnswers,
      submittedAt: new Date().toISOString(),
    };

    saveSurveyResponse(response);
    toast.success("Survey submitted successfully!");
    router.push("/");
  };

  return (
    <div className="container mx-auto py-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold mb-2">{content.title}</h1>
            <p className="text-muted-foreground">{content.description}</p>
          </div>
          <Button onClick={handleShare}>
            <Share2 className="mr-2 h-4 w-4" />
            Share
          </Button>
        </div>

        <div className="space-y-6">
          {content.questions.map((question) => (
            <QuestionDisplay
              key={question.id}
              question={question}
              value={answers[question.id]}
              onChange={(value) => setAnswers({ ...answers, [question.id]: value })}
            />
          ))}
        </div>

        <div className="mt-8 flex justify-end">
          <Button onClick={handleSubmit}>Submit Survey</Button>
        </div>
      </div>
    </div>
  );
}
