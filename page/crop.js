/* The framing rule and the names a frame cuts. The page and the sheet of stops embed this file, and src/sheet.js
   reads it too, so it holds function declarations only.

   At a stop framed closer than the whole drawing, a name the frame's edge runs through is hidden, unless it
   belongs to something the stop shows: that one is a framing fault, and `check --full` fails it. Where the stop
   opens a made view, no part stands in its way and no box is left without its name (`clearAround`). */
/* Does a stop open a made view? Such a stop ends at the settled drawing. */
function opensMade(drawing, stop) {
  return (stop.open || []).some(name => drawing.querySelector(`g[id="open-${name}"][data-made]`));
}

/* The settled numbers (src/settled.js writes them) put on the elements of a drawing: how it ends such a stop. */
function putSettled(svg) {
  for (const element of svg.querySelectorAll("*")) {
    for (const {name, value} of [...element.attributes]) {
      if (name.startsWith("data-s-")) element.setAttribute(name.slice(7), value);
      if (name === "data-box0") element.setAttribute("data-box", value);
    }
  }
}

/* On a phone no name of an opened view is drawn under 9 px: where the frame would make one smaller, it grows.
   A view on its way out is hidden when this is asked, and keeps the size it has. */
function floorNames(svg, [, , width, height], [wide, tall], narrow) {
  const least = 9.2 / Math.min(wide / width, tall / height);
  const open = [...svg.querySelectorAll("g[data-made]")].filter(view => view.style.display !== "none");
  open.flatMap(view => [...view.querySelectorAll("text")]).forEach(text => {
    text.style.fontSize = "";
    if (narrow && parseFloat(getComputedStyle(text).fontSize) < least) text.style.fontSize = `${least.toFixed(2)}px`;
  });
}

function holdsAll(frame, whole) {
  return frame[0] <= whole[0] && frame[1] <= whole[1]
    && frame[0] + frame[2] >= whole[0] + whole[2] && frame[1] + frame[3] >= whole[1] + whole[3];
}

/* What the frame shows of the drawing: more than the frame where the picture's box has another shape */
function seenArea(svg, [x, y, width, height]) {
  const box = svg.getBoundingClientRect(), scale = Math.min(box.width / width, box.height / height);
  const wide = box.width / scale, tall = box.height / scale;
  return {left: x - (wide - width) / 2, right: x + (width + wide) / 2, top: y - (tall - height) / 2, bottom: y + (height + tall) / 2};
}

/* A phone's window holds only what the stop's `narrow` lists, where it has one */
function ownFrame(stop) {
  return stop.narrow?.length && matchMedia("(max-width:767px)").matches;
}

/* The parts a stop lights: by their own id, as the ends of a lit line `from>to`, or as the part of a lit file */
function litParts(stop) {
  return (stop.lit || []).flatMap(id => id.includes(">") ? id.split(">") : [id.replace(/\.file$/, "")]);
}

/* The parts a name is about: the groups it stands in, or for a line's word the ends of its line */
function aboutIds(text) {
  const line = text.closest("[data-from], [data-ends]");         // data-ends: a hand drawing's way, as before
  const ends = line && (line.dataset.ends ?? `${line.dataset.from} ${line.dataset.to || ""}`);
  const ids = ends ? ends.split(" ").filter(Boolean) : [];
  for (let g = text.closest("g[data-part], g[data-open]"); g; g = g.parentElement.closest("g[data-part], g[data-open]")) {
    ids.push(g.dataset.part, g.dataset.open);
  }
  return ids;
}

function stopIds(svg, stop) {
  const view = Array.isArray(stop.view) && !closedKeep(stop) ? stop.view : [], open = stop.open || [];
  const opened = open.map(name => svg.querySelector(`g[data-open="${name}"]`)?.dataset.part);
  const shown = ownFrame(stop) ? stop.narrow : [...view, ...(stop.lit || [])];
  const phased = ownFrame(stop) ? [] : phaseParts(svg, stop);      // a phone's own frame leaves parts out on purpose
  return new Set([...shown, ...(stop.lift || []), ...phased, ...open, ...opened].filter(Boolean));
}

