# The visual library

The standing vocabulary for a design's drawing: each mark, what it means, when to use it and
the real convention it borrows from. A broad library gives one shared way to read and draw
diagrams, so an entry stays whether or not a design has used it yet, and the file is exempt
from the skill's length targets. It is a lookup. Open it at the shapes step
(`drawing.md`, section 5), after the plain boxes are understood, and search outside it only
for what it lacks. A mark taken from here keeps its meaning: the drawing's allegory may
restyle it, never change what it says.

**How a mark is used.** Each entry has an id and a "Place" line. There are five ways, and
every entry uses one:

| Way | In the drawing |
|---|---|
| A part with a place | A named group in the SVG, in one of the places of `drawing.md`, sections 1 and 4: `base`, `built`, `own`, `process`, `behind`, `front`, `entry` or `bench` |
| A mark on a flow | Drawn on the arrow it belongs to |
| An attachment to a part | Drawn `beside`, `on` or `around` the part it belongs to, never as a part of its own |
| A part's next level | Drawn in the part's opened view |
| An overlay | A sheet over the drawing, shown at one stop |

## Pictures on a face

The built-in marks, for `mark` on a part or an item (`made/marks.svg` shows them all):

| Mark | It says |
|---|---|
| `list`, `table`, `card`, `cells` | rows; rows and columns; one record; many values, some set apart |
| `timeline`, `events`, `span` | steps in order; things that happen at moments; a distance between two ends |
| `chart`, `scatter`, `settle` | amounts compared; measured points and their fit; a value that rises and levels |
| `fork`, `forecast`, `wave` | two courses from one start; what is so and what is expected; a swing about a level |
| `grid`, `bands`, `slots` | equal parts of an area; layers one on another; places, one still empty |
| `tick`, `seal`, `sliders` | it passed; it is approved; settings that are tuned |
| `plug`, `tool` | one thing fitted to another; what a process works on a part with |

## Basic kinds

### `service`
- **Symbolizes:** a part that does work: a service, job, step or command.
- **Use when:** the part transforms, moves or serves something. A rectangle.
- **Not for:** something that only holds data (`store`) or only checks it (`gate`).
- **Borrows from:** the rectangle of block diagrams and the C4 container.
- **Place:** a part: `built` or `own`, or `base` when it is ours and already exists.

### `store`
- **Symbolizes:** a store that is the record.
- **Use when:** data rests here and other parts read it as the truth. A cylinder.
- **Not for:** a faster copy (`cache`), a backlog (`queue`) or a list that only grows
  (`append-only-record`).
- **Borrows from:** the flowchart direct-access storage cylinder (ISO 5807).
- **Drawn:** `"shape": "cylinder"` under the perspective. The engine's `store` shape is another thing: shelves with a drawer.
- **Place:** a part: `built`, `own` or `base`.

