import { describe, expect, it } from "vitest";
import { formatAnswer, pluralize, relativeTime, typeLabel } from "./format";
import type { Question } from "@/types/survey";

const NOW = new Date("2026-07-26T12:00:00.000Z").getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe("relativeTime", () => {
  it.each([
    [30_000, "just now"],
    [6 * 60_000, "6 min ago"],
    [3 * 3_600_000, "3h ago"],
    [2 * 86_400_000, "2d ago"],
  ])("renders %i ms ago as %s", (elapsed, expected) => {
    expect(relativeTime(ago(elapsed), NOW)).toBe(expected);
  });

  it("falls back to a date beyond a week", () => {
    expect(relativeTime(ago(30 * 86_400_000), NOW)).toBe("26 Jun");
  });
});

describe("formatAnswer", () => {
  const radio: Question = {
    id: "q",
    type: "radio",
    text: "Pick",
    required: false,
    options: [
      { id: "o1", text: "Yes" },
      { id: "o2", text: "No" },
    ],
  };

  it("resolves an option id to its text", () => {
    expect(formatAnswer(radio, "o2")).toBe("No");
  });

  it("joins multiple option ids", () => {
    expect(formatAnswer({ ...radio, type: "checkbox" }, ["o1", "o2"])).toBe("Yes, No");
  });

  it("renders a rating out of five", () => {
    expect(formatAnswer({ ...radio, type: "rating" }, 4)).toBe("4 / 5");
  });

  it("renders a date in long form", () => {
    expect(formatAnswer({ ...radio, type: "date" }, "2026-03-14")).toBe("14 March 2026");
  });

  it("renders an unanswered question as an em dash", () => {
    expect(formatAnswer(radio, undefined)).toBe("—");
  });

  it("renders an option id that no longer exists as an em dash", () => {
    expect(formatAnswer(radio, "deleted-option")).toBe("—");
  });
});

describe("typeLabel", () => {
  it("uses the design's wording, not the internal type name", () => {
    expect(typeLabel("singleselect")).toBe("Dropdown");
    expect(typeLabel("radio")).toBe("Single choice");
  });
});

describe("pluralize", () => {
  it("keeps the singular for one", () => {
    expect(pluralize(1, "response")).toBe("1 response");
    expect(pluralize(2, "response")).toBe("2 responses");
  });
});
