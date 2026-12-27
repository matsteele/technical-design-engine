# technical-design-engine

The technical design engine turns a technical design, written as JSON text and a drawing, into one web page. The page reads two ways:
**Scan**, one document with the whole drawing at its start, small pictures under titles and a contents list, and **Scroll**, with the drawing beside the text
moving from stop to stop; under 768 px wide the drawing stays at the top and the text runs below it. It is plain JavaScript for Node 22 or newer: no dependencies, no build step, no network.

## Start

    node <engine>/technical-design-engine.js init  <repository>/.designs/<design>
    node <engine>/technical-design-engine.js build <repository>/.designs/<design>
    node <engine>/technical-design-engine.js check --full <repository>/.designs/<design>

`<engine>` is the folder that holds this file. `init` writes a small sample design to start from. Open
`page.html` in a browser. Keep the sources and `page.html` in git; `made/` is left out.

## The content files

Only `design.json`, the text and the drawing are needed. Any unknown key is an error.

**`design.json`**: what to read.

    {"engine": "0.6.1", "format": 1, "title": "Report export", "lede": "A report arrives as a file.",
     "text": ["text.json"], "drawing": "scene.json", "opens": "scroll"}

`opens` is `"scan"` (the default) or `"scroll"`: the reading the page first loads in, on a narrow window too, and at the
stop where the address names a section or point. A link followed while reading keeps the reading the reader is in.
A link to a point leaves it in sight: under the bar, and in Scroll just above the reading line.
An address that cannot be decoded counts as none.
An address may name the reading, whatever `opens` says, and a link to it changes the reading: `#scan/stop`, `#scroll/stop/point` (`#scroll-stop` still
works).
In Scroll the address follows the reader: once the page rests, it holds the stop being read, with the reading left out
where it is the page's own, so a copied address shares that stop. It adds nothing to the history.
Also optional: `moved` (below), `font` (below), `look` (below), `levels` (below), `flat` (draw the scene flat), `ban` (more words the page may
not use, below), `fail` (below), `names` (words with two capitals in a row that need no glossary entry, such as
`"names": ["API"]`; a term may not also be in `glossary.json`), `live` (below) and `x`.

**Strict checks, with no code.** `ban` takes plain words and phrases, and patterns:

    "ban": ["analyst", {"pattern": "\\bv\\d+\\b", "why": "no version numbers",
                        "except": [{"at": "data/p-format", "text": "the v2 format", "why": "the format's own name"}]}]

A pattern is a JavaScript regular expression with the `u` flag, read over each whole string, in 2 s at most; `"case": true` makes it
tell capitals apart. `"catches"` holds an example the pattern must catch, so that a pattern that stopped matching
fails. The title of a state in `states.json` is read too; a title that `live` fetches cannot be. An exception excuses a match that lies inside its `text`, in the section or `section/point` it is
`at`. Outside the sections, `at` names a file: `design.json`, `glossary.json`, `requirements.json`, `states.json`,
or a text file by its name, for its group heading and the names of its trail. `drawing` names the words on the drawing.

`"fail"` names warnings of the engine that fail the check in this design: `schema`, `parts`, `requirements`, `frames`,
`pictures`, `lift`, `points` and `acronyms`, the names of the checks that warn. To excuse one warning, give the name
as `{"check": "points", "except": [{"text": "'p-format'", "why": "a list of three"}]}`, where `text` is a piece of the
warning's line.

Every exception needs its `why`, and one that no longer excuses anything fails, so the list cannot go stale.

`must_keep` names what must go on existing, and `require` the fields that may not be empty:

    "must_keep": {"sections": ["overview"], "questions": ["data/q-retention"]},
    "require": {"section": ["opener", "picture"], "question": ["question", "affects"], "option": ["leads_to"],
                "suggested": ["source"], "except": {"actors": "opens straight on its points"}}

A section or question of `must_keep` that is gone fails the check `kept`, unless `moved` names it. A question that
became a point fails either way. `require` takes `section`, `question`, `option` and `suggested` (the suggested
option), each with fields of that kind; `question` in the list of a question means that it ends with a question mark.
`except` is a section or `section/question` with its reason; one that excuses nothing fails.

**Guards: the repository's own commands.** `house.md`, the file of the house's rules, names them in a block named
`guards`, a list in JSON. It is looked for beside the design, then in each `.designs/` further up to the repository's
root (the folder with `.git`), and always in the `.designs/` that holds the design. Each block comes from the nearest
file that has it. Guards are the exception, they add up: a nearer file adds guards and never takes one away, and one
name in two files runs both. `check` and the certificate name every file that gave a guard, and each file's guards run
from the folder that holds its `.designs/`. Outside a repository only the `.designs/` that holds the design is read: a `house.md` in
a loose folder is not. A design folder that is the root of a repository of its own is not read for guards either, and
`check` says so, so a design someone sends brings no commands of its own.

    ```guards
    [{"name": "figures", "run": "python3 tools/scan.py {page} {sources}", "protects": "no customer figure on a page"}]
    ```

`check --publish` runs `check --full` and then each guard on the `page.html` just checked. Where all pass, it writes
`made/publish.json`: the SHA-256 of the page and each guard's result. It removes an old one first. The engine builds a
file and uploads nothing, so it cannot stop an upload: publish only a page whose hash is in that file
(`shasum -a 256 page.html`). `build` and plain `check` name the guards they did not run. With no block,
`check --publish` warns and certifies the page on the engine's checks alone.

A guard runs from that folder, with no shell: the line is split into words, quotes hold spaces, and a
pipe, `&&` or a redirect is an error. `{page}`, `{text}`, `{sources}` (one argument for each text file of the design, never a
font or `made/`) and `{design}` each stand as a whole argument. `{text}` is `made/text.txt`, all a reader of the page
can see or hover, one line each, names in the drawing included, with no coordinate, style or script: the certificate
names it and its SHA-256, as it does the page. Each command is printed before it runs. A non-zero
exit, a missing program, no answer in 60 seconds or a `page.html` changed since the check fails. Where a program
reports "nothing found" with another status, say so with `"passes_on": 1`; then every other status fails. **Guards
are programs, with all the rights of whoever runs `check --publish`: run it only in a repository you trust.**

