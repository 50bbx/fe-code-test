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
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { QuestionCard, seedOptions, TYPE_OPTIONS } from "@/components/builder/question-card";
import { DiscardDialog, UpdateDialog } from "@/components/builder/publish-dialogs";
import { useBuilder } from "@/components/builder/use-builder";
import { Segmented } from "@/components/segmented";
import { Shortcut, ShortcutTooltip } from "@/components/shortcut";
import { ShareDialog } from "@/components/share-dialog";
import { SiteHeader } from "@/components/site-header";
import { BuilderSkeleton } from "@/components/skeletons";
import { NotFoundScreen } from "@/components/not-found-screen";
import { SurveyForm } from "@/components/survey/survey-form";
import { Button } from "@/components/ui/button";
import { setBuilderActions } from "@/lib/builder-actions";
import { changeList, unpublishedEditsLabel } from "@/lib/diff";
import { pluralize, relativeTime } from "@/lib/format";
import { ariaKeyShortcuts, SHORTCUTS } from "@/lib/shortcuts";
import { getErrorsByQuestionId, validateSurvey, TITLE_ANCHOR } from "@/lib/validation";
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
  const searchParams = useSearchParams();
  const id = typeof params.id === "string" ? params.id : "";

  const { survey, edit, endGroup, undo, redo, canUndo, canRedo, publish, savedLabel } =
    useBuilder(id);

  // The URL owns the mode, so a preview is reloadable and linkable. It stays a
  // query param on this route rather than a nested one: a route change would
  // remount the builder and throw away the in-memory undo history.
  const mode: Mode = searchParams.get("mode") === "preview" ? "preview" : "edit";
  const isEditing = mode === "edit";

  const [showErrors, setShowErrors] = useState(false);
  /**
   * Fields invalid at the last publish attempt, plus any blurred since.
   */
  const [flagged, setFlagged] = useState<ReadonlySet<string>>(new Set());
  const [focusQuestionId, setFocusQuestionId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"share" | "update" | "discard" | null>(null);

  const returnFocus = useRef<HTMLElement | null>(null);
  const addRow = useRef<HTMLDivElement>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const draft = survey?.draft;
  const issues = draft ? validateSurvey(draft) : [];
  const questionErrors = getErrorsByQuestionId(issues);
  const changes = survey ? changeList(survey) : [];
  const dirty = changes.length > 0;
  const publishedAgo = survey?.publishedAt ? relativeTime(survey.publishedAt) : "";
  const primaryLabel = survey?.status === "draft" ? "Publish" : dirty ? "Update" : "Share link";

  const errorFor = (anchorId: string, message: string | undefined) =>
    showErrors && message && flagged.has(anchorId) ? message : undefined;

  const markFlagged = (anchorId: string) =>
    setFlagged((current) => (current.has(anchorId) ? current : new Set(current).add(anchorId)));

  // A field only starts showing its error once it has been blurred, so nobody
  // gets shouted at mid-keystroke.
  const onFieldBlur = (anchorId: string) => {
    endGroup();
    if (showErrors) {
      markFlagged(anchorId);
    }
  };

  const addQuestion = (type: QuestionType) => {
    if (!draft) {
      return;
    }
    const question: Question = { id: crypto.randomUUID(), type, text: "", required: false };
    const options = seedOptions(type);
    if (options) {
      question.options = options;
    }
    setFocusQuestionId(question.id);
    edit({ ...draft, questions: [...draft.questions, question] });
  };

  const updateQuestion = (updated: Question, group?: string) => {
    if (!draft) {
      return;
    }
    edit(
      { ...draft, questions: draft.questions.map((q) => (q.id === updated.id ? updated : q)) },
      group,
    );
  };

  const duplicateQuestion = (question: Question) => {
    if (!draft) {
      return;
    }
    const copy: Question = {
      ...structuredClone(question),
      id: crypto.randomUUID(),
      text: `${question.text} (copy)`,
    };
    if (copy.options) {
      copy.options = copy.options.map((o) => ({ ...o, id: crypto.randomUUID() }));
    }
    const questions = [...draft.questions];
    questions.splice(draft.questions.indexOf(question) + 1, 0, copy);
    edit({ ...draft, questions });
  };

  // No confirm dialog: autosave plus one undo beats a modal for a small change.
  const deleteQuestion = (question: Question) => {
    if (!draft) {
      return;
    }
    edit({ ...draft, questions: draft.questions.filter((q) => q.id !== question.id) });
    toast("Question removed", { action: { label: "Undo", onClick: undo }, duration: 5000 });
  };

  const onDragEnd = (event: DragEndEvent) => {
    if (!draft) {
      return;
    }
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    const from = draft.questions.findIndex((q) => q.id === active.id);
    const to = draft.questions.findIndex((q) => q.id === over.id);
    if (from < 0 || to < 0) {
      return;
    }
    edit({ ...draft, questions: arrayMove(draft.questions, from, to) });
  };

  /**
   * Sets whethter respondents see one question at a time or all at once.
   */
  const setDisplayMode = (displayMode: DisplayMode) => {
    if (draft) {
      edit({ ...draft, displayMode });
    }
  };

  const confirmDiscard = () => {
    if (!survey?.published) {
      return;
    }
    // Routed through edit() rather than the storage helper so ⌘Z can undo it.
    edit(structuredClone(survey.published));
    setDialog(null);
    toast.success("Draft reverted to the live version");
  };

  // Used twice, once for first publish and once for "Update".
  const publishDraft = (message: string) => {
    if (!publish()) {
      return;
    }
    setShowErrors(false);
    setFlagged(new Set());
    toast.success(message);
  };

  const switchMode = (next: Mode) => {
    if (next === mode) {
      return;
    }
    if (next === "preview") {
      returnFocus.current = document.activeElement as HTMLElement | null;
    }
    const query = new URLSearchParams(searchParams);
    if (next === "preview") {
      query.set("mode", "preview");
    } else {
      query.delete("mode");
    }
    // replace, not push: a view toggle is addressable state, not navigation —
    // Back should leave the builder, not walk back through every toggle.
    router.replace(`/edit/${id}${query.size > 0 ? `?${query}` : ""}`, { scroll: false });
  };

  const handlePublish = () => {
    if (!survey) {
      return;
    }

    if (survey.status === "published" && !dirty) {
      setDialog("share");
      return;
    }

    if (issues.length > 0) {
      setShowErrors(true);
      setFlagged(new Set(issues.map((issue) => issue.anchorId)));
      switchMode("edit");
      toast.error(issueLabel(issues.length));
      requestAnimationFrame(() => focusAnchor(issues[0]?.anchorId));
      return;
    }

    if (survey.status === "published") {
      setDialog("update");
      return;
    }

    publishDraft("Published — respondents see this version");
    setDialog("share");
  };

  const handleConfirmUpdate = () => {
    setDialog(null);
    publishDraft("Live version updated");
  };

  // The URL round-trip is async, so the focus handoff waits for the render.
  const renderedMode = useRef(mode);
  useEffect(() => {
    if (renderedMode.current === mode) {
      return;
    }
    renderedMode.current = mode;
    if (mode === "preview") {
      document.getElementById("preview-heading")?.focus();
    } else {
      returnFocus.current?.focus();
    }
  }, [mode]);

  // Keep the palette pointed at the live handlers without re-registering.
  const latest = useRef({
    handlePublish,
    switchMode,
    mode,
    isEditing,
    addQuestion,
    setDialog,
    survey,
    dirty,
    primaryLabel,
  });
  latest.current = {
    handlePublish,
    switchMode,
    mode,
    isEditing,
    addQuestion,
    setDialog,
    survey,
    dirty,
    primaryLabel,
  };

  useEffect(() => {
    setBuilderActions({
      publish: () => latest.current.handlePublish(),
      togglePreview: () =>
        latest.current.switchMode(latest.current.mode === "edit" ? "preview" : "edit"),
      addQuestion: (type) => {
        latest.current.switchMode("edit");
        latest.current.addQuestion(type);
      },
      discard: () => latest.current.setDialog("discard"),
      copyShareLink: () => latest.current.setDialog("share"),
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) {
        return;
      }
      // Shortcuts stay out of the way while a dialog owns the screen. Match on
      // the open state: Radix keeps a closing dialog mounted through its exit
      // animation, and that must not swallow the next keystroke.
      if (document.querySelector("[role='dialog'][data-state='open']")) {
        return;
      }
      const key = event.key.toLowerCase();

      if (key === "z") {
        event.preventDefault();
        // Undoing behind the preview would silently rewrite a draft you
        // cannot see. History belongs to the editor.
        if (!latest.current.isEditing) {
          return;
        }
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if (key === "enter") {
        event.preventDefault();
        latest.current.handlePublish();
      } else if (key === "p") {
        event.preventDefault();
        latest.current.switchMode(latest.current.mode === "edit" ? "preview" : "edit");
      } else if (key === "a" && event.shiftKey) {
        event.preventDefault();
        latest.current.switchMode("edit");
        requestAnimationFrame(() => addRow.current?.querySelector("button")?.focus());
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  if (survey === undefined) {
    return <BuilderSkeleton />;
  }

  if (survey === null || !draft) {
    return <NotFoundScreen variant="missing" />;
  }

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
        <span className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
          {savedLabel}
        </span>
        <div className="flex items-center gap-1">
          <ShortcutTooltip label="Undo" keys={SHORTCUTS.undo}>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9"
              aria-label="Undo"
              aria-keyshortcuts={ariaKeyShortcuts(SHORTCUTS.undo)}
              disabled={!isEditing || !canUndo}
              onClick={undo}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </Button>
          </ShortcutTooltip>
          <ShortcutTooltip label="Redo" keys={SHORTCUTS.redo}>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9"
              aria-label="Redo"
              aria-keyshortcuts={ariaKeyShortcuts(SHORTCUTS.redo)}
              disabled={!isEditing || !canRedo}
              onClick={redo}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </Button>
          </ShortcutTooltip>
        </div>
        {/* ponytail: hidden on phones — the sticky bottom bar already carries the
            mode toggle and the primary action, so up here they only add rows. */}
        <div className="hidden sm:block">
          <Segmented
            label="Builder mode"
            value={mode}
            onChange={switchMode}
            options={[
              { value: "edit", label: "Edit" },
              { value: "preview", label: "Preview" },
            ]}
          />
        </div>
        <Button
          className="hidden sm:inline-flex"
          aria-keyshortcuts={ariaKeyShortcuts(SHORTCUTS.publish)}
          onClick={handlePublish}
        >
          {primaryLabel}
          <Shortcut keys={SHORTCUTS.publish} className="ml-2 opacity-80" />
        </Button>
      </SiteHeader>

      <main className="mx-auto max-w-[820px] px-6 pt-10 pb-32 md:px-8">
        <div className="mb-3 flex">
          <StatusChip status={survey.status} changeCount={changes.length} />
        </div>
        {isEditing ? (
          <>
            <div className="mb-10">
              <input
                id={TITLE_ANCHOR}
                value={draft.title}
                onChange={(event) => edit({ ...draft, title: event.target.value }, "title")}
                onBlur={() => onFieldBlur(TITLE_ANCHOR)}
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
              {errorFor(TITLE_ANCHOR, draft.title.trim() ? undefined : "missing") && (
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
                      error={errorFor(`question-${question.id}`, questionErrors.get(question.id))}
                      onChange={updateQuestion}
                      onEndGroup={() => onFieldBlur(`question-${question.id}`)}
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
              <div className="mb-3 flex items-center gap-3 text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                Add a question
                {/* No single button owns this one — it focuses the row. */}
                <Shortcut keys={SHORTCUTS.addQuestion} className="normal-case" />
              </div>
              <div ref={addRow} className="flex flex-wrap gap-2">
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
                onClick={() => switchMode("edit")}
              >
                Back to editing
              </Button>
            </div>
            <SurveyForm
              content={draft}
              preview
              headingId="preview-heading"
              submitHint={
                dirty
                  ? `This is your draft. Respondents still see the version published ${publishedAgo}.`
                  : "Publish, then share the link to collect real answers."
              }
            />
          </>
        )}

        {/* A standing note about where this draft stands — page content, not
            a control, so it reads at the end of the canvas rather than
            crowding the toolbar. */}
        <p className="mt-10 border-t pt-6 text-xs text-muted-foreground">{meta}</p>
      </main>

      {/* ponytail: no flex-wrap on the row of controls — on a phone it spread
          them over three rows, which hid page content behind the taller bar and
          left the primary action under the toast. The message stacks above the
          buttons instead, and the buttons share the width. Key caps and the long
          labels are desktop-only: a phone has no ⌘ and no room. */}
      <div className="fixed inset-x-0 bottom-0 z-15 border-t border-border/70 bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="mx-auto flex max-w-[820px] flex-col gap-2 px-6 py-3 sm:flex-row sm:items-center sm:gap-6 sm:py-4 md:px-8">
          <div className="hidden flex-1 sm:block" />
          {showErrors && issues.length > 0 && (
            <span className="flex items-center gap-2 text-xs text-primary">
              <CircleAlert className="h-3.5 w-3.5 shrink-0" />
              {issueLabel(issues.length)}
            </span>
          )}
          <div className="flex items-center gap-2 sm:gap-6">
            {dirty && (
              <Button
                variant="ghost"
                className="flex-1 px-3 text-primary sm:flex-none sm:px-4"
                aria-label="Discard changes"
                onClick={() => setDialog("discard")}
              >
                {/* One span, so the words stay a single flex item and keep the
                    space between them. aria-label carries the full name, which
                    the shortened phone label alone would not. */}
                <span>
                  Discard<span className="hidden sm:inline"> changes</span>
                </span>
              </Button>
            )}
            <Button
              variant="outline"
              className="flex-1 px-3 sm:flex-none sm:px-4"
              aria-label={isEditing ? "Preview" : "Back to editing"}
              aria-keyshortcuts={ariaKeyShortcuts(SHORTCUTS.togglePreview)}
              onClick={() => switchMode(isEditing ? "preview" : "edit")}
            >
              <span>
                {isEditing ? (
                  "Preview"
                ) : (
                  <>
                    Back<span className="hidden sm:inline"> to editing</span>
                  </>
                )}
              </span>
              <Shortcut
                keys={SHORTCUTS.togglePreview}
                className="ml-2 hidden opacity-70 sm:inline-flex"
              />
            </Button>
            <Button
              className="flex-1 px-3 sm:flex-none sm:px-4"
              aria-keyshortcuts={ariaKeyShortcuts(SHORTCUTS.publish)}
              onClick={handlePublish}
            >
              {primaryLabel}
              <Shortcut
                keys={SHORTCUTS.publish}
                className="ml-2 hidden opacity-80 sm:inline-flex"
              />
            </Button>
          </div>
        </div>
      </div>

      <ShareDialog
        surveyId={survey.id}
        open={dialog === "share"}
        onOpenChange={(open) => setDialog(open ? "share" : null)}
      />
      <UpdateDialog
        open={dialog === "update"}
        onOpenChange={(open) => setDialog(open ? "update" : null)}
        changes={changes}
        onConfirm={handleConfirmUpdate}
      />
      <DiscardDialog
        open={dialog === "discard"}
        onOpenChange={(open) => setDialog(open ? "discard" : null)}
        publishedAgo={publishedAgo}
        changeCount={changes.length}
        onConfirm={confirmDiscard}
      />
    </>
  );
}

function StatusChip({ status, changeCount }: { status: string; changeCount: number }) {
  if (status !== "published") {
    return (
      <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">Draft</span>
    );
  }
  if (changeCount === 0) {
    return <span className="rounded-full bg-primary/20 px-3 py-1 text-xs text-primary">Live</span>;
  }
  return (
    <span className="flex items-center gap-1.5 rounded-full bg-primary/14 px-3 py-1 text-xs text-primary">
      <span className="h-1.5 w-1.5 rounded-full bg-primary" />
      Live · {unpublishedEditsLabel(changeCount)}
    </span>
  );
}

function issueLabel(count: number): string {
  return `${pluralize(count, "thing")} to fix before publishing`;
}

function focusAnchor(anchorId: string | undefined) {
  if (!anchorId) {
    return;
  }
  const element = document.getElementById(anchorId);
  element?.scrollIntoView({ behavior: "smooth", block: "center" });
  if (element instanceof HTMLInputElement) {
    element.focus();
  } else {
    element?.querySelector<HTMLElement>("input, textarea, button")?.focus();
  }
}
