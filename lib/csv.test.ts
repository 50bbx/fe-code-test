import { describe, expect, it } from "vitest";
import { csvFilename, responsesToCsv } from "./csv";
import { emptyContent } from "./survey";
import type { Question, SurveyContent, SurveyResponse } from "@/types/survey";

const CHOICE: Question = {
  id: "colour",
  type: "radio",
  text: "Favourite colour",
  required: false,
  options: [
    { id: "r", text: "Red" },
    { id: "g", text: "Green" },
  ],
};
const MULTI: Question = { ...CHOICE, id: "many", type: "checkbox", text: "All that apply" };
const TEXT: Question = { id: "note", type: "text", text: "Notes", required: false };
const RATING: Question = { id: "score", type: "rating", text: "Score", required: false };

function content(questions: Question[]): SurveyContent {
  return { ...emptyContent(), title: "Team pulse check", questions };
}

function response(id: string, at: string, answers: SurveyResponse["answers"]): SurveyResponse {
  return { id, surveyId: "s1", answers, submittedAt: at };
}

const rows = (csv: string) => csv.split("\n");

describe("responsesToCsv", () => {
  it("writes the header in published question order", () => {
    const csv = responsesToCsv(content([CHOICE, TEXT]), []);

    expect(rows(csv)[0]).toBe('"Respondent","Submitted","Favourite colour","Notes"');
  });

  it("labels respondents newest first, counting down", () => {
    const csv = responsesToCsv(content([TEXT]), [
      response("a", "2026-07-01T10:00:00.000Z", []),
      response("b", "2026-07-02T10:00:00.000Z", []),
    ]);

    expect(rows(csv)[1]).toContain('"Respondent 2"');
    expect(rows(csv)[2]).toContain('"Respondent 1"');
  });

  it("resolves option ids, joins multi-values and formats ratings", () => {
    const csv = responsesToCsv(content([CHOICE, MULTI, RATING]), [
      response("a", "2026-07-01T10:00:00.000Z", [
        { questionId: "colour", value: "g" },
        { questionId: "many", value: ["r", "g"] },
        { questionId: "score", value: 4 },
      ]),
    ]);

    expect(rows(csv)[1]).toBe(
      '"Respondent 1","2026-07-01T10:00:00.000Z","Green","Red, Green","4 / 5"',
    );
  });

  it("leaves unanswered questions blank rather than an em dash", () => {
    const csv = responsesToCsv(content([CHOICE, TEXT]), [
      response("a", "2026-07-01T10:00:00.000Z", [{ questionId: "note", value: "" }]),
    ]);

    expect(rows(csv)[1]).toBe('"Respondent 1","2026-07-01T10:00:00.000Z","",""');
  });

  it("escapes commas, quotes and newlines inside an answer", () => {
    const csv = responsesToCsv(content([TEXT]), [
      response("a", "2026-07-01T10:00:00.000Z", [
        { questionId: "note", value: 'He said "hi", then\nleft' },
      ]),
    ]);

    expect(csv).toContain('"He said ""hi"", then\nleft"');
  });
});

describe("csvFilename", () => {
  it.each([
    ["Team pulse check", "team-pulse-check-responses.csv"],
    ["  Q3 / Q4 review!  ", "q3-q4-review-responses.csv"],
    ["", "survey-responses.csv"],
  ])("slugifies %j to %s", (title, expected) => {
    expect(csvFilename(title)).toBe(expected);
  });
});