**Decimals.** A guard that scans for numbers can match a coordinate of the drawing by chance. A block named
`decimals` in `house.md` holds a whole number from 1 to 4:

    ```decimals
    2
    ```

Every coordinate of the drawing made from `scene.json` is then printed with that many places, the last never 0 (a 0
becomes 1, an error of 0.01 at two places), so none has the form of a figure quoted to fewer places. Lengths, such as
widths and radii, stay as they are. Without the block the drawing is as before.

`moved` keeps old addresses working: `"moved": {"old-address": "stop", "older": "stop/point"}`. A page opened at
`#old-address`, with or without a reading, goes to the new one. A target may name a reading (`"scan/stop"`), which
holds where the address names none. A target that does not exist fails the build.

`font` is the design's own font, embedded in the page: `"font": {"file": "fonts/x.woff2", "name": "Inter",
"weight": "400 700"}`, or a list of these for more weights; the first name is the page's font. The files are WOFF2,
inside the design folder, 400 KB in all. The drawing places and sizes its boxes from a table of Helvetica's letter
widths, which the font does not change: in a wider font a name can run past its part, meet another name or be cut.
`check --full` measures the names as the font draws them: `cut` and `overlap` as always, and `names` also fails a
name that runs past its part in this font and would not in Helvetica. Shorten the name or take a narrower font.

**`text.json`**: sections, each with an optional picture (which parts are in view, lit or open) and a body.

    {"sections": [{"id": "overview", "title": "Overview", "picture": {"lit": ["export-job"]},
      "body": [{"text": "The ((export job|export-job)) is new. See [the data](#overview).", "about": ["export-job"]},
               {"para": "[[It runs in the background|DEMO-1]] and {{keeps one file|R1}}."}]}]}

A picture may also `lift` one part, or name a `phase` (below). On a stop that opens nothing, `"keep": ["worker"]` shows only what the
stop lights, lifts and keeps: the rest is left out and the frame goes round what is left. What stands on a base as a
storey stays where a line that stays ends on that base. `view` is not used at such a stop, and `check` says so. Such a stop with nothing lit, lifted or kept is empty, and
`check` fails it. A file may carry `"group": "..."`, a heading over its sections and any
that follow, up to another heading.

A file may also carry `"trail": ["Get it", "Check it", "Send it"]`, shown under each of its sections' titles with the
current name marked. A section says where it is with `"at": "Check it"`; one with no `at` is where the section before
it is, so the first needs one. The group and the trail go together or alone.

A body item is a point (`text`), a `question`, a `heading`, `steps`, a `table` or a `para`. `sample/text.json`
shows each. `more` on a point, question or para makes a button that opens a drawer. Where the drawer is one table or one
list, the button says so: "(table, 8 rows)", "(list, 5 items)".

A question may carry `source`, shown on hover and focus of its words as a point's is. A question's options start closed, under a button that says how many there are. Print shows them open, and so does a
page with scripts off. The suggested option may say who or what suggested it: `{"label": "Keep 7 days",
"suggested": true, "source": "the planning note"}` reads "(suggested by the planning note)".

Beside the text the key is part of the page, under the drawing at its left, so it is read at every size; the drawing
has that much more room. A still, the sheet and a drawing on its own keep the key inside the drawing.

**The words.** A point has a small dot, a second level is smaller with a dash each, and a line that starts with its own
number (`1. ` or `2) `) shows that number in the dash's place. In the dot's place a question has a ringed `?` and subject matter a berry ring. A question stands in
line under its title, what it affects first. A linked phrase keeps the text's colour, with its small state sign after it;
a requirement's phrase has a diamond before it.

A point whose phrases have states (`[[...]]`, not those in its drawers) has their sum as its bullet: a thin green check
when all exist, a half filled disc when any exists or is in progress, an empty ring when none does. The words (`done`,
`started`, `not started`) are read out by a screen reader. A state phrase has the same three signs before it (exists,
in progress, not started), and so does the drawing's key. A step keeps its number, and the mark
stands after it. With `live`, the mark follows the tracker and leaves canceled issues out; where all are canceled, the
plain bullet returns. Where the point's first phrase is in the state the bullet shows, the bullet stands for both: that
phrase draws no sign, and a screen reader hears the state once, from the phrase.

A step is a string, or a point with its own body (`text`, `sub`, `more` and the rest). Where a sequence goes on
across stops, a point says its number with `"step": 4`, and the steps after it in that list count on:

    {"steps": [{"step": 4, "text": "The job writes the file.", "sub": ["One file for each request."]}, "It sends the link."]}

The numbers the reader sees are the ones written. The `steps` check takes every list in page order and fails a gap
or a repeat inside a group (the sections before the first heading count as one). A list that starts at 1 begins a new
sequence. A written number other than 1 goes on from the end of a list before it in the group, plain or numbered.

Inside any string: `` `code` ``, `[text](#section)` or `https://` link, `((phrase|part))` (hovering lights the
part), `[[phrase|KEY]]` (a tracker state), `{{phrase|R1}}` or `{{phrase|R1+N2}}` (requirements).

