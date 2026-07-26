import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BuilderPage from "./page";
import { getSurveyById, saveSurvey } from "@/lib/survey";
import type { Survey } from "@/types/survey";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "s1" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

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

// The design puts the primary action in both the header and the sticky footer.
const publishButton = () => screen.getAllByRole("button", { name: "Publish" })[0]!;

beforeEach(() => {
  localStorage.clear();
});

describe("adding questions", () => {
  it("creates the question as the type that was clicked", async () => {
    const user = userEvent.setup();
    seedSurvey();
    render(<BuilderPage />);

    await user.click(addQuestion("Text"));

    expect(getSurveyById("s1")?.draft.questions[0]?.type).toBe("text");
  });

  it("seeds two blank option rows for a choice type", async () => {
    const user = userEvent.setup();
    seedSurvey();
    render(<BuilderPage />);

    await user.click(addQuestion("Single choice"));

    expect(screen.getByLabelText("Option 1")).toBeInTheDocument();
    expect(screen.getByLabelText("Option 2")).toBeInTheDocument();
    expect(getSurveyById("s1")?.draft.questions[0]?.options).toHaveLength(2);
  });

  it("replaces the empty-state placeholder once a question exists", async () => {
    const user = userEvent.setup();
    seedSurvey();
    render(<BuilderPage />);
    expect(screen.getByText("No questions yet")).toBeInTheDocument();

    await user.click(addQuestion("Rating"));

    expect(screen.queryByText("No questions yet")).not.toBeInTheDocument();
  });
});

describe("question card actions", () => {
  it("duplicates a question into an independent copy", async () => {
    const user = userEvent.setup();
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

    const questions = getSurveyById("s1")?.draft.questions ?? [];
    expect(questions.map((q) => q.text)).toEqual(["Pick some", "Pick some (copy)"]);
    expect(questions[1]?.id).not.toBe(questions[0]?.id);
    expect(questions[1]?.options?.[0]?.id).not.toBe(questions[0]?.options?.[0]?.id);
  });

  it("toggles a question between required and optional", async () => {
    const user = userEvent.setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Why?", required: false }] });
    render(<BuilderPage />);

    await user.click(screen.getByRole("button", { name: "Optional" }));

    expect(getSurveyById("s1")?.draft.questions[0]?.required).toBe(true);
    expect(screen.getByRole("button", { name: "Required" })).toBeInTheDocument();
  });

  it("deletes a question", async () => {
    const user = userEvent.setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Why?", required: false }] });
    render(<BuilderPage />);

    await user.click(screen.getByRole("button", { name: "Delete question" }));

    expect(getSurveyById("s1")?.draft.questions).toEqual([]);
  });
});

describe("autosave", () => {
  it("persists title edits without any explicit save", async () => {
    const user = userEvent.setup();
    seedSurvey({ title: "" });
    render(<BuilderPage />);

    await user.type(screen.getByLabelText("Survey title"), "Quarterly check-in");

    expect(getSurveyById("s1")?.draft.title).toBe("Quarterly check-in");
  });

  it("never touches the published snapshot", async () => {
    const user = userEvent.setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Why?", required: false }] });
    render(<BuilderPage />);
    await user.click(publishButton());

    await user.type(screen.getByLabelText("Survey title"), " v2");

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
    const user = userEvent.setup();
    seedSurvey({ title: "" });
    render(<BuilderPage />);

    await user.click(publishButton());

    expect(screen.getByText("Give the survey a title before publishing.")).toBeInTheDocument();
    expect(screen.getByText("2 things to fix before publishing")).toBeInTheDocument();
    expect(getSurveyById("s1")?.status).toBe("draft");
  });

  it("marks the offending question card with the options rule", async () => {
    const user = userEvent.setup();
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

  it("publishes a valid draft and strips the blank option row", async () => {
    const user = userEvent.setup();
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
    expect(survey?.draft.questions[0]?.options).toHaveLength(3);
  });
});

describe("preview", () => {
  it("renders unsaved keystrokes and records nothing", async () => {
    const user = userEvent.setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "", required: false }] });
    render(<BuilderPage />);

    await user.type(screen.getByLabelText("Question 1 label"), "Brand new label");
    await user.click(screen.getByRole("tab", { name: "Preview" }));

    expect(screen.getByText("Brand new label")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Submit (disabled in preview)" }));
    expect(localStorage.getItem("survey_responses")).toBeNull();
  });

  it("returns to the editor with the draft intact", async () => {
    const user = userEvent.setup();
    seedSurvey({ questions: [{ id: "q1", type: "text", text: "Kept", required: false }] });
    render(<BuilderPage />);

    await user.click(screen.getByRole("tab", { name: "Preview" }));
    await user.click(screen.getByRole("tab", { name: "Edit" }));

    expect(screen.getByLabelText("Question 1 label")).toHaveValue("Kept");
  });
});
