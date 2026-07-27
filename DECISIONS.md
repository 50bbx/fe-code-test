# Decisions

How I approached the Survey Builder task, what I chose to build, and what I
deliberately left alone.

I've given the app a name, Quorum.

---

## TL;DR

- **How I worked.** Three agents in parallel — a dependency upgrade (Next.js 16,
  Tailwind 4, oxlint/oxfmt), a planning session that produced a task-decomposed
  plan and a shared domain dictionary, and a design session. The plan and the
  language live in `UX-IMPROVEMENT-SPEC.md` and `CONTEXT.md`, and everything was
  built against them.
- **What I optimised for**, in order: correctness of the core model, honesty
  about what the product can actually do, then ergonomics, then polish.
- **The central product decision.** A survey is a draft plus a published
  snapshot. Authors edit the draft, respondents read the snapshot, so editing a
  live survey changes nothing until an explicit Update. Validation runs only at
  publish, autosave never nags, and undo groups changes the way a person edits.
- **Honesty over illusion.** Surveys live in one browser's localStorage, so the
  share dialog says so plainly and the dead-end pages distinguish "not on this
  device" from "not accepting responses yet".
- **Engineering.** `lib/survey.ts` is the only file touching localStorage; the
  pure logic — validation, diffing, aggregation, CSV, filtering — sits outside
  React and carries most of the tests. shadcn/Radix throughout, with three
  deliberate hand-rolled exceptions. 205 unit and integration tests plus 32
  end-to-end tests, the latter written autonomously by the agent, which caught a
  JSX whitespace bug no unit test could see.
- **Acceptance criteria: all met**, with one deliberate substitution — responses
  are persisted and surfaced in a Results view with aggregation and CSV export
  instead of being logged to the console.
- **Beyond the brief.** Publish/update versioning with a change list, drag-and-drop
  reordering, a ⌘K command palette, two respondent pacing modes, a Results view,
  a searchable dashboard, light/dark themes, and route-level loading and error
  states.
- **Known trade-offs.** No backend, in-memory undo history, no pagination or
  virtualisation, no Storybook, and a dense builder header. Mobile is usable but
  unpolished.

---

## 1. How I worked

I started by running three agents in parallel, so that the slow, thinking-heavy
work overlapped with the mechanical work.

- **Dependency upgrade.** Next.js 16, Tailwind 4, oxlint and oxfmt. This touched
  no business logic, so it could start immediately and finish while the rest was
  still being planned.
- **Planning.** A Fable 5 agent in Conductor, on its own worktree, running a
  `/grill-with-docs` session. I answered every question it put to me, and asked
  explicitly for a plan that sub-agents could execute — decomposed into tasks
  with stated dependencies, so no single agent needed the whole thing in
  context. The output was a plan plus a shared dictionary of domain terms.
- **Design.** A Claude Design session, to get to a concrete visual language
  faster than I would by hand.

Once the functional requirements were settled, I asked Fable to review the
design against the plan and report conflicts and missing screens. It found
several, so I had it write a prompt to bring the design back into line with the
plan rather than patching either one by hand.

The result is the two documents in this repo, which are the contract everything
else was built against:

- `UX-IMPROVEMENT-SPEC.md` — the work order: tasks, dependencies, acceptance
  criteria, delivery waves.
- `CONTEXT.md` — the ubiquitous language, so the UI copy, the code and the docs
  all use the same words.

I then handed the plan to a Claude Code agent to build.

---

## 2. What I optimised for

The brief says the current UX is intentionally poor and asks for judgement about
what to fix first. I ranked the work in this order:

1. **Correctness of the core model.** A survey builder that quietly corrupts or
   loses work is not worth styling.
2. **Honesty.** Nothing in the product may claim something that is not true —
   most of all the share link, given everything lives in one browser's
   localStorage.
3. **Then** ergonomics, then polish.

Everything below follows from those three.

---

## 3. Product decisions

**A survey is a draft plus a published snapshot.** The author always edits
`draft`; respondents only ever read `published`. Editing a live survey therefore
cannot change what respondents see until an explicit Update. This one decision
removes a whole class of foot-guns, and it is the invariant the respond path is
built around.