**The page.** Every design has the same frame. A bar holds the groups as tabs, the current one tinted, with the filters
as small pills under them, and at its right the page's title (under 1100 px it is left out), the Scroll or Scan
switch and a button for dark (on a phone it ends the filters' row). The page opens light, whatever the computer is set
to; the reader may switch it to dark, and the browser remembers. In Scroll the drawing stands at the left and the text at the right, a line with the divider between them. Over
each title stands a number line: the stop's number in its group, then the group and the `eyebrow`. The stops before and
after the one being read are faded. Each stop of the current group has a dot on the line, the one being read filled, and
a tick beside one that holds an open question. Scan and the page without scripts have the same bar, title and number
line.

**Finding the way.** `group` in a text file names the stops it holds. With two or more names they are the tabs, and a
click goes to a group's first stop. Where no file of the design has a `group`, each run of neighbouring sections with
the same `eyebrow` is a group instead (of `"A · b"`, the part before the first such dot outside a link or code): it makes the tabs and restarts the numbers,
and adds no heading to the text. Eyebrows make groups only where no name comes back after another and at least one
run holds two stops; else they are labels, with no tabs and the numbers straight through. A `group` always wins. To
have no tabs whatever the eyebrows say, give the first text file one `group`, which holds all the stops. A row of tabs too long for the window scrolls sideways inside the bar: the page
itself never does, and a path or address too long for a line breaks. With fewer than two groups there are no tabs. In Scroll a
click on a dot goes to its stop, and its number and title show on hover and focus. The arrows, Page Up and Down and
Space step through the stops (Shift and Space back), Home and End go to the first and last, left and right change group.
A stop taller than the window is first scrolled to its end. The keys do nothing while the reader types, in a drawer or
in Scan.

The text takes 37% of the width, between 340 and 760 px; in a window from 768 to 1099 px it takes about 41% (45.45% less
44 px), at least 280 px. A reader may drag the divider, or move it with the arrow keys when it has focus; the
width is kept in the reader's browser, and a double click sets it back.

A click on a part of the drawing, or Enter on it once Tab has reached it, goes to the nearest point `about` it, one of the stop on show first. A part no point
is about does nothing. In Scroll under 768 px, where the drawing is too small to read, it opens larger instead.

**Scan.** The whole drawing stands once, before the first section, at most 45% of the window high. A section's picture is
small, at the left under its title and at most 220 px high. It is framed as its stop is; where the stop's `view` is the
whole drawing or is not given, on what the stop lights, opens or lifts, with the words of the lit lines; a word of
another line that such a frame would cut is left out. A section has no picture where it would show the
same as the last one above it, or the whole drawing with nothing lit, opened or lifted. Every picture opens larger on a
click, a tap, Enter or Space, so its names need not be read in the small one. A linked phrase lights its part in the
section's picture, and does nothing where there is none.

From three sections up, a contents list stands at the right of the text from 900 px wide: the groups, with the current
one's sections open beneath it, or without groups the sections. Under 900 px it is a strip under the bar that opens over
the text. It follows the reader and the filters, and its links are `#scan/stop`, to copy. Scroll and print have none.

**`scene.json`**: the drawing as parts and places; the engine draws it. `sample/scene.json` is one.

    {"focus": "export-job",
     "parts": [{"id": "export-job", "name": "Export job", "place": "own", "state": "not-started", "opens": true},
               {"id": "files", "name": "File storage", "place": "behind", "feeds": "export-job"}],
     "flows": [{"from": "export-job", "to": "files", "verb": "writes the file"}],
     "processes": [{"id": "export", "name": "Export a report", "uses": ["export-job"], "in": "a report id"}]}

| Key | Holds |
|---|---|
| `parts` | Required: a list with at least one part |
| `flows`, `processes` | Optional lists |
| `views`, `layout` | Optional: opened views, and where one stands (below) |
| `focus` | The id of the one part drawn darker (under the perspective, below, with a heavier line) |

A part:

| Key | Values |
|---|---|
| `id` | Required. Letters, digits, `_ . -`; unique among parts and processes |
| `place` | Required. `base` (a slab others stand on), `built` or `own` (the row), `behind` (outside systems), `front` (people). See Places below |
| `name` | Words on the part; the id where absent |
| `order` | A number: left to right among the parts of one place |
| `phase` | The phase or phases that build it (Phases, below) |
| `state` | `exists` (default), `in-progress` or `not-started` |
| `extends` | A list of `base` part ids that this `built` part, or this base, stands on; no line is drawn |
| `feeds` | An id, or a list: a line from this part to each, where nothing else joins the two |
| `verb` | The word on the `feeds` line |
| `both` | `true`: arrow heads at both ends of the `feeds` line |
| `mark` | A small picture on the part (below); not on a person |
| `opens` | `true`: `draw` writes an empty group `open-ID` for an opened view you draw by hand |

A flow: `from` and `to` (required: ids of parts or processes) and `verb` (the word on the line).

A process:

| Key | Values |
|---|---|
| `id` | Required, as for a part |
| `name` | Words on its plate; the id where absent |
| `uses` | A list of the `built` and `own` parts it runs on; it stands on each by a leg |
| `in` | What it takes in, written beside the plate |
| `by` | An id, or a list, of the people who start it |
| `hands_on` | The word by the head where the result goes |
| `to` | The part its result lands in, or the process it hands on to |
| `state` | As for a part; where absent, that of the least built part it uses |
| `opens` | As for a part |

**The key.** One line under the drawing says the states, where a part or item is not built or not finished. `"key":
"marks"` at the top of `scene.json` adds every mark in use, its picture beside its name; `key` takes no other value.
The names are then read by the reader, and by the text checks, so name a mark of your own for what it means.

**Places.** Each direction means one thing. Along the row is the order of the flow. The base below is what the
row stands on. Outside systems are behind it, people in front of it, and up is a process or an opened part.

A base may extend a base: a slab that stands on the slab under it, here the plugins of one app.

    {"id": "app", "name": "Report app", "place": "base"},
    {"id": "plugins", "name": "Plugins", "place": "base", "extends": ["app"]},
    {"id": "export-job", "name": "Export job", "place": "built", "extends": ["plugins"]}

A part that people start and processes run on (a tool a person runs by asking, which a job also uses) is `built` in the
row, with a flow from the person to it and the part in the process's `uses`:

    "parts": [{"id": "analyst", "place": "front"}, {"id": "report-tool", "place": "built", "extends": ["app"]}],
    "flows": [{"from": "analyst", "to": "report-tool", "verb": "asks"}],
    "processes": [{"id": "export", "uses": ["report-tool"], "to": "report-tool"}]

**Processes.** A process is a thin plate over the row, on a leg to each part it uses. Its result lands in one
part: the leg to `to` carries a head pointing down and the `hands_on` word. A chain steps down along the layer;
two processes that do not meet stand at one height. More than two over one stretch are drawn, with a warning.

- A person uses a part, never a process. `by` shows as a head pointing up on the leg of the part that person
  starts it through: the first of `uses` they already have a flow to, else the first of `uses`, with a line
  worded `starts`.
- `to` a person draws the result into the last of `uses`, with a line from there to the person, and warns: name
  the part that keeps the result.
- `draw` also warns where a chain ends in no part, and where no person, flow or other process takes from the
  part a result lands in.
- A stop opens a part or shows the process over it, not both: while a part's view is open, an unlit plate over
  it is left out with its legs and words. Lit, the plate stays and the view stands beside the part.

**People.** They stand on the floor in front of the row. A line between a person and a part lies on the floor,
climbs the front of the base and ends at the front foot of the part; to a base, it ends at the foot of its front.

**Where outside systems stand.** In the tilted picture they stand behind the row on the same floor, and each
line between one of them and the row lies flat on it: straight where the system alone serves one part, with one
step along the row otherwise. Give the line a short `verb`; one wider than 150 units (about 20 letters) fails
`ground`.

**Opened views.** A view opens a part, a base, an outside system or a process. You say what it holds; the
engine draws it, open above the part and shut on its front, the same items in the same order. Type no position.

    "views": [
      {"id": "jobs", "of": "job-sheet", "form": "layers", "items": [
        {"id": "today", "name": "Today's jobs", "mark": "list",
         "inside": [{"id": "slots", "name": "Collection slots", "mark": "timeline"}, {"id": "notes", "mark": "card"}]},
        {"id": "regular", "name": "Regular customers", "mark": "cells"},
        {"id": "ordered", "name": "Parts on order", "state": "not-started"}]},
      {"id": "repair", "of": "workshop", "form": "steps", "back": ["test", "fit"], "items": [
        {"id": "strip", "name": "Strip the bike"},
        {"id": "sort", "name": "Keep what is sound", "keeps": 0.7},
        {"id": "fit", "name": "Fit parts"},
        {"id": "order", "name": "Order a part", "beside": true},
        {"id": "test", "name": "Test ride", "mark": "tick"}]}]

| Key | Holds |
|---|---|
| `id` | Letters, digits, `_ -`, no dot; not the id of a part that has `opens` |
| `of` | The part or process it opens. A part with several views shows the first one shut. A process's sheets rise from its plate, over its name, never beside; shut, it shows on top of the plate |
| `form` | `layers` (what it holds), `steps` (what it runs, the first on top, with arrows) or `boards` (states compared, below) |
| `items` | `id`, `name`, `state`, `mark`, `inside`; for steps also `keeps` and `beside` |
| `back` | Steps only: `["from", "to"]`, a return arrow |

- `inside`: sheets that rise above an item while it is lit, such as `slots` above. Each has a `name` or a `mark`.
- `keeps`: 0.5 to 1, the share of the sheet above that this step keeps; the sheet is that much shorter.
- `beside`: a fork. This step shares the height of the one before it, one name on each side.
- A stop opens and lights with `"picture": {"open": ["jobs"], "lit": ["jobs.today"]}`. A point names an item as
  `"about": ["jobs.today"]`, a phrase as `((today's jobs|jobs.today))`. Lit items take the accent tone and show
  their mark and `inside`; the others close up. With none lit, all stand apart with their marks.
- A dashed outline is `not-started`, lit or not. A half disc before a name is `in-progress`; the key under the drawing
  pictures it beside a check for what exists and an empty ring for what is not started.
- A view stands above its part. Where it would cover a part or process its stops light, it stands beside its
  part, right and then left. To say where it stands, give `at` and why:

      "layout": {"repair": {"at": "right", "why": "clears the plate"}}

  `at` is `above`, `right` or `left`.
- While a view is open, a part in its way is left out with its lines. A view has one frame at every stop: the
  view, its part and the lit parts, with no name over 20 px. Where the view's names would fall under 11 px (9 on a
  phone), the frame gives way step by step: lit bases run past it, then each stop frames only what it lights itself,
  and last it holds the view and its part alone. `check --full` then warns, at 768 px and wider, of each lit part left
  out: light fewer parts far from the view.
