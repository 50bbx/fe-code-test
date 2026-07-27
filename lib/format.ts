import { isChoiceType } from "@/lib/survey";
import { isAnswered } from "@/lib/validation";
import type { Answer, Question, QuestionType } from "@/types/survey";

const TYPE_LABELS: Record<QuestionType, string> = {
  text: "Text",
  radio: "Single choice",
  checkbox: "Multiple choice",
  singleselect: "Dropdown",
  multiselect: "Multi-select",
  rating: "Rating",
  date: "Date",
};

export function typeLabel(type: QuestionType): string {
  return TYPE_LABELS[type];
}

export const RATING_LABELS = ["Not rated", "Poor", "Fair", "Good", "Great", "Excellent"] as const;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * "just now" / "6 min ago" / "3h ago" / "2d ago" / "14 Mar".
 */
export function relativeTime(iso: string, now: number = Date.now()): string {
  const elapsed = now - new Date(iso).getTime();
  if (elapsed < 2 * MINUTE) {
    return "just now";
  }
  if (elapsed < HOUR) {
    return `${Math.round(elapsed / MINUTE)} min ago`;
  }
  if (elapsed < DAY) {
    return `${Math.round(elapsed / HOUR)}h ago`;
  }
  if (elapsed < 7 * DAY) {
    return `${Math.round(elapsed / DAY)}d ago`;
  }
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/**
 * Absolute submission date/time for the Individual table.
 */
export function formatSubmittedAt(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Renders one answer for display: option ids resolved to text, ratings as "n / 5".
 */
export function formatAnswer(question: Question, value: Answer["value"] | undefined): string {
  if (!isAnswered(value)) {
    return "—";
  }

  if (question.type === "rating") {
    return `${String(value)} / 5`;
  }

  if (question.type === "date") {
    return formatDate(String(value));
  }

  if (isChoiceType(question.type)) {
    const ids = Array.isArray(value) ? value : [String(value)];
    const texts = (question.options ?? [])
      .filter((option) => ids.includes(option.id))
      .map((option) => option.text);
    return texts.join(", ") || "—";
  }
  return String(value);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
