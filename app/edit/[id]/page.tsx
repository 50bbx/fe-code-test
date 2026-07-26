"use client";

import { QuestionBuilder } from "@/components/survey/question-builder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getSurveyById, saveDraft } from "@/lib/survey";
import type { Question, Survey, SurveyContent } from "@/types/survey";
import { notFound, useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { SurveySkeleton } from "@/components/survey/survey-skeleton";

// The static shell prerenders; the params-dependent editor streams in.
export default function EditSurveyPage() {
  return (
    <Suspense fallback={<SurveySkeleton />}>
      <EditSurvey />
    </Suspense>
  );
}

function EditSurvey() {
  const router = useRouter();
  const params = useParams();
  // undefined = still reading localStorage, null = confirmed missing
  const [survey, setSurvey] = useState<Survey | null | undefined>();

  useEffect(() => {
    if (params.id) {
      setSurvey(getSurveyById(params.id as string) ?? null);
    }
  }, [params.id]);

  // The builder only ever edits the draft; publishing is B3's job.
  const editDraft = (change: (draft: SurveyContent) => SurveyContent) => {
    setSurvey((current) => (current ? { ...current, draft: change(current.draft) } : current));
  };

  const addQuestion = () => {
    const newQuestion: Question = {
      id: crypto.randomUUID(),
      type: "text",
      text: "",
      options: [],
      required: false,
    };
    editDraft((draft) => ({ ...draft, questions: [...draft.questions, newQuestion] }));
  };

  const updateQuestion = (updatedQuestion: Question) => {
    editDraft((draft) => ({
      ...draft,
      questions: draft.questions.map((q) => (q.id === updatedQuestion.id ? updatedQuestion : q)),
    }));
  };

  const deleteQuestion = (questionId: string) => {
    editDraft((draft) => ({
      ...draft,
      questions: draft.questions.filter((q) => q.id !== questionId),
    }));
  };

  const handleSave = () => {
    if (!survey) return;
    saveDraft(survey.id, survey.draft);
    router.push("/");
  };

  if (survey === undefined) {
    return <SurveySkeleton />;
  }

  if (survey === null) {
    notFound();
  }

  return (
    <div className="container mx-auto py-8">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Edit Test</h1>

        <div className="space-y-4 mb-8">
          <Input
            placeholder="Survey Title"
            value={survey.draft.title}
            onChange={(e) => editDraft((draft) => ({ ...draft, title: e.target.value }))}
          />
          <Textarea
            placeholder="Survey Description"
            value={survey.draft.description}
            onChange={(e) => editDraft((draft) => ({ ...draft, description: e.target.value }))}
          />
        </div>

        <div className="space-y-4 mb-8">
          {survey.draft.questions.map((question) => (
            <QuestionBuilder
              key={question.id}
              question={question}
              onUpdate={updateQuestion}
              onDelete={deleteQuestion}
            />
          ))}
        </div>

        <div className="flex gap-4">
          <Button onClick={addQuestion} variant="outline">
            Add Question
          </Button>
          <Button onClick={handleSave}>Save Changes</Button>
        </div>
      </div>
    </div>
  );
}