**Sharing tells the truth.** Surveys live in localStorage, so a link genuinely
cannot open on another device. Rather than hide that, the share dialog says it
plainly, and the two dead-end pages distinguish "this survey does not exist on
this device" from "this survey is not accepting responses yet". Pretending
otherwise would be the single most damaging thing the product could do.

**Validation only runs at publish.** Autosave never validates, so a
half-finished draft is never nagged. Nothing is marked until the author actually
attempts to publish; after that, a field that goes wrong later waits until you
leave it before complaining.

**Blank option rows are debris; duplicate options are a defect.** A blank row is
what typing looks like mid-thought, so it never blocks publishing — publishing
clears it, from the draft as well as the snapshot, so nothing empty is left
sitting in the editor. Two options a respondent cannot tell apart
are a real problem, so those block, and the message names the offender.
Silently dropping one would change the author's intent invisibly.

**Autosave instead of unsaved-changes dialogs.** A ~2 second heartbeat, plus a
flush when the field is left, the tab is hidden, or the route changes. Nothing
to remember to save and nothing to confirm on the way out. Undo is the safety
net, not a modal.

**Undo groups the way a person thinks.** Consecutive keystrokes in one field
collapse into a single history entry; each structural change is its own. Undoing
a title should not take forty presses.

**Respondents get an ending.** Submitting used to redirect to the author's
dashboard. It now ends on a thanks screen, where a respondent belongs.

---

## 4. Engineering decisions

**All storage sits behind one module.** `lib/survey.ts` is the only file that
touches localStorage. Everything else works with typed domain objects, which is
what makes the draft/published invariant enforceable rather than merely
intended.

**Pure logic lives outside React.** Validation, the change-list diff, results
aggregation, CSV generation and dashboard filtering are plain functions in
`lib/`. They carry the bulk of the test suite and none of them need a DOM.

**Design tokens map onto shadcn's variables.** The design's palette, fonts and
radii were mapped onto the CSS variables shadcn already reads, rather than
standing up a parallel styling system. Components keep their shadcn shapes; I
deliberately did not re-scale the whole system to the design's tighter density,
because the cost of overriding every primitive outweighed the fidelity gained.

**shadcn first, with narrow exceptions.** Dialogs, selects, checkboxes, radios,
the command palette and toasts are all shadcn/Radix. Three things are
hand-rolled, each for a reason: the star rating (native radio inputs behind the
icons, so arrow keys and screen readers work for free), the segmented control
(it is a specific shape the library does not have), and the drag layer (dnd-kit,
which is the maintained choice and brings a keyboard sensor with it).

**Tests follow the pyramid, and each level earns its place.** Exhaustive unit
tests over the pure logic, integration tests over component behaviour, and
end-to-end tests only for golden paths and for what jsdom physically cannot do —
drag and drop, real navigation, and anything where the browser and the test
renderer might disagree. 205 unit and integration tests, and 32 end-to-end
tests across six specs.

The end-to-end suite was written entirely autonomously by the agent. I
specified the golden paths in the plan and reviewed the result, but I neither
wrote nor directed the specs. That independence paid for itself: it caught a
rendering bug no unit test could see, where SWC drops the leading space of a
multi-line JSX text chunk that follows an expression — so a confirmation dialog
read "2 responseswill be removed" in the browser while the unit test asserting
that exact sentence passed under esbuild.

---

## 5. Acceptance criteria

The acceptance criteria are the ones in `README.md`. Taken literally, one
sub-point at a time:

**1. Survey Builder — met.**

- Every question type listed: text input, multiple choice, checkboxes, a 1–5
  rating scale, and a date picker. Two more went in beyond the list — dropdown
  and multi-select — for seven in total.
- Every question takes a custom label.
- Options on choice questions can be added and removed dynamically. Beyond the
  criterion: Enter appends the next option and Backspace removes an empty one,
  so a whole question can be built without reaching for the mouse.

**2. Survey Viewer — met, with one line answered differently.**

- The viewer renders exactly the questions built in the builder, through the
  same components the preview uses, so the two cannot drift apart.
- Every input behaves as asked: free text, one-or-more option selection for
  multiple choice and checkboxes, a 1–5 rating, and a date picker.
- On submission, responses are captured. **They are not logged to the console.**
  The criterion asks for state plus a console log; instead each response is
  persisted with a timestamp and surfaced in a Results view with aggregation,
  per-respondent detail and CSV export. I read the console log as a stand-in for
  "prove the data was captured", and chose to prove it somewhere more useful. It
  is a deliberate substitution rather than an oversight, and adding the log back
  is a one-line change if the literal wording matters.