/* Does any corner of the letters of a name fall outside `seen`? Both are in the drawing's own units. */
function crosses(svg, text, seen) {
  const box = text.getBBox();
  if (!box.width) return false;
  const matrix = svg.getScreenCTM().inverse().multiply(text.getScreenCTM());
  const high = Math.min(box.height, .75 * parseFloat(getComputedStyle(text).fontSize));   // the letters, not the line
  const top = box.y + (box.height - high) / 2;
  return [[box.x, top], [box.x + box.width, top], [box.x, top + high], [box.x + box.width, top + high]]
    .map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix))
    .some(p => p.x < seen.left || p.x > seen.right || p.y < seen.top || p.y > seen.bottom);
}

/* The box of an element, and whether two boxes cross or one holds the other, all in the drawing's own units */
function areaOf(svg, element) {
  const box = element.getBBox(), matrix = svg.getScreenCTM().inverse().multiply(element.getScreenCTM());
  const points = [box.x, box.x + box.width].flatMap(x => [box.y, box.y + box.height]      // all four: a name on a top face leans
    .map(y => new DOMPoint(x, y).matrixTransform(matrix)));
  const across = points.map(p => p.x), down = points.map(p => p.y);
  return {left: Math.min(...across), top: Math.min(...down), right: Math.max(...across), bottom: Math.max(...down)};
}
function crossing(a, b) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
function holds(outer, inner) {
  return inner.left >= outer.left - 1 && inner.right <= outer.right + 1
    && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
}
function dataBox(group) {
  const [x, y, width, height] = group.dataset.box.split(/[\s,]+/).map(Number);
  return {left: x, top: y, right: x + width, bottom: y + height};
}

/* A stop that opens nothing and has `keep` shows what it lights, lifts and keeps, and nothing else */
function closedKeep(stop) {
  return Array.isArray(stop.keep) && !(stop.open || []).length;
}
function keptParts(stop, drawing) {
  return new Set([...litParts(stop), ...stop.keep, ...(stop.lift || []), ...phaseParts(drawing, stop)]);
}

/* A stop that names a phase has no lit part: the parts its phase builds are its own */
function phaseParts(drawing, stop) {
  if (!stop.phase) return [];                   // by data-part: a copy on the page or the sheet has ids of its own
  return [...drawing.querySelectorAll(`g[data-part][data-phase~="${stop.phase}"]:not([data-open])`)].map(g => g.dataset.part);
}

/* How a thing built in the phases `list` stands at the stop of phase `at` */
function whenOf(list, at) {
  return list.includes(at) ? "now" : list[0] > at ? "later" : "past";
}

/* A phase's stop, told on the drawing: its number on the drawing, and on each thing of a phase how it stands */
function phaseLight(svg, stop) {
  stop.phase ? svg.setAttribute("data-phase-at", stop.phase) : svg.removeAttribute("data-phase-at");
  for (const element of svg.querySelectorAll("[data-phase]")) {
    const list = element.getAttribute("data-phase").split(" ").map(Number);
    stop.phase ? element.setAttribute("data-when", whenOf(list, stop.phase)) : element.removeAttribute("data-when");
  }
}

/* At such a stop every other part goes, with each line that has a gone end, the floor of the processes unless one
   of them stays, and the ground's floor unless a person or an outside system stays */
