# Changelog

Each version says what a design must change to move up to it.

## Unreleased

Build again. Most designs need no change. Look at these:

- A design without phases is drawn as before. Its page differs only in the script.
- Perspective: phases are new. `scene.json` may name the steps a design is built in (`phases`, and `phase` on parts,
  processes, flows and view items), and a stop may show one (`"picture": {"phase": 2}`): numbered courses, tiles and
  beads, a second line in the key, and colours that `theme.css` may set and `check` holds to being read (README,
  Phases).

## 0.6.1

Build again. Most designs need no change. Look at these:

- A stop that opens nothing and has `keep` shows what it lights, lifts and keeps, and nothing else: other parts, their
  lines and the floors are left out, and the frame goes round what is left, however small. A part that stands on a base
  stays where a line that stays ends on that base. `view` is not used at such a stop, and `sheet` and `pictures` no
  longer count it as shown, and `pictures` warns of the unused `view`: take `view` out. To keep
  such a stop as it was, take `keep` out of it; else list in `keep` what must stay.
- `pictures` fails a stop whose `keep` leaves nothing to show. Light or keep a part there, or take `keep` out.
- `pictures`: a part a stop leaves out is named only where an opener or a point's bold lead sentence is about it, and
  a part in `view` or `keep` counts as shown. An exception under `fail` for a warning that is gone now fails: remove it.
- Perspective: a part behind the row, or a way in, is no longer hidden. Where the parts painted after it cover more
  than a third of it, it is moved back in depth and the floor grows with it. A given place (`layout.level`) that was
  not kept gets a warning: give the place it moved to, or leave it. A part no depth within 240 units clears fails
  `check`: move it, or what hides it, along the row. Bases, tablets and what stands on a base are left out.
- Perspective: lifted gates and their names lie on no part's name. They go higher, turn their names to the left or
  stand back along the line; where none of that is clear, `check` says whose name is covered: move that part or shorten
  the names. On a long stretch gates stand nearer the part the line runs to, and where both ends would make their names
  too small the frame leaves out the end the line runs from.
- `house.md` is looked for beside the design, then in each `.designs/` up to the repository's root. Each block comes
  from the nearest file that has it, and the guards of all of them add up: `check` and the certificate name each file
  that gave one. A `house.md` beside a design, or in a `.designs/` above it, that was passed over is now read: read the
  files `check` names, and take out what should not run.
- Outside a repository a `house.md` beside a design is not read. Put it in the `.designs/` that holds the design.
- A design folder that is the root of its own repository is not read for guards, and `check` says so.
- A dark block of a drawing made by hand must be a block of its own, `@media (prefers-color-scheme:dark){...}`, or
  with `light`; `and` may add a condition. A list of queries, `not`, or a block inside a rule stops the build, which
  names the file: write the block in that form.
- A design with no `group` in any text file takes its tabs and numbers from the sections' `eyebrow`s, where no name
  comes back after another and one run at least holds two stops. Else there are no tabs and the numbers go straight
  through. A `group` always wins. To have no tabs whatever the eyebrows say, give the first text file one `group`.
  A " · " inside a link or code does not split an eyebrow.

Also new; every page has the new frame:

- The page round the drawing is one frame for every design: the drawing left and the text right with the divider and the
  stops' dots between them; a bar with the groups as tabs, the filters, the title and a Scroll or Scan switch; a number
  line over each title; the stops not being read faded.
- Scan reads as a document. The whole drawing stands once, at its start. A section's picture is small, under its title,
  and where the stop frames no less than the whole drawing it is framed on what the stop lights, opens or lifts,
  with the words of the lit lines. A
  section whose picture would show nothing new has none. Every picture opens larger on a click, a tap, Enter or Space,
  so a click on a part in Scan no longer goes to its point. A filter that hides the section being read goes to the first
  one it keeps. On paper a picture is as wide as the text.
