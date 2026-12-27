---
name: technical-design
description: Make the high-level technical decisions for a software project (a feature, service, data pipeline, model or internal tool) and keep them made. Reads what the project already knows, confirms the scope on one page, draws the system one step at a time, settles each decision with its options and trade-offs, and carries each settled decision into the repository as a record, then a rule, then a check. Produces a technical design document (TDD, tech spec, design doc, RFC; not test-driven development) as one page, on a short "spec" path or a "full" path that adds one drawing walked stop by stop. Use for "design X before we build it", "how should we build or host X", "help me decide between A and B for X", "walk me through the design of X", "write a tech spec or design doc for DEMO-1234", "turn this decision into a rule", or bringing an existing design up to date. Not for a quick answer in chat, comments on someone else's document, a PRD, roadmaps, slide decks, Figma mockups, visual or UI design, or code review.
---

# Technical design

A design is a set of decisions. The page shows them and takes comments. A decision that
never reaches the repository is argued again by the next person or agent.

The **author** runs this skill. The **decider** settles the design. If the record does not
name the decider, ask.

**Scan** is the page as one document: the whole drawing once, a small picture under a title where it shows something
new, and a contents list. **Scroll** is the drawing walked stop by stop. A
**stop** is one change of the picture with its text. The **register** lists every decision
and its state. A **never-default** question is one the project has reserved: nobody picks an
answer for it. A **house** is an organization with its own look and rules.

## The steps

The first reply says the skill is in use, names the path with one reason, and lists that
path's steps as the session's task list. Each step ends in something the decider can see. A step
with nothing shown was skipped.

Pictures are for the decider's reaction. Build each step on stated defaults, show it and go
on to the next. Stop only when the decider must pick between pictures or has moved a box.
Going back a step is normal: say which.

From step 4, show each step on the design's one private page. Every publish runs `check --publish`
(the engine's checks, then the house's guards; about ten seconds) and the quick list
(`references/review.md`, sections 1, 3, 4 and 5). Where Chrome is missing, run `check` alone, run the
house's guards by hand, and say in the reply that the page was not checked in a browser. With no tool to publish a page, say so and give the built file.

| # | Step | Path | Who | What the decider sees | Open |
|---|---|---|---|---|---|
| 1 | Open and choose the path | both | author | The path, one reason, the step list | this file |
| 2 | Read the record | both | author | Sources checked and not checked, and what they settle | `references/decide.md` |
| 3 | Confirm on one page | both | author | The scope, what each thing is, the doubts and each default in a few plain lines, with the confirmation page linked | `references/decide.md`, `assets/confirmation-template.md` |
| 4 | Rough picture: boxes, then layers, then processes | both | designer | Each of the three, as a picture. On `spec`, one simple picture | `references/drawing.md` |
| 5 | Text and open list | both | designer, then a text reader | The page in its Scan reading, with the rough picture as a still, each question beside its point, and in the reply the open list with what research found | `references/page.md`, `references/decide.md`, `references/review.md` section 2 |
| 6 | Storyboard and layout, then shapes and marks | full | designer | The stops in words and one layout table, then the picture with each main part as its shape | `references/drawing.md`, `references/visual-library.md` |
| 7 | Opened views | full | designer | Each opened view beside its closed box | `references/drawing.md` |
| 8 | Sheet of stops | both | designer, then a cold reader | Every stop as a small picture on one sheet, with the reader's notes | `references/drawing.md` |
| 9 | Motion, into the page | full | builder | The page in its Scroll reading | `references/drawing.md`, `references/page.md` |
| 10 | Check, publish, comments, settle | both | builder, critic, author | The link, the check report, then the records, rules and checks | `references/review.md`, `references/decide.md` |

Open a reference when its step starts, not before. At step 1 read the house's own rules, from
the first of these that exists: `.designs/house.md` in the repository, or the author's own
`~/.claude/technical-design/house.md`. `references/house.md` says what goes in them.

## The paths

- **One decision, or a rule from one**: no path and no page. Write one register entry
  (`references/decide.md`, sections 4 to 6), then take it into the repository (section 7).
- **`spec`**: one page under the usual headings with one simple picture. Fits one service,
  pipeline or feature. Steps 1, 2, 3, one picture at 4, 5, a cold reader on that picture at 8, then 10.
  Read only `drawing.md` sections 1 to 4 and 8, and `page.md` sections 1, 2, 4, 5 and 9.
