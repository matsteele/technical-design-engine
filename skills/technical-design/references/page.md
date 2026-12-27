# The page

**Test:** someone who opens only this page can say what is being built, what already exists,
what it costs, and what they are asked to decide.

## 1. The sections of a spec

Use the team's own headings where it has a set (`house.md`). Otherwise these, in order. A
section with nothing to say takes one line, `None: <reason>`. On a small spec, list the empty
ones in one closing line.

| Section | Holds |
|---|---|
| Overview | What the system does and for whom, the problem, and the answer stated so a reader could disagree. It answers the request that was made, in its own terms |
| Requirements | Functional (capabilities, "a user can...") and non-functional (each with a number and a unit) |
| Scope | In, and out on purpose, with where the out-of-scope work lives |
| Technical solution | The path each functional requirement takes through the parts, the picture, and the "built on" table: each part, what it reuses from the platform, where it differs and why |
| Data | Entities in a line each, new records with their fields, what is pinned for reproducibility, and one source of truth per datum |
| Process | Each key flow as numbered steps, error paths included. Interfaces as signatures and record shapes, not method bodies |
| Errors and monitoring | What fails, how it is noticed, who is told |
| Security and access | Who may read and write what, and how that is enforced. Any vendor's data terms |
| Risks and cost | What could make this fail or cost more, with what would show it early. What breaks first, and at what load. Each cost figure with its basis, and what would flip the answer |
| Rollout and testing | The order, what can be undone at each step, and the requirement each test checks. The first phase works end to end, and one line says when it is done |
| Next steps | Phrases linked to their issues. Milestones are the team's own, never a second set |

The overview stays at the level of the whole system: requirements, limits, context, main flow. A
sub-part, a named check or a step is told only in its own section. On `full`, each section sits
at the stop of the part it is about.

**These headings are what the text must cover, not the tabs of the page.** On `full`, group the stops into a few tabs, about
five, each a stretch of the system's story with several stops: how a repair is booked, what the shop keeps, who may change
what. Name them with `group`; the heading stays as the small line over a title (`eyebrow`). A tab with one stop joins the
tab it belongs to. Split a long stop only where the picture can show its things one at a time: best is one opened view
that stays while each stop lights its next item, which reads as movement and not as a new picture. A tab starts on a stop
where its part is still shut, so a stop told inside an opened view never comes first. A tab's name is not the name of a
part or a process.

## 2. Tracing requirements

- **Ids.** `R1` functional, `N1` non-functional, `D1` constraints. Keep ids the project
  already uses. An id is never reused. A dropped requirement keeps its id and moves to Scope
  as out.
- **One table**, in a drawer opened from the overview: id, requirement, the part it is
  allocated to, the decisions that serve it. Elsewhere a requirement is a mark on the words
  that meet it.
- **Coverage, in one line**: how many requirements a part serves and how many a test checks.
  A requirement nothing serves is a gap. A part or decision that serves none is cut, or the
  missing requirement is written and goes to the decider as an assumption.

## 3. Two readings, one text

A page opens light, whatever the computer is set to, and a button in the bar turns it dark for the reader who wants it.
The browser remembers that; print is light. Nothing is set in a design: the dark block of `theme.css`, and of a drawing
made by hand, `@media (prefers-color-scheme:dark)`, is what the button shows.

A young page opens in Scan, which reads as a document: the whole drawing once at its start, under a title a small
picture of what that stop shows, and a contents list at the right (a strip under the bar on a narrow window). A picture
that would repeat the one above it, or show the whole drawing with nothing marked, is left out, so do not expect one
under every title. Every picture opens larger.

Scroll is read on a phone too, the drawing above the text. Under it stand the key and then
the dots, and every control takes a finger. Tabs that do not fit
scroll sideways, and the edge with more behind it fades. `#scan/stop` or
`#scroll/stop` sends a reader to one reading; any other link keeps the reading they are in. In Scroll the address holds the stop
being read, ready to copy. A link to a point leaves it in
sight. Once the drawing is mature, set `"opens": "scroll"`. Section ids are
in plain software words (`#data`; an address that cannot be decoded counts as none) and do not change once the link is shared. Where one must, `moved` in
`design.json` leads the old address to the new: `{"old": "stop"}` or `{"old": "stop/point"}`. No mini map: no
second, smaller copy of the drawing.

A long page is grouped: each text file takes a `group`, a few words, or with none anywhere the sections' `eyebrow`s
group them ("Area · detail" groups by "Area"), but only where no name comes back after another and one run at least
holds two stops: else they are labels, with no tabs. For no tabs whatever the eyebrows, give the first text file one
`group`. With two or more, the bar
names them as tabs. Over each title the page writes the stop's number in its group, the group and the
`eyebrow`; do not number titles yourself. In Scroll the drawing is left of the text, and the reader also steps through stops by dots and keys. The reader may widen
the text by dragging the divider. A click on a part goes to the nearest point `about` it, so
give each part a reader will ask about such a point.

