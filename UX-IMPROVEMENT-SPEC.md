# Survey Builder — UX Improvement Spec (Agent Handoff)

This document is a self-contained work order. An orchestrating agent should be able to execute it without access to the conversation that produced it. Behavioral requirements are binding; implementation idioms are adaptable to the environment found.

## 1. Context & Goal

The app is a **survey builder and viewer**: an author creates surveys (7 question types), previews them, shares a link, and reviews collected responses. All persistence is **browser localStorage** — this is a deliberate, accepted constraint, not a defect to fix.

The current implementation works mechanically but has poor UX: no validation, dishonest sharing, preview that pollutes response data, respondents dumped onto the author's dashboard, a duplicated create/edit page pair, and zero empty/loading/error states. This spec turns it into a coherent product.

**Target environment (assume, do not build):** Next.js 16 (App Router), React 19, Tailwind 4, shadcn/ui. Dependency upgrades are already handled elsewhere. `zod`, `react-hook-form`, `recharts`, `sonner`, `next-themes`, `cmdk` (via shadcn `Command`) are available. `@dnd-kit/core` + `@dnd-kit/sortable` must be added (task B5). Test stack (task F4): **Vitest + React Testing Library** for unit/integration, **Playwright** for e2e.

**Component policy (binding):** shadcn/ui — Radix primitives underneath — is the component base. Whenever a shadcn component covers a need, use it; do not hand-roll parallel implementations (dialogs, selects, popovers, tabs, toasts, command palette, etc.). Missing primitives are added via the shadcn CLI, not written from scratch. Hand-rolled UI is acceptable only where no shadcn/Radix component exists for the job (e.g. the star-rating input, dnd sort layer).

**Design source of truth:** a Claude Design handoff bundle (`Survey Platform UI Design-handoff (2)` — the **Quorum** design, v2) accompanies this spec. It contains a complete HTML/CSS prototype (`Quorum.dc.html`) covering every screen and state — dashboard (with search/sort/filter and skeletons), builder (draft/live/unsaved-changes states, undo/redo, pacing control), preview, both respond modes (single page and stepper), thanks, not-found variants, Results (stats, Summary/Individual, CSV, detail dialog), and all dialogs (Share, Update-with-change-list, Discard, Delete) — plus a design-system token set (warm paper/clay palette, Instrument Sans headings, Geist body). Recreate its visuals and copy faithfully; map its `--color-*` / `--font-*` / spacing tokens into the Tailwind/shadcn theme variables rather than hardcoding values. The prototype's _logic_ is demo code — take behavior from this spec, visuals/copy from the design. Where the two disagree on behavior, this spec wins; every such override is listed in §9. The product name in all UI chrome is **Quorum**.

**Explicitly out of scope (do not do):**

- **Visual invention** — do not invent new visual styling; the design bundle owns look and feel. This spec defines _which_ screens, states, and behaviors exist.
- Any backend, API routes, or database. URL-encoded survey sharing. Auth/accounts.
- Dependency upgrades or framework migration work.
- Version history beyond the single draft/published pair. Response filtering/cross-tabs. Configurable rating scales (fixed 1–5). i18n.

## 2. Domain Glossary (canonical language — use in UI copy, identifiers, routes)

| Term                     | Meaning                                                                                                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Survey**               | The artifact an author builds and shares. **Never "Test"** — current UI strings saying "Test" are scaffolding to be removed.                                                 |
| **Question**             | One prompt in a Survey: type (`text`, `radio`, `checkbox`, `singleselect`, `multiselect`, `date`, `rating`), label, `required` flag, and Options for choice types.           |
| **Option**               | One selectable choice of a choice-type Question.                                                                                                                             |
| **Draft**                | The author-facing, always-editable copy of a Survey's content. Persisted continuously by autosave. Never visible to respondents. Exempt from validation.                     |
| **Published (snapshot)** | The respondent-facing copy of content, created only by explicit Publish/Update, which requires the Draft to pass validation. Respondents only ever see a Published snapshot. |
| **Publish / Update**     | The author action that validates the Draft and copies it to the Published snapshot. "Publish" first time, "Update" thereafter.                                               |
| **Display Mode**         | Per-Survey author setting for respondent pacing: `single-page` (all questions, one scroll) or `one-per-page` (stepper).                                                      |
| **Response**             | One respondent's completed submission: Answers + timestamp.                                                                                                                  |
| **Answer**               | The value given for a single Question within a Response.                                                                                                                     |
| **Live**                 | The UI label for a Survey in `published` status (per the design: "Live" tag). Code and data keep saying `published`.                                                         |
| **Results**              | The user-facing name for the responses/analysis view (per the design). The route stays `/survey/[id]/responses`.                                                             |
| **Quorum**               | The product name shown in UI chrome (header logo, "Powered by Quorum" respondent footer).                                                                                    |

## 3. Current-State Defect Inventory

Verify each against the code before fixing; file references are from the pre-upgrade repo and may have shifted.

