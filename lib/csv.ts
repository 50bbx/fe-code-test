import { formatAnswer } from "@/lib/format";
import { newestFirst } from "@/lib/results";
import { isAnswered } from "@/lib/validation";
import type { SurveyContent, SurveyResponse } from "@/types/survey";

/**
 * Quotes every field, doubling any quote inside — commas and newlines ride along safely.
 */
function escape(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/**
 * One header row, then one row per response newest first, in published question order. Unanswered
 * questions are blank rather than an em dash.
 */
export function responsesToCsv(content: SurveyContent, responses: SurveyResponse[]): string {
  const ordered = newestFirst(responses);
  const header = ["Respondent", "Submitted", ...content.questions.map((q) => q.text)];

  const rows = ordered.map((response, index) => [
    `Respondent ${ordered.length - index}`,
    new Date(response.submittedAt).toISOString(),
    ...content.questions.map((question) => {
      const value = response.answers.find((a) => a.questionId === question.id)?.value;
      return isAnswered(value) ? formatAnswer(question, value) : "";
    }),
  ]);

  return [header, ...rows].map((row) => row.map(escape).join(",")).join("\n");
}

export function csvFilename(title: string): string {
  const slug = (title || "survey").replaceAll(/[^a-z0-9]+/gi, "-").toLowerCase();
  return `${slug.replace(/^-|-$/g, "") || "survey"}-responses.csv`;
}

/**
 * Browser-only: hands the CSV to the user as a download.
 */
export function downloadCsv(filename: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
