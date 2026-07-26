"use client";

import { useEffect, useRef, type RefObject } from "react";

export interface BuilderShortcuts {
  isEditing: boolean;
  mode: "edit" | "preview";
  undo: () => void;
  redo: () => void;
  handlePublish: () => void;
  switchMode: (next: "edit" | "preview") => void;
  /** The "Add a question" row, whose first button we focus on ⇧⌘A. */
  addRow: RefObject<HTMLDivElement | null>;
}

/**
 * Global ⌘-based builder shortcuts: undo/redo, publish, preview toggle, and
 * jump-to-add. The listener registers once and reads the latest handlers off a
 * ref, so re-renders never re-bind it.
 */
export function useBuilderShortcuts(shortcuts: BuilderShortcuts): void {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) {
        return;
      }
      // Shortcuts stay out of the way while a dialog owns the screen. Match on
      // the open state: Radix keeps a closing dialog mounted through its exit
      // animation, and that must not swallow the next keystroke.
      if (document.querySelector("[role='dialog'][data-state='open']")) {
        return;
      }
      const key = event.key.toLowerCase();

      if (key === "z") {
        event.preventDefault();
        // Undoing behind the preview would silently rewrite a draft you
        // cannot see. History belongs to the editor.
        if (!latest.current.isEditing) {
          return;
        }
        if (event.shiftKey) {
          latest.current.redo();
        } else {
          latest.current.undo();
        }
      } else if (key === "enter") {
        event.preventDefault();
        latest.current.handlePublish();
      } else if (key === "p") {
        event.preventDefault();
        latest.current.switchMode(latest.current.mode === "edit" ? "preview" : "edit");
      } else if (key === "a" && event.shiftKey) {
        event.preventDefault();
        latest.current.switchMode("edit");
        requestAnimationFrame(() => latest.current.addRow.current?.querySelector("button")?.focus());
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
