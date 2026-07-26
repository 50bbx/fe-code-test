import { describe, expect, it } from "vitest";
import {
  displayTitle,
  unpublishedEditCount,
  visibleSurveys,
  type DashboardView,
} from "./dashboard";
import { emptyContent } from "./survey";
import type { Survey } from "@/types/survey";

function survey(
  id: string,
  overrides: {
    title?: string;
    description?: string;
    updatedAt?: string;
    status?: Survey["status"];
  } = {},
): Survey {
  const draft = {
    ...emptyContent(),
    title: overrides.title ?? id,
    description: overrides.description ?? "",
  };
  const base: Survey = {
    id,
    createdAt: "2026-07-01T10:00:00.000Z",
    updatedAt: overrides.updatedAt ?? "2026-07-01T10:00:00.000Z",
    status: overrides.status ?? "draft",
    draft,
  };
  return base.status === "published"
    ? { ...base, published: structuredClone(draft), publishedAt: base.createdAt }
    : base;
}

const counts: Record<string, number> = {};

function view(overrides: Partial<DashboardView> = {}): DashboardView {
  return {
    query: "",
    filter: "all",
    sort: "newest",
    responseCount: (id) => counts[id] ?? 0,
    ...overrides,
  };
}

const ids = (surveys: Survey[]) => surveys.map((s) => s.id);

const responseCount = (id: string) => ({ old: 5, mid: 1, new: 3 })[id] ?? 0;

describe("search", () => {
  const surveys = [
    survey("a", { title: "Team pulse", description: "How the quarter went" }),
    survey("b", { title: "Onboarding", description: "First week feedback" }),
  ];

  it("matches the title, case-insensitively", () => {
    expect(ids(visibleSurveys(surveys, view({ query: "TEAM" })))).toEqual(["a"]);
  });

  it("matches the description too", () => {
    expect(ids(visibleSurveys(surveys, view({ query: "first week" })))).toEqual(["b"]);
  });

  it("ignores surrounding whitespace and an empty query", () => {
    expect(ids(visibleSurveys(surveys, view({ query: "  " })))).toEqual(["a", "b"]);
  });

  it("returns nothing when nothing matches", () => {
    expect(visibleSurveys(surveys, view({ query: "zzz" }))).toEqual([]);
  });
});

describe("filter", () => {
  const surveys = [
    survey("live-1", { status: "published" }),
    survey("draft-1"),
    survey("live-2", { status: "published" }),
  ];

  it("keeps everything on All", () => {
    expect(visibleSurveys(surveys, view())).toHaveLength(3);
  });

  it("keeps only published surveys on Live", () => {
    expect(ids(visibleSurveys(surveys, view({ filter: "live" })))).toEqual(["live-1", "live-2"]);
  });

  it("keeps only drafts on Drafts", () => {
    expect(ids(visibleSurveys(surveys, view({ filter: "draft" })))).toEqual(["draft-1"]);
  });
});

describe("search and filter compose", () => {
  const surveys = [
    survey("a", { title: "Team pulse", status: "published" }),
    survey("b", { title: "Team retro" }),
    survey("c", { title: "Onboarding" }),
  ];

  it("applies both at once", () => {
    expect(ids(visibleSurveys(surveys, view({ query: "team", filter: "draft" })))).toEqual(["b"]);
  });

  it("restores everything once both are cleared", () => {
    expect(visibleSurveys(surveys, view({ query: "", filter: "all" }))).toHaveLength(3);
  });
});

describe("sort", () => {
  const surveys = [
    survey("mid", { title: "Beta", updatedAt: "2026-07-02T10:00:00.000Z" }),
    survey("old", { title: "Alpha", updatedAt: "2026-07-01T10:00:00.000Z" }),
    survey("new", { title: "Gamma", updatedAt: "2026-07-03T10:00:00.000Z" }),
  ];

  it("defaults to newest edited first", () => {
    expect(ids(visibleSurveys(surveys, view()))).toEqual(["new", "mid", "old"]);
  });

  it("reverses for oldest first", () => {
    expect(ids(visibleSurveys(surveys, view({ sort: "oldest" })))).toEqual(["old", "mid", "new"]);
  });

  it("sorts by title", () => {
    expect(ids(visibleSurveys(surveys, view({ sort: "title" })))).toEqual(["old", "mid", "new"]);
  });

  it("sorts by response count, most first", () => {
    expect(ids(visibleSurveys(surveys, view({ sort: "responses", responseCount })))).toEqual([
      "old",
      "new",
      "mid",
    ]);
  });

  it("does not mutate the input array", () => {
    const original = [...surveys];
    visibleSurveys(surveys, view({ sort: "title" }));

    expect(surveys).toEqual(original);
  });
});

describe("displayTitle", () => {
  it("falls back for a blank draft title", () => {
    expect(displayTitle(survey("a", { title: "   " }))).toBe("Untitled survey");
  });
});

describe("unpublishedEditCount", () => {
  it("is zero for a draft and for a clean live survey", () => {
    expect(unpublishedEditCount(survey("a"))).toBe(0);
    expect(unpublishedEditCount(survey("b", { status: "published" }))).toBe(0);
  });

  it("counts the edits waiting to go live", () => {
    const live = survey("b", { status: "published" });
    const edited = { ...live, draft: { ...live.draft, title: "Renamed" } };

    expect(unpublishedEditCount(edited)).toBe(1);
  });
});
