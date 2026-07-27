import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BuilderPage from "./page";
import { getSurveyById, saveSurvey } from "@/lib/survey";
import type { Survey } from "@/types/survey";

// The builder reads its Edit/Preview mode from the URL, so the mocked router
// has to actually round-trip and notify — a static stub would freeze the mode.
const routerMock = vi.hoisted(() => {
  let search = "";
  const listeners = new Set<() => void>();
  return {
    replace(url: string) {
      search = url.includes("?") ? url.slice(url.indexOf("?") + 1) : "";
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read: () => search,
    reset() {
      search = "";
    },
  };
});

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    useParams: () => ({ id: "s1" }),
    useRouter: () => ({ push: vi.fn(), replace: routerMock.replace }),
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(routerMock.subscribe, routerMock.read, routerMock.read),
      ),
  };
});

function seedSurvey(overrides: Partial<Survey["draft"]> = {}) {
  const now = "2026-07-01T10:00:00.000Z";
  saveSurvey({
    id: "s1",
    createdAt: now,
    updatedAt: now,
    status: "draft",
    draft: {
      title: "Team pulse",
      description: "",
      displayMode: "single-page",
      questions: [],
      ...overrides,
    },
  });
}

const addQuestion = (label: string) => screen.getByRole("button", { name: `+ ${label}` });

// Autosave is a trailing heartbeat; the tab going away flushes it immediately.
// Driving that real path beats faking timers around user-event.
const saved = () => act(() => document.dispatchEvent(new Event("visibilitychange")));

const setup = () => userEvent.setup();

// The design puts the primary action in both the header and the sticky footer.
const publishButton = () => screen.getAllByRole("button", { name: "Publish" })[0]!;

// A successful first publish opens the share dialog on top of everything.
async function publishAndDismissShare(user: ReturnType<typeof setup>) {
  await user.click(publishButton());
  await user.click(await screen.findByRole("button", { name: "Done" }));
}

beforeEach(() => {
  localStorage.clear();
  routerMock.reset();
});

describe("adding questions", () => {
  it("creates the question as the type that was clicked", async () => {
    const user = setup();
    seedSurvey();
    render(<BuilderPage />);

    await user.click(addQuestion("Text"));
    saved();

    expect(getSurveyById("s1")?.draft.questions[0]?.type).toBe("text");
  });

  it("seeds two blank option rows for a choice type", async () => {
    const user = setup();
    seedSurvey();
    render(<BuilderPage />);

    await user.click(addQuestion("Single choice"));
    saved();

    expect(screen.getByRole("textbox", { name: "Option 1" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Option 2" })).toBeInTheDocument();
    expect(getSurveyById("s1")?.draft.questions[0]?.options).toHaveLength(2);
  });

  it("replaces the empty-state placeholder once a question exists", async () => {
    const user = setup();
    seedSurvey();
    render(<BuilderPage />);
    expect(screen.getByText("No questions yet")).toBeInTheDocument();

    await user.click(addQuestion("Rating"));

    expect(screen.queryByText("No questions yet")).not.toBeInTheDocument();
  });
});

describe("question card actions", () => {
  it("duplicates a question into an independent copy", async () => {
    const user = setup();
    seedSurvey({
      questions: [
        {
          id: "q1",
          type: "checkbox",
          text: "Pick some",
          required: false,
          options: [
            { id: "o1", text: "A" },
            { id: "o2", text: "B" },
          ],
        },
      ],
    });
    render(<BuilderPage />);

    await user.click(screen.getByRole("button", { name: "Duplicate question" }));
    saved();

    const questions = getSurveyById("s1")?.draft.questions ?? [];
    expect(questions.map((q) => q.text)).toEqual(["Pick some", "Pick some (copy)"]);
    expect(questions[1]?.id).not.toBe(questions[0]?.id);
    expect(questions[1]?.options?.[0]?.id).not.toBe(questions[0]?.options?.[0]?.id);
  });

  it("toggles a question between required and optional", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Why?", required: false }] });
    render(<BuilderPage />);

    await user.click(screen.getByRole("button", { name: "Optional" }));
    saved();

    expect(getSurveyById("s1")?.draft.questions[0]?.required).toBe(true);
    expect(screen.getByRole("button", { name: "Required" })).toBeInTheDocument();
  });

  it("deletes a question", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Why?", required: false }] });
    render(<BuilderPage />);

    await user.click(screen.getByRole("button", { name: "Delete question" }));
    saved();

    expect(getSurveyById("s1")?.draft.questions).toEqual([]);
  });
});

describe("autosave", () => {
  it("persists title edits without any explicit save", async () => {
    const user = setup();
    seedSurvey({ title: "" });
    render(<BuilderPage />);

    await user.type(screen.getByLabelText("Survey title"), "Quarterly check-in");
    saved();

    expect(getSurveyById("s1")?.draft.title).toBe("Quarterly check-in");
  });

  it("never touches the published snapshot", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Why?", required: false }] });
    render(<BuilderPage />);
    await publishAndDismissShare(user);

    await user.type(screen.getByLabelText("Survey title"), " v2");
    saved();

    expect(getSurveyById("s1")?.published?.title).toBe("Team pulse");
    expect(getSurveyById("s1")?.draft.title).toBe("Team pulse v2");
  });
});