- With `flat`, a view is a column of rows above its part and has no marks.

**Limits of a view**, each failed by `views`: 1 to 8 items; one `beside` pair; one `back`; 3 items lit at once;
`inside` on 2 lit items, 6 sheets each; names to 28 characters; 420 units high; 390 units wide, counting the
part, the sheets and the names (what a phone shows at a readable size); a clear place to stand; every stop that
opens it framed alike. A view that is too wide says by how many units, and how many characters to cut from its
longest name. A view beside its part is wider, so it fits only with short names on a small part.
A plate's own length does not count: its sheets have a set length over its name.

**Marks.** A small picture on a face: `"mark": "tick"` on a part or an item. If the drawing reads without it, it
is a mark; if not, make it an item. Built in: `sliders`, `list`, `card`, `seal`, `cells`, `timeline`, `span`,
`tick`, `table`, `chart`, `grid`, `events`, `settle`, `fork`, `wave`, `bands`, `scatter`, `plug`, `tool`, `slots`,
`forecast`. A project adds its own in `marks.json`, in shares of the face: 0 to 1 along it, 0 to 1
towards its far edge, and a third number up.

    {"spokes": [["poly", [[0.2, 0.3], [0.8, 0.2], [0.86, 0.66]], "soft"], ["dot", 0.5, 0.5],
                ["line", [[0.5, 0.14], [0.44, 0.84]], "thin"], ["rect", 0.1, 0.2, 0.4, 0.8],
                ["box", 0.6, 0.3, 0.7, 0.5, 0.3], ["person", 0.9, 0.8], ["arrow", [[0.4, 0.5], [0.6, 0.5]], "bold"],
                ["round", 0.3, 0.6, 0.03, 0.4]]}