- **`full`**: the same, plus the system as one drawing walked stop by stop. Fits a system
  where several layers each need design, or where the readers are new to it.

The path is the first argument (`/technical-design spec <what>`). With none, ask once, with a
recommendation and its reason. With nobody to answer, take the recommended one and say so.
The decider can switch it. A spec can grow into a full design at the same link, and only when
asked.

**A finished design.** Where the decisions are already made and the page only records them,
say so with the path. Each decision is stated as made, with its options, reason and number.
The page has no open list and no build status.

## When a page already exists

A single new decision on a project with a design page is added to that page's register.

1. Find the page (the link given, the tracker issue, the repository) and its source in
   `.designs/`. Change the source and republish. Never edit a published page in place. With no source there, the page was built another
   way: adopt it first, by `references/adopt.md`, and make no other change until that is done. Where the project already
   keeps its directions or its register under another name, use those and put their paths in `record.md`. With none,
   write them first from the old ledger, register and comment threads.
2. Read `direction.md`, then the states and the records your change touches.
3. Enter at the step the change belongs to. A redraw starts at step 4 with the carry-over list
   (`references/drawing.md`), inside the real page, with the text and the toggle kept and the
   old version still openable beside it.
4. Finish with step 10.

## Who does what

The **designer** recommends, writes and draws. The **builder** runs the engine, applies agreed
changes and publishes. A **cold reader** is a fresh agent that sees only the pictures. The
**critic** is a fresh agent given the page and the record, never the designer's reasoning. A
design-strong model designs, a review-strong one critiques, a cheaper one builds. Every brief
names the files of this skill to read. A writer or builder hands back three lists: what was left
out and why, each default chosen, and each fact doubted, with its source.

## Where a design lives

**The design** is in `.designs/<design>/`, in the repository the design describes: the content
files, the built `page.html`, `register.md` (every decision, assumption and check, unless the
repository keeps a register) and `page-notes.md` (choices about the page itself, and this
skill's version). Never put any of it in `.knowledge`.

**The working papers** name people, so they stay where the project keeps its planning, out
of git. Put the path of each folder in `record.md`.

- `record.md`: what was read (step 2).
- `confirmation.md`: the confirmation page and the confirm.
- `direction.md`, under two pages: each standing direction in a line, with its date and where it
  was applied, each replaced one with what replaced it, and the open threads, held actions and
  waiting questions. It is the hand-over. Update it in the turn a direction is given, and read
  it before touching the drawing or the text.

Any other note, brief or log is a working paper too, removed once its result is on the page, in
`register.md` or in `direction.md`. Never keep screenshots, build outputs, patches, old drafts,
or copies of this skill or of a register.

## The engine

The technical design engine (version 0.6.1, Node 22, nothing to install) builds the page:

    node "${CLAUDE_PLUGIN_ROOT}/technical-design-engine.js" <command> <design folder>

- `init` writes a sample design to start from, drawn in the perspective.
- `draw` draws `scene.json` to `made/drawing.svg`.
- `build` writes `page.html`.
- `sheet` writes `made/sheet.html`, the sheet of stops.
- `check` reports on the design. `check --full` adds the browser checks and needs Chrome.
  Run one browser check at a time on a machine: several at once can run it out of memory.
- `check --publish` runs `check --full`, then the house's guards on the page just checked, and writes the page's hash
  to `made/publish.json`.

Write only the content files (`references/page.md`, section 9). Never edit the engine or
`page.html`.

## Rules that hold everywhere

- **Look before asking.** What the record can answer is asked of nobody.
- **Defaults over waiting.** An open decision proceeds on the most defensible answer, labelled
  as a default, unless the project has declared it never-default.
- **Platform first** (`references/decide.md`, section 1). Before saying something cannot be
  done, look for a page or service that already does it, and reuse its pattern.
- **The narrowest reading of a comment.** Change what it points at and keep what it does not
  name.
- **Spend little.** No loop of screenshot and fix.
- **Plain words.** Short sentences, sentence case, no intensifiers. Arithmetic goes in a
  table.

## Replies

Never ask the decider to review a file. Give a few plain lines, each with a suggested answer. A
pick comes with its pictures. After each publish give the link, whether the work is on the live
link, what changed, how many decisions wait, the one to answer first with its context and
suggested answer, and the sources and checks not run. Say what was confirmed, not what was
attempted. Offer a version only after its checks have ended.
