"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { relativeTime } from "@/lib/format";
import { getSurveyById, publishSurvey, saveDraft } from "@/lib/survey";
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
   * Commits the draft as the published version respondents see: flushes any pending autosave,
   * snapshots the draft, and syncs state to the stored record. Returns that record, or undefined if
   * there's nothing to publish. Not undoable. Callers own the surrounding UI (validation, dialogs,
   * toasts).
   */
  publish: () => Survey | undefined;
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

/**
 * The undo/redo stacks: past states to return to, future states redo re-applies.
 */
interface DraftHistory {
  past: SurveyContent[];
  future: SurveyContent[];
}

/**
 * An in-progress run of edits to one field, collapsed into a single undo step.
 */
interface EditGroup {
  /**
   * Identifies the field being edited; edits sharing it can be grouped.
   */
  key: string;
  /**
   * When the last edit in the run happened (ms), measured against GROUP_MS.
   */
  at: number;
}

/**
 * A draft change buffered in memory, waiting for the autosave timer to write it.
 */
interface PendingSave {
  id: string;
  content: SurveyContent;
}

export function useBuilder(id: string): Builder {
  const [survey, setSurvey] = useState<Survey | null | undefined>();
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  // The live draft — kept in a ref so edits read the latest value synchronously.
  const draftRef = useRef<SurveyContent | null>(null);

  const undoHistory = useRef<DraftHistory>({ past: [], future: [] });

  // The open run of grouped edits (consecutive edits to one field), or null when
  // no run is open.
  const activeEditGroup = useRef<EditGroup | null>(null);

  // The draft change queued for the next autosave, or null when nothing's dirty.
  const pendingSave = useRef<PendingSave | null>(null);

  // Handle for the pending autosave timeout, so it can be cleared/rescheduled.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const loaded = id ? (getSurveyById(id) ?? null) : null;
    setSurvey(loaded);
    draftRef.current = loaded?.draft ?? null;
    undoHistory.current = { past: [], future: [] };
  }, [id]);

  // Write the pending draft to storage now and cancel the timer. No-op when
  // nothing is pending, so it's safe to call on blur, tab-hide, unmount, etc.
  const flush = useCallback(() => {
    // Clear the timer so the next autosave doesn't clobber this one.
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }

    const write = pendingSave.current;
    if (!write) {
      return;
    }

    // Clear the pending save so the next autosave doesn't clobber this one.
    pendingSave.current = null;

    saveDraft(write.id, write.content);
    setSaving(false);
    setSavedAt(new Date().toISOString());
  }, []);

  // Heartbeat: while the draft is dirty, persist it on a ~2s trailing timer.
  const schedule = useCallback(
    (surveyId: string, content: SurveyContent) => {
      pendingSave.current = { id: surveyId, content };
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

  // Updates the draft ref and React state, and restarts the autosave timer. It does not touch the undo/redo stacks — each of
  // edit, undo, and redo updates those itself before calling this.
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

  // Applies a change. Saves the current draft to the undo stack first, so it can
  // be undone. Fast repeated edits with the same groupKey (e.g. typing in one
  // field) are treated as one undo step instead of many. Making an edit also
  // clears anything that was available to redo.
  const edit = useCallback(
    (next: SurveyContent, groupKey?: string) => {
      const previous = draftRef.current;
      if (!previous) {
        return;
      }

      const now = Date.now();
      const continuing =
        groupKey !== undefined &&
        activeEditGroup.current?.key === groupKey &&
        now - activeEditGroup.current.at < GROUP_MS;

      if (!continuing) {
        undoHistory.current.past = [...undoHistory.current.past, previous].slice(-HISTORY_CAP);
      }
      activeEditGroup.current = groupKey === undefined ? null : { key: groupKey, at: now };
      undoHistory.current.future = [];

      applyDraft(next);
    },
    [applyDraft],
  );

  // Ends the current edit group, so the next edit starts a new undo step. Called on
  // blur, so leaving a field finishes its group.
  const endGroup = useCallback(() => {
    activeEditGroup.current = null;
  }, []);

  // Goes back one step: moves the current draft to the redo stack and restores
  // the previous one.
  const undo = useCallback(() => {
    const previous = undoHistory.current.past.at(-1);
    const current = draftRef.current;
    if (!previous || !current) {
      return;
    }
    undoHistory.current.past = undoHistory.current.past.slice(0, -1);
    undoHistory.current.future = [current, ...undoHistory.current.future];
    activeEditGroup.current = null;
    applyDraft(previous);
  }, [applyDraft]);

  // The mirror of undo: shift the next redo state back onto the past stack.
  const redo = useCallback(() => {
    const [next, ...rest] = undoHistory.current.future;
    const current = draftRef.current;
    if (!next || !current) {
      return;
    }
    undoHistory.current.future = rest;
    undoHistory.current.past = [...undoHistory.current.past, current];
    activeEditGroup.current = null;
    applyDraft(next);
  }, [applyDraft]);

  // Owns the commit sequence so callers can't get the ordering wrong: persist the
  // pending draft first (so the snapshot is current), publish it, then sync our
  // state to the returned record.
  const publish = useCallback((): Survey | undefined => {
    flush();
    const result = publishSurvey(id);
    if (result) {
      draftRef.current = result.draft;
      setSurvey(result);
    }
    return result;
  }, [flush, id]);

  return {
    survey,
    edit,
    endGroup,
    publish,
    undo,
    redo,
    canUndo: undoHistory.current.past.length > 0,
    canRedo: undoHistory.current.future.length > 0,
    savedLabel: saving
      ? "Saving…"
      : savedAt
        ? `Saved · ${relativeTime(savedAt)}`
        : "All changes saved",
    flush,
  };
}