- Scan has a contents list at the right of the text from three sections up, and under 900 px a strip under the bar.
- A page opens light, whatever the computer is set to. A button beside the Scroll or Scan switch (on a phone, at the
  end of the filters' row) turns it dark, and the browser remembers. The dark block of a `theme.css` is what that button
  shows; printing and `made/sheet.html` are light. Nothing to change in a design.
- Points, marks, questions and linked phrases look like one another in every design: dots and dashes, a ringed `?`, a
  berry ring for subject matter, the state sign after a phrase, a diamond before a requirement.
- A line inside a point that starts with its own number shows the number, in the accent colour, where the dash
  would be. Steps inside a point are written so.
- A list under a paragraph inside a point stands one level further in than the paragraph.
- The names of a trail stand under the title, before the first text, and no longer above the number line.
- A stop that shows only what it lights, lifts and keeps frames the words that stay too, so that the words of a
  lit process are not cut.
- The divider's keys start from the text's real width and stop where the style does, so that they go the right way on
  a tablet and every press moves something on a wide window.
- Without scripts a question and a subject-matter point have the list's dot again.
- A glossary term in a question is explained where it is first read: in what it affects, before the background.
- Beside the text the key is the page's own, at the drawing's lower left, and is no longer scaled with the drawing.
- Where an opened view's frame cannot hold every lit part and keep the view's names readable, it gives way step by
  step: lit bases run past it, then the parts that only other stops light go, and last all lit parts. `check --full`
  warns of a lit part the last step leaves out in a window of 768 px or more.
- A page opened at the address of a point places it by the room the bar and the drawing really take.
- On a phone the key and the stops' dots each have their own room under the drawing, and every control takes a tap of
  44 px.
- Where the tabs do not fit beside the page's title, the title gives way to them.
- A row with more tabs than fit fades the edge that has more behind it, and always holds the current tab whole.
- The words of what a process takes in fade with their surroundings at a framed or opened stop, on the page and in `sheet`.
- Without scripts the groups in the bar wrap, and the bar goes with the page, so that no name is cut.
- The skill groups a page's stops into a few tabs of several stops each. The headings of a spec are what the text covers,
  not a tab each.
- Documents: a base may extend a base; where a part that people start and processes run on stands; every property of a
  complete `theme.css`; one browser check at a time on a machine.
- A guard takes `{text}`: `made/text.txt`, all a reader can see or hover, named in the certificate.
- `check` without a browser names the word of a lit line, or of one with an end in `view`, that a framed stop may cut.
  A word wholly outside the frame is named only for a lit line.
- `check` without a browser names, one line a stop, the parts an opened view may hide from the stop's phrases.
- `sheet`: a stop of two moves says both. A stop whose `view` frames what it lights or opens is one move, whichever
  gates it opens, and a part in `view` or `keep` counts as shown.
- `views`: a view too wide says by how many units, and how much of its longest name to cut.
- Perspective: the name of a cloud or a cylinder stays inside its outline. It moves on the face, takes a smaller size
  or breaks into two lines. A name that still runs out is warned of: shorten it.
- Perspective: a long base can open a view. Its width counts the stretch of the base that comes apart, not the whole
  slab, and the frame goes round that.
- Perspective: an unlit sheet whose face can be seen, the top one of a stack or one with 30 units or more over it,
  shows its mark, pale.
- Perspective: people, ways in and outside systems that a stop lights take the subject's colour on every face, their
  figures too, with their outline in the mark colour and their name in ink. Unlit, they look as before.
- Perspective: a process's leg stands on every shape. Each part now says where its top is (`data-top` on its group),
  a leg on a cylinder ends on its cap and one on a cloud on its upper edge, and `ground` reads the foot against it.

## 0.6.0

Build again: `page.html` and `made/sheet.html` differ, and so does a drawing that has marks or a key of states.

To move up:

- The key under the drawing no longer names the marks. To keep them, write `"key": "marks"` at the top of `scene.json`.
- A design with `"look": "layers"` stops the build: that look was removed. Write `"perspective"` or take the key out (a
  design with a `lift` needs `perspective`).
- A `theme.css` written for `layers`: the perspective reads its `--path` and `--subject-*` too, and `--rest-*` for the
  design at rest. `check` fails a theme under which a stop's subject does not stand out (`contrast`): set `--rest-*` as
  well, or take those properties out.
- A hand-made `drawing.svg` drawn with `layers` stops the build: draw it again.
- A group of two stops or more whose first stop opens a view fails the new `shut` check: give it a first stop that shows
  the part shut, and open it at the next.
- A design with `layout.level` fails `check` where a name or a line's word is left covered: move the part.
- A banned phrase that a link, a part, a state or a requirement split, or that ran across a point's first full stop,
  passed `words`. It is now read across the whole string, so `check` may fail where it passed.

New:

- Under the perspective a closed `steps` view shows its strata, not a chain of nodes. A stack beside a `files` part
  is tied to its newest card.
- A tablet on a line lights with its line, or by the `id` in its `hands_on`. A line to a part a stop lifts ends on
  the foot the part leaves.
- `check` warns where a `theme.css` colour no longer reads with a look's colour it leaves out.
- In an opened view the name of a pin or of a row of dots stands clear of the sheets and their names.
- Where a design has a way in, a bench or typed places, a covered name moves on its own face, plinths grow to hold
  their names, and a mark on a base stands after its name. A quiet line, drawn only while lit, no longer counts
  against the place of a word.
- Under 768 px an opened view leaves out the names of what a stop does not light, save those of compared lines, and
  no name of it is drawn under 9 px.
- A view may take `"form": "gates"` with `"of": "from>to"`: gates shut on a flow that lift out over it when opened,
  less high where they would stand on a part.
- Under 768 px, where the drawing in Scroll is too small to read, a tap opens it larger, as a still does. The
  check `names` warns where a name outside an opened view is under 9 px at 1440 or 390.
- A part of the drawing that leads to the text is reached with Tab and followed with Enter, not by the mouse only.
- A page read without scripts shows the whole drawing after the text, and no buttons.
- Where a stop's frame cuts the key under the drawing, the whole key is hidden, not a piece of it.
- Fixed: the word of a flow with gates stands just under or over them, and no word lies on shut gates.
- Fixed: the open ground's word keeps off the floor's black edge.
- Fixed: the key under the drawing goes on to further lines, where many marks in use made the drawing very wide
  and the building tiny in it.
- Fixed: in Scroll the stop dots stood across the bar at the top while the page's head was still in view.
- `check --full` waits longer on a page of many stops: it used to give up at 30 seconds and fail every browser check.
- A stop's picture may say `keep` (parts that stay beside an opened view) and `narrow` (what a phone's frame
  holds). `lit` and `view` take a line's name, `from>to`. Under an opened view the ends of a lit line and the part
  of a lit file stay in the picture.
