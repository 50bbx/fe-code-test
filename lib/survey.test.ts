import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Survey, SurveyResponse } from "@/types/survey";
import {
  createDraftSurvey,
  deleteSurvey,
  discardDraftChanges,
  emptyContent,
  generateShareableLink,
  getAllResponses,
  getSurveyById,
  getSurveyResponses,
  getSurveys,
  publishSurvey,
  RESPONSES_STORAGE_KEY,
  saveDraft,
  saveSurvey,
  saveSurveyResponse,
  STORAGE_KEY,
} from "./survey";

function storedSurveys(): unknown[] {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown[];
}

function seed(records: unknown[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

const LEGACY = {
  id: "legacy-1",
  title: "Old survey",
  description: "Made before the draft/published split",
  createdAt: "2024-01-01T00:00:00.000Z",
  questions: [
    { id: "q1", type: "radio", text: "Pick one", options: [{ id: "o1", text: "A" }] },
    { id: "q2", type: "text", text: "Say more", required: true },
  ],
};

function draftWith(questions: Survey["draft"]["questions"], title = "Titled"): Survey {
  const now = "2025-01-01T00:00:00.000Z";
  return {
    id: "s1",
    createdAt: now,
    updatedAt: now,
    status: "draft",
    draft: { ...emptyContent(), title, questions },
  };
}

function response(id: string, surveyId: string): SurveyResponse {
  return { id, surveyId, answers: [], submittedAt: "2025-01-01T00:00:00.000Z" };
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("legacy migration", () => {
  it("loads a legacy record as a published survey", () => {
    seed([LEGACY]);

    const [survey] = getSurveys();

    expect(survey).toBeDefined();
    expect(survey?.status).toBe("published");
    expect(survey?.draft.title).toBe("Old survey");
    expect(survey?.published?.title).toBe("Old survey");
    expect(survey?.publishedAt).toBe(LEGACY.createdAt);
    expect(survey?.draft.displayMode).toBe("single-page");
  });

  it("fills the required flag that legacy questions could omit", () => {
    seed([LEGACY]);

    const questions = getSurveys()[0]?.draft.questions ?? [];

    expect(questions.map((q) => q.required)).toEqual([false, true]);
  });

  it("gives draft and published independent copies", () => {
    seed([LEGACY]);
    const survey = getSurveys()[0];
    if (!survey) throw new Error("expected the migrated survey");

    survey.draft.title = "Edited draft";

    expect(survey.published?.title).toBe("Old survey");
  });

  it("persists the migration in place", () => {
    seed([LEGACY]);

    getSurveys();

    expect(storedSurveys()[0]).toMatchObject({
      status: "published",
      draft: { title: "Old survey" },
    });
  });

  it("does not rewrite storage once records are already migrated", () => {
    seed([LEGACY]);
    getSurveys();
    const afterMigration = localStorage.getItem(STORAGE_KEY);
    const setItem = vi.spyOn(Storage.prototype, "setItem");

    getSurveys();

    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(afterMigration);
  });
});

describe("corrupt records", () => {
  it("skips an unreadable record and still lists the others", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    seed([LEGACY, { id: "broken" }, "not-an-object"]);

    const surveys = getSurveys();

    expect(surveys.map((s) => s.id)).toEqual(["legacy-1"]);
    expect(warn).toHaveBeenCalled();
  });

  it("does not delete the records it could not read", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    seed([LEGACY, { id: "broken" }]);

    getSurveys();

    expect(storedSurveys()).toHaveLength(2);
  });

  it("survives a completely unparseable blob", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.setItem(STORAGE_KEY, "{not json");

    expect(getSurveys()).toEqual([]);
  });
});

describe("createDraftSurvey", () => {
  it("persists an empty draft with no published snapshot", () => {
    const survey = createDraftSurvey();

    expect(survey.status).toBe("draft");
    expect(survey.published).toBeUndefined();
    expect(survey.draft).toEqual(emptyContent());
    expect(getSurveyById(survey.id)).toMatchObject({ id: survey.id });
  });
});

