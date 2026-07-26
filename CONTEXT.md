# Ubiquitous Language

## Survey

The artifact an author builds and shares: a titled, described, ordered list of Questions. Canonical term everywhere — UI copy, code identifiers, routes, docs. Never "Test" (the current UI strings saying "Test" are leftover scaffolding to be removed; "test" collides with software testing).

## Question

One prompt inside a Survey. Has a type (text, radio, checkbox, single select, multi select, date, rating), a label, an optional required flag, and — for choice types — Options.

## Option

One selectable choice belonging to a choice-type Question.

## Draft

The author-facing, always-editable copy of a Survey's content. Persisted continuously by autosave; never visible to respondents; exempt from validation.

## Published (snapshot)

The respondent-facing copy of a Survey's content, created only by an explicit Publish/Update action, which requires the Draft to pass validation. Respondents only ever see a Published snapshot. UI label: **"Live"**.

## Results

The user-facing name for the view where an author reads collected Responses (summary and individual).

## Quorum

The product's name, shown in UI chrome. Not a domain concept — surveys are still Surveys.

## Publish / Update

The author's explicit action that validates the Draft and copies it to the Published snapshot. "Publish" the first time, "Update" thereafter.

## Display Mode

A per-Survey setting chosen by the author controlling how respondents move through the Survey: `single-page` (all Questions on one scrolling page) or `one-per-page` (a stepper showing one Question at a time).

## Response

One respondent's completed submission of a Survey: a set of Answers plus a submission timestamp.

## Answer

The value a respondent gave for a single Question within a Response.
