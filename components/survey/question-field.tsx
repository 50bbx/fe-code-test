"use client";

import { CircleAlert, Star } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { RATING_LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Answer, Question } from "@/types/survey";

type Value = Answer["value"] | undefined;

const rowClasses = (selected: boolean) =>
  cn(
    "flex cursor-pointer items-start gap-3 rounded-md px-4 py-3 text-sm leading-snug shadow-[0_0_0_1px_var(--color-border)] transition-colors",
    selected ? "bg-primary/15 shadow-[0_0_0_1px_var(--color-primary)]" : "hover:bg-foreground/5",
  );

/**
 * One question as a respondent sees it. Shared by the builder's Preview and the
 * respond page, so the two can never drift apart.
 */
export function QuestionField({
  question,
  index,
  value,
  onChange,
  error,
}: {
  question: Question;
  index: number;
  value: Value;
  onChange: (value: Answer["value"]) => void;
  error?: string | undefined;
}) {
  return (
    <div
      id={`answer-${question.id}`}
      className={cn(
        "flex flex-col gap-4 rounded-lg bg-card p-6",
        error ? "shadow-[0_0_0_1px_var(--color-primary)]" : "shadow-xs",
      )}
    >
      <div className="flex items-baseline gap-3">
        <span className="min-w-5 font-heading text-[13px] text-muted-foreground">{index + 1}.</span>
        <div className="flex-1 text-base leading-snug text-pretty">
          {question.text || "Untitled question"}
          {question.required && (
            <span className="ml-[3px] text-primary" title="Required">
              *
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 pl-8">
        <QuestionInput question={question} value={value} onChange={onChange} />
        {error && (
          <p className="mt-1 flex items-center gap-2 text-xs text-primary">
            <CircleAlert className="h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function QuestionInput({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: Value;
  onChange: (value: Answer["value"]) => void;
}) {
  const options = question.options ?? [];

  switch (question.type) {
    case "text":
      return (
        <Textarea
          rows={3}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Type your answer"
          className="resize-y leading-relaxed"
        />
      );

    case "date":
      return (
        <Input
          type="date"
          className="w-[190px]"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      );

    case "radio":
      return (
        <RadioGroup
          value={typeof value === "string" ? value : ""}
          onValueChange={onChange}
          className="gap-2"
        >
          {options.map((option) => (
            <label key={option.id} className={rowClasses(value === option.id)}>
              <RadioGroupItem
                value={option.id}
                className="mt-0.5 border-foreground/30 data-[state=checked]:border-primary"
              />
              <span>{option.text}</span>
            </label>
          ))}
        </RadioGroup>
      );

    case "checkbox": {
      const selected = Array.isArray(value) ? value : [];
      return (
        <div className="flex flex-col gap-2">
          {options.map((option) => {
            const on = selected.includes(option.id);
            return (
              <label key={option.id} className={rowClasses(on)}>
                <Checkbox
                  checked={on}
                  className="mt-0.5 border-foreground/30 data-[state=checked]:border-primary"
                  onCheckedChange={(checked) =>
                    onChange(
                      checked
                        ? [...selected, option.id]
                        : selected.filter((id) => id !== option.id),
                    )
                  }
                />
                <span>{option.text}</span>
              </label>
            );
          })}
        </div>
      );
    }

    case "singleselect":
      return (
        <Select value={typeof value === "string" ? value : ""} onValueChange={onChange}>
          <SelectTrigger className="w-full max-w-[340px]">
            <SelectValue placeholder="Choose an option…" />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {option.text}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );

    case "multiselect": {
      const selected = Array.isArray(value) ? value : [];
      return (
        <>
          <div className="flex flex-wrap gap-2">
            {options.map((option) => {
              const on = selected.includes(option.id);
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    onChange(
                      on ? selected.filter((id) => id !== option.id) : [...selected, option.id],
                    )
                  }
                  className={cn(
                    "rounded-full border px-4 py-2 text-[13px] transition-colors",
                    on
                      ? "border-primary bg-primary/15 text-primary"
                      : "hover:border-primary/60 hover:text-primary",
                  )}
                >
                  {option.text}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">Pick as many as apply.</p>
        </>
      );
    }

    case "rating": {
      const rating = typeof value === "number" ? value : 0;
      return (
        <div className="flex items-center gap-3">
          {/* Native radios: arrow keys and screen-reader semantics come free. */}
          <fieldset className="flex gap-2">
            <legend className="sr-only">Rating out of 5</legend>
            {[1, 2, 3, 4, 5].map((star) => (
              <label key={star} title={`${star} out of 5`} className="cursor-pointer leading-none">
                <input
                  type="radio"
                  name={`rating-${question.id}`}
                  value={star}
                  checked={rating === star}
                  onChange={() => onChange(star)}
                  onKeyDown={(event) => {
                    // Digits jump straight to a score; arrows come free with radios.
                    if (!/^[1-5]$/.test(event.key)) {
                      return;
                    }
                    event.preventDefault();
                    onChange(Number(event.key));
                  }}
                  className="sr-only peer"
                />
                <span className="sr-only">{`${star} out of 5`}</span>
                <Star
                  className={cn(
                    "h-6.5 w-6.5 peer-focus-visible:outline-2 peer-focus-visible:outline-ring",
                    star <= rating ? "fill-primary text-primary" : "text-muted-foreground",
                  )}
                  strokeWidth={1.3}
                />
              </label>
            ))}
          </fieldset>
          <span className="text-[13px] text-muted-foreground">{RATING_LABELS[rating]}</span>
        </div>
      );
    }
  }
}