describe("saveDraft", () => {
  it("writes the draft and touches updatedAt without touching the snapshot", () => {
    const survey = draftWith([], "Live title");
    saveSurvey(survey);
    const published = publishSurvey(survey.id)?.published;

    const updated = saveDraft(survey.id, { ...emptyContent(), title: "New title" });

    expect(updated?.draft.title).toBe("New title");
    expect(updated?.published).toEqual(published);
    expect(updated?.updatedAt).not.toBe(survey.updatedAt);
  });

  it("returns undefined for an unknown id", () => {
    expect(saveDraft("nope", emptyContent())).toBeUndefined();
  });
});

describe("publishSurvey", () => {
  it("strips blank option rows from the snapshot but keeps them in the draft", () => {
    saveSurvey(
      draftWith([
        {
          id: "q1",
          type: "radio",
          text: "Pick one",
          required: false,
          options: [
            { id: "o1", text: "Yes" },
            { id: "o2", text: "No" },
            { id: "o3", text: "   " },
            { id: "o4", text: "" },
          ],
        },
      ]),
    );

    const survey = publishSurvey("s1");

    expect(survey?.published?.questions[0]?.options?.map((o) => o.text)).toEqual(["Yes", "No"]);
    expect(survey?.draft.questions[0]?.options).toHaveLength(4);
  });

  it("marks the survey published and stamps publishedAt", () => {
    saveSurvey(draftWith([]));

    const survey = publishSurvey("s1");

    expect(survey?.status).toBe("published");
    expect(survey?.publishedAt).toEqual(expect.any(String));
  });

  it("leaves the snapshot untouched when the draft changes afterwards", () => {
    saveSurvey(draftWith([], "Published title"));
    publishSurvey("s1");

    saveDraft("s1", { ...emptyContent(), title: "Draft title" });

    expect(getSurveyById("s1")?.published?.title).toBe("Published title");
  });
});

describe("discardDraftChanges", () => {
  it("restores the draft from the published snapshot", () => {
    saveSurvey(draftWith([], "Live title"));
    publishSurvey("s1");
    saveDraft("s1", { ...emptyContent(), title: "Scribbles" });

    const survey = discardDraftChanges("s1");

    expect(survey?.draft.title).toBe("Live title");
  });

  it("is a no-op on a survey that was never published", () => {
    saveSurvey(draftWith([], "Only a draft"));

    expect(discardDraftChanges("s1")?.draft.title).toBe("Only a draft");
  });
});

describe("deleteSurvey", () => {
  it("removes the survey and cascades to its responses", () => {
    saveSurvey(draftWith([]));
    saveSurveyResponse(response("r1", "s1"));
    saveSurveyResponse(response("r2", "s1"));
    saveSurveyResponse(response("r3", "other"));

    deleteSurvey("s1");

    expect(getSurveys()).toEqual([]);
    expect(getSurveyResponses("s1")).toEqual([]);
    expect(getAllResponses().map((r) => r.id)).toEqual(["r3"]);
  });
});

describe("responses", () => {
  it("reads back only the responses for the requested survey", () => {
    localStorage.setItem(
      RESPONSES_STORAGE_KEY,
      JSON.stringify([
        { id: "r1", surveyId: "a", answers: [{ questionId: "q1", value: 4 }], submittedAt: "x" },
        { id: "r2", surveyId: "b", answers: [], submittedAt: "x" },
        { id: "r3" },
      ]),
    );

    expect(getSurveyResponses("a").map((r) => r.id)).toEqual(["r1"]);
    expect(getSurveyResponses("a")[0]?.answers[0]?.value).toBe(4);
  });
});

describe("generateShareableLink", () => {
  it("builds an origin-based link to the respond page", () => {
    expect(generateShareableLink("abc")).toBe(`${window.location.origin}/survey/abc`);
  });
});
