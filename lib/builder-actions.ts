import type { QuestionType } from "@/types/survey";

/**
 * A tiny registry so the globally-mounted command palette can reach the builder's actions. The
 * palette lives above the route in the layout, so a React context cannot span the two.
 */
export interface BuilderActions {
  publish: () => void;
  togglePreview: () => void;
  addQuestion: (type: QuestionType) => void;
  discard: () => void;
  copyShareLink: () => void;
  openResults: () => void;
  /**
   * Read at render time so the palette always sees current values.
   */
  state: () => { primaryLabel: string; canDiscard: boolean; canShare: boolean; surveyId: string };
}

let current: BuilderActions | null = null;
const listeners = new Set<() => void>();

export function setBuilderActions(actions: BuilderActions | null): void {
  current = actions;
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeToBuilderActions(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getBuilderActions(): BuilderActions | null {
  return current;
}
