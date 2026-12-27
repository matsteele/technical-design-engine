# The drawing

The drawing animates a diagram. It does not tell a story.

## 1. The composition

Every part has one `place`, taken from what the thing is (`decide.md`, section 3), and `draw`
puts it there: `base` at the bottom, `built` parts standing on it and touching it, `own` parts
on their own ground.

- Each direction means one thing. Along: flow. Down: what the row stands on. Back: outside
  systems. Front: people. Up: a process or open part. The row is the one line of new work.
- A process lies over the parts it uses; its result lands in one.
- A person uses a part, never a process: the part they start it through shows who starts it. A part that people start
  and processes run on is `built` in the row, with a flow from the person to it and the part in the process's `uses`.
- A base may extend a base, where one slab stands on another (`README.md`, Places).
- A stop opens a part or shows the process over it, not both.
- The thing designed is the focus, by tone and size. Under the perspective (`"look": "perspective"` in
  `design.json`, which draws the scene as a building seen from one place; section 10), by size and line weight: the
  fill belongs to what the stop is about.
- Lines join only things that are used but not extended.
- Arrows to the people in front follow the order a result is handed on, not one arrow to each.
  Ask who prepares it for whom.
- A hard case is solved in the opened view, not by breaking layers. A design with no process
  or no base says so.
- Draw the intended design even where today's code differs; `state` says which: `exists`,
  `in-progress` (issue open, work started) or `not-started`, even if less runs.
- A part not worked out stays off the drawing.
- **Flat** (`--flat`) is for print or a very small design.

## 2. The order of drawing

1. **Boxes, then layers, then processes** (step 4). Write `scene.json` (format:
   `README.md` beside the engine) and run `draw` with
   `--step boxes`, `--step layers`, then `--step processes`. Plain boxes with names.
   Anything that will open later is already a box here.
2. **Storyboard and layout** (step 6), after the text exists. The storyboard is the stops in
   words: per stop, the title, what changes, what is lit or open, and which points sit there.
   It also puts the stops into the page's few tabs (`page.md`, section 1).
   The layout is one table: each view with its items, what each stop lights, and every position,
   size and frame the engine does not set. Both are finished before anyone draws.
3. **Shapes and marks** (section 5), then **opened views** (section 6).
4. **The sheet of stops** (section 8), then **motion, into the page** (section 7).

The closed drawing is built once, on the finished layout, then the opened views side by side on
it.

**Not drawn by the engine:** a shape of your own. Use a plain box. Where the decider needs more than a box, copy `made/drawing.svg` to `drawing.svg`, name it in
`design.json` and edit it by the README's contract.

## 3. Processes

A process is drawn as a process: in its own layer, with what goes in, what is done, and the
named thing it hands on. A chain of processes is one picture. Each process opens to the same
depth as the others, and each expects an opened view. An output that feeds another process has a
home (the part that keeps it) and a form (a file, a record, a set of parameters).

## 4. Conventions a drawing gets wrong

- An arrow carries a verb and runs one way: the way the data or the request moves. Arrows
  are clean, few and never crossed where a reorder avoids it.
- Under the perspective, a flow is a pipe joined to a part at both ends (`visual-library.md`, `flow`). Ties, leaders and the
  links inside an opened view stay thin lines.
- A way in that people use stands between them and the row (`place: entry`); what only processes use stands with
  them on their own floor (`place: bench`). Type no places: `layout.level` is for an arrangement already approved. With
  typed places, a name or a line's word the engine cannot clear fails `check`: move the part it names.
- A part behind the row, or a way in, that others would hide by more than a third is moved back in depth; typed places
  get a warning that says how far. Where no depth clears it, `check` names both parts: move one along the row.
- A process may use a part of any shape: its leg ends on the top, the rim or the cap, and on a cloud's upper edge.
- Gates opened on a flow keep off every part's name. A `views` fault that says one would be covered means there is no
  room: give the two ends more distance.