function keepOnly(svg, stop) {
  if (!closedKeep(stop)) return;
  const kept = keptParts(stop, svg), gone = new Set(), places = new Set();
  // A line that stays and ends on a base ends against the storeys on it: they stay too.
  const ends = new Set([...svg.querySelectorAll("[data-from]")].flatMap(line => {
    const from = line.dataset.from, to = (line.dataset.to || "").split(" ").filter(id => kept.has(id));
    return kept.has(from) && to.length ? [from, ...to] : [];
  }));
  for (const storey of svg.querySelectorAll("g[data-storey]")) {
    if (ends.has(storey.dataset.storey)) kept.add(storey.dataset.part);
  }
  for (const part of svg.querySelectorAll("g[data-part]:not([data-open])")) {
    if (kept.has(part.dataset.part)) places.add(part.dataset.place);
    else gone.add(part.dataset.part), part.classList.add("away");
  }
  for (const line of svg.querySelectorAll("[data-from]")) {
    const to = (line.dataset.to || "").split(" ").filter(Boolean);
    if (gone.has(line.dataset.from) || (to.length && to.every(id => gone.has(id)))) line.classList.add("away");
  }
  for (const token of svg.querySelectorAll("g.token")) {
    if (token.dataset.item.split(">").some(id => gone.has(id))) token.classList.add("away");
  }
  for (const pool of svg.querySelectorAll("g.pool")) if (gone.has(pool.dataset.pool)) pool.classList.add("away");
  const empty = [];
  if (!places.has("process") && !places.has("bench")) {
    empty.push(...[...svg.querySelectorAll("g.deck")].flatMap(deck => [deck, deck.previousElementSibling]));
  }
  if (!places.has("front") && !places.has("behind")) empty.push(...svg.querySelectorAll("polygon.floor, polygon.edge"));
  if (!places.has("own")) empty.push(...svg.querySelectorAll("g.ground"));
  empty.filter(Boolean).forEach(e => e.classList.add("away"));
}

/* The boxes of the words that stay beside them: what a kept process takes in, and the words of the lines that stay.
   The drawing gives a word's middle only, and is not on show when it is framed, so its width is reckoned generously. */
function keptWords(drawing, stop) {
  const kept = keptParts(stop, drawing);
  return lineWords(drawing, line => {
    const to = (line.dataset.to || "").split(" ").filter(Boolean);
    return kept.has(line.dataset.from) && (!to.length || to.some(id => kept.has(id)));
  });
}

/* Is a line lit: by its own name, or by both its ends? */
function litLine(line, stop) {
  const lit = stop.lit || [], from = line.dataset.from, ends = (line.dataset.to || "").split(" ").filter(Boolean);
  return ends.some(end => lit.includes(`${from}>${end}`)) || [from, ...ends].every(id => lit.includes(id));
}

/* The boxes of the words of the lines that `wanted` takes */
function lineWords(drawing, wanted) {
  const letter = 7, high = 16;                                  // units for a letter of a line's word, and its height
  return [...(drawing.querySelectorAll?.("[data-from] text, text[data-from]") ?? [])]
    .filter(text => wanted(text.closest("[data-from]"))).map(text => {
    const wide = text.textContent.length * letter;
    return [Number(text.getAttribute("x")) - wide / 2, Number(text.getAttribute("y")) - high / 2, wide, high];
  });
}

/* The parts to leave out: each one that is not lit and that the view crosses or whose name the frame would
   cut, and a lit one the narrow frame cuts. A base keeps its slab and loses only its name. A process's plate
   over an opened part is in its way however short the view: the plate and the view are not shown together. */
function partsAway(svg, kept, stays, views, crossed, seen) {
  const gone = new Set();
  for (const part of svg.querySelectorAll("g[data-part]:not([data-open])")) {
    const id = part.dataset.part, names = [...part.querySelectorAll("text")];
    const cut = names.some(t => !holds(seen, areaOf(svg, t)));
    if (views.has(id) || (kept.has(id) && !cut)) continue;
    if (stays.has(id)) names.filter(t => cut || crossed(areaOf(svg, t))).forEach(t => t.classList.add("cropped"));
    else if (part.classList.contains("slab")) names.filter(t => cut || crossed(areaOf(svg, t))).forEach(t => t.classList.add("cropped"));
    else if (cut || crossed(dataBox(part)) || (part.dataset.uses || "").split(" ").some(used => views.has(used))) {
      part.classList.add("away");
      gone.add(id);
    }
  }
  return gone;
}