| #   | Defect                                                                                                                                                             | Evidence                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| D1  | UI says "Test" while the entire domain model says Survey ("Frontend Engineer Test Builder", "Create New Test", "Save Test")                                        | `app/page.tsx:29-33`, `app/create/page.tsx:60-64`                |
| D2  | "Share" copies a link that cannot work for any other person/device — surveys exist only in the author's localStorage; recipients get a bare "Survey not found" div | `lib/survey.ts:39-41`, `app/survey/[id]/page.tsx:27-29`          |
| D3  | Preview and respond are the same page: previewing your own survey saves a real Response into your results                                                          | `app/survey/[id]/page.tsx:37-65`                                 |
| D4  | After submitting, a respondent is redirected to the author's dashboard (`router.push("/")`) — an empty admin screen with a "Create" button                         | `app/survey/[id]/page.tsx:64`                                    |
| D5  | Zero validation on save: empty title, zero questions, empty question text, choice questions with 0 options all save silently                                       | `app/create/page.tsx:52-55`                                      |
| D6  | Required-question errors (red border + message) render on page load, before the respondent touches anything                                                        | `components/survey/question-display.tsx:22-23`                   |
| D7  | `/create` and `/edit/[id]` are ~95% duplicated code                                                                                                                | `app/create/page.tsx` vs `app/edit/[id]/page.tsx`                |
| D8  | README acceptance criterion #3 (in-page Build/Preview toggle with state persisting) is unmet — previewing requires save → navigate home → find card → Preview      | absence                                                          |
| D9  | No unsaved-changes protection; navigating away silently discards work                                                                                              | absence                                                          |
| D10 | No reorder, no duplicate, no keyboard flow in the builder; new questions always type `text` at list bottom; switching to a choice type starts with 0 options       | `components/survey/question-builder.tsx`                         |
| D11 | Respondent sees the author's Share button on the respond page                                                                                                      | `app/survey/[id]/page.tsx:75-78`                                 |
| D12 | Responses page is a flat unsorted list; no aggregation despite README claiming "analysis"; `recharts` installed and unused                                         | `app/survey/[id]/responses/page.tsx`                             |
| D13 | Dashboard cards: no metadata (question/response counts, dates), Delete at equal rank with navigation actions, no empty state, blank headers for untitled surveys   | `components/survey/survey-card.tsx`, `app/page.tsx`              |
| D14 | No loading skeletons; "not found" is an unstyled `<div>`; no 404 page                                                                                              | `app/survey/[id]/page.tsx:27-29`, `app/edit/[id]/page.tsx:69-71` |
| D15 | ~30 vendored shadcn components are unused dead weight                                                                                                              | `components/ui/*`                                                |

## 4. Data Model (Task F1 defines it; all tasks consume it)

```ts
type QuestionType =
  "text" | "radio" | "checkbox" | "singleselect" | "multiselect" | "date" | "rating";

interface Option {
  id: string;
  text: string;
}

interface Question {
  id: string;
  type: QuestionType;
  text: string;
  options?: Option[]; // choice types only
  required: boolean;
}

interface SurveyContent {
  title: string;
  description: string;
  displayMode: "single-page" | "one-per-page";
  questions: Question[];
}

interface Survey {
  id: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO, touched by autosave
  status: "draft" | "published";
  draft: SurveyContent; // always present, always editable
  published?: SurveyContent; // snapshot; present iff status === 'published'
  publishedAt?: string; // ISO
}

interface Answer {
  questionId: string;
  value: string | string[] | number;
}

interface SurveyResponse {
  id: string;
  surveyId: string;
  answers: Answer[];
  submittedAt: string; // ISO
}
```

**Migration:** on first read, any legacy record (flat `{ id, title, description, questions, createdAt }`) is converted in place to the new shape with `status: 'published'`, `draft` and `published` both set to the legacy content, `displayMode: 'single-page'`. Legacy responses need no migration.

**Invariant (the point of the whole model):** respondents only ever read `survey.published`. Nothing on the respond path may read `draft`.

## 5. Routes