The eight primitives are `line`, `poly`, `rect`, `dot`, `box`, `person`, `arrow` and `round`, a small upright
cylinder given by its middle, its radius as a share of the width and its height. Trailing words set a tone
(`paper`, `soft`, `shade`, `ink`, or the see-through `wash`) and a weight (`hair`, `thin`, `bold`). A dot may also
be `small`. There is no free dash, because a dash on an outline means "not started". For what is projected,
planned, empty or taken away, write `expected` on a `line`, `poly` or `rect`: a short fine dash in the mark's own
colour. It is a word of a mark only.
A colour, a screen coordinate, text, or the name of one of the first ten built-in marks is an error. A project's
own `grid` or later built-in name replaces ours.

`"mark": ["list", "tick"]` draws several, one over the other. A mark that goes round a block is written as
`{"top": [...], "front": [...], "side": [...]}`, `front` and `side` optional, each a list in shares of its face;
where only the top is drawn, its list is used.

`"motion": "turn"` on a part with a mark turns it 22 degrees and back, in the Scroll reading only, at a stop that
lights a process that uses the part and no process that does not. It is still under reduced motion, in Scan, on
the sheet and in the drawing on its own. The `motion` check of `check --full` holds that.

**Not drawn yet.** A shape of a project's own. Such a part stays a box, or you draw the view by hand.

**The perspective.** `"look": "perspective"` in `design.json` draws the scene as a building seen from one place:
the perspective. It is the one value of `look`, and `init` writes it; take the key out for the plain drawing. Any other
value is an error, and so is `"layers"`, which was removed in 0.6. With `flat` the perspective is ignored, with a
warning, and so is `lift`. A hand-made `drawing.svg` stays as it was drawn, in the perspective (the class
`perspective` on its `<svg>`) or plain, with only the lifts it was drawn with; one drawn with `layers` stops the build:
draw it again. A scene that uses shapes, `links`,
`"part": "shut"`, `gap` or another word only the perspective draws gets one warning without it, naming them.

**Ways in, a bench and given places.** A part with `"place": "entry"` is a way in: it stands on
the floor between the people and the row, in front of what `front_of` names. A part with `"place": "bench"` is used
only by processes: it and the processes then stand on a floor of their own over the row. Both need the perspective. Every line is named
`from>to`, a process's own too: `bench-part>process` for what it uses and `process>part` for what it hands on. `to`
may be a list, `"hands_on": {"name": "...", "mark": "..."}` lays a tablet on the line, lit with its line or by an `id` of its own,
and
`"uses": [{"id": "...", "name": "..."}]` names the shared line. A flow may carry `"tie": true` (a thin dotted line),
`"both": true` (two arrow heads) or `"quiet": true` (drawn only where a stop lights both ends). For an arrangement a
decider has approved, `"layout": {"level": {"at": {"part-id": [x, y]}, "why": "..."}}` gives the middle of each
part's foot, x along the row and y back: every part of one level or none of it. Nothing is pushed about there. A covered
name moves on its own face or takes a smaller size, and the first base reaches further left; a name or a line's word
still covered fails `check`.

No part behind the row, or way in, is left hidden. Where the parts painted after it cover more than a third of it,
it is moved back in depth, its place along the row kept, and the floor grows with it; a given place then gets a
warning that says how far. A part no depth within 240 units clears fails `check`, which names both. Bases, tablets
and what stands on a base are left out of this.

The name of a cloud or a cylinder stays inside its outline: it moves on the face, takes a smaller size or, where it has
a space, two lines. Where no place inside is found, `build` warns with the part's name: shorten it.

A process may stand a leg on a part of any shape: it ends on the top or the rim, on a cylinder's cap and on a
cloud's upper edge.

Gates opened over a flow, and their names, lie on no part's name: they go higher, put their names on the left or stand
back along the line, and `check` fails where nothing is clear. On a long line they stand nearer the part it runs to.

A person, way in or outside system that a stop lights takes the subject's colour on every face and figure.

In a stack, a sheet that is not lit shows its mark, pale, where its face can be seen: the top one, or one with room
over it.

A base may open a view. The width limit counts the stretch of it that comes apart, and the frame goes round that.

A `to` list, `mark` in `hands_on`, `name` in `uses`, a flow's `tie`, `both` and `quiet`, and `front_of` are drawn only
under the perspective, in a scene that has an `entry` or `bench` part or a `layout.level`. Anywhere else the build
stops and names the word and the item.

The layout is its own: names are painted on the fronts of their boxes, a box grows taller for a longer name, a plate
is a beam, and boxes are moved apart until no name is covered, both as the drawing stands closed and as it settles
when a part opens. The `ground` check reads it settled.
A top is the lightest face, a front is paper and the side that runs back is the shade; what a stop lights takes a
stronger tint on every face and a heavier outline. A closed `layers` or `steps` view is seams round the box's front and side. A `contrast` check holds the tints apart, light and dark, a
`theme.css` included. A line that ends behind a box keeps its place along that edge in both views, a line between
neighbours runs from the side of one front to the next, and a routed line is solved as the drawing settles.
Every floating word is tied to a place on its own line or plate and is clear in both views. The names of the levels
are drawn only with `"levels": true`.
Its drawing is the closed building. Each element that changes where a stop opens something also carries the number
it ends at, as `data-s-` and the attribute's name (and `data-box0` for a box). Boards and gates carry the two places
they pass through too, as `data-p1-` and `data-p2-`. A still of such a stop, in the page and
in the sheet of stops, shows that end.

