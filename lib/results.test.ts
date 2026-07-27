import { describe, expect, it } from "vitest";
import { emptyContent } from "./survey";
import {
  detailRows,
  individualRows,
  newestFirst,
  resultsStats,
  summarizeQuestions,
} from "./results";
import type { Answer, Question, SurveyContent, SurveyResponse } from "@/types/survey";

const RADIO: Question = {
  id: "colour",
  type: "radio",
  text: "Favourite colour",
  required: true,
  options: [
    { id: "r", text: "Red" },
    { id: "g", text: "Green" },
    { id: "b", text: "Blue" },
  ],
};

const RATING: Question = { id: "score", type: "rating", text: "Rate us", required: false };
const TEXT: Question = { id: "note", type: "text", text: "Anything else?", required: false };

function content(questions: Question[]): SurveyContent {
  return { ...emptyContent(), title: "Survey", questions };
}

let clock = 0;
function response(answers: Answer[]): SurveyResponse {
  clock += 1000;
  return {
    id: `r${clock}`,
    surveyId: "s1",
    answers,
    submittedAt: new Date(clock).toISOString(),
  };
}

describe("summarizeQuestions — choice questions", () => {
  it("counts each option, sorted by count descending, with percentages", () => {
    const responses = [
      response([{ questionId: "colour", value: "r" }]),
      response([{ questionId: "colour", value: "b" }]),
      response([{ questionId: "colour", value: "r" }]),
    ];

    const [summary] = summarizeQuestions(content([RADIO]), responses);

    expect(summary?.answeredCount).toBe(3);
    expect(summary?.bars.map((b) => [b.label, b.count, b.percent])).toEqual([
      ["Red", 2, 67],
      ["Blue", 1, 33],
      ["Green", 0, 0],
    ]);
    expect(summary?.bars.reduce((total, b) => total + b.count, 0)).toBe(3);
  });

  it("counts every selected id of a multi-value answer", () => {
    const checkbox = { ...RADIO, type: "checkbox" as const };
    const responses = [response([{ questionId: "colour", value: ["r", "g"] }])];

    const [summary] = summarizeQuestions(content([checkbox]), responses);

    expect(summary?.bars.filter((b) => b.count === 1).map((b) => b.label)).toEqual([
      "Red",
      "Green",
    ]);
  });

  it("scales bar width to the biggest bucket, not to 100%", () => {
    const responses = [
      response([{ questionId: "colour", value: "r" }]),
      response([{ questionId: "colour", value: "r" }]),
      response([{ questionId: "colour", value: "g" }]),
    ];

    const [summary] = summarizeQuestions(content([RADIO]), responses);

    expect(summary?.bars[0]?.widthPercent).toBe(100);
    expect(summary?.bars[1]?.widthPercent).toBe(50);
  });
});

describe("summarizeQuestions — rating and text", () => {
  it("averages the ratings and lists 5 down to 1", () => {
    const responses = [
      response([{ questionId: "score", value: 5 }]),
      response([{ questionId: "score", value: 4 }]),
      response([{ questionId: "score", value: 4 }]),
    ];

    const [summary] = summarizeQuestions(content([RATING]), responses);

    expect(summary?.average).toBe("4.3");
    expect(summary?.bars.map((b) => b.label)).toEqual([
      "5 stars",
      "4 stars",
      "3 stars",
      "2 stars",
      "1 star",
    ]);
    expect(summary?.bars[1]?.count).toBe(2);
  });

  it("lists raw text answers", () => {
    const responses = [
      response([{ questionId: "note", value: "Loved it" }]),
      response([{ questionId: "note", value: "" }]),
    ];

    const [summary] = summarizeQuestions(content([TEXT]), responses);

    expect(summary?.textAnswers).toEqual(["Loved it"]);
    expect(summary?.answeredCount).toBe(1);
  });

  it("reports a question nobody answered as empty", () => {
    const [summary] = summarizeQuestions(content([TEXT]), [response([])]);

    expect(summary?.answeredCount).toBe(0);
    expect(summary?.bars).toEqual([]);
    expect(summary?.meta).toBe("Text · 0 answered");
  });
});

describe("individualRows", () => {
  it("numbers respondents newest first, counting down", () => {
    const first = response([{ questionId: "colour", value: "r" }]);
    const second = response([{ questionId: "colour", value: "g" }]);

    const rows = individualRows(content([RADIO]), [first, second]);

    expect(rows.map((r) => r.name)).toEqual(["Respondent 2", "Respondent 1"]);
    expect(rows[0]?.response.id).toBe(second.id);
  });

  it("flags a response missing a required answer", () => {
    const rows = individualRows(content([RADIO, TEXT]), [
      response([{ questionId: "note", value: "hi" }]),
    ]);

    expect(rows[0]?.complete).toBe(false);
    expect(rows[0]?.completion).toBe("1 of 2 · required missing");
  });

  it("does not flag a response that answered every required question", () => {
    const rows = individualRows(content([RADIO, TEXT]), [
      response([{ questionId: "colour", value: "r" }]),
    ]);

    expect(rows[0]?.complete).toBe(true);
    expect(rows[0]?.completion).toBe("1 of 2");
  });
});

const relative = () => "just now";

describe("resultsStats", () => {
  it("counts only fully-required responses towards Completed", () => {
    const survey = content([RADIO, TEXT]);
    const responses = [
      response([{ questionId: "colour", value: "r" }]),
      response([{ questionId: "note", value: "no colour given" }]),
    ];

    const stats = resultsStats(survey, responses, relative);

    expect(stats.map((s) => [s.label, s.value])).toEqual([
      ["Responses", "2"],
      ["Completed", "50%"],
      ["Questions", "2"],
    ]);
    expect(stats[2]?.note).toBe("1 required");
  });

  it("shows a dash and a waiting note with no responses", () => {
    const stats = resultsStats(content([RADIO]), [], relative);

    expect(stats[0]?.note).toBe("Waiting for the first one");
    expect(stats[1]?.value).toBe("—");
  });
});

describe("detailRows", () => {
  it("keeps answers whose question has been deleted since publication", () => {
    const withOrphan = response([
      { questionId: "colour", value: "g" },
      { questionId: "removed-question", value: "orphaned text" },
    ]);

    const rows = detailRows(content([RADIO]), withOrphan);

    expect(rows.map((r) => [r.question, r.answer])).toEqual([
      ["Favourite colour", "Green"],
      ["(deleted question)", "orphaned text"],
    ]);
  });

  it("renders an unanswered question rather than dropping it", () => {
    const rows = detailRows(content([RADIO, TEXT]), response([]));

    expect(rows.map((r) => r.answer)).toEqual(["—", "—"]);
  });
});

describe("newestFirst", () => {
  it("sorts by submission time regardless of storage order", () => {
    const older = response([]);
    const newer = response([]);

    expect(newestFirst([older, newer]).map((r) => r.id)).toEqual([newer.id, older.id]);
  });
});
