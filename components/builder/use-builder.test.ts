import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTOSAVE_MS, GROUP_MS, useBuilder } from "./use-builder";
import { emptyContent, getSurveyById, saveSurvey } from "@/lib/survey";
import type { Question, SurveyContent } from "@/types/survey";

const ID = "s1";

function seed(questions: Question[] = []) {
  saveSurvey({
    id: ID,
    createdAt: "2026-07-01T10:00:00.000Z",
    updatedAt: "2026-07-01T10:00:00.000Z",
    status: "draft",
    draft: { ...emptyContent(), title: "Start", questions },
  });
}

function withTitle(draft: SurveyContent, title: string): SurveyContent {
  return { ...draft, title };
}

const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  seed();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("autosave", () => {
  it("does not write on the keystroke itself", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "Typing"), "title"));

    expect(getSurveyById(ID)?.draft.title).toBe("Start");
    expect(result.current.savedLabel).toBe("Saving…");
  });

  it("persists on the heartbeat", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "Typing"), "title"));
    tick(AUTOSAVE_MS);

    expect(getSurveyById(ID)?.draft.title).toBe("Typing");
    expect(result.current.savedLabel).toBe("Saved · just now");
  });

  it("restarts the timer while typing continues, then settles", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "A"), "title"));
    tick(AUTOSAVE_MS - 500);
    act(() => result.current.edit(withTitle(result.current.survey!.draft, "AB"), "title"));
    tick(AUTOSAVE_MS - 500);
    expect(getSurveyById(ID)?.draft.title).toBe("Start");

    tick(500);
    expect(getSurveyById(ID)?.draft.title).toBe("AB");
  });

  it("flushes immediately when asked", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "Flushed"), "title"));
    act(() => result.current.flush());

    expect(getSurveyById(ID)?.draft.title).toBe("Flushed");
  });

  it("flushes what is pending when the builder unmounts", () => {
    const { result, unmount } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "Leaving"), "title"));
    unmount();

    expect(getSurveyById(ID)?.draft.title).toBe("Leaving");
  });

  it("never touches the published snapshot", () => {
    saveSurvey({
      ...getSurveyById(ID)!,
      status: "published",
      published: { ...emptyContent(), title: "Live" },
      publishedAt: "2026-07-01T10:00:00.000Z",
    });
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "Draft only"), "title"));
    tick(AUTOSAVE_MS);

    expect(getSurveyById(ID)?.published?.title).toBe("Live");
    expect(getSurveyById(ID)?.draft.title).toBe("Draft only");
  });
});

describe("undo grouping", () => {
  it("collapses consecutive edits to the same field into one entry", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "A"), "title"));
    act(() => result.current.edit(withTitle(result.current.survey!.draft, "AB"), "title"));
    act(() => result.current.edit(withTitle(result.current.survey!.draft, "ABC"), "title"));
    act(() => result.current.undo());

    expect(result.current.survey?.draft.title).toBe("Start");
    expect(result.current.canUndo).toBe(false);
  });

  it("starts a new entry once the field goes idle", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "A"), "title"));
    tick(GROUP_MS + 1);
    act(() => result.current.edit(withTitle(result.current.survey!.draft, "AB"), "title"));
    act(() => result.current.undo());

    expect(result.current.survey?.draft.title).toBe("A");
  });

  it("starts a new entry after a blur", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "A"), "title"));
    act(() => result.current.endGroup());
    act(() => result.current.edit(withTitle(result.current.survey!.draft, "AB"), "title"));
    act(() => result.current.undo());

    expect(result.current.survey?.draft.title).toBe("A");
  });

  it("keeps edits to different fields apart", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "A"), "title"));
    act(() =>
      result.current.edit({ ...result.current.survey!.draft, description: "D" }, "description"),
    );
    act(() => result.current.undo());

    expect(result.current.survey?.draft.description).toBe("");
    expect(result.current.survey?.draft.title).toBe("A");
  });
});

describe("undo and redo", () => {
  const question: Question = { id: "q1", type: "text", text: "Why?", required: false };

  it("treats a structural change as a single entry", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit({ ...result.current.survey!.draft, questions: [question] }));
    act(() => result.current.undo());

    expect(result.current.survey?.draft.questions).toEqual([]);
  });

  it("replays with redo", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit({ ...result.current.survey!.draft, questions: [question] }));
    act(() => result.current.undo());
    act(() => result.current.redo());

    expect(result.current.survey?.draft.questions).toEqual([question]);
    expect(result.current.canRedo).toBe(false);
  });

  it("clears the redo stack on a fresh edit", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit({ ...result.current.survey!.draft, questions: [question] }));
    act(() => result.current.undo());
    expect(result.current.canRedo).toBe(true);

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "Something else")));

    expect(result.current.canRedo).toBe(false);
  });

  it("persists the restored state on the next heartbeat", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.edit(withTitle(result.current.survey!.draft, "Typed")));
    tick(AUTOSAVE_MS);
    act(() => result.current.undo());
    tick(AUTOSAVE_MS);

    expect(getSurveyById(ID)?.draft.title).toBe("Start");
  });

  it("does nothing at the ends of the stack", () => {
    const { result } = renderHook(() => useBuilder(ID));

    act(() => result.current.undo());
    act(() => result.current.redo());

    expect(result.current.survey?.draft.title).toBe("Start");
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
  });
});

describe("publish", () => {
  it("flushes the pending draft before snapshotting, then syncs state", () => {
    const { result } = renderHook(() => useBuilder(ID));
    // Edit without ticking the heartbeat: the draft is still only pending.
    act(() => result.current.edit(withTitle(result.current.survey!.draft, "Ready"), "title"));
    expect(getSurveyById(ID)?.draft.title).toBe("Start");

    let returned: ReturnType<typeof result.current.publish>;
    act(() => {
      returned = result.current.publish();
    });

    // The snapshot reflects the flushed draft, not the stale stored one.
    expect(returned?.status).toBe("published");
    expect(returned?.published?.title).toBe("Ready");
    expect(result.current.survey?.status).toBe("published");
    expect(result.current.survey?.published?.title).toBe("Ready");
    expect(getSurveyById(ID)?.published?.title).toBe("Ready");
  });

  it("is not undoable — undo still reverts the last content edit", () => {
    const question: Question = { id: "q1", type: "text", text: "Why?", required: false };
    const { result } = renderHook(() => useBuilder(ID));
    act(() => result.current.edit({ ...result.current.survey!.draft, questions: [question] }));

    act(() => {
      result.current.publish();
    });
    act(() => result.current.undo());

    expect(result.current.survey?.draft.questions).toEqual([]);
    expect(result.current.survey?.published?.questions).toHaveLength(1);
  });
});