- Fixed: a part whose view came apart at one stop stayed hidden at a next stop that opened it `"part": "shut"`. A process may carry its own `mark`.
- The skill's library has the strategies that worked, by what the reader asks, and says how to invent one where none fits.
- The README names the words on trial: a later version may change them without a change of `format`.
- A `steps` view may take `"lay": "board"`: small piles on one lifted board, with a fork for `beside`.
- A view may take `"form": "boards"`: upright boards on a shelf that turns to face the reader, for states that are
  compared, with `out` and `gap` on an item. They come out of their part, spread, and turn with the building.
- Under the perspective: a part may be `entry` (with `front_of`) or `bench`, and `layout.level` gives the places a
  decider approved. A flow may carry `tie`, `both` and `quiet`; a process's `to` may be a list, its `hands_on` may
  carry a mark and its `uses` a name. These last words and `front_of` are drawn only in a scene with an `entry` or
  `bench` part or a `layout.level`; elsewhere the build stops and names the word and the item.
- Without the perspective, a scene that uses a word only it draws (`shape`, `links`, `gap` and the like) gets one
  warning that names them.
- Under the perspective, a flow is drawn as a pipe: a round tube with rounded bends, a collar where it meets each
  part and an arrow head on it. It takes the subject's tint where a stop lights both its ends, which replaces the surface under a
  line, and is dashed where an end is not started. A leg that carries a result or a start is a pipe too, and no longer
  takes the accent. A plain drawing is unchanged.
