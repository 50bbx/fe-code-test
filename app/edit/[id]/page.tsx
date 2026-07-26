"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CircleAlert, Eye, Redo2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { QuestionCard, seedOptions, TYPE_OPTIONS } from "@/components/builder/question-card";
import { useBuilder } from "@/components/builder/use-builder";
import { Segmented } from "@/components/segmented";
import { SiteHeader } from "@/components/site-header";
import { BuilderSkeleton } from "@/components/skeletons";
import { NotFoundScreen } from "@/components/not-found-screen";
import { SurveyForm } from "@/components/survey/survey-form";
import { Button } from "@/components/ui/button";
import { setBuilderActions } from "@/lib/builder-actions";
import { pluralize, relativeTime } from "@/lib/format";
import { generateShareableLink, publishSurvey } from "@/lib/survey";
import { issuesByQuestion, publishIssues, TITLE_ANCHOR } from "@/lib/validation";
import type { DisplayMode, Question, QuestionType } from "@/types/survey";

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

  const builder = useBuilder(id);
  const { survey, edit, endGroup, undo, redo, canUndo, canRedo } = builder;

  const [mode, setMode] = useState<Mode>("edit");
  const [showErrors, setShowErrors] = useState(false);
  const [focusQuestionId, setFocusQuestionId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const draft = survey?.draft;
  const issues = draft ? publishIssues(draft) : [];
  const questionErrors = issuesByQuestion(issues);
  const dirty = Boolean(
    survey?.status === "published" && JSON.stringify(survey.published) !== JSON.stringify(draft),
  );
  const publishedAgo = survey?.publishedAt ? relativeTime(survey.publishedAt) : "";
  const primaryLabel =
    survey?.status === "draft" ? "Publish" : dirty ? "Update live version" : "Share link";

  const addQuestion = (type: QuestionType) => {
    if (!draft) return;
    const question: Question = { id: crypto.randomUUID(), type, text: "", required: false };
    const options = seedOptions(type);
    if (options) question.options = options;
    setFocusQuestionId(question.id);
    edit({ ...draft, questions: [...draft.questions, question] });
  };

  const updateQuestion = (updated: Question, group?: string) => {
    if (!draft) return;
    edit(
      {
        ...draft,
        questions: draft.questions.map((q) => (q.id === updated.id ? updated : q)),
      },
      group,
    );
  };

  const duplicateQuestion = (question: Question) => {
    if (!draft) return;
    const copy: Question = {
      ...structuredClone(question),
      id: crypto.randomUUID(),
      text: `${question.text} (copy)`,
    };
    if (copy.options) copy.options = copy.options.map((o) => ({ ...o, id: crypto.randomUUID() }));
    const questions = [...draft.questions];
    questions.splice(draft.questions.indexOf(question) + 1, 0, copy);
    edit({ ...draft, questions });
  };

  // No confirm dialog: autosave plus one undo beats a modal for a small change.
  const deleteQuestion = (question: Question) => {
    if (!draft) return;
    edit({ ...draft, questions: draft.questions.filter((q) => q.id !== question.id) });
    toast("Question removed", { action: { label: "Undo", onClick: undo }, duration: 5000 });
  };

  const onDragEnd = (event: DragEndEvent) => {
    if (!draft) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = draft.questions.findIndex((q) => q.id === active.id);
    const to = draft.questions.findIndex((q) => q.id === over.id);
    if (from < 0 || to < 0) return;
    edit({ ...draft, questions: arrayMove(draft.questions, from, to) });
  };

  const setDisplayMode = (displayMode: DisplayMode) => {
    if (draft) edit({ ...draft, displayMode });
  };

  const discardChanges = () => {
    if (!survey?.published) return;
    // Routed through edit() rather than the storage helper so ⌘Z can undo it.
    edit(structuredClone(survey.published));
    toast.success("Draft reverted to the live version");
  };

  const copyShareLink = () => {
    if (!survey) return;
    void navigator.clipboard.writeText(generateShareableLink(survey.id));
    toast.success("Link copied to clipboard");
  };

  // B3 layers the Update/Discard/Share dialogs and the change list on top.
  const handlePublish = () => {
    if (!survey) return;
    if (survey.status === "published" && !dirty) {
      copyShareLink();
      return;
    }
    if (issues.length > 0) {
      setShowErrors(true);
      setMode("edit");
      toast.error(issueLabel(issues.length));
      requestAnimationFrame(() => focusAnchor(issues[0]?.anchorId));
      return;
    }
    builder.flush();
    const published = publishSurvey(survey.id);
    if (published) builder.replaceSurvey(published);
    setShowErrors(false);
    toast.success(
      survey.status === "published"
        ? "Live version updated"
        : "Published — respondents see this version",
    );
  };

  // Keep the palette pointed at the live handlers without re-registering.
  const latest = useRef({
    handlePublish,
    setMode,
    mode,
    addQuestion,
    discardChanges,
    copyShareLink,
    survey,
    dirty,
    primaryLabel,
  });
  latest.current = {
    handlePublish,
    setMode,
    mode,
    addQuestion,
    discardChanges,
    copyShareLink,
    survey,
    dirty,
    primaryLabel,
  };

  useEffect(() => {
    setBuilderActions({
      publish: () => latest.current.handlePublish(),
      togglePreview: () =>
        latest.current.setMode(latest.current.mode === "edit" ? "preview" : "edit"),
      addQuestion: (type) => {
        latest.current.setMode("edit");
        latest.current.addQuestion(type);
      },
      discard: () => latest.current.discardChanges(),
      copyShareLink: () => latest.current.copyShareLink(),
      openResults: () => router.push(`/survey/${latest.current.survey?.id}/responses`),
      state: () => ({
        primaryLabel: latest.current.primaryLabel,
        canDiscard: latest.current.dirty,
        canShare: latest.current.survey?.status === "published",
        surveyId: latest.current.survey?.id ?? "",
      }),
    });
    return () => setBuilderActions(null);
  }, [router]);

  // Builder shortcuts. B7 adds the respond-page keys and the focus rules.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (document.querySelector("[role='dialog'],[role='alertdialog']")) return;
      const key = event.key.toLowerCase();

      if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (key === "enter") {
        event.preventDefault();
        latest.current.handlePublish();
      } else if (key === "p") {
        event.preventDefault();
        latest.current.setMode(latest.current.mode === "edit" ? "preview" : "edit");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  if (survey === undefined) return <BuilderSkeleton />;
  if (survey === null || !draft) return <NotFoundScreen variant="missing" />;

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
          {builder.savedLabel}
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9"
            title="Undo (⌘Z)"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={undo}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9"
            title="Redo (⇧⌘Z)"
            aria-label="Redo"
            disabled={!canRedo}
            onClick={redo}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
        </div>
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
        <Button onClick={handlePublish} title="Publish ⌘↩">
          {primaryLabel}
        </Button>
      </SiteHeader>

      <main className="mx-auto max-w-[820px] px-6 pt-10 pb-32 md:px-8">
        {mode === "edit" ? (
          <>
            <div className="mb-10">
              <input
                id={TITLE_ANCHOR}
                value={draft.title}
                onChange={(event) => edit({ ...draft, title: event.target.value }, "title")}
                onBlur={endGroup}
                placeholder="Untitled survey"
                aria-label="Survey title"
                className="w-full border-b border-transparent bg-transparent py-2 font-heading text-[clamp(26px,3.6vw,36px)] tracking-tight outline-hidden hover:border-border focus:border-primary"
              />
              <textarea
                rows={2}
                value={draft.description}
                onChange={(event) =>
                  edit({ ...draft, description: event.target.value }, "description")
                }
                onBlur={endGroup}
                placeholder="Add a short description — respondents see this first"
                aria-label="Survey description"
                className="w-full resize-none border-b border-transparent bg-transparent py-2 text-[15px] leading-relaxed text-muted-foreground outline-hidden hover:border-border focus:border-primary"
              />
              {showErrors && !draft.title.trim() && (
                <p className="mt-2 text-xs text-primary">
                  Give the survey a title before publishing.
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <span className="text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                  How respondents move through the survey
                </span>
                <Segmented
                  label="How respondents move through the survey"
                  value={draft.displayMode}
                  onChange={setDisplayMode}
                  options={[
                    { value: "single-page", label: "All questions on one page" },
                    { value: "one-per-page", label: "One question at a time" },
                  ]}
                />
              </div>
            </div>

            <div id="question-list" className="flex flex-col gap-6">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={onDragEnd}
              >
                <SortableContext
                  items={draft.questions.map((q) => q.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {draft.questions.map((question, index) => (
                    <QuestionCard
                      key={question.id}
                      question={question}
                      index={index}
                      focusOnMount={
                        question.id === focusQuestionId && index === draft.questions.length - 1
                      }
                      error={showErrors ? questionErrors.get(question.id) : undefined}
                      onChange={updateQuestion}
                      onEndGroup={endGroup}
                      onDuplicate={() => duplicateQuestion(question)}
                      onDelete={() => deleteQuestion(question)}
                    />
                  ))}
                </SortableContext>
              </DndContext>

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
          {dirty && (
            <Button variant="ghost" className="text-primary" onClick={discardChanges}>
              Discard changes
            </Button>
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
