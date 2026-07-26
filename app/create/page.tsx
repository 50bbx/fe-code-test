"use client";

import { createDraftSurvey } from "@/lib/survey";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { SurveySkeleton } from "@/components/survey/survey-skeleton";

/**
 * There is no separate create form any more: a new survey is an empty draft
 * record, and the builder is the only authoring surface. B1 folds this into
 * the dashboard's "New survey" action and deletes the route.
 */
export default function CreateSurveyPage() {
  const router = useRouter();
  const created = useRef(false);

  useEffect(() => {
    if (created.current) return;
    created.current = true;
    router.replace(`/edit/${createDraftSurvey().id}`);
  }, [router]);

  return <SurveySkeleton />;
}