- A lit person, way in or outside system takes the subject's colour, as a lit part of the design does.
- A sheet that is not lit still shows its mark, pale, where its face can be seen.
- A base may open a view, however long it is: the frame goes round the stretch that comes apart.
- A name on a cloud or a cylinder stays inside its outline, on two lines if need be; where none can, `build` warns.
- A tablet (`hands_on` with a `mark`) lights with its line, or by the `id` you give it there.
- A flow's `tie`, `both` and `quiet`, a list in `to`, a `mark` in `hands_on`, a `name` in `uses` and `front_of` are
  drawn only under the perspective, in a scene with a `place: entry` or `place: bench` part or a `layout.level`.
  Elsewhere the build stops.
- A check is a gate on the flow it guards, never a box beside it. Draw as a gate only what
  the system enforces.
- Each party is drawn as what it is: one person, a team, a verifier.
- Nothing is drawn twice. A copy is drawn as a copy and names its source.
- Draw a neighbour's interface, never its inside.
- No number sits on the drawing unless the text uses it. No tracker key, requirement id,
  person's name, cost or date.

## 5. Shapes, marks and one allegory

Once the decider understands the plain boxes, each main part gets a shape that says what it
does. Open `visual-library.md` now.

- Say what each part is in the engine's words: it holds layers, or it runs steps. The engine
  draws the shape. A part you cannot say that way stays a box.
- A small picture on a face is a mark. If the drawing still reads without it, it is a mark. If
  not, it is structure, so make it an item.
- A mark is only for a real part that the drawing does not already show. Where the points
  describe the inside of one part, open the part before adding marks.
- **One allegory for the whole drawing.** Choose it as a step of its own, with the decider
  seeing the choice. Every mark comes from the same world. The allegory stays in the
  drawing: no label, heading or sentence names it.
- **A mark shows the idea in the text**: a padlock for a frozen input.
- **Data is drawn as what it is**: map layers for layers, stamps on a record, a cube for an
  array.

**When nothing fits, invent.** The library and the forms are where to start, not the limit. For the one or two ideas
the design turns on, sketch two or three ways to draw each that differ in kind, not in detail, even where a form would
do, and show the decider the best beside the plain one. Take the one a cold reader understands with the fewest
words. Build it from the least that carries it: marks of your own in `marks.json`, then the engine's forms put together in
a new way, then a view or a whole `drawing.svg` drawn by hand (README). By hand you lose the engine's movement and some
of its checks, so say so when you offer it. Every rule of this file still holds for what you invent: one meaning for
each direction, state by its sign, nothing drawn twice. Write what worked in `page-notes.md` as a strategy for
`visual-library.md`.

The drawing's key holds the states. `"key": "marks"` at the top of `scene.json` adds every mark in use, under its own
name: use it where the marks are few, and give a mark in `marks.json` a name a reader understands.
In Scroll the page shows the key itself, under the drawing at its left, at one size. Stills and the sheet keep the key
in the drawing.

## 6. Opened views

An opened view rises from its part, which stays in sight and named, so the reader knows where
they are. It is drawn at the depth its text needs and no deeper.

- Closed and open, a part shows the same items, the same count, in the same order.
- Give a part one view for each form. A stop lights items in that view. It never draws the part
  again.
- Type no position. If a view must move, say `at` (`above`, `right` or `left`) and why.

In `scene.json`, beside `parts`:

    "views": [{"id": "jobs", "of": "job-sheet", "form": "layers", "items": [
      {"id": "today", "name": "Today's jobs", "mark": "list"}]}],
    "layout": {"jobs": {"at": "right", "why": "clears the plate"}}