## 4. The text

Each stop or section says what its part is and does, what exists today against what the
design adds, and the rules it keeps, each with its reason.

**Shape**

- An opener of one or two sentences, then points. A point is a bold lead sentence with its
  sub-points under it.
- A fact appears once, at the part it is about.
- A drawer holds only a table or exhaustive detail. A reader who never opens one still knows
  every rule the design keeps.
- A process is told in one order: purpose, inputs and their source, numbered steps, outputs
  and where they go, rules and checks.

- Where a group holds two stops or more, the first shows its part shut and the next opens it.
  `check` fails a first stop that opens a view (`shut`).

**Left out**

- Set-up sentences. If deleting a sentence loses no decision, number, source or constraint,
  delete it.
- Narrative. A rule is a short declarative: "Exclusions are logged with their reason."
- The document and its process: no version, round, draft, review, "this page".
- The drawing: no "the figure shows", no shape or camera words, no word from the allegory.
- **People.** No author, owner, proposer or reviewer. Say who uses the system, by role. The tracker holds ownership. Nothing
  from a private channel or a direct message goes on the page.
- Parts the drawing does not show.

**Linked**

- **References show on hover only**: a tracker key, a pull request, a date something was
  said, a claim's source. Nothing a reader needs to follow the text is on hover alone.
- An acronym shows its expansion on hover, taken from the project's documents into
  `glossary.json`, or asked for, never supplied from memory.
- **State is carried by the phrase that describes a part**, linked to its issue: exists, in
  progress or not started. No status sentence and no status section. A point's bullet sums its phrases' states. One set
  of signs in text and drawing: check, half disc, empty ring. A bullet and the point's first phrase in one state are drawn as the bullet alone.
  A linked phrase has its sign after it. The page draws every other mark (dot, dash, ringed `?`, ring, diamond): write none in the text.

**Words**