/* Does the stroke of a line run through one of these boxes? */
function runsThrough(line, areas) {
  return [...(line.matches("line") ? [line] : line.querySelectorAll("path"))].some(stroke => {
    const long = stroke.getTotalLength();
    for (let at = 0; at <= long; at += 4) {
      const p = stroke.getPointAtLength(at);
      if (areas.some(a => p.x > a.left && p.x < a.right && p.y > a.top && p.y < a.bottom)) return true;
    }
    return false;
  });
}

/* While a made view is open: the parts in its way go, with every line that has a hidden end, and every other
   name the view would stand on */
function clearAround(svg, stop, seen) {
  svg.querySelectorAll(".away").forEach(e => e.classList.remove("away"));
  const open = (stop.open || []).map(name => svg.querySelector(`g[data-open="${name}"][data-made]`)).filter(Boolean);
  if (!open.length) return keepOnly(svg, stop);
  const sheets = open.flatMap(view => [...view.querySelectorAll("g.item")])
    .filter(g => g.getBoundingClientRect().width).map(g => areaOf(svg, g));
  const crossed = area => sheets.some(sheet => crossing(sheet, area));
  const views = new Set(open.flatMap(view => [view.dataset.part, view.dataset.with].filter(Boolean))), kept = new Set([...(stop.lit || []), ...litParts(stop)]);
  for (const view of open.filter(view => view.dataset.with)) {   // an end of gates that the frame leaves out goes
    const end = svg.querySelector(`g[data-part="${view.dataset.part}"]:not([data-open])`);
    if ([...end?.querySelectorAll("text") ?? []].some(text => !holds(seen, areaOf(svg, text)))) views.delete(view.dataset.part);
  }
  const gone = partsAway(svg, kept, new Set(stop.keep || []), views, crossed, seen);
  const names = open.flatMap(view => [...view.querySelectorAll("text")])
    .filter(t => t.getBoundingClientRect().width).map(t => areaOf(svg, t));
  for (const line of svg.querySelectorAll("[data-from]")) {
    const to = (line.dataset.to || "").split(" ").filter(Boolean);
    const lit = [line.dataset.from, ...to, ...to.map(end => `${line.dataset.from}>${end}`)].some(id => kept.has(id));
    const struck = !lit && runsThrough(line, names);
    if (struck || gone.has(line.dataset.from) || (to.length && to.every(id => gone.has(id)))) line.classList.add("away");
  }
  for (const text of svg.querySelectorAll("text")) {
    const part = text.closest("g[data-part]:not([data-open])")?.dataset.part;
    const cutWord = text.closest("[data-from]") && !holds(seen, areaOf(svg, text)); // a line's word the frame runs through
    const under = () => { const area = areaOf(svg, text); return crossed(area) || names.some(name => crossing(name, area)); };
    const stoodOn = !text.closest("g[data-open]") && !views.has(part) && !kept.has(part) && under();   // by a sheet or a name
    if (cutWord || stoodOn) text.classList.add("cropped");
  }
}

/* Would a line's end at a raised part hang in the air? A row line's would, and a line from an outside system with
   its head on it, which the box covers. A person's line ends on the footprint, and so does one that only leaves. */
function endsInAir(line, up, place) {
  const to = (line.dataset.to || "").split(" ").filter(Boolean), ends = [line.dataset.from, ...to];
  if (!ends.some(id => up.has(id))) return false;
  const others = ends.filter(id => !up.has(id)).map(place);
  if (others.includes("front")) return false;
  if (!others.includes("behind")) return true;
  return to.every(id => up.has(id)) || line.querySelectorAll(":scope > polygon.head").length > 1;
}

