import { describe, expect, it } from "vitest";
import { emptyContent } from "./survey";
import {
  isAnswered,
  getErrorsByQuestionId,
  MESSAGES,
  validateSurvey,
  questionAnchor,
  TITLE_ANCHOR,
  getMissingRequiredQuestions,
} from "./validation";
import type { Option, Question, QuestionType, SurveyContent } from "@/types/survey";

function question(overrides: Partial<Question> = {}): Question {
  return { id: "q1", type: "text", text: "A question", required: false, ...overrides };
}

function options(...texts: string[]): Option[] {
  return texts.map((text, i) => ({ id: `o${i + 1}`, text }));
}

function content(overrides: Partial<SurveyContent> = {}): SurveyContent {
  return { ...emptyContent(), title: "Titled", questions: [question()], ...overrides };
}

describe("title", () => {
  it("rejects an empty title", () => {
    expect(validateSurvey(content({ title: "" }))[0]?.message).toBe(MESSAGES.title);
  });

  it("rejects a whitespace-only title", () => {
    expect(validateSurvey(content({ title: "   " }))[0]?.message).toBe(MESSAGES.title);
  });

  it("anchors the title error at the title field", () => {
    expect(validateSurvey(content({ title: "" }))[0]?.anchorId).toBe(TITLE_ANCHOR);
  });

  it("accepts a title with surrounding whitespace", () => {
    expect(validateSurvey(content({ title: "  Real title  " }))).toEqual([]);
  });
});

describe("questions", () => {
  it("requires at least one question", () => {
    const issues = validateSurvey(content({ questions: [] }));
    expect(issues.map((i) => i.message)).toEqual([MESSAGES.noQuestions]);
  });

  it("requires a label on every question", () => {
    const issues = validateSurvey(content({ questions: [question({ text: "  " })] }));
    expect(issues[0]?.message).toBe(MESSAGES.questionText);
    expect(issues[0]?.target).toEqual({ kind: "question", questionId: "q1" });
  });

  it("anchors a question error at that question's card", () => {
    const issues = validateSurvey(content({ questions: [question({ text: "" })] }));
    expect(issues[0]?.anchorId).toBe(questionAnchor("q1"));
  });
});

describe("choice options", () => {
  const choiceTypes: QuestionType[] = ["radio", "checkbox", "singleselect", "multiselect"];

  it.each(choiceTypes)("requires two filled options for a %s question", (type) => {
    const issues = validateSurvey(
      content({ questions: [question({ type, options: options("Only one") })] }),
    );
    expect(issues.map((i) => i.message)).toEqual([MESSAGES.options]);
  });

  it("fails when one option is filled and three are blank", () => {
    const issues = validateSurvey(
      content({
        questions: [question({ type: "radio", options: options("Yes", "", "  ", "") })],
      }),
    );
    expect(issues[0]?.message).toBe(MESSAGES.options);
    expect(issues[0]?.target).toEqual({ kind: "question", questionId: "q1" });
  });

  it("passes with two filled options plus a blank row — blank rows never block", () => {
    const issues = validateSurvey(
      content({
        questions: [question({ type: "radio", options: options("Yes", "No", "") })],
      }),
    );
    expect(issues).toEqual([]);
  });

  it("ignores options on non-choice types", () => {
    const issues = validateSurvey(
      content({ questions: [question({ type: "text", options: options("stale") })] }),
    );
    expect(issues).toEqual([]);
  });

  it("rejects two options with the same text", () => {
    const issues = validateSurvey(
      content({ questions: [question({ type: "radio", options: options("Yes", "No", "Yes") })] }),
    );

    expect(issues.map((i) => i.message)).toEqual([MESSAGES.duplicateOption("Yes")]);
    expect(issues[0]?.target).toEqual({ kind: "question", questionId: "q1" });
  });

  it("treats options differing only by case as duplicates", () => {
    const issues = validateSurvey(
      content({ questions: [question({ type: "multiselect", options: options("Yes", "yes") })] }),
    );

    expect(issues.map((i) => i.message)).toEqual([MESSAGES.duplicateOption("yes")]);
  });

  it("treats options differing only by surrounding whitespace as duplicates", () => {
    const issues = validateSurvey(
      content({ questions: [question({ type: "checkbox", options: options("Yes", "  Yes  ") })] }),
    );

    expect(issues.map((i) => i.message)).toEqual([MESSAGES.duplicateOption("Yes")]);
  });

  it("does not treat two blank rows as duplicates of each other", () => {
    const issues = validateSurvey(
      content({
        questions: [question({ type: "radio", options: options("Yes", "No", "", "  ") })],
      }),
    );

    expect(issues).toEqual([]);
  });

  it("still reports a duplicate when a blank row is also present", () => {
    const issues = validateSurvey(
      content({ questions: [question({ type: "radio", options: options("Yes", "Yes", "") })] }),
    );

    expect(issues.map((i) => i.message)).toEqual([MESSAGES.duplicateOption("Yes")]);
  });

  it("passes when every option is distinct", () => {
    const issues = validateSurvey(
      content({ questions: [question({ type: "radio", options: options("Yes", "No", "Maybe") })] }),
    );

    expect(issues).toEqual([]);
  });

  it("reports the missing label instead of the options when both are wrong", () => {
    const issues = validateSurvey(
      content({ questions: [question({ type: "radio", text: "", options: [] })] }),
    );
    expect(issues.map((i) => i.message)).toEqual([MESSAGES.questionText]);
  });
});

describe("issue ordering and addressing", () => {
  it("lists issues in document order: title, then questions top to bottom", () => {
    const issues = validateSurvey(
      content({
        title: "",
        questions: [
          question({ id: "a", text: "Fine", type: "radio", options: options("x", "y") }),
          question({ id: "b", text: "" }),
          question({ id: "c", text: "Also fine" }),
          question({ id: "d", type: "checkbox", text: "Needs options", options: [] }),
        ],
      }),
    );
    expect(issues.map((i) => i.anchorId)).toEqual([
      TITLE_ANCHOR,
      questionAnchor("b"),
      questionAnchor("d"),
    ]);
  });

  it("maps issues onto their question for inline rendering", () => {
    const issues = validateSurvey(
      content({ title: "", questions: [question({ id: "b", text: "" })] }),
    );
    expect(getErrorsByQuestionId(issues)).toEqual(new Map([["b", MESSAGES.questionText]]));
  });

  it("returns nothing for a publishable draft", () => {
    expect(validateSurvey(content())).toEqual([]);
  });
});

describe("isAnswered", () => {
  it.each([
    [undefined, false],
    ["", false],
    [[], false],
    ["text", true],
    [["a"], true],
    [0, true],
    [3, true],
  ])("treats %j as filled=%s", (value, expected) => {
    expect(isAnswered(value as never)).toBe(expected);
  });
});

describe("getMissingRequiredQuestions", () => {
  it("returns only the required questions without an answer", () => {
    const survey = content({
      questions: [
        question({ id: "a", required: true }),
        question({ id: "b", required: true }),
        question({ id: "c", required: false }),
      ],
    });

    const missing = getMissingRequiredQuestions(survey, { a: "answered", c: "" });

    expect(missing.map((q) => q.id)).toEqual(["b"]);
  });
});