- `form` is `layers`, `steps` or `boards`. `boards` are for states that are compared, or one run after another, on a
  part, under the perspective: four at most. An item may say `out`, the level (0.1 to 0.7) at which its run leaves
  it for the next board, and `gap` `{"low", "high", "name"}`: two compared lines from one start on that board, the
  space between them filled and named. `"lay": "board"` on `steps` sets them as small piles on
  one lifted board over a part, where each step is a set of files or records. `gates` stand on a flow, `"of": "from>to"`, and lift less where they would stand on a part, for what the system checks as something passes:
  four at most. A stop asks with `"open": ["jobs"], "lit": ["jobs.today"]`, a
  point with `"about": ["jobs.today"]`. With no item lit, all stand open.
- `mark`, on a part or an item, is a built-in (`list`, `table`, `tick`) or the project's own,
  from `marks.json`. In a mark, `expected` draws what is projected, planned, empty or taken away, and `wash` a
  range or case over a thing. `mark` may be a list, drawn one over the other. `"motion": "turn"` turns a part's
  mark at the stop of the process that uses it: one in a drawing, for the thing being worked on.
- The README and `sample/` have the rest: returns, forks, sheets inside an item, every mark, the
  limits. A view too wide says by how many units, and how many characters to cut from its longest name.

Start with `layers`, `steps` and plain boxes. The README lists the words on trial (`links` among them): use one only where
the plain drawing fails to show the idea, since a later version may change it.
The page fades what a process takes in with the rest of its surroundings, and keeps it while the process is lit.

## 7. Stops and motion

- **One move per stop**: a pan, a zoom, an opening, a closing or a change of what is lit. `sheet` names both where a stop
  makes two. A stop whose `view` frames what it lights or opens is one move.
- **As many stops as the changes justify.** There is no cap, but two neighbouring stops that
  show the same picture merge. Two stops about different things never look the same.
- **A part's stops** usually run: the part closed and named, the part opened, then closed and
  pulled back.
- **A long process** runs: an intro that shows all of it, then two or three blocks of
  related steps, each opening its own layers, then outputs, rules and checks. Not a stop per
  step.
- **A stop opens the part its text is about**, and shows what its main points name or count,
  usually by lighting them on the shared drawing.
- **Sub-points and questions light nothing and move nothing.** Nothing moves or lights
  without a reason the reader can see. Hovering text stresses only a part the stop's picture
  already shows. It never brings back one the picture left out.
- **Few camera moves, and smooth ones.**

With `"look": "perspective"` the page does the moving: it turns the building flat as a part comes apart and runs the same way back. Nothing of it is set in a design.

## 8. The sheet of stops and the cold reader

Before any motion is built, `sheet` puts every stop of the storyboard on one sheet. The designer
reads each of its warnings and decides: many are passing mentions.

Then the **cold reader**, given nothing but the sheet, says what it thinks each picture shows.
Ask it only:

1. What is each thing, and which things are ours already, extended or new?
2. Which pictures look the same?
3. Where a part is open, what is it part of?
4. What does each process take in and hand on?

Where its answer differs from the title, fix the picture, not the title. On `spec` the same
reader gets the one picture and the first and last questions.

## 9. The carry-over list

Before a redraw, list what the old drawing did that worked: each idea, with keep, redraw or
drop, and a reason for every drop. Show the list with the first rough picture. An idea the
decider approved after seeing it is kept unless they say otherwise.

For a page being adopted, the same list covers the text, the behaviour and the checks (`adopt.md`).

## 10. Style and the perspective

- An architect's drawing: line work and few tones.
- The outline shows state. The lit outline, or under the perspective the fill, shows what the
  stop is about. Never use one for both.
- A dashed outline means only "not started", and a half disc before a name "in progress". A dotted hairline is a tie: the same thing in two
  places, such as an opened view over its part. A tie is never an outline.
- Line weight sets the subject above its ground. You fade nothing yourself: a part is drawn in full or
  left out. Parts that look alike differ by a mark, not by colour alone.
- One 3D tilted style for the whole drawing. Names tilt with the faces they sit on. All other
  text is level.