describe("publish validation", () => {
  it("shows no validation styling before Publish is clicked", () => {
    seedSurvey({ title: "" });
    render(<BuilderPage />);

    expect(
      screen.queryByText("Give the survey a title before publishing."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/to fix before publishing/)).not.toBeInTheDocument();
  });

  it("reports a missing title and a missing question, and does not publish", async () => {
    const user = setup();
    seedSurvey({ title: "" });
    render(<BuilderPage />);

    await user.click(publishButton());

    expect(screen.getByText("Give the survey a title before publishing.")).toBeInTheDocument();
    expect(screen.getByText("2 things to fix before publishing")).toBeInTheDocument();
    expect(getSurveyById("s1")?.status).toBe("draft");
  });

  it("marks the offending question card with the options rule", async () => {
    const user = setup();
    seedSurvey({
      questions: [
        {
          id: "q1",
          type: "radio",
          text: "Pick",
          required: false,
          options: [{ id: "o1", text: "" }],
        },
      ],
    });
    render(<BuilderPage />);

    await user.click(publishButton());

    const card = document.getElementById("question-q1");
    expect(
      within(card as HTMLElement).getByText("Give respondents at least two options."),
    ).toBeInTheDocument();
  });

  it("publishes a valid draft and clears the blank option row from both copies", async () => {
    const user = setup();
    seedSurvey({
      questions: [
        {
          id: "q1",
          type: "radio",
          text: "Pick",
          required: false,
          options: [
            { id: "o1", text: "Yes" },
            { id: "o2", text: "No" },
            { id: "o3", text: "" },
          ],
        },
      ],
    });
    render(<BuilderPage />);

    await user.click(publishButton());

    const survey = getSurveyById("s1");
    expect(survey?.status).toBe("published");
    expect(survey?.published?.questions[0]?.options).toHaveLength(2);
    // Publishing tidies the draft too, so no empty row is left behind.
    expect(survey?.draft.questions[0]?.options).toHaveLength(2);
  });
});

describe("preview", () => {
  it("renders unsaved keystrokes and records nothing", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "", required: false }] });
    render(<BuilderPage />);

    await user.type(screen.getByLabelText("Question 1"), "Brand new label");
    await user.click(screen.getByRole("tab", { name: "Preview" }));

    expect(screen.getByText("Brand new label")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Submit (disabled in preview)" }));
    expect(localStorage.getItem("survey_responses")).toBeNull();
  });

  it("returns to the editor with the draft intact", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Kept", required: false }] });
    render(<BuilderPage />);

    await user.click(screen.getByRole("tab", { name: "Preview" }));
    await user.click(screen.getByRole("tab", { name: "Edit" }));

    expect(screen.getByLabelText("Question 1")).toHaveValue("Kept");
  });
});