- The perspective's still picture: gaps only as wide as a verb needs, the floor 24 past what stands on it,
  a verb within 12 of its line, and outside systems drawn fainter, shut or lit.
- The perspective's drawing carries, on each element, what it ends at where a stop opens something
  (`data-s-...`, `data-box0`). Stills, the sheet of stops and their frames use that end. Draw again.
- One clock moves the drawing beside the text: under the perspective a stop that opens something moves from closed to
  open and back, a change of mind turns round where it is, and newly lit things come on in turn, paths last. Jumps,
  links, reduced motion and `?motion=off` show the end at once. A turning mark runs on the same clock.
- Marks have new words: `expected` (a short fine dash), the tones `shade` and `wash`, the weight `hair` and a
  `small` dot.
- A `mark` may be a list, drawn one over the other. A mark in `marks.json` may give lists for the top, front and
  side of a block. New primitive `round`.
- Eleven more built-in marks: `grid`, `events`, `settle`, `fork`, `wave`, `bands`, `scatter`, `plug`, `tool`,
  `slots`, `forecast`. A `marks.json` that already has one of these names keeps its own.
- `"motion": "turn"` on a part turns its mark while a process that uses it is the stop's subject. `check --full`
  has one more check, `motion`.
- A long page can be moved through: with two or more `group` names, they stand in the bar with the current one
  marked.
- Scroll is offered under 768 px wide too: the drawing stays at the top, each stop in its narrow frame, and the text
  runs below. On a page that opens in Scan, a narrow window still does. `check --full` now looks at Scroll at 390 px as well, so it can
  fail on a design that passed before.
- In Scroll: a dot for each stop of the current group, and keys that step through stops and groups.
- A link or an address that leads to a point leaves it in sight: under the bar, and in Scroll just above the reading
  line.
- A link followed while reading keeps the reading the reader is in. Only an address that names a reading, or the
  first load, decides it.
- An address that cannot be decoded, such as `#100%`, counts as none: it no longer stops the page's script.
- A divider between text and drawing that the reader can drag, kept in their browser.
- A click on a part of the drawing goes to the nearest point about it.
- `"moved"` in `design.json`: an old address leads to the new one.
- `"font"` in `design.json`: the design's own WOFF2 font, embedded in the page and the drawing on it. `check --full`
  fails a name that such a font makes wider than its part.
- With `"opens": "scroll"`, a page opened at a stop or point and a narrow window open in Scroll too. An address may name the reading: `#scan/stop`, `#scroll/stop/point`.
- In Scroll the address follows the reader, so a copied one shares the stop being read.
- The key under the drawing holds the states, those of an opened view's items among them. With `"key": "marks"` in
  `scene.json` it names every mark in use too, and `words` and the other text checks read those names.
- `"look": "perspective"` draws the scene as a building seen from one place: the perspective. It has its own layout,
  with names on the fronts, its own softer tints, closed views drawn in their own form, and a check, `contrast`. The
  names of the levels are drawn only with `"levels": true` in `design.json`.
- `init` writes `"look": "perspective"`, so a new design starts with it.
- Guards: `.designs/house.md` may name the repository's own commands in a `guards` block, and `check --publish` runs
  `check --full`, then each of them, and writes `made/publish.json` with the hash of the page where all pass.
- The skill: a page built another way is adopted first (`references/adopt.md`), and every publish runs
  `check --publish`. Without Chrome it runs `check` and the guards, and says the page was not checked in a browser.
- `decimals` in `.designs/house.md`: the places drawing coordinates are printed with, the last never 0, so that a guard
  that scans for numbers cannot match one by chance.
- A `person` part under the perspective may say `"figures": 2` (1 to 3).
- Under the perspective a part may say its `shape`: `store`, `casing`, `tray`, `files`, `cylinder`, `cloud`,
  `screen`, `person`, `team`, `judge` or `connector`. A part among the people that has a shape may carry a mark.
  Under the perspective a line ends on the foot of a round shape, and the people are one size on the screen.
- `"file": {"versions": 3}` on a part under the perspective: a small file over it, shown at a stop that lights
  `part-id.file`.