- Name the real thing: the service and the path, not "the acquisition component".
- One word per thing, and one thing per word, in the text and on the drawing. Put each replaced
  word under `ban` in `design.json`, so `check` finds it, inside a link or a phrase that names a part too. `ban` also takes patterns,
  and `fail` makes named warnings fail, each with excused exceptions (the engine's README). A section's name must not also name a part.
- A term is explained where it first appears, in the system's own words.
- Every record, log or hand-off a point names says where it lives and what writes it.
- A number that will be quoted carries its label in the same sentence: what it measures, on
  what, and whether it is measured or estimated.
- An outside standard is read in its own words before the page says what it requires.
- A premise the work rests on is stated as assumed.

## 5. Decisions and questions

**A decision is an ordinary point** at the part it governs, written as a design statement:
"Records come from the survey." What it buys and costs are sub-points. The comparison of
rejected options is in a drawer.

**A question** sits beside the point it bears on, once. Only pivotal questions appear, each
after research (`decide.md`, sections 4 and 5). It says in plain words what it affects, what
each option leads to, which one is suggested, and what was read. No list of questions at the
end, and no assumptions section.

Nothing else answers a question the page leaves open: no other point, title, hover or name on
the drawing. Those words keep every text rule too.

**Two marks only**, which the reader can filter by:

- **Needs input**, on a question.
- **Subject matter decision**, on a point that rests on domain expertise. When such a
  question is settled it becomes a design point that keeps this mark and names nobody.

A promise made to an outside party is out of scope for the design, though the party stays on
the drawing.

## 6. Live states

The page follows the tracker. States are saved in `states.json`, and `"live"` in `design.json`
shows the tracker's own state over the saved one, through the reader's own connection. Refresh
the file before each publish, with each item's `title` and the date in `read`, which hovering a phrase shows.

Read a state by its name, on the issue the key really opens. Link a phrase only to the issue
whose own work is that thing: an issue for part of it never makes it "exists". An issue closed
as "won't do" is not built. Cancelled does not mean dropped.

A page with `live` needs the capability the README gives.

## 7. Screens

- A view's mock-up opens in a drawer from the point that names it: `{"frame": "name", "note": "..."}`
  in `more`, with the mock-up in `frames/name.html`.
- A new view starts from the live screen's format and parts. Departures from it are listed
  apart, as suggestions.
- Show a working state, mid-task, with invented data marked illustrative. An open choice is
  shown unset.
- Use the house's components where it has a library (`house.md`). Never rebuild a control.
- The design stops at the mock-up.

## 8. Results and side work

**A test or first analysis is its own page**, and the design keeps only what changes it. That
page says what was run (command, inputs, commit, date), names its sample and its significance,
and labels each number as measured, calculated or reported. A losing result stays in the
headline. "Tested, cannot tell" is a conclusion, never "no effect". Ask before a test that
writes to a shared system, spends money, or touches production or client data.

**Finished side work** (a study, a comparison, a cost model) enters the page as a short
record of what it found, plus the questions that still stand. A cost that decides a choice
gets its own explorable estimate early.

## 9. Writing the content files

`init` writes a sample, and the engine's README shows every file.

- **`design.json`** names the text and the drawing. Optional: `opens`, `ban` (words the page may
  not use; give a pattern an example it `catches`), `names` (capitals that need no glossary entry, and none that has one), `moved` and `font` (a WOFF2 file of the
  design's own, 400 KB in all).
- **`must_keep`** in `design.json` names sections and questions that must go on existing unless `moved` names them,
  and **`require`** the fields that may not be empty, with exceptions and their reasons. The engine's README shows both.
- **Guards** are the repository's own commands, named in `.designs/house.md` (`house.md`). A nearer `house.md` adds
  guards and takes none away. `check --publish` runs
  them on the checked page and writes `made/publish.json`. The engine's README gives the block.
- **A text file** is `{"sections": [...]}`, with `"group"` (a heading) and `"trail"` (a few names under each title,
  each section's `"at"` marking its own) where they help a reader place a section. A section is `{"id", "title", "opener"?, "picture"?,
  "body": [...]}`. On `full` a section is one stop.
- **`picture`** is `{"view": [parts], "lit": [parts], "open": [views], "lift": [part]}`: what
  is in frame, lit, opened and, under the perspective (`drawing.md`, section 11), lifted. `lit` and
  `about` also take an item of an opened view, `view.item`. `lit` and `view` take a line's name, `from>to`;
  `"keep": [parts]` keeps parts, pale, beside an opened view (`check` names the parts a stop's phrases need kept, and
  the lines' words a closer `view` may cut); on a stop that opens nothing, `keep` (an empty list too) shows only what
  the stop lights, lifts and keeps, framed round it, and `view` is not used (`check` fails a stop left empty); `"narrow": [parts and views]` is what a phone's
  frame holds, in place of `box` too. A stop that opens a view cannot always show every lit part with readable names:
  `check --full` warns of each one left out, and lighting fewer parts far from the view clears it.
  `{"phase": n}` shows one phase (`drawing.md`, section 12) and takes no `lit`, `open` or `lift`.
- **`body`** lists items in page order:

| Item | Form |
|---|---|
| Point | `{"text", "lead"?, "id"?, "about"?, "mark"?, "source"?, "sub"?, "detail"?, "more"?}` |
| Question | `{"question", "options": [{"label", "leads_to"?, "suggested"?, "source"?}], "context"?, "affects"?, "read"?, "until"?, "settled_by"?, "mark"?, "source"?, "about"?, "more"?}` |
| Others | `{"heading"}`, `{"para", "more"?}`, `{"steps": [...]}` (section 9), `{"table": {"head", "rows", "caption"?}}` |

- **A point.** With no `lead`, its first sentence is the bold lead. `about` lists only parts its
  text names. `check` warns where a part that an opener or a bold lead names is not in the stop's picture (`pictures`).
  `"mark": "sme"` is the subject matter mark. A sub-point is a string or `{"text",
  "sub": [strings]}`. For steps inside a point, start each with its number, `"1. Run it."`: it stands in the dash's place. `detail` shows under the point.
- **A step** is a string or a point. `"step": n` on a point writes its number, for a sequence that goes on across
  stops of a group: `check` fails a gap or a repeat (`steps`). A list that starts at 1 begins a new sequence, and any other written number goes on from a list before it.
- **A question** puts the suggested option first. `until` is the default until it is settled,
  `settled_by` a role. The suggested option may carry
  `source`, who or what suggested it (a role or a document, never a person). Options show closed until opened, so the
  question's own words say what is at stake.
- **A drawer** is one entry of `more`: `{"label", "blocks": [...]}`. A block is a string,
  `{"list": [...]}`, `{"table": {...}}` or section 7's `frame`; `detail` takes all but `frame`. A button over one
  table or one list says how long it is.
- **Inline forms**, in any string: `((phrase|part))` names a part, `[[phrase|KEY]]` carries a
  state from `states.json`, `{{phrase|R1+N2}}` marks requirements from `requirements.json`,
  `[text](#section/point-id)` links, and backticks are code.
- `x`, on any of these, holds project data the engine ignores.