In Scroll one clock moves it. A stop that opens something turns the building flat while its view comes on, and names
come last. Leaving runs the same way back, faster. A new stop on the way turns the movement round from where it is. A
link, a jump of more than one stop, reduced motion and `?motion=off` show the end at once. The stage carries
`data-rest` while nothing moves, and the times are one table, `MOVE`, in the page's script.

**An opened view** under the perspective is drawn in its own teal: `theme.css` may set `--sheet-top`, `--sheet-side`,
`--sheet-quiet`, `--mark`, `--mark-soft` and `--mark-wash`. State is ink, a ring for in progress and a dash for not
started. A theme that sets `--state` colours the outline instead, and the sheets carry no ring. What stands round
the subject of a stop fades: far where a view is open (names further), less where the stop lights a line or one part,
not at all where the stop shows the whole building.

**A stack** (perspective). `layers` and `steps` come apart as a stack of sheets, painted from the lowest up. A
box comes apart where it stands and is hidden while open. Of a process or a base, the stretch about its name comes
apart and the rest stays. `"part": "shut"` on the view, on a process too, keeps the part whole and lifts thin sheets
over it on ties. Names stand in one column right of the part, each on a short leader with a dot: a lit one larger,
an unlit one small and grey. `keeps` narrows a sheet in length and depth, in `layers` as in `steps`, and two
sheets `beside` each other may each give their own (from 0.2). `"layout": {"jobs": {"gap": 72, "why": "..."}}`
sets the space between every two sheets; `"at"` still puts a view `right` or `left` of its part. A lit sheet
shows hairlines past its corners, left out under 768 px. There the names of what is not lit are left
out too, save the names of compared lines, and no name of an opened view is drawn under 9 px. Such a view may be
500 units wide and 460 high, and one item may hold six sheets.
A stop may light a sheet inside an item by name, `jobs.today.slots`: only the named ones rise, five at most; with
the item alone, all rise. An item's `"lit_mark"` shows in place of its `mark` where the item itself is lit, and
then raises no sheet on its own; `[]` is a clear face. An unlit item with an empty name keeps its mark, pale.

`links` on a view draw what leaves a face, six at most. A link names sheets of its own view (items, or sheets
inside them) and is told by its keys:

| Link | Drawn |
|---|---|
| `{"from", "to", "at"}` | an upright line with a head between two sheets; `at` is one or more places on the face; `"fan": 4` splits it before it lands, `"gather": 4` joins it as it leaves, `"tie": true` is dotted with no head |
| `{"through": [...], "at", "name"}` | a pin with a dot on top, stamping each sheet it goes through |
| `{"from", "leaves": "left", "name", "mark"}` | a record that leaves, drawn as `mark`, with its reason |
| `{"around": [...], "name"}` | a wire case round neighbouring sheets; `"thick": 12` draws them as blocks with `mark` on top and sides, `"case": 30` is a see-through case with a band, `"row": {"name", "count"}` a row of dots, the last filled |
| `{"from", "enlarge": [u, v], "by": 2.8, "mark"}` | a spot of the face lifted over it, larger |

**Words on trial.** Only one real design has needed these so far, so they may change or go in a later version without a
change of `format`; the changelog will say so: all of `links`, a board's `out` and `gap`, the shapes `judge`, `connector` and
`casing`, a part's `motion` and `file`, a flow's `quiet`. Reach for `layers`, `steps` and the plain words first. A new
word enters the engine when two different designs need it; until then a design draws its own mark.

**Boards** (`"form": "boards"`, on a part, under the perspective): upright slabs on a thin shelf over the part, side
by side, each as wide as its name and mark need, its name on its own face. Four at most, 620 units wide. An item takes
`id`, `name`, `state`, `mark` (stretched over the face under the name) and two more. `out`, from 0.1 to 0.7, is the
level at which its run leaves it: an arrow goes to the next board at that height. `gap` `{"low": "Quoted", "high":
"Charged", "name": "extra"}` draws two compared lines from one start on the board, the space between them filled pale,
with the gap in a bracket and its name beside it.
Opening, the boards come out of the part through the shelf, the back one first, the shelf lifts as they spread, and
shelf, boards and building turn to face the reader as one; leaving runs it backwards. Gates lift out as the camera
settles.

**Steps on a board** (`"lay": "board"` on a `steps` view, on a part): the part stays whole, and over it one lifted board
carries a small pile of sheets for each step, left to right, its name beside it and an arrow to the next. A step
`beside` the one before forks: the two stand to each side of the board. It takes no `back`, `links`, `keeps`, `inside`
or `lit_mark`.

**Gates** (`"form": "gates"`, `"of": "from>to"`, under the perspective): what the system checks on a flow between two
parts, four at most, each an item with `id`, `name`, `state` and `mark`. They stand shut across the line in every picture
that shows the flow and take no room on it. A stop that opens them lifts the same number out over the flow on two dotted
ties, the line passing through each and each name on a stem. A lit one is tinted, the others white and the same size.
The two ends of the flow stay in full.

A link with an `id` is drawn only where a stop lights it, as `view.id`; one without shows with its sheets. A link to a
sheet that is not on show is left out.

**Part shapes** (perspective). A part may say `"shape"`, and is drawn that way inside its own box:

| `shape` | Drawn |
|---|---|
| `store` | three shelves, and a drawer that docks at the next part of the row, in place of the line to it |
| `casing` | a box with a window on linked steps |
| `tray` | an open tray with what is being put together in it |
| `files` | a box of upright sheets, the newest in front |
| `cylinder`, `cloud` | a round store; a hosted system that is not ours |
| `screen` | a plinth and an upright panel with the part's `mark` |
| `person`, `team`, `judge` | one figure; figures behind a table; three behind a higher bench with a seal |
| `connector` | the part's `mark` standing, or a plain face, cabled to a block |

