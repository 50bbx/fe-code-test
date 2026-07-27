import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "./page";
import { getSurveyResponses, getSurveys, saveSurvey, saveSurveyResponse } from "@/lib/survey";
import { emptyContent } from "@/lib/survey";
import type { Survey } from "@/types/survey";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => "/",
}));

function seedSurvey(
  id: string,
  overrides: { title?: string; description?: string; status?: Survey["status"] } = {},
) {
  const draft = {
    ...emptyContent(),
    title: overrides.title ?? id,
    description: overrides.description ?? "",
  };
  const survey: Survey = {
    id,
    createdAt: "2026-07-01T10:00:00.000Z",
    updatedAt: "2026-07-01T10:00:00.000Z",
    status: overrides.status ?? "draft",
    draft,
    ...(overrides.status === "published" && {
      published: structuredClone(draft),
      publishedAt: "2026-07-01T10:00:00.000Z",
    }),
  };
  saveSurvey(survey);
}

const cardTitles = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
});

describe("empty states", () => {
  it("shows the hero when there are no surveys at all", () => {
    render(<Dashboard />);

    expect(screen.getByText("No surveys yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create your first survey" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Search surveys")).not.toBeInTheDocument();
  });

  it("shows the no-match state — not the hero — for a fruitless search", async () => {
    const user = userEvent.setup();
    seedSurvey("a", { title: "Team pulse" });
    render(<Dashboard />);

    await user.type(screen.getByLabelText("Search surveys"), "zzz");

    expect(screen.getByText("Nothing matches that")).toBeInTheDocument();
    expect(screen.queryByText("No surveys yet")).not.toBeInTheDocument();
  });

  it("clears search and filters from the no-match state", async () => {
    const user = userEvent.setup();
    seedSurvey("a", { title: "Team pulse" });
    render(<Dashboard />);
    await user.type(screen.getByLabelText("Search surveys"), "zzz");

    await user.click(screen.getByRole("button", { name: "Clear search and filters" }));

    expect(cardTitles()).toEqual(["Team pulse"]);
  });
});

describe("search, filter and sort compose", () => {
  const seedThree = () => {
    seedSurvey("a", { title: "Team pulse", status: "published" });
    seedSurvey("b", { title: "Team retro", description: "Sprint wrap-up" });
    seedSurvey("c", { title: "Onboarding" });
  };

  it("filters to drafts", async () => {
    const user = userEvent.setup();
    seedThree();
    render(<Dashboard />);

    await user.click(screen.getByRole("tab", { name: "Drafts" }));

    expect(cardTitles()).toEqual(["Team retro", "Onboarding"]);
  });

  it("composes a filter with a search term", async () => {
    const user = userEvent.setup();
    seedThree();
    render(<Dashboard />);

    await user.click(screen.getByRole("tab", { name: "Drafts" }));
    await user.type(screen.getByLabelText("Search surveys"), "team");

    expect(cardTitles()).toEqual(["Team retro"]);
  });

  it("searches the description as well as the title", async () => {
    const user = userEvent.setup();
    seedThree();
    render(<Dashboard />);

    await user.type(screen.getByLabelText("Search surveys"), "sprint");

    expect(cardTitles()).toEqual(["Team retro"]);
  });

  it("restores every survey once search and filter are cleared", async () => {
    const user = userEvent.setup();
    seedThree();
    render(<Dashboard />);
    await user.click(screen.getByRole("tab", { name: "Live" }));
    await user.type(screen.getByLabelText("Search surveys"), "team");

    await user.clear(screen.getByLabelText("Search surveys"));
    await user.click(screen.getByRole("tab", { name: "All" }));

    expect(cardTitles()).toHaveLength(3);
  });
});

describe("cards", () => {
  it("shows counts, status and the untitled fallback", () => {
    seedSurvey("a", { title: "   ", status: "published" });
    saveSurveyResponse({
      id: "r1",
      surveyId: "a",
      answers: [],
      submittedAt: "2026-07-02T10:00:00.000Z",
    });
    render(<Dashboard />);

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Untitled survey");
    // The filter tab is also called "Live"; the card's tag is a span.
    expect(screen.getByText("Live", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Responses").previousSibling).toHaveTextContent("1");
  });

  it("flags a published survey with unpublished draft edits", () => {
    seedSurvey("a", { title: "Team pulse", status: "published" });
    const survey = getSurveys()[0]!;
    saveSurvey({ ...survey, draft: { ...survey.draft, title: "Team pulse v2" } });
    render(<Dashboard />);

    expect(screen.getByText("1 unpublished edit")).toBeInTheDocument();
  });

  it("offers Share link only once published", () => {
    seedSurvey("a", { title: "Draft one" });
    seedSurvey("b", { title: "Live one", status: "published" });
    render(<Dashboard />);

    expect(screen.getAllByRole("button", { name: "Share link" })).toHaveLength(1);
  });

  it("links the card body to the builder", () => {
    seedSurvey("a", { title: "Team pulse" });
    render(<Dashboard />);

    expect(screen.getByRole("link", { name: /Team pulse/ })).toHaveAttribute("href", "/edit/a");
  });
});

describe("delete", () => {
  const seedWithResponses = () => {
    seedSurvey("a", { title: "Team pulse", status: "published" });
    for (const id of ["r1", "r2"]) {
      saveSurveyResponse({
        id,
        surveyId: "a",
        answers: [],
        submittedAt: "2026-07-02T10:00:00.000Z",
      });
    }
  };

  it("states the cascade before deleting", async () => {
    const user = userEvent.setup();
    seedWithResponses();
    render(<Dashboard />);

    await user.click(screen.getByRole("button", { name: "Delete Team pulse" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText(/“Team pulse” and 2 responses will be removed/),
    ).toBeInTheDocument();
  });

  it("keeps the survey when the dialog is dismissed", async () => {
    const user = userEvent.setup();
    seedWithResponses();
    render(<Dashboard />);

    await user.click(screen.getByRole("button", { name: "Delete Team pulse" }));
    await user.click(await screen.findByRole("button", { name: "Keep it" }));

    expect(getSurveys()).toHaveLength(1);
  });

  it("cascades to the responses on confirm", async () => {
    const user = userEvent.setup();
    seedWithResponses();
    render(<Dashboard />);

    await user.click(screen.getByRole("button", { name: "Delete Team pulse" }));
    await user.click(await screen.findByRole("button", { name: "Delete survey" }));

    expect(getSurveys()).toEqual([]);
    expect(getSurveyResponses("a")).toEqual([]);
    expect(screen.getByText("No surveys yet")).toBeInTheDocument();
  });
});

describe("creating", () => {
  it("persists an empty draft and goes straight to the builder", async () => {
    const user = userEvent.setup();
    render(<Dashboard />);

    await user.click(screen.getByRole("button", { name: "Create your first survey" }));

    const created = getSurveys()[0];
    expect(created?.status).toBe("draft");
    expect(push).toHaveBeenCalledWith(`/edit/${created?.id}`);
  });
});