/* A raised box would stand on part of a line's word behind it: that word is hidden */
function cropUnder(svg, raised) {
  const box = dataBox(raised), up = Number(raised.dataset.lift);
  const over = {left: box.left, right: box.right, top: box.top - up, bottom: box.bottom - up};
  for (const text of svg.querySelectorAll("[data-from] text")) {
    if (crossing(areaOf(svg, text), over)) text.classList.add("cropped");
  }
}

/* At a stop that lifts a part, the lines that would end in the air go, and so does a plate over it, with its legs
   and words */
function liftAway(svg, stop) {
  const up = new Set(stop.lift || []);
  if (!up.size) return;
  const part = id => svg.querySelector(`g[data-part="${id}"]:not([data-open])`);
  const plates = [...svg.querySelectorAll('g[data-place="process"]')]
    .filter(g => (g.dataset.uses || "").split(" ").some(id => up.has(id)));
  plates.forEach(g => g.classList.add("away"));
  [...up].map(part).filter(Boolean).forEach(raised => cropUnder(svg, raised));
  const gone = new Set(plates.map(g => g.dataset.part));
  for (const line of svg.querySelectorAll("[data-from]")) {
    const to = (line.dataset.to || "").split(" ").filter(Boolean);
    const over = gone.has(line.dataset.from) || (to.length && to.every(id => gone.has(id)));
    if (over || (line.classList.contains("line") && endsInAir(line, up, id => part(id)?.dataset.place))) {
      line.classList.add("away");
    }
  }
}

/* A lifted part rises out of its box: the frame grows to hold it */
function holdLift(drawing, stop, found) {
  let [x, y, width, height] = found.frame;
  for (const id of stop.lift || []) {
    const data = drawing.querySelector(`g[id="part-${id}"]`)?.dataset, up = Number(data?.lift);
    if (!up) continue;
    const top = Number(data.box.split(/[\s,]+/)[1]) - up - 8;
    if (top < y) [y, height] = [top, height + y - top];
  }
  return {...found, frame: [x, y, width, height]};
}

/* The names of the layers stand left of the drawing: a stop that frames the whole of it, closed and with nothing
   lifted, grows to hold them, unless they would be under 9 px there. `high` is the most a still may be tall. */
function holdLevels(drawing, stop, found, [wide, tall], high) {
  const left = Number(drawing.querySelector("g.levels")?.dataset.left);
  const whole = (!stop.view || stop.view === "all") && !closedKeep(stop) && !stop.box && !(stop.open || []).length && !(stop.lift || []).length;
  if (!whole || !Number.isFinite(left)) return found;
  const [x, y, width, height] = found.frame, across = x + width - left;
  if (13 * Math.min(wide / across, Math.min(tall, high || tall) / height) < 9) return found;
  return {...found, frame: [left, y, across, height], levels: true};
}

/* A base keeps its slab in every frame, which runs past it anyway, so it need not be framed whole */
function isBase(part) {
  return Boolean(part.classList?.contains("slab"));
}

/* A made view has one frame at every stop that opens a view of its part: the view with its part, and every part those stops
   light. It is never held back to show more of the drawing. Where that would make the view's names too small in the
   room there is, the frame gives way step by step: first the lit bases are left to run past it, then the parts that
   only other stops light, and last it keeps to the view and its part (`alone`). No name is drawn over 20 px:
   the frame grows instead. `room` is [wide, tall] in px; `tall` is Infinity for a still, which takes its height
   from the frame. */
/* px for one unit of the drawing, at most: a name of 13 units is then 20 px. A function, since the page runs
   before this file's own values are set. */
function mostPx() {
  return 20 / 13;
}