| Route                    | Purpose                                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`                      | Dashboard (author)                                                                                                                                           |
| `/edit/[id]`             | Builder — the only authoring surface. "New Survey" **creates an empty draft record immediately** and navigates here (no separate `/create` page; delete it). |
| `/survey/[id]`           | Respond page (share-link destination). Renders **published snapshot only**.                                                                                  |
| `/survey/[id]/responses` | Responses (author)                                                                                                                                           |

## 6. Work Items

Each task: ID, dependencies, behavior spec, acceptance criteria (AC). An orchestrator can hand any task to a sub-agent along with §1–§5 of this doc.

---

### F1 — Data layer & domain model rework

**Depends on:** nothing. **Priority:** P0 (foundation)

Implement §4 types and rewrite `lib/survey.ts`: CRUD on the new shape, legacy migration on read, `createDraftSurvey()` returning a persisted empty draft, `publishSurvey(id)` (copy draft→published with blank-text option rows stripped, set status/publishedAt), `discardDraftChanges(id)` (copy published→draft), `deleteSurvey(id)` **cascades — removes the survey and all its responses** (today they orphan in storage; the design's delete dialog already promises this: "…and N responses will be removed"), response CRUD otherwise unchanged, `generateShareableLink` unchanged mechanically. All storage access stays behind this module.

**AC:**

- Legacy localStorage records load without error and behave as published surveys.
- `publishSurvey` on a draft with blank option rows persists a published snapshot without them; the draft keeps them.
- Deleting a survey removes its responses from storage too.
- No component outside `lib/survey.ts` touches `localStorage` directly.

---

### F2 — Validation schema

**Depends on:** F1. **Priority:** P0

A zod schema for _publishable_ `SurveyContent`:

- `title`: required, non-empty after trim.
- `questions`: min 1.
- Each question: `text` required, non-empty after trim.
- Choice-type questions (`radio`, `checkbox`, `singleselect`, `multiselect`): **≥ 2 options with non-empty text**. Blank option rows **never block** — they're typing debris, stripped from the published snapshot at publish time (the draft keeps them). _(Decision override: the design prototype's "One option is still blank" blocking error is NOT implemented.)_
- Rating fixed 1–5; date needs no extra rules.
- Error copy per the design: "Give the survey a title before publishing." / "Add at least one question." / "This question needs a label." / "Give respondents at least two options."

Schema errors must carry enough addressing (question id / option id) to render inline at the offending field. **Autosave never validates. Only Publish/Update runs this schema.** The respond page reuses the required-answer check (an answer for every `required` question; empty string / empty array / undefined = unanswered).

**AC:**

- A draft with one radio question holding one non-empty and three empty options fails with the "at least two options" error targeted at that question; two filled + one blank row **passes**, and the published snapshot contains exactly the two filled options.
- Whitespace-only title fails.
- Programmatic mapping exists from each error to a field anchor (for scroll-to-first-error).

---

### F3 — Terminology & dead-weight sweep

**Depends on:** nothing. **Priority:** P0. **Parallel-safe.**

Replace every user-visible "Test" with "Survey" (D1). Build the app shell per the design: sticky translucent header with the **Quorum** logo mark (click → dashboard), breadcrumb crumb, theme toggle, and route-contextual actions (dashboard: "New survey"; builder/results per B1/A1). Load the design's fonts (Instrument Sans for headings, Geist for body) and map the design bundle's tokens (`--color-*`, spacing, radii, shadows — both light and dark sets) into the Tailwind/shadcn theme variables.

**Dark/light mode (shadcn best practice):** mount `next-themes` `ThemeProvider` in the root layout with `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`; add `suppressHydrationWarning` to the `<html>` element. The toggle is the design's **binary sun/moon icon button** (header; plus the small variant beside the respond-page progress bar) — it flips light↔dark and persists; before any manual choice the theme follows the system. Anything rendering non-token colors must use the theme CSS variables so it themes correctly (relevant to A1's summary bars — no hardcoded hex). Delete unused `components/ui/*` files (keep only what the final feature set imports — **`command.tsx` is used by B9, keep it**; do the prune last within the task, or verify with the compiler). Delete `/create` route (superseded by B1; coordinate — if B1 isn't merged yet, leave `/create` as a thin redirect to the new-draft flow).

**AC:**

- `grep -ri "test" app/ components/` returns no user-visible product copy (test tooling/config aside).
- Build passes with pruned components.
- OS in dark mode → app loads dark with no white flash; manual toggle to Light persists across reload and tabs; System follows OS changes live.

---

### F4 — Test harness

**Depends on:** nothing. **Priority:** P0 (foundation). **Parallel-safe.**

Set up **Vitest + React Testing Library** (jsdom, `npm test`) and **Playwright** (`npm run test:e2e`, chromium is enough, dev-server fixture, per-test localStorage isolation). Add an npm script that runs both. Keep config minimal — no coverage thresholds, no CI matrix; this is a single-dev project.

**AC:**

- One example unit test and one example e2e test pass from a clean checkout with the documented commands.
- Playwright tests can seed/clear localStorage per test.

---

### B1 — Unified builder with Build/Preview toggle

**Depends on:** F1. **Priority:** P1

One builder at `/edit/[id]`, replacing the duplicated create/edit pages (D7, D8). "New Survey" (dashboard/header) calls `createDraftSurvey()` then navigates to `/edit/[id]` — no intermediate form.

- **Layout per the design:** sticky translucent header — Quorum logo (click → dashboard), breadcrumb crumb with the survey title, theme toggle, autosave indicator with pulse dot (B2), **Edit/Preview segmented control**, "Results" button, primary Publish/Update button (B3). Plus a **sticky footer bar**: meta line ("N questions · Draft — only you can see this" / status note), publish-issue count when invalid ("N things to fix before publishing"), Preview and Publish buttons.
- Title and description are inline transparent inputs at the top of the canvas (placeholder "Untitled survey" / "Add a short description — respondents see this first"), not boxed form fields.
- **Preview** renders the **in-memory draft** — including not-yet-autosaved keystrokes — using the same question-rendering components as the respond page, inputs live but **nothing persisted**, under the design's banner (dirty-aware, v2): clean → "Preview — exactly what respondents see. Answers here are not recorded."; dirty → "Preview of your draft — respondents still see the version published {relative}." Both with a "Back to editing" action. The submit button stays visible, labeled "Submit (disabled in preview)"; clicking it toasts "Preview only — nothing was recorded". Toggling back loses no state.
- Builder edits `survey.draft` only. Status shows as a Draft/Live tag; "unsaved changes" state per B3.
- Empty question list → the design's dashed "No questions yet" placeholder card.
- Missing id → real not-found page (R3).

**AC:**

- Type a new question label, switch to Preview without any save: the new label renders; localStorage unchanged until autosave ticks; no Response records are ever created from Preview.
- `/create` route no longer exists; New Survey lands in the builder with an empty draft already persisted.
- No duplicated builder page remains.

---

### B2 — Heartbeat autosave

**Depends on:** B1. **Priority:** P1

While the draft is dirty, autosave persists it on a ~2s heartbeat; also flush on field blur, on navigation away, and on `visibilitychange`/`pagehide`. Indicator in the builder header cycles "Saving…" → "Saved · just now" (relative time thereafter). Autosave writes `draft` + `updatedAt` only — never touches `published`. No unsaved-changes dialog anywhere (autosave supersedes it, D9).

**AC:**

- Stop typing; within ~2–3s localStorage holds the change and the indicator reads Saved.
- Hard-refresh mid-edit: at most the final ~2s of typing is lost.
- Autosaving an invalid draft (e.g., empty title) succeeds silently — no validation errors appear from autosave.

---

### B3 — Publish / Update flow

**Depends on:** F2, B1, B2. **Priority:** P1

Button label: **Publish** (status `draft`) / **Update** (status `published`, draft ≠ published). Clicking runs the F2 schema against the draft:

The design (v2) fully implements this model — follow it:

- **Dirty detection is content-diff, not a flag:** "unsaved changes" means the draft differs from the published snapshot. Compute a human-readable change list per the design's `diff`: "Title changed", "Description changed", "Respondent flow changed", "Added/Edited/Removed '{question}'", "Questions reordered". Manually reverting an edit clears the dirty state by construction.
- **Header states (per the design):** Draft tag; "Live" tag when published-and-clean; "Live · N unpublished edits" chip when dirty. Footer meta is state-aware: "Draft — nothing is collected until you publish" / "Editing your draft — respondents still see the version published {relative}" / "Respondents see this version, published {relative}".
- **Primary button:** "Publish" (draft) / "Update live version" (dirty) / "Share link" (clean & live).
- **Fail (Publish or Update):** button stays enabled — dimmed per the design but clickable; clicking switches to Edit mode if needed, renders inline errors at each offending question card (accent-ringed card + message row), shows the footer issue count ("N things to fix before publishing") and a matching toast, and scrolls to + focuses the first error. Errors also appear per-field on blur _after_ first attempt (touched-field semantics) and clear as fixed. **No error styling before the first attempt or field-blur-after-touch.**
- **Publish (pass):** draft copied to `published` (blank option rows stripped), status/`publishedAt` set, toast "Published — respondents see this version", and the **Share dialog (R2) opens automatically**.
- **Update (pass):** opens the design's **Update dialog** — "Publish these changes?" with the change list — confirm ("Update live version") re-snapshots and toasts "Live version updated"; "Keep editing" cancels.
- **Discard changes** (footer ghost button, dirty only): the design's confirm dialog ("Your draft goes back to the live version published {relative}. N unpublished edits will be lost."), then `discardDraftChanges` + toast "Draft reverted to the live version". Discard is undoable via B8 — soften the dialog's "this can't be undone" claim accordingly (§9).

**AC:**

- Fresh builder session shows zero validation styling until Publish is clicked.
- Failed publish scrolls to first invalid field with a specific message.
- After Publish, editing the title shows the "Live · 1 unpublished edit" chip; respond page still shows the old title until Update; the Update dialog lists "Title changed"; Discard reverts the draft to the published snapshot and clears the chip.
- Undoing the edit (⌘Z) also clears the chip — dirty is derived from content, not from an edit-happened flag.

---

### B4 — Builder ergonomics

**Depends on:** B1. **Priority:** P1

1. **Typed insertion (per the design):** a persistent "Add a question" row of 7 type buttons ("+ Text", "+ Single choice", …) below the question list — no menu; the question is created as that type. Type labels per the design: Text, Single choice, Multiple choice, Dropdown, Multi-select, Rating, Date.
2. **Autofocus:** new question → its text input focused; new option → its input focused.
3. **Option keyboard flow:** Enter in an option input commits and appends+focuses the next option; Backspace in an _empty_ option input removes it and focuses the previous.
4. **Choice-type seeding:** creating or switching a question to a choice type with < 2 options seeds empty option rows up to 2 (the design prototype does exactly this). Switching _away_ to text/date/rating hides but does not delete existing options (restored if switched back within the session) — _deliberate deviation: the prototype destructively clears them; keep them, it's invisible in the UI either way._
5. **Duplicate question:** button on each card; deep copy, fresh ids, inserted directly below, suffix " (copy)" on the label.
6. **Required toggle, delete question:** required is a clickable tag chip ("Required" accent / "Optional" outline, per the design), not a switch. Delete gets no confirm (autosave + small blast radius) — instead the design's action toast ("Question removed" + Undo, ~5s; v2 wires it to undo exactly as specced). The toast's Undo invokes the B8 history stack (one shared undo mechanism); if B8 is cut, the toast restores the deleted question directly.
7. **Question-card anatomy (per the design):** drag handle, numbered chip, type select, spacer, Required/Optional chip, duplicate and delete icon buttons; question-text input; options list with shape-correct markers (circle for single, square for multi) and per-type helper hints ("Respondents pick 1 to 5 stars." / "Respondents choose a single date." / "Free text answer.").

**AC:**

- Keyboard-only: add a radio question, type label, Enter through 3 options, toggle required — no mouse needed after the type menu.
- Duplicating a 4-option checkbox yields an independent copy (edits don't cross-affect).
- Switching text→radio shows 2 empty option rows immediately.

---

### B5 — Drag-and-drop question reorder

**Depends on:** B1. **Priority:** P1. **New dependency:** `@dnd-kit/core` + `@dnd-kit/sortable`.

Drag handle on each question card; vertical sorting with drop indicator; keyboard sensor enabled (dnd-kit's built-in: focus handle, Space to lift, arrows to move, Space to drop) — this covers accessible reordering, so **no separate up/down buttons**. Reorder marks the draft dirty (autosave persists).

**AC:**

- Drag question 5 to slot 2; order persists after reload.
- Reorder completes via keyboard alone.
- Preview reflects new order immediately.

---

### B6 — Display Mode setting

**Depends on:** B1 (uses R1's renderer for preview fidelity). **Priority:** P1

A per-survey control in the builder, designed in v2: a segmented control under the title/description labeled "How respondents move through the survey" — "All questions on one page" (default) / "One question at a time". Stored on `SurveyContent.displayMode` (so it versions with publish like everything else — the design's Update diff even reports it as "Respondent flow changed"; the prototype calls the field `pace: 'all' | 'single'`, this spec's `displayMode` is the same thing). Preview honors the draft's mode.

**AC:**

- Toggling the mode in Build and switching to Preview shows the corresponding respond experience.
- Mode changes ride the draft→publish pipeline (respondents see the old mode until Update).

---

### B7 — Keyboard shortcuts & focus management

**Depends on:** B1, R1 (publish shortcut wires up when B3 lands). **Priority:** P1

**Builder shortcuts** (active on `/edit/[id]`, suppressed while a dialog is open):

- `Cmd/Ctrl+Enter` — Publish / Update (same handler and validation path as the B3 button).
- `Cmd/Ctrl+P` — toggle Build/Preview (preventDefault on the browser print default).
- `Cmd/Ctrl+Shift+A` — add question (opens the B4 type menu).

**Respond-page keys:**

- `one-per-page` mode: `Enter` advances (same gating as Next); arrow keys move radio selection (Radix RadioGroup native); star rating is keyboard-operable — arrows set 1–5, digit keys `1`–`5` jump directly.
- `single-page` mode: no takeover of Enter (it must not submit from a text field accidentally); standard tab order only.

**Focus management rules:**

- Failed publish/submit: focus moves to the first invalid field (not just scrolled to).
- Toggling to Preview focuses the preview heading; back to Build restores focus to the previously focused control where feasible.
- `one-per-page` step change: focus moves to the new step's input.
- Shortcut discovery: shortcuts listed in button tooltips (e.g. "Publish ⌘↩") and in the B9 command palette rows.

**AC:**

- `Cmd+Enter` on an invalid draft shows the same inline errors as clicking Publish and focuses the first invalid field.
- In one-per-page mode a rating question is answerable and advanceable without a pointer.
- No shortcut fires while the delete-survey confirm dialog is open.

---

### B8 — Undo/redo in the builder

**Depends on:** B1. **Priority:** P1

`Cmd/Ctrl+Z` undo, `Cmd/Ctrl+Shift+Z` redo, scoped to the builder route, operating on the **draft** state. The v2 design provides the visuals and placement: two icon buttons in the builder header (⌘Z / ⇧⌘Z tooltips, dimmed at stack ends) and the keyboard handler. **Take the history semantics from this spec, not the prototype** — the prototype pushes a history entry on every keystroke (cap 40, whole-list snapshots), which makes ⌘Z undo one character at a time; ship the grouped model below instead:

- App-level history of draft snapshots. The builder intercepts undo/redo globally within the route (preventDefault on native input undo) — grouping makes this feel native: consecutive text edits to the same field collapse into one entry (boundary = ~800ms idle or field blur); each structural operation (add/delete/duplicate/reorder question, option add/remove, type change, required toggle, display-mode change, discard-changes) is one entry.
- Redo stack clears on any new edit. History is in-memory only (a reload keeps the autosaved draft but not the history — acceptable). Cap ~100 entries.
- Undo/redo mark the draft dirty, so B2 autosave persists the restored state.
- **Not undoable:** Publish/Update (a lifecycle action, not a draft mutation). **Undoable:** Discard changes (it is a draft mutation).
- Header shows undo/redo buttons (disabled at stack ends) with shortcut tooltips.

**AC:**

- Type a title, add a question, delete it: first `Cmd+Z` restores the question, second reverts the title as one step (grouped), `Cmd+Shift+Z` replays both.
- Undo after autosave: the restored state is what persists on the next heartbeat.
- Publish, then `Cmd+Z`: the published snapshot is untouched; only draft edits revert.

---

### B9 — Command palette

**Depends on:** B1 (navigation targets), enriched as B3/B4/R2 land. **Priority:** P1

`Cmd/Ctrl+K` opens a global command palette. **Implementation: shadcn `<CommandDialog>`/`<Command>` (cmdk).** This was evaluated, not defaulted to: cmdk remains the maintained de-facto standard for React command palettes and is what shadcn wraps — alternatives (kbar, react-cmdk) are unmaintained. It also satisfies the component policy in §1.

Actions, grouped, fuzzy-searchable:

- **Navigate:** Dashboard · open survey by title (lists all surveys) · Responses for current/named survey.
- **Create:** New survey (creates draft + jumps to builder).
- **Builder context** (only when in builder): Publish/Update · Toggle Build/Preview · Add question → submenu of the 7 types · Copy share link (published only) · Discard draft changes.
- Each row shows its keyboard shortcut where one exists (B7).

**AC:**

- `Cmd+K` from the dashboard, typing part of a survey title, Enter → lands in that survey's builder.
- Builder-context actions are absent from the palette on non-builder routes.
- Palette works with keyboard only and is closed by `Esc`.

---

### R1 — Respond flow

**Depends on:** F1, F2. **Priority:** P1. **Parallel with B-track.**

Rebuild `/survey/[id]` as a **respondent-only** page:

- Renders `survey.published` **only**. Survey exists but `status === 'draft'` or no snapshot → the design's "This survey isn't accepting responses" page ("The author hasn't published it yet, so there's nothing to answer here. Check back once they share the link."). Survey id unknown → not-found page (R3). (D2 honesty: these pages also cover the someone-else's-device case.) Author-peeking at an unpublished survey gets the same page with a "Back to the editor" action.
- **No author chrome**: no Share button (D11), no header links into the builder. Title, description, questions, submit; "Powered by Quorum" footer and a small theme toggle beside the progress readout (both per the design). **Author-peek exception (per the design):** when the _author_ opens the respondent view from inside the app ("Open respondent view" in the Share dialog / Results), show the banner "You're viewing the live respondent link. A submission here is recorded like any other." with an "Exit respondent view" action returning whence they came. Real share-link visitors never see it.
- **Both display modes:**
  - `single-page` (fully designed): all questions as numbered cards, one scroll; sticky progress bar with "3 of 8 answered" and percent readout. On failed submit, additionally show the design's **error summary banner** above the questions ("N required questions still need an answer / Required questions are marked below.").
  - `one-per-page` (designed in v2 as the stepper): one question card per step; Back (disabled-looking at step 1) and a primary button labeled "Next question" (with arrow) or, on the last step, "Submit response". Next is blocked on an unanswered _required_ question — inline error + toast "Answer this question to continue", only after the attempt; navigating clears the error state. Progress is position-based: "Question 3 of 8" + percent. Answers retained when navigating Back.
- **Error timing** (D6): no required-question errors until submit attempt (single-page) or per-step Next attempt (one-per-page). On failed submit: inline errors + scroll to first.
- **Post-submit** (D4): response saved, then the design's in-place **thanks screen** ("Thanks — that's in." / "Your answers were recorded for '{title}'. You can close this tab."), no redirect. "Submit another response" resets the form. The prototype's "Back to my surveys" button appears **only in author-peek mode** — never for real respondents (§9).
- **Question inputs per the design:** text = multiline textarea; radio/checkbox = full-row selectable cards with shape-correct markers; single select = dropdown with "Choose an option…" placeholder; **multi-select = toggle chips** with hint "Pick as many as apply."; date = native date input; rating = 1–5 stars with live label ("Not rated" / Poor / Fair / Good / Great / Excellent). Required marker: asterisk by the question text.

**AC:**

- Draft-only survey's link shows "not accepting responses"; unknown id shows not-found; neither renders draft content.
- Fresh load of a survey with required questions shows zero error styling.
- one-per-page: Next on an unanswered required question is blocked with an inline message; Back preserves entered answers.
- Submit lands on confirmation; localStorage holds exactly one new Response; browser Back does not resubmit.

---

### R2 — Share affordance

**Depends on:** F1 (status), R1 (target page). **Priority:** P1

**Share dialog per the design**: modal with title "Share this survey", a readonly link input, a Copy button (label flips to "Copied", plus toast "Link copied to clipboard"), an "Open respondent view" action (author-peek, R1), and Done. Opens from: the dashboard card's "Share link" action (published only), the Results header's Share button, and **automatically after a successful first Publish** (B3). The v2 body copy is already honest — ship it verbatim: "Anyone using this browser can respond, and answers land in your Results tab. Surveys are stored locally, so the link won't open on other devices." The link itself is origin-based (`{origin}/survey/{id}`) — the prototype's `quorum.app/s/…` URL is demo fiction.

**AC:**

- Draft surveys expose no share dialog from the dashboard; the builder's pre-publish state pushes to Publish instead.
- The dialog body includes the device-local caveat; nothing anywhere claims cross-device sharing works.

---

### R3 — Loading, not-found, and error states

**Depends on:** F1. **Priority:** P1. **Parallel-safe.**

- Skeleton loading states for dashboard, builder, respond/preview, and Results — all four are designed in v2 (pulse blocks matching each layout). localStorage is sync, but hydration gates rendering — skeletons cover that flash. **Do not replicate the prototype's artificial ~420ms loading delay on every navigation; that's demo theater.** Skeletons show only while genuinely not ready (hydration).
- The design's not-found page ("This survey doesn't exist on this device" / "Quorum keeps surveys in this browser, so a link only opens where it was made. Ask the author to resend it from the device they built it on.") with a "Go to Quorum home" link — used by builder, respond, and Results routes; replaces every bare `<div>Survey not found</div>` / `<div>Loading...</div>` (D14).
- Storage failures (quota, JSON corruption) surface as a toast + non-blank fallback, never a white screen: corrupt records are skipped with a console warning, not app-fatal.

**AC:**

- Unknown ids on all three survey routes show the not-found page.
- Manually corrupting one survey record in localStorage still lets the dashboard list the others.

---

### A1 — Results page: Summary + Individual

**Depends on:** F1. **Priority:** P2. **Parallel-safe.**

User-facing name: **Results** (route stays `/survey/[id]/responses`). Layout per the design (D12):

- **Header:** status tag (Live/Draft), subtitle ("Collecting since {date}" / "No responses yet"), survey title, then a **stats row of three tiles**: Responses (count + "Latest {relative}"), Completed (% of responses answering all required questions), Questions (count + "N required").
- **Tabs** (segmented control): **Summary** (default) and **Individual**, plus "Export CSV" (S1, when responses exist) and an "Open respondent view" ghost action (author-peek, R1).
- **Summary:** one card per question, survey order (use published content; fall back to draft for never-published), each with meta "type · N answered". Choice questions: per-option horizontal bars sorted by count desc, value "count · %", width scaled to the max option. Rating: large average ("4.2 average of 5") + 5→1 star distribution bars. Text/date: scrollable list of raw answers. Questions with no answers: "No answers to this question yet."
  Bars may be plain styled markup (as the design prototype does) or recharts — implementer's choice; either way, match the design's look exactly (thin rounded bars, accent fill, count-scaled opacity) without chart chrome (no axes, gridlines, legends — that would be overkill here), and use theme tokens so both modes work. There is no separate "No answer" bucket; the "N answered" meta carries that information.
- **Individual:** a table — Respondent N (newest first, counting down) · Submitted (absolute stamp) · Completed ("5 of 6", "· required missing" when incomplete) · View. Row click opens the design's **detail dialog** listing every question with its answer or "Not answered", with prev/next navigation and an "N of M" position readout (v2), dimmed at the ends.
- **Empty state** (per the design, replaces the tabs' content): draft → "This survey is still a draft / Publish it to get a shareable link." with "Open the editor"; published → "No responses yet / The link is live. Share it and answers will appear here as they arrive." with "Copy share link".
- Answers reference question/option **ids**; ids no longer present (question deleted since publish) render under "(deleted question)" rather than disappearing.

**AC:**

- 3 responses to a radio question show per-option counts summing to 3, sorted desc, with percentages.
- Completed % counts only responses answering every required question.
- Deleting a question then viewing old responses does not crash; orphaned answers are visible.
- Zero-response state shows the correct draft/published variant.
- Summary bars render correctly in both light and dark mode with no hardcoded colors.

---

### A2 — Dashboard rework

**Depends on:** F1, R2. **Priority:** P2

- **Page header (per the design):** "Surveys" title + one-line pitch ("Build a survey, share one link, and watch the answers arrive. Drafts stay private until you publish."), search input, and a **segmented filter: All / Live / Drafts**.
- **Cards (per the design):** status tag (Live/Draft) + "Edited {relative}" stamp, title, 2-line-clamped description, two stat figures (Responses, Questions), divider, then actions: Edit · Results · "Share link" (published only) · right-aligned **trash icon button**. **Clicking the card body opens the builder.** Delete keeps its confirm dialog, which states the cascade: "'{title}' and N responses will be removed. This can't be undone." _(This replaces the earlier overflow-menu decision — the design's icon button is still visually demoted, and the dialog guards it.)_
- **"New survey" ghost card** (dashed, "+ New survey / Starts as a private draft") at the end of the grid, in addition to the header button.
- **Search, sort & filter (all designed in v2):** client-side, case-insensitive search matching title **and description**; sort select — Newest first (default, by `updatedAt`) / Oldest first / Title A–Z / Most responses; All/Live/Drafts filter chips. They compose. No pagination.
- **Unpublished-edits indicator (v2):** a published card whose draft differs from its snapshot shows "N unpublished edits" beside the Live tag.
- **Empty states (per the design):** no surveys at all → hero card "No surveys yet / A survey starts as a draft. Add questions, preview it as a respondent, then publish to get a shareable link." + "Create your first survey"; search/filter yields nothing → "Nothing matches that" + "Clear search and filters" action.
- Blank titles can't occur for published surveys (F2); drafts with empty titles render as "Untitled survey".

**AC:**

- Card body click → builder; delete only via the trash button + cascade-stating confirm.
- Filter "Drafts" + a search term compose; clearing restores all.
- Empty localStorage shows the hero; a fruitless search shows the no-match state, not the hero.

---

### S1 — CSV export _(stretch — do last, skip under time pressure)_

**Depends on:** A1. **Priority:** Stretch

"Export CSV" button beside the Results tabs (designed in v2; visible only when responses exist). Format per the design: header row = "Respondent", "Submitted", then each published question's text; one row per response — respondent label ("Respondent N", newest-first countdown), ISO `submittedAt`, answers formatted (option ids resolved to text, multi-values joined ", ", rating "n / 5", dates formatted), blanks for unanswered; all fields quoted-escaped. Filename: `{slugified-title}-responses.csv`. Toast "N responses exported".

**AC:** exported file opens in a spreadsheet with correct headers/escaping for answers containing commas, quotes, and newlines; column order matches the published question order.

## 7. Dependency Graph & Execution Waves

```mermaid
graph TD
  F1[F1 Data layer] --> F2[F2 Validation schema]
  F1 --> B1[B1 Unified builder + toggle]
  F1 --> R1[R1 Respond flow]
  F1 --> R3[R3 Loading/not-found states]
  F1 --> A1[A1 Responses Summary+Individual]
  F1 --> A2[A2 Dashboard rework]
  F2 --> B3[B3 Publish/Update]
  F2 --> R1
  B1 --> B2[B2 Heartbeat autosave]
  B1 --> B4[B4 Builder ergonomics]
  B1 --> B5[B5 Drag-and-drop reorder]
  B1 --> B6[B6 Display mode setting]
  B1 --> B7[B7 Keyboard shortcuts & focus]
  R1 --> B7
  B1 --> B8[B8 Undo/redo]
  B1 --> B9[B9 Command palette]
  B2 --> B3
  R1 --> R2[R2 Share affordance]
  R2 --> A2
  A1 --> S1[S1 CSV export]
  F3[F3 Terminology sweep]
  F4[F4 Test harness]
```

**Waves** (tasks within a wave are independent — one sub-agent each; start a wave when all prior-wave dependencies it needs are merged):

| Wave | Tasks                                                          | Notes                                                                   |
| ---- | -------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1    | **F1**, **F3**, **F4**                                         | F1 is the critical path — staff it first. F3 and F4 are fully parallel. |
| 2    | **F2**, **B1**, **R3**, **A1**                                 | All depend only on F1.                                                  |
| 3    | **B2**, **B4**, **B5**, **B6**, **B8**, **B9**, **R1**, **S1** | B-tasks fan out from B1; R1 needs F1+F2; S1 needs A1.                   |
| 4    | **B3**, **B7**, **R2**                                         | B3 = F2+B1+B2; B7 = B1+R1; R2 = R1.                                     |
| 5    | **A2**                                                         | Needs R2's copy-link piece; can start earlier with copy-link stubbed.   |

Parallel-editing caution: B2/B4/B5/B6/B8 all touch the builder core — either serialize them, give each an isolated worktree with a defined merge order (B2 → B4 → B5 → B6 → B8 suggested), or split by file ownership up front. B9 is mostly a global component plus per-route action registries; B7 layers handlers over B-track and R-track output, which is why it sits in wave 4.

**Every wave ends at a checkpoint (§11). Do not start the next wave until the owner has tested and approved.**

## 8. Priorities if Time Runs Short

1. **Never cut:** F1, F2, F4, B1, B3, R1 — the correctness core (validation, draft/publish invariant, honest preview, sane respond flow) plus the test harness. Tests ship _with_ their task (§10) — cutting a task cuts its tests; shipping a task without its tests is not an option.
2. **Cut in order (last first):** S1 → A2 search/sort → B9 (palette) → B7 shortcuts (keep its focus-management rules — those ride along with B3/R1 cheaply) → B8 (undo/redo) → B5 (dnd) → B6 (ship single-page only) → A1 Summary tab (keep Individual).
3. **Never ship:** a respond path that reads `draft`; validation errors before first submit/publish attempt; preview that persists a Response; a respondent redirect to the dashboard; edits-go-live behavior on a published survey; copy that claims share links work on other devices.

## 9. Deliberate Overrides of the Design Prototype (v2)

The v2 design bundle covers every screen and state; all previously tracked gaps are resolved. What remains is a short list of places where the prototype's _demo logic or copy_ is deliberately **not** followed — the spec wins here:

1. **Blank option rows (F2):** the prototype blocks publish with "One option is still blank". Overridden — blank rows never block; they're stripped from the published snapshot at publish time (owner's decision: typing debris shouldn't nag).
2. **Undo granularity (B8):** the prototype records a history entry per keystroke (cap 40). Ship the grouped model instead (consecutive edits to one field collapse; structural ops are single entries; cap ~100).
3. **Discard dialog copy (B3/B8):** the prototype says discard "can't be undone", but discard is a draft mutation and IS undoable via ⌘Z. Soften to "…will be lost." — drop the false claim.
4. **Artificial loading delay (R3):** the prototype fakes ~420ms of loading on every navigation to show off its skeletons. Do not replicate; skeletons appear only while genuinely not ready (hydration).
5. **Share link URL (R2):** `quorum.app/s/…` is demo fiction; real links are `{origin}/survey/{id}`.
6. **Autosave cadence (B2):** the prototype persists synchronously on every change; ship the ~2s heartbeat + flush-on-blur/navigation model.
7. **Error timing nuance (B3):** the prototype only gates errors behind the publish attempt; the spec adds touched-field/blur semantics after the first attempt and scroll-to-first-error focus handling.
8. **No command palette in the design (B9):** intentional — stock shadcn `CommandDialog` restyled by the token mapping.
9. **Prototype `pace` field (B6):** same concept as this spec's `SurveyContent.displayMode`; keep the spec's naming in code.

## 10. Testing Strategy

Tests are written **with the code, in the same task, by the same agent** — not as a later phase. A task is done when its acceptance criteria are encoded as tests at the right level and the whole suite is green. Follow the pyramid; don't test the same behavior at two levels.

**Unit (Vitest)** — pure logic, exhaustive where cheap:

- `lib/survey`: CRUD, legacy migration, `publishSurvey` (snapshot + blank-row stripping), `discardDraftChanges`, cascade delete, share-link building.
- F2 validation schema: every rule and its edge cases (whitespace titles, 1-filled + N-blank options, per-question error addressing).
- B3 change-list diff: added/edited/removed/reordered questions, title/description/flow changes, clean-after-revert.
- B8 history reducer: text-edit grouping boundary, structural ops as single entries, redo-clear-on-edit, cap.
- S1 CSV builder: escaping (commas, quotes, newlines), column order, unanswered blanks.

**Integration (Vitest + React Testing Library)** — component behavior with storage mocked or jsdom-backed:

- Builder: add/duplicate/delete question, option keyboard flow (Enter/Backspace), choice-type seeding, required chip toggle.
- Autosave: heartbeat + flush-on-blur with fake timers; autosave never validates.
- Publish/Update error flow: no errors before first attempt, inline errors + focus after, touched-field clearing.
- Respond: required gating per mode (submit-time vs per-step), answers retained across stepper Back.
- Results: aggregation rendering (counts, percentages, average, orphaned answers), empty-state variants.
- Dashboard: search/sort/filter composition, delete confirm.

**E2E (Playwright)** — golden paths through the real app, one spec each; this is also where drag-and-drop lives (jsdom can't do it):

1. Create → build (mixed question types) → Publish → share dialog → open respond link → answer → thanks → response visible in Results.
2. Preview records nothing (fill inputs in Preview, verify localStorage response count unchanged).
3. Draft/unknown links: not-accepting-responses page and not-found page.
4. The invariant: publish → edit draft → respondent link still shows old version → Update → shows new.
5. Stepper mode end-to-end with required gating.
6. Undo/redo: delete a question, undo via toast and via ⌘Z, redo.
7. Drag-and-drop reorder persists after reload.
8. Dashboard: search + filter + sort compose; delete cascades responses.

Keep suites proportionate — encode the ACs, not every conceivable permutation. When an AC is already covered by a unit test, don't re-prove it in e2e.

## 11. Delivery Pacing — Checkpoint Protocol

Work is delivered **wave by wave** (§7), with a hard stop after each wave for owner verification:

1. **During a wave:** one commit per task, message `feat(<task-id>): <summary>` (e.g. `feat(B3): publish/update flow with change-list dialog`), each commit passing the full test suite. Fix-up commits during review use `fix(<task-id>): …`.
2. **At wave end — STOP.** Do not begin the next wave. Post a checkpoint report:
   - Tasks completed, with commit hashes.
   - **A manual test script for the owner**: numbered steps of what to click and what they should see, per task (e.g. "Publish with an empty title → error appears under the title, page scrolls to it").
   - Test suite status (counts per level) and anything skipped or known-broken.
3. **Owner tests and replies.** Feedback items become `fix(<task-id>)` work executed and re-reported _before_ the next wave starts. Approval (an explicit go-ahead) unlocks the next wave.
4. **Checkpoint scope guide:** Wave 1's checkpoint is a smoke check (app runs, legacy data migrated, shell/theme/harness in place — thin by design); waves 2–5 are full feature checkpoints. If a wave's work is running long, checkpoint early with what's done rather than going dark.