### `external-system`
- **Symbolizes:** a system outside ours that feeds one stage or that one stage calls
  (example: a vendor's hosted engine behind the step that sends it runs).
- **Use when:** an external system feeds a stage or works for it without being part of the
  flow. It sits behind that stage on the depth axis, lighter and smaller, joined to it by a
  line. Drawn as a cloud.
- **Not for:** our own existing systems (the foundation, `platform-ground`); a person or an
  organization (the party marks).
- **Borrows from:** architectural line-weight hierarchy (what lies beyond the cut is drawn
  lighter); the C4 model's example diagrams, which draw existing and external systems in
  grey (a convention of the examples, not of the notation's rules).
- **Drawn:** `"shape": "cloud"` under the perspective.
- **Place:** a part: `behind` the stage it feeds or serves. Never at the start of the line.

## Flow and control

### `flow`
- **Symbolizes:** what passes from one part to another: a request, a file, a result.
- **Use when:** something moves. A round pipe joined to a part at both ends, its verb beside it and an arrow head on
  it. Pale at rest, in the subject's tint where a stop lights both ends, dashed where an end is not started.
- **Not for:** the same thing in two places (a tie), a part's supports (a leg nothing passes along), or a leader.
  Those are thin lines.
- **Borrows from:** process flow diagram pipework; block diagram signal line with its arrow head.
- **Place:** a mark on a flow.

### `tuning-loop`
- **Symbolizes:** one part adjusting another until a result fits.
- **Use when:** a calibrator, optimiser or controller sets a value another part runs on.
- **Not for:** a plain write.
- **Borrows from:** control-system block diagram feedback loop (the loop encloses what it
  adjusts); P&ID control loop (the signal line ends on the element it sets); IEC 60617
  adjustability arrow (a mark across a part means adjustable).
- **Place:** an attachment: `on` the part it adjusts.

### `reference-feed`
- **Symbolizes:** reference material read by a loop or check, not a step of its own.
- **Use when:** literature or a held-out set feeds tuning or validation.
- **Not for:** an input the main flow processes.
- **Borrows from:** BPMN data object collection with data associations; P&ID feed line with
  a tee (one source, a line into each part it feeds); block diagram reference input.
- **Place:** a part: `behind`, with a flow into each part it feeds.

### `gate`
- **Symbolizes:** a check the flow must pass before it continues.
- **Use when:** a check sits between producing a result and recording it. Draw it on the
  flow, never beside it (`drawing.md`, section 4).
- **Not for:** a part that transforms data; a person's ruling (`judge`); a failure to finish
  (`retry-loop`).
- **Borrows from:** ASME process chart inspection square; BPMN gateway; P&ID in-line filter.
- **Drawn:** a view with `"form": "gates"` on the flow, under the perspective.
- **Place:** a mark on a flow.

### `cache`
- **Symbolizes:** a faster copy kept in front of a slower source.
- **Use when:** reads go to the copy first and the source stays the truth. A smaller
  cylinder beside what it fronts.
- **Not for:** a store that is the record.
- **Borrows from:** the flowchart direct-access storage cylinder (ISO 5807), drawn smaller;
  memory hierarchy diagrams, where the cache sits between the reader and the store.
- **Place:** an attachment: `beside` the store it fronts.

### `queue`
- **Symbolizes:** work waiting between two parts, with a count or a cap.
- **Use when:** one part produces faster, or at other times, than the next consumes, and the
  backlog matters (a job queue, runs awaiting review). Draw it on the flow between the
  parts, with the count or cap written under it.
- **Not for:** a store that is the record, or a cache.
- **Borrows from:** value stream map inventory triangle with its count beneath, and the FIFO
  lane with MAX (Rother and Shook, *Learning to See*); Enterprise Integration Patterns
  message channel.
- **Place:** a mark on a flow.

### `fan-out-fan-in`
- **Symbolizes:** one job split into many parallel pieces, and their results gathered into
  one.
- **Use when:** a part sends the same job to many workers, sites or scenarios and a later
  part combines the answers (per-site runs, sweep cells, ensemble members). Draw one flow
  opening into a sheaf and closing into one aggregator.
- **Not for:** a hand-off chain, where each party receives from the one before.
- **Borrows from:** Enterprise Integration Patterns Scatter-Gather (a recipient list to
  scatter, an aggregator to gather); BPMN multi-instance marker.
- **Place:** a mark on a flow.

### `retry-loop`
- **Symbolizes:** a failed item tried again a set number of times, then set aside where a
  person can find it.
- **Use when:** a step can fail transiently and the design says how many retries, with what
  backoff, and where failures go. Draw a short loop back into the step with the retry count
  on it, and a siding off the flow ending in a parked store.
- **Not for:** a gate, which rejects on content rather than on a failure to finish.
- **Borrows from:** Enterprise Integration Patterns Dead Letter Channel; BPMN error boundary
  event (a lightning bolt on the activity's edge leading to the error path); capped
  exponential backoff with jitter.
- **Place:** an attachment: `on` the step that retries.

### `batch-or-stream`
- **Symbolizes:** whether work arrives as bounded batches started by a clock or as an
  unbounded stream.
- **Use when:** the design's timing matters: a nightly or quarterly run (a clock at the
  flow's start, the batch drawn as a closed crate) against an always-on feed (a ribbon with
  no ends).
- **Not for:** how long a step takes.
- **Borrows from:** BPMN timer start event (a clock in the start circle); bounded and
  unbounded data in Akidau's "Streaming 101".
- **Place:** an attachment: `on` the first stage of the line.

### `human-step`
- **Symbolizes:** a person doing one step of the flow, with a tool.
- **Use when:** someone reviews, labels or approves inside the process and the flow waits
  for them (a person reads every line before release). Draw the step on the flow with a
  small person mark inside it.
- **Not for:** an outside party whose ruling the output needs (`judge`), or an automated
  check (`gate`).
- **Borrows from:** BPMN user task (a task marked with a person, done with the help of
  software); the C4 model's person.
- **Place:** a mark on the process or the flow, joined to its person in `front`.

## Structure

### `platform-ground`
- **Symbolizes:** our own existing systems that the new system is built on and reuses.
- **Use when:** the parts rest on one platform. It is the base storey they stand on, wide enough to
  stretch under each of them, named at its edge, clickable there, and described in one point; each real piece on it is a named part.
- **Not for:** an external system; a slab off to the side. A figure's floor means one thing:
  with this mark in use, an ownership region takes a group box.
- **Borrows from:** the ground plane of an architectural axonometric; layered architecture
  diagrams, where the platform is the bottom layer.
- **Place:** a part: `base`.

### `exploded-stack`
- **Symbolizes:** one part opened into the layers that make it up.
- **Use when:** a part's breakdown is layers of one thing.
- **Not for:** parts that sit side by side.
- **Borrows from:** exploded axonometric; exploded-view assembly drawing (layers pulled
  apart along one axis, kept in register).
- **Place:** a part's next level: its layers, in the part's opened view. No layer is dropped; a block of stops opens its own layers.

### `layered-store`
- **Symbolizes:** a store whose layers all key to one layer of identities.
- **Use when:** the part a store serves is layered, and one layer says what each record is.
- **Not for:** a store with one kind of content.
- **Borrows from:** GIS layer stack (every layer registered to one base); the structural
  grid repeated on every floor plan.
- **Place:** a part, as a `store`; its layers are drawn as its members, the identity layer first.

### `members`
- **Symbolizes:** a part whose content splits into named members.
- **Use when:** the text names the members (four source databases, the steps of a process).
  Draw that many members, each lit when a phrase names it.
- **Not for:** a count with no names.
- **Borrows from:** drawing keynote tags; the numbered balloons of an assembly drawing.
- **Place:** a part's next level: its members.

### `append-only-record`
- **Symbolizes:** a record that only grows; past entries never change, and current state is
  read from it.
- **Use when:** a register, event log or run history is the source of truth and a correction
  is a new entry. Draw a strip of numbered cells growing to the right, the newest open, the
  older drawn as settled.
- **Not for:** a store whose rows are updated in place.
- **Borrows from:** Jay Kreps's log (records ordered older to newer, left to right); event
  sourcing (state rebuilt from an append-only store, undone by a compensating event).
- **Place:** a part: `built`, `own` or `base`.

### `lineage-trail`
- **Symbolizes:** where a result came from: its inputs, the run that made it, and who was
  responsible.
- **Use when:** the design must show provenance to an auditor (every input hashed, each
  number traceable to its run). Draw results and inputs as one shape, runs as another,
  responsible parties as a third, time running left to right and derivation arrows pointing
  back to the inputs.
- **Not for:** the forward data flow itself; the trail is read backward from a result.
- **Borrows from:** W3C PROV diagrams (entity oval, activity rectangle, agent pentagon, edges
  pointing into the past); OpenLineage's run, job and dataset model.
- **Place:** an overlay.

### `trust-boundary`
- **Symbolizes:** a line where control changes hands; whatever crosses it is authenticated,
  validated or treated as untrusted.
- **Use when:** data or credentials pass between our system and an outside party, or between
  environments with different owners (a service account into an external API, a client
  upload). Draw a dotted line across the flows it cuts, named on the line. Dotted, never
  dashed: dashes mean not started.
- **Not for:** an ownership region, which need not change trust.
- **Borrows from:** the trust boundary of threat-modelling data flow diagrams (a dotted
  line, as in Microsoft's Threat Modeling Tool and STRIDE practice).
- **Place:** a mark on each flow it cuts, joined into one named line.

### `ownership-region`
- **Symbolizes:** the parts one team, organization or account is responsible for.
- **Use when:** several owners share one drawing and the reader must see who runs what. Draw
  a lightly tinted floor under the parts, named at its edge; regions may nest.
- **Not for:** where the floor is already the platform (it then takes a group box); a trust
  boundary; a party who supplies inputs (`team-table`, `person`).
- **Borrows from:** BPMN pools and lanes (lanes assign responsibility for what sits in
  them); AWS architecture group boxes (account, region, network) that nest.
- **Place:** an attachment: `around` the parts it owns.

## Parties

### `person`
- **Symbolizes:** one person in a role.
- **Use when:** one individual supplies or reads something.
- **Not for:** a team or an organization.
- **Borrows from:** C4 person; UML actor.
- **Drawn:** `"shape": "person"` under the perspective; `"figures": 2` (1 to 3) stands that many beside its mark.
- **Place:** a part: `front`, whether they supply something or read the result.

### `team-table`
- **Symbolizes:** a group that meets and supplies named inputs.
- **Use when:** a team, not one person, owns inputs. A table ringed by heads; each letter on
  the table matches the input it feeds, with a labelled flow to it.
- **Not for:** one person.
- **Borrows from:** architectural plan furniture symbol (table ringed by seats); drawing
  keynote tags (a letter on the object matches the schedule).
- **Drawn:** `"shape": "team"` under the perspective.
- **Place:** a part: `front`.

### `judge`
- **Symbolizes:** a verifier or regulator whose ruling the output needs.
- **Use when:** an outside party must approve before the next hand-off: a bench across the
  flow, person figures behind it.
- **Not for:** an automated check (`gate`); a person working inside the process
  (`human-step`).
- **Borrows from:** ASME process chart inspection square (on the bench front); BPMN gateway;
  C4 person.
- **Drawn:** `"shape": "judge"` under the perspective.
- **Place:** a part: `front`.

### `hand-off-chain`
- **Symbolizes:** one output passing through parties in order.
- **Use when:** each party receives from the one before: one flow, an arrow at each
  hand-off. A party outside the chain stands apart from it.
- **Not for:** readers who each read the source directly.
- **Borrows from:** value stream map (stages in one line); swimlane process chart hand-offs.
- **Place:** a mark on the flows between `front` parts, drawn as one flow.

## Reading surfaces and results

### `reading-surface`
- **Symbolizes:** what a part shows its readers: a screen, a report, a record view.
- **Use when:** text must be read inside a drawing with depth. It may lift out of its part
  at an angle, and ends facing the reader.
- **Not for:** decoration, or a part's name, which tilts with the face it sits on. Any other
  text is level.
- **Borrows from:** unidirectional dimensioning in ASME Y14.5 (all text reads from the
  bottom of the sheet); billboard labels in 3D graphics.
- **Place:** an attachment: `on` its part.

### `record-view`
- **Symbolizes:** a screen or page that reads a record and shows results from it.
- **Use when:** readers see results through it. Draw a pane facing the viewer with a small
  chart mark (a box with a line, no real data), which tells it apart from a check drawn as a
  pane across the flow and from a screen people type into.
- **Not for:** the record itself: a view is never the record.
- **Borrows from:** the chart icon of dashboard tools; a drawing's elevation view.
- **Place:** an attachment: `beside` its store.

### `uncertainty-band`
- **Symbolizes:** a result that is a distribution, not one number: a central path with bands
  that widen as uncertainty grows, or the many members it came from.
- **Use when:** a design reports quantiles or ensemble outputs (P10 to P90 of a run, a Monte
  Carlo sweep). Draw the band behind the central line, its edges labelled by quantile; draw
  thin member lines when the reader needs the spread itself.
- **Not for:** a single deterministic output.
- **Borrows from:** the Bank of England fan chart (bands widening with the horizon, paired
  by probability); the ensemble "spaghetti" plot against the summary cone of hurricane
  forecasts.
- **Place:** an attachment: `on` a `reading-surface` or `record-view`, as what it shows.

### `before-after`
- **Symbolizes:** two states of the same system, and what changes between them.
- **Use when:** a design moves from a baseline to a target (the current pipeline and the
  proposed one). Draw the two states in the same frame, side by side at the same scale, with
  the gap called out as its own labelled mark.
- **Not for:** two options still being decided; those are options, not states.
- **Borrows from:** ArchiMate plateau and gap (a gap tied to a baseline and a target
  plateau); Tufte's small multiples (one design repeated with different data).
- **Place:** an overlay.

### `release-timeline`
- **Symbolizes:** versions of a thing over time: where they branch, merge and are tagged.
- **Use when:** the design depends on which version is current, provisional or a record (run
  versions, a method's revisions, a model's releases). Draw one lane per line of work, a dot
  per version, a tag at each release and a merge where one line absorbs another.
- **Not for:** a schedule of tasks, which is a plan, not a figure mark.
- **Borrows from:** Driessen's git branching model diagram (a lane per long-lived branch,
  tagged releases); Mermaid's gitGraph (commit, branch, merge, tag); ArchiMate transition
  plateaus.
- **Place:** an attachment: `on` a `reading-surface` or `record-view`, as what it shows.

## Strategies that worked

Start from what the reader asks at a stop, not from a form. These have each carried a real stop. The words are the
engine's, in the README; mix them, or answer the question another way (`drawing.md`, section 5).

| The reader asks | Strategy | In the engine |
|---|---|---|
| What is in it? | Lift it apart; the sheets keep the count and order they have when shut | `layers` |
| What does it do, in what order? | A stack read from the top, an arrow from each step to the next | `steps` |
| What is left at the end? | Each step smaller than the one before; what is dropped leaves at the side, with its reason | `steps` with `keeps`, a link that `leaves` |
| Where can it go two ways, or go round again? | Two sheets at one height; an arrow back to where it starts again | `beside`, `back` |
| How do these states or runs compare? | Boards side by side facing the reader; on the last, two lines from one start and the gap between them named | `boards`, `gap` |
| What must be true before it passes? | Gates standing on the flow, lifted out to be read | `gates` |
| What do all of these share? | One pin through every sheet it stamps | a link `through` |
| What is fixed together? | One case round the sheets | a link `around` |
| Which small field matters? | That spot of the sheet, lifted and larger | a link that `enlarge`s |
| What does each step leave behind? | A small pile for each step, all on one board | `steps` with `"lay": "board"` |
| Why open the same part twice? | A second view of it in another form, for the other question | two views `of` one part |

## Familiar things that chose a mark

Examples of a familiar thing choosing a mark for one role. A drawing takes one allegory for
the whole (`drawing.md`, section 5), so use these as starting points for marks from that
one world, not as a set to mix. The words stay out of the page's text.

| Role | Allegory | Mark it chose | Where it stops being true |
|---|---|---|---|
| A selected body of evidence from several sources | A bookcase, one shelf per source | `members` | Nothing is lent out or put back |
| A process that narrows many records to few | A funnel that grows out of the part it draws from: the part opens, the rest recedes and goes nearly transparent | `members`, one band a step, with `gate` bars | Removed records are kept, with reasons |
| One record per run | An archive of filed records | `store`, with folder tabs along the front edge | A record is never taken out or refiled |
| A list that only grows | A ledger | `append-only-record`: numbered cells, the last one open | A correction is a new entry, never an edit |
| Existing ways in | A front desk | `service` on the `base` under the first step | It passes requests on and decides nothing |
| What the system is built on | The ground | `platform-ground` | It can change under the system |

## How it grows

A strategy that worked once belongs here, said in general words, for the next design to try. The engine is slower to
follow: a strategy becomes a word of `scene.json` when a second, different design needs it.

At the end of a design, the designer lists the references it gathered that the library
lacks, as candidate entries in the shape above, in `page-notes.md`. A reference is read for
its convention, stated in words (what the mark means, when it is used); its image does not
drive a design. Adding an entry is a change to this skill. It
goes through the skill's own change process, on the owner's yes (`house.md`). Never edit an
installed copy in place.