function madeFrame(drawing, stop, stops, [wide, tall], narrow) {
  const margin = 22, smallest = 11.5, least = narrow ? 9 : 11;  // the smallest name's units, and the px it may show at
  const box = selector => drawing.querySelector(selector)?.dataset.box.split(/[\s,]+/).map(Number);
  const made = (stop.open || []).filter(name => drawing.querySelector(`g[id="open-${name}"][data-made]`));
  if (!made.length) return null;
  const own = made.map(name => drawing.querySelector(`g[id="open-${name}"]`).dataset.part);
  const others = made.map(name => drawing.querySelector(`g[id="open-${name}"]`).dataset.with).filter(Boolean);
  const views = made.map(name => box(`g[id="open-${name}"]`))       // gates: with both ends of their flow
    .concat([...others, ...(others.length ? own : [])].map(id => box(`g[id="part-${id}"]`)).filter(Boolean));
  const partOf = name => drawing.querySelector(`g[id="open-${name}"][data-made]`)?.dataset.part;
  const sharing = stops.filter(s => (s.open || []).some(name => own.includes(partOf(name))));
  const litOf = (lighting, bases) => lighting.flatMap(litParts).filter(id => !own.includes(id))
    .map(id => drawing.querySelector(`g[id="part-${id}"]`)).filter(part => part && (bases || !isBase(part)))
    .map(part => part.dataset.box.split(/[\s,]+/).map(Number));
  const scale = ([, , w, h]) => Math.min(wide / w, tall / h);
  const all = litOf(sharing, true);
  const lit = [all, litOf(sharing, false), litOf([stop], false)]
    .find(boxes => scale(frameRound(views.concat(boxes), margin)) * smallest >= least);
  const alone = all.length > 0 && !lit;
  let [x, y, w, h] = frameRound(views.concat(lit ?? []), margin);
  const far = others.length > 0 && scale([x, y, w, h]) * smallest < least;
  if (far) {       // gates stand nearer the end their line runs to: the frame leaves out the end it runs from
    const near = made.map(name => box(`g[id="open-${name}"]`)).concat(others.map(id => box(`g[id="part-${id}"]`)).filter(Boolean));
    [x, y, w, h] = frameRound(near, margin);
  }
  if (tall !== Infinity && scale([x, y, w, h]) > mostPx()) {
    const grown = [Math.max(w, wide / mostPx()), Math.max(h, tall / mostPx())];
    [x, y, w, h] = [x - (grown[0] - w) / 2, y - (grown[1] - h) / 2, ...grown];
  }
  return {frame: [x, y, w, h], alone: alone || far};
}

/* The frame of a stop, {frame, alone}: on a phone what its `narrow` lists, else its own box, or its made views (`madeFrame`), or the parts in view and
   the opened views, or else `home`, the whole drawing. */
function stopFrame(drawing, stop, stops, home, room, narrow, high) {
  const found = holdLift(drawing, stop, restFrame(drawing, stop, stops, home, room, narrow));
  return holdLevels(drawing, stop, found, room, high);
}

function restFrame(drawing, stop, stops, home, room, narrow) {
  if (narrow && stop.narrow?.length) return {frame: narrowFrame(drawing, stop.narrow), alone: false};
  if (stop.box) return {frame: stop.box, alone: false};
  const made = madeFrame(drawing, stop, stops, room, narrow);
  if (made) return made;
  if (closedKeep(stop)) {      // round what is left, however small
    const left = [...keptParts(stop, drawing)].map(id => drawing.querySelector(`g[id="part-${id}"]`)?.dataset.box.split(/[\s,]+/).map(Number)).filter(Boolean);
    if (left.length) return {frame: frameRound(left.concat(keptWords(drawing, stop)), 30), alone: false};
  }
  const view = !stop.view || stop.view === "all" ? [] : stop.view;
  const box = selector => drawing.querySelector(selector)?.dataset.box.split(/[\s,]+/).map(Number);
  const boxes = view.map(id => box(`g[id="part-${id}"]`))
    .concat((stop.open || []).map(id => box(`g[id="open-${id}"]`))).filter(Boolean);
  if (!boxes.length || stop.view === "all" || !stop.view) return {frame: home, alone: false};
  const words = stop.own ? lineWords(drawing, line => litLine(line, stop)) : [];
  return {frame: frameRound(boxes.concat(words), 30, home), alone: false};
}