**3. Toggle Between Views — met.**

- An in-page Edit/Preview control in the builder header, with `⌘P` and a command
  palette entry doing the same thing.
- Survey state survives switching in both directions — including keystrokes
  autosave has not yet written, so nothing is lost mid-sentence. The mode also
  lives in the URL, so a preview can be reloaded or linked.

The per-task acceptance criteria in `UX-IMPROVEMENT-SPEC.md` are my own planning
device rather than the brief's. All of them are met bar one I dropped
deliberately — the migration of pre-draft/published records, in section 7.

---

## 6. Beyond the brief

The brief asks for a builder, a viewer and a toggle. Everything below went on
top, in roughly the order I judged it would matter to someone actually running a
survey.

**Authoring.** Draft/published versioning with an explicit publish and update,
and a change list shown before anything goes live. Publish-time validation with
inline, addressable errors and scroll-to-first-error. Heartbeat autosave.
Undo/redo with history grouped the way a person edits rather than per keystroke.
Drag-and-drop reordering that also works from the keyboard. Question
duplication, a typed insertion row for all seven types, Enter and Backspace flow
through options, and a ⌘K command palette.

**Respondents.** Two pacing modes — every question on one page, or one at a time
with a progress bar and per-step gating. Honest dead-ends for links that cannot
work. A thanks screen instead of a redirect into the author's dashboard. An
author-peek mode, so the author can walk the live link without being mistaken
for a respondent.

**Reading the results.** A Results view with per-question aggregation, a rating
average and distribution, an individual-response table, and a detail dialog that
walks between respondents. CSV export — the only item the plan itself marked as
a stretch goal. A dashboard with search, filter, sort, per-survey counts, an
unpublished-edits indicator, and a delete that states its cascade before doing
it.

**Craft.** Light and dark themes following the system by default. Loading
skeletons, not-found pages and error boundaries on every route. Accessibility
where it is cheap to get right — native radios behind the star rating,
keyboard-operable drag and drop, focus moved deliberately on every mode and step
change. Plus the test suite and toolchain described above.

---

## 8. Trade-offs I accepted

- localStorage is the whole backend.
- Undo history is in memory.
- **Results reads whichever content it can find.** It prefers the published
  snapshot, since that is what respondents actually answered, and falls back to
  the draft for a survey that was never published. Answers whose question has
  since been deleted stay visible under "(deleted question)" rather than
  silently disappearing.
- **No pagination or virtualisation anywhere.** At a few hundred surveys or
  responses this is fine, and the constraint that makes it fine — one browser's
  storage — is the same one that caps the scale.
- **No Storybook.** It would have been the right home for the question types,
  the segmented control and the empty states, and it would have made the visual
  review loop far tighter than screenshotting whole pages. It lost to feature
  work on time. Once integration tests covered those components' behaviour, what
  remained unclaimed was visual review alone, which I did by hand.
- **The builder header is dense.** It carries a status chip, the save state,
  undo/redo, the mode toggle and the primary action. It fits on one row at
  common widths and wraps gracefully below that; a full redesign of that row was
  not worth the time.

---

## 9. If I had more time

- Stop respondents re-submitting. Nothing today prevents a second response
  from the same person — the thanks screen even offers it, which is useful for
  demoing and wrong for a real survey
- Anonymous vs identified surveys
- Custom validation per field. Each question type has
  constraints worth expressing: a date that cannot fall in the past or outside a
  range, minimum and maximum length on text, a minimum number of selections on
  checkboxes
- Persist undo history across reloads, and extend it to cover publishing.
- Tighten the design fidelity of the builder header and the density scale.
- Response filtering and cross-tabs on the Results page.
- A real backend. Every honesty caveat in the product exists because there
  isn't one.
  - Optimistic updates
  - SSR
- Address edge cases:
  - Sonnet toast clashes with the undo redo and it is persisted with navigation
  - Error handling is there but could be better
  - No error is actually displayed when trying to save a survey without
    any question
- Add the ability to put a live survey back to draft
- Improve and polish the mobile layout. App is usable, needs some love.
- Improve the UI of actions on the SurveyCard
