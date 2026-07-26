"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { relativeTime } from "@/lib/format";
import { getSurveyById, saveDraft } from "@/lib/survey";
import type { Survey, SurveyContent } from "@/types/survey";

/**
 * The builder's draft state: autosave (B2) and undo/redo (B8) in one place, because both are views
 * onto the same thing — the sequence of draft edits.
 */

export const AUTOSAVE_MS = 2000;
/**
 * Consecutive edits to the same field collapse into one undo entry.
 */
export const GROUP_MS = 800;
const HISTORY_CAP = 100;

export interface Builder {
  /**
   * Undefined = still reading storage, null = confirmed missing.
   */
  survey: Survey | null | undefined;
  /**
   * Applies a draft change. Pass `group` for text-ish edits so consecutive keystrokes in one field
   * collapse into a single undo step; omit it for structural operations, which are always their own
   * entry.
   */
  edit: (next: SurveyContent, group?: string) => void;
  /**
   * Ends the current grouping run — call on blur.
   */
  endGroup: () => void;
  /**
   * Replaces the whole record after a lifecycle action (publish). Not undoable.
   */
  replaceSurvey: (survey: Survey) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  savedLabel: string;
  /**
   * Persists any pending draft immediately.
   */
  flush: () => void;
}

export function useBuilder(id: string): Builder {
  const [survey, setSurvey] = useState<Survey | null | undefined>();
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  const draftRef = useRef<SurveyContent | null>(null);
  const history = useRef<{ past: SurveyContent[]; future: SurveyContent[] }>({
    past: [],
    future: [],
  });
  const group = useRef<{ key: string; at: number } | null>(null);
  const pending = useRef<{ id: string; content: SurveyContent } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const loaded = id ? (getSurveyById(id) ?? null) : null;
    setSurvey(loaded);
    draftRef.current = loaded?.draft ?? null;
    history.current = { past: [], future: [] };
  }, [id]);

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const write = pending.current;
    if (!write) {
      return;
    }
    pending.current = null;
    saveDraft(write.id, write.content);
    setSaving(false);
    setSavedAt(new Date().toISOString());
  }, []);

  // Heartbeat: while the draft is dirty, persist it on a ~2s trailing timer.
  const schedule = useCallback(
    (surveyId: string, content: SurveyContent) => {
      pending.current = { id: surveyId, content };
      setSaving(true);
      if (timer.current) {
        clearTimeout(timer.current);
      }
      timer.current = setTimeout(flush, AUTOSAVE_MS);
    },
    [flush],
  );

  // Leaving the tab, or the route, must not lose the last couple of seconds.
  useEffect(() => {
    const onHide = () => flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      flush();
    };
  }, [flush]);

  const applyDraft = useCallback(
    (content: SurveyContent) => {
      draftRef.current = content;
      setSurvey((current) => {
        if (!current) {
          return current;
        }
        schedule(current.id, content);
        return { ...current, draft: content };
      });
      rerender();
    },
    [schedule],
  );

  const edit = useCallback(
    (next: SurveyContent, groupKey?: string) => {
      const previous = draftRef.current;
      if (!previous) {
        return;
      }

      const now = Date.now();
      const continuing =
        groupKey !== undefined &&
        group.current?.key === groupKey &&
        now - group.current.at < GROUP_MS;

      if (!continuing) {
        history.current.past = [...history.current.past, previous].slice(-HISTORY_CAP);
      }
      group.current = groupKey === undefined ? null : { key: groupKey, at: now };
      history.current.future = [];

      applyDraft(next);
    },
    [applyDraft],
  );

  const endGroup = useCallback(() => {
    group.current = null;
  }, []);

  const undo = useCallback(() => {
    const previous = history.current.past.at(-1);
    const current = draftRef.current;
    if (!previous || !current) {
      return;
    }
    history.current.past = history.current.past.slice(0, -1);
    history.current.future = [current, ...history.current.future];
    group.current = null;
    applyDraft(previous);
  }, [applyDraft]);

  const redo = useCallback(() => {
    const [next, ...rest] = history.current.future;
    const current = draftRef.current;
    if (!next || !current) {
      return;
    }
    history.current.future = rest;
    history.current.past = [...history.current.past, current];
    group.current = null;
    applyDraft(next);
  }, [applyDraft]);

  const replaceSurvey = useCallback((next: Survey) => {
    draftRef.current = next.draft;
    setSurvey(next);
  }, []);

  return {
    survey,
    edit,
    endGroup,
    replaceSurvey,
    undo,
    redo,
    canUndo: history.current.past.length > 0,
    canRedo: history.current.future.length > 0,
    savedLabel: saving
      ? "Saving…"
      : savedAt
        ? `Saved · ${relativeTime(savedAt)}`
        : "All changes saved",
    flush,
  };
}