describe("option keyboard flow", () => {
  it("appends and focuses the next option on Enter", async () => {
    const user = setup();
    seedSurvey();
    render(<BuilderPage />);
    await user.click(addQuestion("Single choice"));

    await user.type(screen.getByRole("textbox", { name: "Option 1" }), "Yes{Enter}");

    expect(screen.getByRole("textbox", { name: "Option 3" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Option 2" })).toHaveFocus());
  });

  it("removes an empty option on Backspace and steps back", async () => {
    const user = setup();
    seedSurvey({
      questions: [
        {
          id: "q1",
          type: "radio",
          text: "Pick",
          required: false,
          options: [
            { id: "o1", text: "Yes" },
            { id: "o2", text: "" },
          ],
        },
      ],
    });
    render(<BuilderPage />);

    await user.click(screen.getByRole("textbox", { name: "Option 2" }));
    await user.keyboard("{Backspace}");

    expect(screen.queryByRole("textbox", { name: "Option 2" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Option 1" })).toHaveFocus());
  });

  it("leaves a filled option alone on Backspace", async () => {
    const user = setup();
    seedSurvey({
      questions: [
        {
          id: "q1",
          type: "radio",
          text: "Pick",
          required: false,
          options: [
            { id: "o1", text: "Yes" },
            { id: "o2", text: "No" },
          ],
        },
      ],
    });
    render(<BuilderPage />);

    await user.click(screen.getByRole("textbox", { name: "Option 2" }));
    await user.keyboard("{Backspace}");

    expect(screen.getByRole("textbox", { name: "Option 2" })).toHaveValue("N");
  });
});

describe("new question focus", () => {
  it("puts the caret in the new question's label", async () => {
    const user = setup();
    seedSurvey();
    render(<BuilderPage />);

    await user.click(addQuestion("Text"));

    expect(screen.getByLabelText("Question 1")).toHaveFocus();
  });
});

describe("display mode", () => {
  it("stores the respondent pacing on the draft", async () => {
    const user = setup();
    seedSurvey();
    render(<BuilderPage />);

    await user.click(screen.getByRole("tab", { name: "One question at a time" }));
    saved();

    expect(getSurveyById("s1")?.draft.displayMode).toBe("one-per-page");
  });

  it("previews the stepper once the mode is switched", async () => {
    const user = setup();
    seedSurvey({
      questions: [
        { id: "q1", type: "text", text: "First", required: false },
        { id: "q2", type: "text", text: "Second", required: false },
      ],
    });
    render(<BuilderPage />);

    await user.click(screen.getByRole("tab", { name: "One question at a time" }));
    await user.click(screen.getByRole("tab", { name: "Preview" }));

    expect(screen.getByText("Question 1 of 2")).toBeInTheDocument();
    expect(screen.queryByText("Second")).not.toBeInTheDocument();
  });
});

describe("undo and redo", () => {
  it("restores a deleted question from the toast", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Keep me", required: false }] });
    render(<BuilderPage />);

    await user.click(screen.getByRole("button", { name: "Delete question" }));
    await user.click(await screen.findByRole("button", { name: "Undo" }));
    saved();

    expect(getSurveyById("s1")?.draft.questions.map((q) => q.text)).toEqual(["Keep me"]);
  });

  it("restores a deleted question from the header button", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Keep me", required: false }] });
    render(<BuilderPage />);

    await user.click(screen.getByRole("button", { name: "Delete question" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    saved();

    expect(getSurveyById("s1")?.draft.questions).toHaveLength(1);
  });

  it("disables undo and redo at the ends of the stack", () => {
    seedSurvey();
    render(<BuilderPage />);

    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Redo" })).toBeDisabled();
  });

  it("leaves the published snapshot alone when undoing after a publish", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Live one", required: false }] });
    render(<BuilderPage />);
    await publishAndDismissShare(user);

    await user.click(screen.getByRole("button", { name: "Delete question" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    saved();

    expect(getSurveyById("s1")?.published?.questions).toHaveLength(1);
    expect(getSurveyById("s1")?.draft.questions).toHaveLength(1);
  });
});

describe("publish and update flow", () => {
  const publishedSurvey = () => {
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Why?", required: false }] });
    const survey = getSurveyById("s1")!;
    const snapshot = structuredClone(survey.draft);
    saveSurvey({
      ...survey,
      status: "published",
      published: snapshot,
      publishedAt: "2026-07-01T10:00:00.000Z",
    });
  };

  it("opens the share dialog automatically after the first publish", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Why?", required: false }] });
    render(<BuilderPage />);

    await user.click(publishButton());

    expect(await screen.findByText("Share this survey")).toBeInTheDocument();
    expect(screen.getByText(/the link won't open on other devices/)).toBeInTheDocument();
  });

  it("shows Live with no chip while the draft matches the snapshot", () => {
    publishedSurvey();
    render(<BuilderPage />);

    expect(screen.getByText("Live", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText(/unpublished edit/)).not.toBeInTheDocument();
  });

  it("counts unpublished edits once the draft diverges", async () => {
    const user = setup();
    publishedSurvey();
    render(<BuilderPage />);

    await user.type(screen.getByLabelText("Survey title"), " v2");

    expect(screen.getByText("Live · 1 unpublished edit")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Update" })[0]).toBeInTheDocument();
  });

  it("clears the chip when the edit is undone", async () => {
    const user = setup();
    publishedSurvey();
    render(<BuilderPage />);
    await user.type(screen.getByLabelText("Survey title"), " v2");

    await user.click(screen.getByRole("button", { name: "Undo" }));

    expect(screen.queryByText(/unpublished edit/)).not.toBeInTheDocument();
    expect(screen.getByText("Live", { exact: true })).toBeInTheDocument();
  });

  it("lists the changes before updating the live version", async () => {
    const user = setup();
    publishedSurvey();
    render(<BuilderPage />);
    await user.type(screen.getByLabelText("Survey title"), " v2");

    await user.click(screen.getAllByRole("button", { name: "Update" })[0]!);

    expect(await screen.findByText("Publish these changes?")).toBeInTheDocument();
    expect(screen.getByText("Title changed")).toBeInTheDocument();
    expect(getSurveyById("s1")?.published?.title).toBe("Team pulse");
  });

  it("keeps the live version untouched when the update is cancelled", async () => {
    const user = setup();
    publishedSurvey();
    render(<BuilderPage />);
    await user.type(screen.getByLabelText("Survey title"), " v2");
    await user.click(screen.getAllByRole("button", { name: "Update" })[0]!);

    await user.click(await screen.findByRole("button", { name: "Keep editing" }));

    expect(getSurveyById("s1")?.published?.title).toBe("Team pulse");
    expect(screen.getByText("Live · 1 unpublished edit")).toBeInTheDocument();
  });

  it("re-snapshots on confirm", async () => {
    const user = setup();
    publishedSurvey();
    render(<BuilderPage />);
    await user.type(screen.getByLabelText("Survey title"), " v2");
    await user.click(screen.getAllByRole("button", { name: "Update" })[0]!);

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Update" }));

    expect(getSurveyById("s1")?.published?.title).toBe("Team pulse v2");
    expect(screen.getByText("Live", { exact: true })).toBeInTheDocument();
  });

  it("offers Share link, not Publish, once live and clean", () => {
    publishedSurvey();
    render(<BuilderPage />);

    expect(screen.getAllByRole("button", { name: "Share link" })[0]).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
  });
});

describe("discard changes", () => {
  const publishedSurvey = () => {
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Why?", required: false }] });
    const survey = getSurveyById("s1")!;
    saveSurvey({
      ...survey,
      status: "published",
      published: structuredClone(survey.draft),
      publishedAt: "2026-07-01T10:00:00.000Z",
    });
  };

  it("is offered only while the draft differs", async () => {
    const user = setup();
    publishedSurvey();
    render(<BuilderPage />);
    expect(screen.queryByRole("button", { name: "Discard changes" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Survey title"), " v2");

    expect(screen.getByRole("button", { name: "Discard changes" })).toBeInTheDocument();
  });

  it("reverts the draft to the live version, and stays undoable", async () => {
    const user = setup();
    publishedSurvey();
    render(<BuilderPage />);
    await user.type(screen.getByLabelText("Survey title"), " v2");

    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/1 unpublished edit will be lost/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/can't be undone/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Discard changes" }));

    expect(screen.getByLabelText("Survey title")).toHaveValue("Team pulse");

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByLabelText("Survey title")).toHaveValue("Team pulse v2");
  });
});

describe("touched-field error timing", () => {
  it("does not mark a field that only became invalid after the attempt", async () => {
    const user = setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Fine", required: false }] });
    render(<BuilderPage />);
    await publishAndDismissShare(user);

    await user.clear(screen.getByLabelText("Question 1"));

    expect(screen.queryByText("Write the question respondents will see.")).not.toBeInTheDocument();
  });

  it("marks it once the field is left", async () => {
    const user = setup();
    seedSurvey({
      title: "",
      questions: [{ id: "q1", type: "text", text: "Fine", required: false }],
    });
    render(<BuilderPage />);
    await user.click(publishButton());

    await user.clear(screen.getByLabelText("Question 1"));
    await user.tab();

    expect(screen.getByText("Write the question respondents will see.")).toBeInTheDocument();
  });
});

describe("duplicate options", () => {
  it("blocks publish and names the repeated option", async () => {
    const user = setup();
    seedSurvey({
      questions: [
        {
          id: "q1",
          type: "radio",
          text: "Pick",
          required: false,
          options: [
            { id: "o1", text: "Yes" },
            { id: "o2", text: "No" },
            { id: "o3", text: "yes" },
          ],
        },
      ],
    });
    render(<BuilderPage />);

    await user.click(publishButton());

    const card = document.getElementById("question-q1");
    expect(
      within(card as HTMLElement).getByText(
        "“yes” is listed twice — give each option different text.",
      ),
    ).toBeInTheDocument();
    expect(getSurveyById("s1")?.status).toBe("draft");
  });

  it("publishes once the duplicate is reworded", async () => {
    const user = setup();
    seedSurvey({
      questions: [
        {
          id: "q1",
          type: "radio",
          text: "Pick",
          required: false,
          options: [
            { id: "o1", text: "Yes" },
            { id: "o2", text: "Yes" },
          ],
        },
      ],
    });
    render(<BuilderPage />);
    await user.click(publishButton());

    await user.clear(screen.getByRole("textbox", { name: "Option 2" }));
    await user.type(screen.getByRole("textbox", { name: "Option 2" }), "No");
    await user.click(publishButton());

    expect(getSurveyById("s1")?.status).toBe("published");
  });
});

describe("preview mode is addressable and read-only for history", () => {
  const seedWithHistory = async (user: ReturnType<typeof setup>) => {
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Original", required: false }] });
    render(<BuilderPage />);
    await user.clear(screen.getByLabelText("Question 1"));
    await user.type(screen.getByLabelText("Question 1"), "Edited");
  };

  it("puts the mode in the URL and takes it back out", async () => {
    const user = setup();
    seedSurvey();
    render(<BuilderPage />);

    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(routerMock.read()).toBe("mode=preview");

    await user.click(screen.getByRole("tab", { name: "Edit" }));
    expect(routerMock.read()).toBe("");
  });

  it("opens straight into preview when the URL says so", () => {
    routerMock.replace("/edit/s1?mode=preview");
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Shown", required: false }] });
    render(<BuilderPage />);

    expect(
      screen.getByRole("button", { name: "Submit (disabled in preview)" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Question 1")).not.toBeInTheDocument();
  });

  it("disables undo and redo in preview", async () => {
    const user = setup();
    await seedWithHistory(user);
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();

    await user.click(screen.getByRole("tab", { name: "Preview" }));

    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Redo" })).toBeDisabled();
  });

  it("ignores the undo shortcut in preview", async () => {
    const user = setup();
    await seedWithHistory(user);
    await user.click(screen.getByRole("tab", { name: "Preview" }));

    await user.keyboard("{Meta>}z{/Meta}");

    expect(screen.getByText("Edited")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Edit" }));
    expect(screen.getByLabelText("Question 1")).toHaveValue("Edited");
  });

  it("still undoes once back in the editor", async () => {
    const user = setup();
    await seedWithHistory(user);
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    await user.click(screen.getByRole("tab", { name: "Edit" }));

    await user.click(screen.getByRole("button", { name: "Undo" }));

    expect(screen.getByLabelText("Question 1")).toHaveValue("Original");
  });
});