- The perspective writes names on the fronts. The `contrast` check fails a `theme.css` under which a stop's subject does not stand out,
  and warns where a colour you set does not read with one you left out. The page opens light: the dark block of
  `theme.css` shows where the reader switches to dark, so look at the page both ways.
  It names no levels unless `design.json` says `"levels": true`.
- On a phone an opened view names only what the stop lights, all of it where nothing is lit.
- Its opened views take `--sheet-top`, `--sheet-side`, `--mark` and `--state` from `theme.css`; with `--state` the
  sheets carry no ring. The page fades what stands round a stop's subject by itself.
- Its stacks: a box comes apart in place; `"part": "shut"` on a view keeps the part whole under thin sheets.
  `keeps` narrows a sheet, `layout.VIEW.gap` with `why` sets the space between sheets. Light an inside sheet as
  `view.item.sheet`; give an item `lit_mark` where its face changes while it is lit. A view's `links` draw lines, pins, records that
  leave, cases and lifted details between its sheets (README); give a link an `id` to show it at one stop only.
- Under the perspective a part may say its `shape`: `store`, `casing`, `tray`, `files`, `cylinder`, `cloud`, `screen`,
  `person`, `team`, `judge` or `connector`. A group of people may carry a `mark`, its own object.
  `"file": {"versions": 3}` on a part is a small file in versions, shown at a stop that lights `part-id.file`.

**A font of the design's own** (`font` in `design.json`) reaches the drawing, but its boxes are still sized from a
table of Helvetica's letter widths. Run `check --full` after adding one, and shorten the names it fails.

Where a guard scans for numbers, `.designs/house.md` sets the decimals of coordinates (`house.md`): never move a part
to quiet a guard.

## 11. Layers of ideas

For `full`. A stop often carries more than one idea: what is there, what is new, what crosses
it, what is handed on. The perspective gives each its own form. `init` writes `"look": "perspective"`; add it by hand
to the `design.json` of an older design.

**First name the ideas in the stop**, as a short list, before drawing. Most stops have two or
three. A stop with five is two stops.

**Then choose a form for each, from what the thing is and does.**

| The idea | What it is and does | Form |
|---|---|---|
| A thing that holds or runs | a store holds, a service runs | a box, shaped as section 5 says |
| What it is made of | layers held, steps run | an opened view, tied to its part |
| A route across things | a request crosses, a file travels | a pipe, lit at both ends |
| An order of work | a job runs over several parts | a process: a plate above them |
| A result handed on | a file, a record, a link | the pipe down from its process |
| Something new on something old | a new job on a worker we have | the new part lifted off the old |
| What the stop is about | the subject | the strong fill |

You type no colour: the engine takes each form from `place`, `state` and `lit`. A fill means
one thing in the whole drawing: white is context, grey is ground we have, a pale tint on a top is
the design at rest, a stronger tint on every face is this stop's subject.

**The lift** is the one thing the scene cannot say. Say it on the stop:

    "picture": {"lit": ["export-job", "worker"], "lift": ["export-job"]}

Lift only a `built` part that extends a base, one in a stop, and only where the stop's text
says new on old. A stop lifts a part, or opens it, or shows the process over it.

**Light one or two things in a stop.** Where everything is strong, nothing is.

**No detail for texture.** If a mark or a tie can go and the stop reads the same, it goes.

**Check each stop in a second.** Look at the picture small and say what it is about. If the
answer is not the stop's title, light fewer things, or give the idea another form.

## 12. Phases

Phases are for a design built in steps a reader must tell apart. One phase needs none. `scene.json` names them
(`phases`), and the engine draws the numbers and the colours (README, Phases; perspective only).

- Give every part to be built the phase that first builds it. Use a list only where the text says what the later
  phase adds.
- Introduce the phases in the first tab, one stop each (`"picture": {"phase": n}`), in order. A closing tab may repeat
  the same stops.
- After that, light parts for what the text is about, not for their phase.
- Never set a colour for a phase in the scene. Never use a phase colour for anything else.