- Opened views under the perspective take a teal style of their own (`--sheet-top`, `--sheet-side`, `--sheet-quiet`,
  `--mark`, `--mark-soft`, `--mark-wash`), a theme that sets `--state` colours state on the sheets instead of the
  ring, and what stands round the subject of a stop fades.
- Under the perspective `layers` and `steps` are a stack: a box comes apart in place, a process or a base about its
  name. New words: `"part": "shut"` on a view, `gap` in `layout.VIEW`, `keeps` and `beside` in `layers` too.
- A stop may light a sheet inside an item as `view.item.sheet`; `"lit_mark"` on an item; an item may hold six
  sheets (it was four), with or without the perspective. An opened view under the perspective may be 500 units wide.
- `links` on a view under the perspective: `from`/`to` with `fan`, `gather` and `tie`, `through`, `leaves`,
  `around` with `thick`, `case` and `row`, and `enlarge`; an `id` shows a link at one stop. Six to a view.
- `must_keep` in `design.json`: sections and questions that must go on existing unless `moved` names them. `require`:
  fields that may not be empty, with excused exceptions.
- A pattern in `ban` may carry `catches`, an example it must catch. A term in both `names` and `glossary.json` fails:
  take it out of one.
- `ban` takes patterns with excused exceptions, and `"fail"` in `design.json` names warnings that fail the check.
- `words` reads the title of each state in use, from `states.json`.
- A step may be a point with its own body, and may write its number with `"step"`. A new check, `steps`: a written number
  goes on from a list before it in the group, or it fails.
- A question's options start closed, with how many there are. They are open in print and with scripts off.
- The suggested option may carry `source`, shown beside it. A question may carry one too, shown as a point's is.
- One set of state signs in text and drawing: a check for exists, a half disc for in progress, an empty ring for not
  started. A state phrase's dots are replaced by them, the drawing's small circle is a half disc, and its key pictures
  all three. A dashed outline still says not started.
- A point whose phrases have states has their sum as its bullet: a check, a half disc or a ring. With `live` it
  follows the tracker and leaves canceled issues out. A `live` file of your own may answer `"canceled"`.
- A state phrase gives the item's title and the date read on hover and focus, never the state in words: `title` and `read` in `states.json`,
  optional, or what `live` answers. The Linear add-on now reads titles.
- A drawer's button over one table or one list says so, with how many rows or items.
- `"trail"` on a text file and `"at"` on its sections: a few names above each title, the current one marked.
- Under 768 px a stop with both `picture.box` and `picture.narrow` takes `narrow`. The box holds on wider windows.
- On a phone the page no longer scrolls sideways: a path or address too long for a line breaks.
- A point and its first state phrase in one state draw one sign, the bullet. A sign stays on the line its phrase starts
  on where the phrase runs over two.
- `"key": "marks"` in `scene.json` adds the marks in use to the key under the drawing, which by default holds only the
  states.

## 0.5.0

Nothing to change in a design: without the new keys the drawing is byte for byte as before. `page.html` and
`made/sheet.html` differ, because their script changed, so build again. `check` prints one more line, `lift`.

- `"look": "layers"` in `design.json`: one fill for each meaning, a surface under a line whose ends a stop
  lights, the accent on legs that carry a head, and the names of the layers at the left margin.
- `"lift": ["part"]` on a stop's picture, with the look: the part rises off the base it extends.
- `init` writes `"look": "layers"`, so a new design starts with it. A design you have keeps its look.
- A new check, `lift`.
- The licence is MIT.
- Fixed: a page opened straight at a Scroll stop that opens a view threw and never finished loading.

## 0.4.1

Nothing to change in a design. Without `.designs/house.md` the skill reads your own `~/.claude/technical-design/house.md`.

## 0.4.0

The package is now named `technical-design-engine` (its command file is `technical-design-engine.js`); a design
needs no change for that.

The package is a Claude Code plugin: the skill is in `skills/technical-design/` and runs the engine beside it. An
organization's rules move from the skill's `references/house.md` to `.designs/house.md` in its repository.