/* A phone's own frame: round the views and parts the stop's `narrow` lists, the opened view where both bear the id */
function narrowFrame(drawing, ids) {
  const box = selector => drawing.querySelector(selector)?.dataset.box.split(/[\s,]+/).map(Number);
  return frameRound(ids.map(id => box(`g[id="open-${id}"]`) ?? box(`g[id="part-${id}"]`)).filter(Boolean), 16);
}

/* The frame round some boxes; with `whole`, never so close that context is lost */
function frameRound(boxes, margin, whole) {
  const x = Math.min(...boxes.map(b => b[0])) - margin, y = Math.min(...boxes.map(b => b[1])) - margin;
  const w = Math.max(...boxes.map(b => b[0] + b[2])) + margin - x, h = Math.max(...boxes.map(b => b[1] + b[3])) + margin - y;
  const wide = Math.max(w, whole ? whole[2] * .6 : 0), tall = Math.max(h, whole ? whole[3] * .6 : 0);
  return [x - (wide - w) / 2, y - (tall - h) / 2, wide, tall];
}

/* Scan frames a stop as it says, but one that would show the whole drawing is framed on what it lights, opens or
   lifts: `own` marks such a frame */
function scanStop(stop) {
  const whole = !stop.view || stop.view === "all" || !stop.view.length;
  if (!whole || stop.box || closedKeep(stop)) return stop;
  const on = [...litParts(stop), ...(stop.lift || [])];
  return on.length || (stop.open || []).length ? {...stop, view: on, own: true} : stop;
}

/* The ids of the stops that have a picture in Scan. A stop has none where it shows what the last picture above it
   shows, or the whole drawing with nothing lit, opened or lifted: that one stands at the start of the reading.
   `drawingAt` gives the drawing as a stop ends. The frames are a desktop's, so that no window changes the answer. */
function scanPictures(drawingAt, stops, home) {
  const sorted = ids => [...ids || []].sort();
  const found = new Set();
  let last = "";
  for (const stop of stops) {
    const {frame} = stopFrame(drawingAt(stop), scanStop(stop), stops, home, [1200, Infinity], false);
    const changes = [stop.lit, stop.open, stop.lift].map(sorted);
    if (!closedKeep(stop) && !stop.phase && changes.every(ids => !ids.length) && holdsAll(frame, home)) continue;
    const shows = JSON.stringify([frame.map(Math.round), ...changes, closedKeep(stop), sorted(stop.keep), stop.phase]);
    if (shows !== last) found.add(stop.id);
    last = shows;
  }
  return found;
}

function cropNames(svg, stop, frame, whole) {
  if (!svg.getBoundingClientRect().width) return;               // not on show: asked again when it is
  const seen = seenArea(svg, frame), shown = stopIds(svg, stop), closer = !holdsAll(frame, whole);
  for (const text of svg.querySelectorAll("text")) {
    const line = text.closest("[data-from]");                   // a phone's own frame may hold one end of a line, and
    const held = line && (ownFrame(stop) || (stop.own && !litLine(line, stop))); // Scan's own holds lit lines' words
    text.classList.toggle("cropped", closer && (held || !aboutIds(text).some(id => shown.has(id))) && crosses(svg, text, seen));
  }
  clearAround(svg, stop, seen);
  liftAway(svg, stop);
  const key = [...svg.querySelectorAll("g.key, g.key-sign, g.key-sign + text")]; // all of the key or none: a piece says nothing
  const broken = key.some(e => e.querySelector("text.cropped") || !holds(seen, areaOf(svg, e)));
  key.forEach(e => e.classList.toggle("away", broken));
}