A part among the people that has a shape may carry a `mark`, which stands beside its figures. A `person` may say `"figures": 2` (1 to 3) to stand that many, with no table. A line ends on the
foot of a round shape, and the people are one size on the screen, that of the middle one of their row.

A part may also hold a small file in versions, `"file": {"versions": 3, "mark": "list"}` (2 to 5). It is drawn over
the part, the newest on top with the mark, only at a stop that lights it, as `"lit": ["part-id.file"]`.

Under the perspective a flow is a pipe: a collar on each part it joins and an arrow head, dashed where an end is
`not-started`, in the subject's tint where a stop lights both its ends. `theme.css` may set `--pipe`,
`--pipe-shade` and `--pipe-shine`.

**A lift.** `"picture": {"lit": ["export-job", "worker"], "lift": ["export-job"]}` raises the part off its base,
by its height up to 0.6 of its drawn depth and at least 24, over its footprint and three dotted ties. The row's
lines into it, a line from an outside system with a head on it, and a plate over it with its legs and words are
left out; people's lines end on the footprint. The `lift` check, and `build`, refuse a lift without the perspective,
of anything but a `built` part with `extends`, of two parts, of a part the stop opens, or under a process the
stop lights or opens. A hand-made `drawing.svg` holds what it was drawn with: draw it again under the perspective with
a new lift. `check` warns where the part and its base have the same `state`.

**Phases** (perspective). For a design built in steps that a reader must tell apart. `scene.json` names them in order,
2 to 5, each name 1 to 28 characters: `"phases": [{"name": "Export to a file"}, {"name": "Send the link"}]`. Then:

- Every part that is not built says the phase that first builds it, `"phase": 1`; a rising list, `[1, 2]`, where a
  later phase adds to it. A part that exists and is not built on has none.
- A process takes the latest first phase of what it uses, a line the later of its two ends. A flow, or an item of a
  view, may say its own where that is later.
- `"picture": {"phase": 2}` in the text is a stop of a phase. It takes no `lit`, `open` or `lift`: what phase 2 builds
  is shown strong, earlier things as they are, later ones pale.

Parts stand on numbered courses in the phase's colour, processes carry a numbered tile, later lines a bead, and the key
names the phases. `theme.css` may set `--phase-1` to `--phase-5` (the phases of this design, in order), each with
`--phase-N-ink` for its number, and `--pool`, `--pool-edge` and `--ground-drop` (how far the ground dims, such as
`.15`, and no more than `.5`). Write them as `#rrggbb`, as also the floor, slab, context, rest and pipe colours and `--ink` and `--paper`.
`check` (`contrast`) fails a number under 4.5 to 1 on its colour, a name under 4.5 to 1 on a lit or later face, two
neighbouring phases within 8 L* of each other, and a phase colour within 10 (CIEDE2000) of `--lit`, `--sme` or
`--done`. Without the perspective phases are not drawn, and the build says so.

**A drawing of your own.** `design.json` may name a `drawing.svg` in place of the scene. Start from
`made/drawing.svg`, which `draw` writes. Its contract:

- The `<svg>` has a `viewBox`. Each part or process is a group `<g id="part-ID" data-box="x y width height">`.
- An opened view is a group beside the closed part, drawn over it, with its own parts nested inside:

      <g id="open-export-job" data-part="export-job" data-box="343 -213 311 213" style="display:none">
        <text x="498" y="-181">Export job</text>
        <g id="part-reader" data-box="353 -147 122 44"><text x="414" y="-125">Reader</text></g>
      </g>

  A stop shows it with `"open": ["export-job"]`, and its closed part is then not drawn. `data-part` is the
  part it opens (the name after `open-` where absent) and `data-box` what a zoom frames (the part's box
  where absent). Nested parts need their own `data-box`, and an id no other part has.
- A line, or its word, names what it joins, `data-from="from-id"` and `data-to="to-id"` (or `data-ends`), as `draw` writes it
  on each line's group.

**Zooms and names.** `picture.view` frames the listed parts and opened views; `picture.box` sets the frame as
`[x, y, width, height]`. Where the frame is closer than the whole drawing, a name its edge runs through is
hidden, unless it is about something the stop shows (in `view`, `lit` or `open`; for a line's word, either
end). That one fails `cut`: widen the frame with `picture.box`, or add the part to `view`.

A lit line, or a lit file `part.file`, keeps the parts it belongs to in the picture.

`lit` also takes a line by its name, `from>to`, and a view of gates by its id; `view` takes those too. Under an
opened view `picture.keep` lists parts that stay, pale, where they would be left out, and `picture.narrow` lists
the parts and opened views a phone's frame (under 768 px) holds in place of the wide one, `picture.box` too.

**`states.json`**: the saved state behind each `[[...]]`: `exists`, `in-progress` or `not-started`.

    {"DEMO-1": {"state": "in-progress", "url": "https://tracker.example/DEMO-1", "title": "Write the export", "read": "24 Dec 2026"}}

`title` and `read` are optional. Hovering or focusing the phrase shows the item's title and when it was read, where
there is one to show, and never the state in words.

**`requirements.json`**: what `{{...}}` names. A mark shows the id and text on hover and focus, and lights
`part`, which is optional.

    [{"id": "R1", "text": "A user can export a report.", "part": "export-job"}]

**`glossary.json`**: the first use of each word in a section, outside code and links, shows the expansion.

    {"CSV": "comma-separated values"}

**`theme.css`**: colours. Exactly `:root{...}` and `@media (prefers-color-scheme:dark){:root{...}}`, the same
custom properties in both. The page opens light: the dark block is what the reader's switch shows.
A colour you leave out keeps the look's, light and dark. `check` warns where one you set no longer reads with one you
left out, such as a light `--floor` under the dark boxes.

A complete theme sets every one of these, in both blocks:

```theme
page       --paper --ink --quiet --rule --panel --lit --link --sme
drawing    --edge --top --front --side --slab-top --slab-front --slab-side
           --focus-top --focus-front --focus-side --focus-ink --floor --done
perspective
  building --context-top --context-front --context-side --rest-top --rest-front --rest-side
           --subject-top --subject-front --subject-side --path --floor-edge
  pipes    --pipe --pipe-shade --pipe-shine
  opened   --sheet-top --sheet-side --sheet-quiet --mark --mark-soft --mark-wash --mark-shade --state
```

`--state` gives state a colour of its own, and the sheets then carry no ring (below): leave it out to keep the ring.

**`frames/<name>.html`**: a mock-up shown in a drawer, named by a block of a `more` entry:

    {"label": "The screen", "blocks": [{"frame": "report-screen", "note": "Invented data."}]}

It runs its own scripts in a sandboxed frame that cannot reach the page. It is one file: anything loaded from
outside (a font link, an image address) stops the build, as do inline handlers such as `onclick="..."`.

**Live tracker states** (optional). `"live": {"addon": "linear", "server": "Linear"}` reads issue states
through the viewer's Linear connector, where the page is hosted as a claude.ai artifact; `server` is the
connector's name there. Publish the page with this capability, and each reader is asked once to allow it:

    {"mcp": {"servers": [{"server": "Linear", "tools": ["RetrieveEntities", "get_issue"]}]}}

What this gives up: an add-on page's policy also lets scripts load from the host's runtime,
`https://*.frame.claudeusercontent.com/_runtime/`, so it no longer runs only its own hashed scripts, and
the mock-ups inherit that. A page without the add-on keeps the stricter policy.

`"live": "live.js"` names your own file, which defines `async function liveStates(keys)` returning
`{KEY: "exists" | "in-progress" | "not-started"}`. It may load and call nothing, unless it is written
`{"file": "live.js", "host": "https://tracker.example/api/"}`: one https origin with a path, from which the
page may then load scripts and to which it may connect. The page calls `liveStates` at load, every five
minutes and on return. A missing key, another value or an error keeps the saved state. `"canceled"` keeps it too,
and leaves that phrase out of its point's mark; a saved state cannot be `canceled`. In place of the word, an answer
may be `{"state": "exists", "title": "..."}`, whose title is shown on hover.

## Commands

| Command | Does |
|---|---|
| `init <design>` | Writes a sample design into a repository's `.designs/` folder |
| `draw <design>` | Draws the scene to `made/drawing.svg` (`--step boxes\|layers\|processes`, `--flat`) and every mark to `made/marks.svg` |
| `build <design>` | Writes `page.html` |
| `check <design>` | Checks the design; says how many browser checks were not run |
| `check --full <design>` | Also runs the browser checks in headless Chrome |
| `sheet <design>` | Writes `made/sheet.html`, every stop as a small picture, and prints its warnings. A stop of two moves says both; one whose `view` frames what it lights or opens is one move, and a framed part counts as shown |

The browser checks, at 1440x900, 1280x800, 1024x768 and 390x844, with and without reduced motion: `cut` (a name
cut by the frame), `overlap` (name on name; hidden names count in neither), `sideways` (the page scrolls sideways), `stops` (each stop shows its
lit and open parts in both readings), `hover` (hovering text stresses only what the picture shows), `console` and `names` (a name of an opened view
under 11 px at 1440 wide, or 9 px at 390) and `motion` (a mark turns only in Scroll, at its process's stops).
`names` also warns where any other name is under 9 px at either width, in a picture that does not open larger or in
the phone's Scroll.
Chrome is found through `CHROME_PATH`, then the usual places. A design is finished only on a `--full` report.
Run one browser check at a time on a machine: each opens eight windows of headless Chrome, and several at once can use
up the memory and take the machine down.

Checks without a browser include `ground` (a floor under the outside systems, and their lines flat on it),
`views` (the limits above), `pictures` (it fails a stop whose `keep` leaves nothing to show; it warns of two neighbouring stops with one picture, and a part that an opener or a point's bold lead sentence names and the stop does not light, open or list in `view` or `keep`; at a stop that opens a view, the parts its phrases name that the view may hide; at a stop framed by `view`, the word of a lit line, or of a line with one end in `view`, that runs over the frame; a word wholly outside the frame is named only for a lit line), `shut` (where a group holds two stops or more, its first opens no view; a group of one stop may open at it), `lift` (above), `parts` (every name a text gives is there; it warns where no point is about a part
of the main row), `words` (the em-dash, the banned words and `ban`, read across each whole string, so a link or a part
phrase hides none; code is left alone; sources too), and the warnings `points` (a point of more than two sentences) and
`acronyms` (a word with two capitals in a row that is in neither `glossary.json` nor `names`).

## Exit codes

`0` done. `1` the design is wrong (a build error or a failed check). `2` the call is wrong: an unknown command,
a path that leaves the design folder, another format, or no Chrome for `--full`.

`design.json` carries `format` (the shape of the files) and `engine` (the version that last built it). An engine
builds any design of its format and refuses another.

## Working on the engine

Tests: `npm test`. `node tools/clean-check.js` checks that no address, tracker key or font is in the package. A
release is a tag `v<version>` on a commit where both pass; `package.json` and `.claude-plugin/plugin.json` carry
the same version, or nobody who has the plugin gets the update.

## The skill

This repository is a Claude Code plugin. It carries the engine and the `technical-design` skill
(`skills/technical-design/`): how to reach the decisions and draw the system. The two always have the same version.

    claude plugin marketplace add matsteele/technical-design-engine
    claude plugin install technical-design-engine@technical-design-engine

Add `--scope local` to both for one repository and one person, or `--scope project` for everyone in a repository.
Then ask Claude to design something, or type `/technical-design`.

An organization's own rules go in `.designs/house.md` in its repository, or in your own
`~/.claude/technical-design/house.md`. Nothing in this package names one.

## Licence

MIT. See `LICENSE`.
