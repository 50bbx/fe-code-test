import { formatAnswer, formatSubmittedAt, pluralize, typeLabel } from "@/lib/format";
import { isChoiceType } from "@/lib/survey";
import { isAnswered } from "@/lib/validation";
import type { Answer, Question, SurveyContent, SurveyResponse } from "@/types/survey";

/**
 * Aggregation behind the Results page. Pure functions — no storage, no React.
 */

export interface SummaryBar {
  label: string;
  count: number;
  /**
   * Share of the answers to this question.
   */
  percent: number;
  /**
   * Bar width, scaled to the biggest bucket rather than to 100%.
   */
  widthPercent: number;
  opacity: number;
}

export interface QuestionSummary {
  question: Question;
  meta: string;
  answeredCount: number;
  bars: SummaryBar[];
  /**
   * Rating questions only, e.g. "4.2".
   */
  average?: string;
  /**
   * Text and date questions only.
   */
  textAnswers?: string[];
}

/**
 * Newest first — the order every Results view uses.
 */
export function newestFirst(responses: SurveyResponse[]): SurveyResponse[] {
  return responses.toSorted(
    (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
  );
}

function answersTo(question: Question, responses: SurveyResponse[]): Answer["value"][] {
  return responses
    .map((response) => response.answers.find((a) => a.questionId === question.id)?.value)
    .filter((value): value is Answer["value"] => isAnswered(value));
}

function toBars(counts: { label: string; count: number }[], total: number): SummaryBar[] {
  const max = Math.max(1, ...counts.map((c) => c.count));
  return counts.map(({ label, count }) => ({
    label,
    count,
    percent: Math.round((count / total) * 100),
    widthPercent: Math.max(2, Math.round((count / max) * 100)),
    opacity: 0.45 + 0.55 * (count / max),
  }));
}

export function summarizeQuestions(
  content: SurveyContent,
  responses: SurveyResponse[],
): QuestionSummary[] {
  return content.questions.map((question) => {
    const values = answersTo(question, responses);
    const summary: QuestionSummary = {
      question,
      meta: `${typeLabel(question.type)} · ${values.length} answered`,
      answeredCount: values.length,
      bars: [],
    };
    if (values.length === 0) {
      return summary;
    }

    if (isChoiceType(question.type)) {
      const counts = (question.options ?? [])
        .map((option) => ({
          label: option.text,
          count: values.filter((value) =>
            Array.isArray(value) ? value.includes(option.id) : value === option.id,
          ).length,
        }))
        .toSorted((a, b) => b.count - a.count);
      summary.bars = toBars(counts, values.length);
      return summary;
    }

    if (question.type === "rating") {
      const numbers = values.map(Number).filter((n) => !Number.isNaN(n));
      summary.average = (numbers.reduce((a, b) => a + b, 0) / numbers.length).toFixed(1);
      summary.bars = toBars(
        [5, 4, 3, 2, 1].map((star) => ({
          label: pluralize(star, "star"),
          count: numbers.filter((n) => n === star).length,
        })),
        numbers.length,
      );
      return summary;
    }

    summary.textAnswers = values.map((value) => formatAnswer(question, value));
    return summary;
  });
}

export interface RespondentRow {
  response: SurveyResponse;
  name: string;
  submitted: string;
  completion: string;
  complete: boolean;
}

function isComplete(content: SurveyContent, response: SurveyResponse): boolean {
  return content.questions
    .filter((question) => question.required)
    .every((question) =>
      isAnswered(response.answers.find((a) => a.questionId === question.id)?.value),
    );
}

function filledCount(content: SurveyContent, response: SurveyResponse): number {
  return content.questions.filter((question) =>
    isAnswered(response.answers.find((a) => a.questionId === question.id)?.value),
  ).length;
}

export function individualRows(
  content: SurveyContent,
  responses: SurveyResponse[],
): RespondentRow[] {
  const ordered = newestFirst(responses);
  return ordered.map((response, index) => {
    const complete = isComplete(content, response);
    const filled = filledCount(content, response);
    return {
      response,
      name: `Respondent ${ordered.length - index}`,
      submitted: formatSubmittedAt(response.submittedAt),
      completion: `${filled} of ${content.questions.length}${complete ? "" : " · required missing"}`,
      complete,
    };
  });
}

export interface ResultsStat {
  label: string;
  value: string;
  note: string;
}

export function resultsStats(
  content: SurveyContent,
  responses: SurveyResponse[],
  relative: (iso: string) => string,
): ResultsStat[] {
  const ordered = newestFirst(responses);
  const completed = ordered.filter((response) => isComplete(content, response)).length;
  const required = content.questions.filter((question) => question.required).length;
  const latest = ordered[0];

  return [
    {
      label: "Responses",
      value: String(ordered.length),
      note: latest ? `Latest ${relative(latest.submittedAt)}` : "Waiting for the first one",
    },
    {
      label: "Completed",
      value: ordered.length ? `${Math.round((completed / ordered.length) * 100)}%` : "—",
      note: "All required questions answered",
    },
    {
      label: "Questions",
      value: String(content.questions.length),
      note: `${required} required`,
    },
  ];
}

export interface DetailRow {
  key: string;
  question: string;
  answer: string;
}

/**
 * One row per question, plus a row for every answer whose question has been deleted since
 * publication — those stay visible rather than vanishing.
 */
export function detailRows(content: SurveyContent, response: SurveyResponse): DetailRow[] {
  const rows: DetailRow[] = content.questions.map((question) => ({
    key: question.id,
    question: question.text || "Untitled question",
    answer: formatAnswer(
      question,
      response.answers.find((a) => a.questionId === question.id)?.value,
    ),
  }));

  for (const answer of response.answers) {
    if (content.questions.some((question) => question.id === answer.questionId)) {
      continue;
    }
    rows.push({
      key: `orphan-${answer.questionId}`,
      question: "(deleted question)",
      answer: Array.isArray(answer.value) ? answer.value.join(", ") : String(answer.value),
    });
  }

  return rows;
}

/**
 * Answers left by questions that no longer exist in the shown content.
 */
export function hasOrphanedAnswers(content: SurveyContent, response: SurveyResponse): boolean {
  return response.answers.some(
    (answer) => !content.questions.some((question) => question.id === answer.questionId),
  );
}