The format is still 1 and every 0.3.0 design still builds: a design must change nothing. It may now warn, where a
process has no home for its result or nothing takes it.

Pictures that change on purpose:

- A process is a thin plate over the row, on legs that stand on the parts it uses, in place of a bar above the
  far edge with faint drops. Its result lands in one part, shown by the head on that leg.
- No line joins a person and a process. `by` shows on the leg of the part the person starts it through; `to` a
  person rests the result in the last part used, and a line runs from there to the person.
- People stand on the floor in front of the row. Their lines lie on it and climb the base to a part.
- The floor is drawn where there is a person or an outside system, not only an outside system.
- While a part's view is open, an unlit plate over it is left out.
- Flat: `by` goes to the part it starts through; the drop to where a result lands carries the head and word.

New: `ground` also checks that no line joins a person and a process, that each process has an upright leg on
each part it uses, that people stand on the floor and that their lines lie on it or climb a base. Warnings for a
result with no home or no taker, three processes over one stretch and a person joined to an outside system.

## 0.3.0

The format is still 1 and every 0.2.0 design still builds, with nothing to change. A line names its ends as
`data-from` and `data-to`; a hand drawing that uses `data-ends` is read as before.

Pictures that change on purpose:

- Outside systems stand on the row's own ground, further back, on a drawn floor; their lines lie flat on it.
  Every tilted drawing with an outside system changes.
- Every line is one group naming its ends, so every drawing with lines differs in its source.
- Arrow heads that would have met on one edge of a part are spread along it.

New:

- `views` in `scene.json`: a part, base, outside system or process opened as `steps` or `layers`, with the
  same items shown shut on its front. `layout.VIEW.at` with `why`. A stop lights items as `view.item`.
- Ten built-in marks, a project's own in `marks.json`, `mark` on a part or an item. `draw` writes
  `made/marks.svg`.
- Checks `ground`, `views`, `points` and `acronyms`; `parts` covers items and warns on a part of the main row
  that no point is about; `words` reads sources. In the browser, `names`. A design that passed may now warn.
- `design.json` takes `names`: short forms that need no glossary entry. `draw` reads the text files.
- The sample opens a `layers` view and a `steps` view.
- A stop that opens a view is framed on the view, its part and what it lights, at every width, with names of
  at most 20 px. A part it lights far away is left out where it would take those names under 11 px (9 on a phone).
- A process can open its own steps. A lit sheet is a pale tint with its outline and mark in the accent colour.

Not drawn yet: a record that leaves a step sideways with its reason.

## 0.2.1

Nothing to change: the format is still 1. A hand drawing whose lines carry words should name their ends,
`data-ends="from-id to-id"`, or a zoom hides such a word where its frame cuts it.

- `cut` and `overlap` no longer count names in a view that is not open.
- At a stop framed closer than the whole drawing, a name the frame cuts is hidden where it is about nothing
  the stop shows. One that is still fails `cut`, and the message says how to clear it.
- Live states work on claude.ai: an add-on page lets the host's runtime scripts load. A design's own live file
  may name one https origin and path.
- A long name on a base part stays inside it, `design.json` takes `x`, `build` leaves `made/drawing.svg` alone
  for a hand drawing, and an option label ends before its effect.

## 0.2.0

Nothing to change: the format is still 1 and every addition is optional.

- A still scales to its column and at most 80% of the window. Where its smallest name would be under 9 px it
  opens larger in the drawer. Before, it kept its own width and scrolled.
- `check --full` runs six checks in headless Chrome: `cut`, `overlap`, `sideways`, `stops`, `hover`, `console`.
  New check names without a browser: `requirements` and `frames`.
- `design.json`: `opens` (`scan` or `scroll`) and `live` (tracker states read while the page is open).
- New optional files: `requirements.json` with `{{phrase|R1}}`, `glossary.json`, `frames/<name>.html` with a
  `{"frame": "name"}` block in a drawer.
- A tip stays inside the window. The sample's second stop shows the whole drawing, so no name is cut.

## 0.1.0

First version: `init`, `draw`, `build`, `check`, `sheet`.
