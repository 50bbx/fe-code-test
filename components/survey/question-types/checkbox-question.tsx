"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { Question } from "@/types/survey";

interface CheckboxQuestionProps {
  question: Question;
  value: string[];
  onChange: (value: string[]) => void;
}

// ponytail: module-level constant keeps the default prop referentially stable
const NO_SELECTION: string[] = [];

export function CheckboxQuestion({
  question,
  value = NO_SELECTION,
  onChange,
}: CheckboxQuestionProps) {
  return (
    <div className="space-y-2">
      {question.options?.map((option) => (
        <div key={option.id} className="flex items-center space-x-2">
          <Checkbox
            id={option.id}
            checked={value.includes(option.id)}
            onCheckedChange={(checked) => {
              onChange(checked ? [...value, option.id] : value.filter((id) => id !== option.id));
            }}
            required={(question.required ?? false) && value.length === 0}
          />
          <Label htmlFor={option.id}>{option.text}</Label>
        </div>
      ))}
    </div>
  );
}
