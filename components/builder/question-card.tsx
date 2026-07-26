"use client";

import { CalendarDays, CircleAlert, Copy, GripVertical, Star, Text, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isChoiceType } from "@/lib/survey";
import { cn } from "@/lib/utils";
import { questionAnchor } from "@/lib/validation";
import type { Option, Question, QuestionType } from "@/types/survey";

export const TYPE_OPTIONS: { value: QuestionType; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "radio", label: "Single choice" },
  { value: "checkbox", label: "Multiple choice" },
  { value: "singleselect", label: "Dropdown" },
  { value: "multiselect", label: "Multi-select" },
  { value: "rating", label: "Rating" },
  { value: "date", label: "Date" },
];

const HINTS: Partial<Record<QuestionType, { icon: typeof Star; text: string }>> = {
  rating: { icon: Star, text: "Respondents pick 1 to 5 stars." },
  date: { icon: CalendarDays, text: "Respondents choose a single date." },
  text: { icon: Text, text: "Free text answer." },
};

const blankOption = (): Option => ({ id: crypto.randomUUID(), text: "" });

/** Choice types always start with at least two rows to fill in. */
export function seedOptions(type: QuestionType, existing?: Option[]): Option[] | undefined {
  if (!isChoiceType(type)) return existing;
  const options = [...(existing ?? [])];
  while (options.length < 2) options.push(blankOption());
  return options;
}

export function QuestionCard({
  question,
  index,
  error,
  onChange,
  onDuplicate,
  onDelete,
}: {
  question: Question;
  index: number;
  error?: string | undefined;
  onChange: (question: Question) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const options = question.options ?? [];
  const hint = HINTS[question.type];

  const patch = (changes: Partial<Question>) => onChange({ ...question, ...changes });

  const setOptionText = (id: string, text: string) =>
    patch({ options: options.map((o) => (o.id === id ? { ...o, text } : o)) });

  return (
    <div
      id={questionAnchor(question.id)}
      className={cn(
        "flex flex-col gap-4 rounded-lg bg-card p-6",
        error ? "shadow-[0_0_0_1px_var(--color-primary)]" : "shadow-xs",
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        {/* B5 turns this into a real drag handle. */}
        <span className="p-0.5 text-muted-foreground/70" title="Reorder (coming with drag & drop)">
          <GripVertical className="h-3.5 w-3.5" />
        </span>
        <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-primary/20 text-[11px] text-primary">
          {index + 1}
        </span>

        <Select
          value={question.type}
          onValueChange={(type: QuestionType) => {
            // Switching away from a choice type hides the options but keeps them.
            const seeded = seedOptions(type, question.options);
            onChange(seeded ? { ...question, type, options: seeded } : { ...question, type });
          }}
        >
          <SelectTrigger className="h-9 w-auto min-w-[168px] text-[13px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex-1" />

        <button
          type="button"
          onClick={() => patch({ required: !question.required })}
          title={question.required ? "Make optional" : "Make required"}
          className={cn(
            "rounded-full px-3 py-1 text-xs transition-colors",
            question.required
              ? "bg-primary/20 text-primary"
              : "border text-muted-foreground hover:text-foreground",
          )}
        >
          {question.required ? "Required" : "Optional"}
        </button>

        <Button
          variant="outline"
          size="icon"
          className="h-9 w-9"
          title="Duplicate question"
          aria-label="Duplicate question"
          onClick={onDuplicate}
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-9 w-9"
          title="Delete question"
          aria-label="Delete question"
          onClick={onDelete}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      <Input
        value={question.text}
        onChange={(event) => patch({ text: event.target.value })}
        placeholder="Ask a question"
        aria-label={`Question ${index + 1} label`}
        className="h-11 text-[15px]"
      />

      {isChoiceType(question.type) && (
        <div className="flex flex-col gap-2 pl-10">
          {options.map((option, optionIndex) => (
            <div key={option.id} className="flex items-center gap-3">
              <span
                className={cn(
                  "h-3.5 w-3.5 shrink-0 border border-foreground/30",
                  question.type === "checkbox" || question.type === "multiselect"
                    ? "rounded-[3px]"
                    : "rounded-full",
                )}
              />
              <Input
                value={option.text}
                onChange={(event) => setOptionText(option.id, event.target.value)}
                placeholder={`Option ${optionIndex + 1}`}
                aria-label={`Option ${optionIndex + 1}`}
                className="h-9 flex-1 text-[13px]"
              />
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground"
                title="Remove option"
                aria-label={`Remove option ${optionIndex + 1}`}
                onClick={() => patch({ options: options.filter((o) => o.id !== option.id) })}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <Button
            variant="ghost"
            className="h-8 self-start px-2 text-primary"
            onClick={() => patch({ options: [...options, blankOption()] })}
          >
            + Add option
          </Button>
        </div>
      )}

      {hint && (
        <div className="flex items-center gap-3 pl-10 text-xs text-muted-foreground">
          <hint.icon className="h-4 w-4 text-primary" strokeWidth={1.4} />
          <span>{hint.text}</span>
        </div>
      )}

      {error && (
        <p className="flex items-center gap-2 rounded-sm bg-primary/12 px-3 py-2 text-xs text-primary">
          <CircleAlert className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
