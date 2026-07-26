import { describe, expect, it } from "vitest";
import { changeList, isDirty } from "./diff";
import { emptyContent } from "./survey";
import type { Option, Question, Survey, SurveyContent } from "@/types/survey";

const NOW = "2026-07-01T10:00:00.000Z";

function question(id: string, text: string, extra: Partial<Question> = {}): Question {
  return { id, type: "text", text, required: false, ...extra };
}

function content(questions: Question[], extra: Partial<SurveyContent> = {}): SurveyContent {
  return { ...emptyContent(), title: "Live title", questions, ...extra };
}

/**
 * A published survey whose draft starts identical to the snapshot.
 */
function published(questions: Question[], extra: Partial<SurveyContent> = {}): Survey {
  const snapshot = content(questions, extra);
  return {
    id: "s1",
    createdAt: NOW,
    updatedAt: NOW,
    status: "published",
    draft: structuredClone(snapshot),
    published: structuredClone(snapshot),
    publishedAt: NOW,
  };
}

function withDraft(survey: Survey, change: (draft: SurveyContent) => SurveyContent): Survey {
  return { ...survey, draft: change(structuredClone(survey.draft)) };
}

const options = (...texts: string[]): Option[] =>
  texts.map((text, i) => ({ id: `o${i + 1}`, text }));

describe("a clean survey", () => {
  it("reports nothing", () => {
    const survey = published([question("a", "First")]);

    expect(changeList(survey)).toEqual([]);
    expect(isDirty(survey)).toBe(false);
  });

  it("is never dirty when it has never been published", () => {
    const survey: Survey = {
      id: "s1",
      createdAt: NOW,
      updatedAt: NOW,
      status: "draft",
      draft: content([question("a", "First")]),
    };

    expect(changeList(survey)).toEqual([]);
    expect(isDirty(survey)).toBe(false);
  });
});

describe("content changes", () => {
  it("names a title change", () => {
    const survey = withDraft(published([]), (d) => ({ ...d, title: "New title" }));

    expect(changeList(survey)).toEqual(["Title changed"]);
  });

  it("names a description change", () => {
    const survey = withDraft(published([]), (d) => ({ ...d, description: "Now described" }));

    expect(changeList(survey)).toEqual(["Description changed"]);
  });

  it("names a pacing change", () => {
    const survey = withDraft(published([]), (d) => ({ ...d, displayMode: "one-per-page" }));

    expect(changeList(survey)).toEqual(["Respondent flow changed"]);
  });
});

describe("question changes", () => {
  it("names an added question", () => {
    const survey = withDraft(published([question("a", "First")]), (d) => ({
      ...d,
      questions: [...d.questions, question("b", "Second")],
    }));

    expect(changeList(survey)).toEqual(["Added question “Second”"]);
  });

  it("names an edited question", () => {
    const survey = withDraft(published([question("a", "First")]), (d) => ({
      ...d,
      questions: [question("a", "First, reworded")],
    }));

    expect(changeList(survey)).toEqual(["Edited question “First, reworded”"]);
  });

  it("names a removed question", () => {
    const survey = withDraft(published([question("a", "First"), question("b", "Second")]), (d) => ({
      ...d,
      questions: [d.questions[0]!],
    }));

    expect(changeList(survey)).toEqual(["Removed question “Second”"]);
  });

  it("falls back to a placeholder for an unlabelled question", () => {
    const survey = withDraft(published([]), (d) => ({
      ...d,
      questions: [question("a", "   ")],
    }));

    expect(changeList(survey)).toEqual(["Added question “Untitled question”"]);
  });

  it("reports a reorder", () => {
    const survey = withDraft(published([question("a", "First"), question("b", "Second")]), (d) => ({
      ...d,
      questions: [d.questions[1]!, d.questions[0]!],
    }));

    expect(changeList(survey)).toEqual(["Questions reordered"]);
  });

  it("does not call an append a reorder", () => {
    const survey = withDraft(published([question("a", "First")]), (d) => ({
      ...d,
      questions: [...d.questions, question("b", "Second")],
    }));

    expect(changeList(survey)).not.toContain("Questions reordered");
  });

  it("does not call a removal a reorder", () => {
    const survey = withDraft(
      published([question("a", "First"), question("b", "Second"), question("c", "Third")]),
      (d) => ({ ...d, questions: [d.questions[0]!, d.questions[2]!] }),
    );

    expect(changeList(survey)).not.toContain("Questions reordered");
  });

  it("lists several changes together", () => {
    const survey = withDraft(published([question("a", "First"), question("b", "Second")]), (d) => ({
      ...d,
      title: "Renamed",
      questions: [question("b", "Second"), question("c", "Third")],
    }));

    expect(changeList(survey)).toEqual([
      "Title changed",
      "Added question “Third”",
      "Removed question “First”",
    ]);
  });
});

describe("blank option rows", () => {
  const choice = (opts: Option[]) => question("a", "Pick one", { type: "radio", options: opts });

  it("does not count a draft's blank row as an unpublished edit", () => {
    // publishSurvey strips blank rows, so the snapshot legitimately has fewer.
    const survey = published([choice(options("Yes", "No"))]);
    const dirtyLooking = withDraft(survey, (d) => ({
      ...d,
      questions: [choice(options("Yes", "No", ""))],
    }));

    expect(changeList(dirtyLooking)).toEqual([]);
    expect(isDirty(dirtyLooking)).toBe(false);
  });

  it("still notices a real option change", () => {
    const survey = published([choice(options("Yes", "No"))]);
    const edited = withDraft(survey, (d) => ({
      ...d,
      questions: [choice(options("Yes", "Maybe", ""))],
    }));

    expect(changeList(edited)).toEqual(["Edited question “Pick one”"]);
  });
});

describe("reverting", () => {
  it("goes clean again when the edit is undone by hand", () => {
    const survey = published([question("a", "First")]);
    const edited = withDraft(survey, (d) => ({ ...d, title: "Changed" }));
    expect(isDirty(edited)).toBe(true);

    const reverted = withDraft(edited, (d) => ({ ...d, title: "Live title" }));

    expect(isDirty(reverted)).toBe(false);
  });
});
