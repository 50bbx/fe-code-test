# Decisions

How I approached the Survey Builder task, what I chose to build, and what I
deliberately left alone.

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

### Delivery

The build ran in five waves, each ending in a hard stop: a checkpoint report
with commit hashes, a manual test script, and the test-suite status. I reviewed
each wave before the next one started. That pacing is what kept a large plan
honest — every wave was something I had actually clicked through, not just
something that compiled.

Each task landed as its own commit (`feat(B3): …`), except where two tasks were
genuinely the same module and splitting them would have meant inventing
intermediate states that never existed.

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

**Preview records nothing.** Previewing your own survey used to write a real
response into your own results. Preview now renders the in-memory draft through
the same components the respond page uses — live inputs, nothing persisted —
so it stays faithful without polluting the data.

**Validation only runs at publish.** Autosave never validates, so a
half-finished draft is never nagged. Nothing is marked until the author actually
attempts to publish; after that, a field that goes wrong later waits until you
leave it before complaining.

**Blank option rows are debris; duplicate options are a defect.** A blank row is
what typing looks like mid-thought, so it never blocks publishing — it is
stripped from the snapshot instead. Two options a respondent cannot tell apart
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

**Preview mode is a URL parameter, not a nested route.** `?mode=preview` is
reloadable and linkable, which a piece of component state would not be. I chose
a query parameter over a `/edit/[id]/preview` route deliberately: a route change
remounts the builder, which would discard the in-memory undo history and the
pending autosave write. It uses `replace`, not `push`, so Back leaves the
builder rather than walking through every toggle.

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
renderer might disagree. Roughly 205 unit and integration tests and 32
end-to-end tests.

---

## 5. Where I departed from the plan and the design

The design bundle and the spec were inputs, not authorities. Each departure was
a judgement call:

- **No support for the old data model.** The spec asked for a migration from the
  pre-draft/published records. I dropped it: this is a local prototype with no
  real users to carry forward, and the migration was the only reason reading
  storage ever wrote to it. Old records are now simply skipped, with a warning,
  and left in place.
- **No Results button in the builder header.** Reading responses is a different
  job from authoring, and the button sat in a row of editing controls reading as
  one of them. Results is a click away from the dashboard and from the command
  palette.
- **The toast is sonner's, not mine.** I first rebuilt it to match the design's
  bespoke pill, complete with an accent dot. The dot was a pseudo-element on the
  element sonner transforms while dragging, so clicking a toast tore it apart. I
  reverted to sonner's own shape and animations and only pointed its theming
  variables at our tokens. Fighting a library's internals is a bug waiting for a
  version bump.
- **No artificial loading delay.** The design prototype fakes ~420 ms of loading
  on every navigation to show off its skeletons. Skeletons appear only while
  hydration is genuinely pending.
- **The active segmented tab has no outline.** The design's tinted fill is
  enough, and the 1px inset ring I had added could not follow the container's
  rounded, clipped edge.

---

## 6. Trade-offs I accepted

- **localStorage is the whole backend.** This was given, and I did not work
  around it. It bounds everything: no cross-device sharing, no concurrent
  editing, no server-side rendering of survey content, no auth.
- **Undo history is in memory.** A reload keeps the autosaved draft but not the
  history. Persisting it would mean serialising snapshots on every edit, for a
  benefit few people would notice.
- **Results reads whichever content it can find.** It prefers the published
  snapshot, since that is what respondents actually answered, and falls back to
  the draft for a survey that was never published. Answers whose question has
  since been deleted stay visible under "(deleted question)" rather than
  silently disappearing.
- **No pagination or virtualisation anywhere.** At a few hundred surveys or
  responses this is fine, and the constraint that makes it fine — one browser's
  storage — is the same one that caps the scale.
- **The builder header is dense.** It carries a status chip, the save state,
  undo/redo, the mode toggle and the primary action. It fits on one row at
  common widths and wraps gracefully below that; a full redesign of that row was
  not worth the time.

---

## 7. Bugs the process caught

Three worth recording, because each was found by a different mechanism:

- **A survey published with a blank option row was permanently "dirty".** Dirty
  detection compared the raw draft against the snapshot, but publishing strips
  blank rows — so the two could never match again. The diff now compares through
  the same projection publishing applies. Found by writing the change-list tests.
- **The delete dialog read "2 responseswill be removed" in the browser** while
  the unit test asserting that exact sentence passed. SWC trims the leading space
  of a multi-line JSX text chunk that follows an expression; esbuild, which
  Vitest uses, keeps it. Found by an end-to-end test, and a reminder that jsdom
  cannot see this whole class of defect.
- **The command palette blocked the builder route from prerendering.** It reads
  the router from the root layout, which under Cache Components makes the entire
  page dynamic. Found by the production build, not by any test.

---

## 8. If I had more time

- Persist undo history across reloads, and extend it to cover publishing.
- Tighten the design fidelity of the builder header and the density scale.
- Response filtering and cross-tabs on the Results page.
- A real backend. Every honesty caveat in the product exists because there
  isn't one.
