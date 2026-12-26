/* One clock moves the stage: a single animation frame loop and one table of times, in ms.
   A drawing of the turning view has a timeline with one position on it: 0 is closed, its end is opened. A change
   of mind changes where the position is heading, and it goes on from where it is; leaving is opening backwards.
   A drawing without that view moves its frame, and the marks that turn. */
const MOVE = {
  camera: 850,                  // strength 1 to 0, with the lines, the words and the frame
  sheets: [550, 750],           // [start, length]: an opened view comes on
  names: [1150, 350],           // and its names, leaders and ties come last
  lit: [350, 130],              // the first newly lit thing, and each after it; paths after every part
  slide: 700,                   // between two pictures of opened parts
  frame: 600,                   // between two closed pictures
  leave: 2.2,                   // leaving runs the timeline this many times as fast
  jump: 120,                    // a second change within this is shown at its end at once
  turn: {degrees: 22, ms: 1800},                                  // a turning mark, one way
  // Upright boards: the camera holds until they turn.
  boards: {shelf: [40, 100], out: [[100, 230], [135, 230], [170, 230]], rise: [300, 300], turn: [540, 400],
    names: [850, 130], flat: [860, 140], end: 1000},
};
const END = MOVE.names[0] + MOVE.names[1];
const clamp = t => Math.min(1, Math.max(0, t));
const share = ([start, length], p) => clamp((p - start) / length);
const cubic = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
const soft = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
const NUMBER = /-?\d+(?:\.\d+)?/g;

/* What a number follows: the camera, or inside an opened view its sheets coming apart, or its names. Boards and
   gates pass through places on the way, so theirs follows a share of each stretch. */
const LATE = '.label, [data-key$=":arrows"], [data-key$=":tie"], [data-key$=":out"], [data-key$=":on"]';
function trackOf(element, name) {
  const view = element.closest("g[data-made]");
  if (!view || element === view) return "camera";
  const made = view.dataset.made;
  if (name === "opacity" && element.matches(LATE)) return made === "boards" ? "boardNames" : "names";
  if (made === "gates") return "gates";
  if (made !== "boards") return "sheets";
  if (name === "opacity" && element.matches(".shelf")) return "shelf";
  return `board${element.closest("[data-board]")?.dataset.board ?? 0}`;
}
const cameraOf = (p, kind) => cubic(share(kind === "boards" ? MOVE.boards.turn : [0, MOVE.camera], p));
/* The position on a timeline of this kind at which the camera stands as given */
function positionAt(camera, kind) {
  const [start, length] = kind === "boards" ? MOVE.boards.turn : [0, MOVE.camera];
  const t = camera < .5 ? Math.cbrt(camera / 4) : 1 - Math.cbrt(2 - 2 * camera) / 2;
  return camera > 0 ? start + length * t : 0;
}
/* `kind` is "boards" where the stop opens nothing else: the camera then holds until they turn */
function tracks(p, kind) {
  const {shelf, out, rise, turn, names} = MOVE.boards;
  const camera = cameraOf(p, "stack"), sheets = cubic(share(MOVE.sheets, p));
  const at = {camera: cameraOf(p, kind), sheets, names: share(MOVE.names, p),
    gates: [0, camera, sheets], boardNames: share(names, p), shelf: share(shelf, p)};
  for (let k = 0; k < 4; k += 1) {                          // the back one first; a fourth comes with the third
    at[`board${k}`] = [cubic(share(out[Math.min(k, out.length - 1)], p)), cubic(share(rise, p)), cubic(share(turn, p))];
  }
  return at;
}
const endOf = kind => kind === "boards" ? MOVE.boards.end : END;
/* The position at which an opened view comes on */
const onset = view => view.dataset.made === "boards" ? MOVE.boards.shelf[0] : MOVE.sheets[0];

const atOnce = () => still.matches || new URLSearchParams(location.search).get("motion") === "off";
let clock = null;                                               // what the stage is doing

/* Every number that differs between the drawings, ready to be put on a straight line between them. A place an
   element does not name is its closed one. */
const WAY = /^data-(?:s|p1|p2)-/;
function movingNumbers(svg) {
  return $$("*", svg).flatMap(element => {
    const names = new Set([...element.attributes].filter(a => WAY.test(a.name)).map(a => a.name.replace(WAY, "")));
    return [...names].map(name => {
      const closed = element.getAttribute(name) || "";
      const numbers = value => (value.match(NUMBER) || []).map(Number);
      const [p1, p2, to] = ["p1", "p2", "s"].map(way => numbers(element.getAttribute(`data-${way}-${name}`) ?? closed));
      return {element, name, track: trackOf(element, name), text: closed.split(NUMBER), from: numbers(closed), p1, p2,
        to, places: name === "transform" ? 4 : 2};
    });
  });
}
const lerp = (a, b, t) => a + (b - a) * t;
function putNumbers({numbers}, at) {
  for (const {element, name, track, text, from, p1, p2, to, places} of numbers) {
    const t = at[track];
    const value = from.map((v, i) => {
      const x = Array.isArray(t) ? lerp(lerp(lerp(v, p1[i], t[0]), p2[i], t[1]), to[i], t[2]) : lerp(v, to[i], t);
      return text[i] + +x.toFixed(places);
    }).join("");
    element.setAttribute(name, value + text[from.length]);
  }
}
/* The boxes the cropping reads are those of the picture the stage is heading for */
function boxesFor(state, opening) {
  for (const [element, closed, settled] of state.boxes) element.setAttribute("data-box", opening ? settled : closed);
}

function newClock(svg) {
  if (clock) cancelAnimationFrame(clock.frame);
  const turned = svg.classList.contains("perspective");
  return {
    svg, turned, p: 0, target: 0, kind: "stack", since: -Infinity, frame: 0, last: 0, queue: [], fades: [], leaving: [], tween: null,
    numbers: turned ? movingNumbers(svg) : [], turning: [], turnStart: null,
    boxes: $$("[data-box0]", svg).map(g => [g, g.getAttribute("data-box"), g.getAttribute("data-box0")]),
  };
}

const views = svg => $$("g[data-made]", svg).filter(view => view.style.display !== "none");
const setOf = view => $$(":scope > g.set", view).find(set => set.style.display !== "none");
const litNow = svg => new Set($$('g[id*="part-"].lit, [data-from] > path.way.on', svg));

/* The marks that turn at this stop: those of a part that a lit process uses, with no lit process that does not */
function turningAt(svg, stop) {
  if (atOnce()) return [];
  const processes = new Set($$('g[data-place="process"]', svg).map(g => g.dataset.part));
  const lit = (stop.lit || []).filter(id => processes.has(id));
  return lit.length ? $$("[data-turn]", svg).filter(mark => lit.every(id => mark.dataset.turnBy.split(" ").includes(id))) : [];
}
function setTurning(state, marks) {
  for (const mark of state.turning.filter(m => !marks.includes(m))) {
    mark.removeAttribute("data-turning");
    mark.style.transform = "";
  }
  marks.forEach(mark => mark.setAttribute("data-turning", ""));
  if (marks.join() !== state.turning.join()) state.turnStart = null;
  state.turning = marks;
}

/* What is newly lit waits its turn: parts in the order the stop names them, then the paths between them */
function queueLit(state, stop, before, now) {
  const fresh = [...litNow(state.svg)].filter(e => !before.has(e));
  const order = e => (stop.lit || []).indexOf(e.dataset.part);
  const parts = fresh.filter(e => e.matches("g")).sort((a, b) => order(a) - order(b));
  const ways = fresh.filter(e => e.matches("path"));
  const [first, step] = MOVE.lit;
  state.queue = [...parts.map((element, i) => ({element, name: "lit", at: now + first + step * i})),
    ...ways.map(element => ({element, name: "on", at: now + first + step * parts.length}))];
  state.queue.forEach(({element, name}) => element.classList.remove(name));
}

/* Between two pictures of opened parts: what both show slides to its new place, the rest fades */
function itemBoxes(set) {
  return new Map($$("[data-item]", set).map(item => [item.dataset.item, item.getBBox()]));
}
function fadesBetween(before, svg) {
  return views(svg).flatMap(view => {
    const set = setOf(view), old = before.get(view.dataset.open);
    if (!old) return [{element: view, from: 0, to: 1}];
    if (old.set === set) return [];
    old.set.style.display = "";
    const found = $$("[data-item]", set).map(item => {
      const was = old.boxes.get(item.dataset.item), is = item.getBBox();
      return was ? {element: item, dx: was.x - is.x, dy: was.y - is.y} : {element: item, from: 0, to: 1};
    });
    $$("[data-item]", old.set).filter(i => set.querySelector(`[data-item="${i.dataset.item}"]`))
      .forEach(i => i.style.visibility = "hidden");
    return [...found, {element: old.set, from: 1, to: 0, gone: true}];
  });
}
function drawFades(state, t) {
  for (const {element, from, to, dx, dy} of state.fades) {
    if (dx === undefined) element.style.opacity = from + (to - from) * t;
    else element.setAttribute("transform", `translate(${dx * (1 - t)} ${dy * (1 - t)})`);
  }
}
function endFades(state) {
  for (const {element, gone} of state.fades) {
    element.style.opacity = "";
    element.removeAttribute("transform");
    if (gone) {
      element.style.display = "none";
      $$("[data-item]", element).forEach(i => i.style.visibility = "");
    }
  }
  state.fades = [];
}

/* The part that an opened view stands in place of, where it does */
const partOf = (svg, view) => view.hasAttribute("data-apart") && $(`g[id$="part-${view.dataset.part}"]`, svg);

/* The drawing at its position on the timeline. A view takes its part's place once its sheets start to move. */
function draw(state) {
  putNumbers(state, tracks(state.p, state.kind));
  for (const view of views(state.svg)) {
    const on = state.p >= onset(view);
    view.style.opacity = on ? "" : "0";
    const part = partOf(state.svg, view);
    if (part) part.style.visibility = on ? "hidden" : "";
  }
}

const cameraAt = p => cubic(clamp(p / MOVE.camera));
function frameAt(state, now) {
  const {from, to, start, length, e0, e1} = state.tween;
  const t = e1 === e0 ? clamp((now - start) / length) : clamp((cameraAt(state.p) - e0) / (e1 - e0));
  const e = e1 === e0 ? soft(t) : t;
  state.svg.setAttribute("viewBox", from.map((v, i) => v + (to[i] - v) * e).join(" "));
  return t >= 1;
}

function dropLeaving(state) {
  for (const view of state.leaving) {
    view.style.display = "none";
    const part = partOf(state.svg, view);
    const stands = other => other.dataset.part === view.dataset.part && other.hasAttribute("data-apart");
    if (part && !views(state.svg).some(stands)) part.style.visibility = "";
  }
  state.leaving = [];
}

function finish(state) {
  dropLeaving(state);
  state.queue.forEach(({element, name}) => element.classList.add(name));
  state.queue = [];
  endFades(state);
  if (state.turned) draw(state);
  if (state.tween) state.svg.setAttribute("viewBox", state.tween.to.join(" "));
  state.tween = null;
  stage.dataset.rest = "";
}

function tick(now) {
  const state = clock, dt = Math.max(0, now - state.last);
  state.last = now;
  if (state.tween) {
    const up = state.target > state.p;
    state.p = up ? Math.min(state.target, state.p + dt) : Math.max(state.target, state.p - dt * MOVE.leave);
    if (state.turned) draw(state);
    if (state.leaving.length && state.leaving.every(view => state.p <= onset(view))) dropLeaving(state);
    const due = state.queue.filter(item => item.at <= now);
    due.forEach(({element, name}) => element.classList.add(name));
    state.queue = state.queue.filter(item => item.at > now);
    const slid = clamp((now - state.tween.start) / MOVE.slide);
    drawFades(state, soft(slid));
    const framed = frameAt(state, now);
    if (framed && state.p === state.target && !state.queue.length && (!state.fades.length || slid >= 1)) finish(state);
  }
  if (state.turning.length) {
    state.turnStart ??= now;
    const x = ((now - state.turnStart) / MOVE.turn.ms) % 2;
    const angle = MOVE.turn.degrees * soft(1 - Math.abs(1 - x));
    state.turning.forEach(mark => mark.style.transform = `rotate(${angle.toFixed(2)}deg)`);
  }
  state.frame = state.tween || state.turning.length ? requestAnimationFrame(tick) : 0;
}

/* The stage goes to a stop: in time, or with `jump` shown at its end at once */
function move(svg, stop, jump = false) {
  if (!clock || clock.svg !== svg) clock = newClock(svg);
  const state = clock, now = performance.now();
  cancelAnimationFrame(state.frame);
  const instant = jump || atOnce() || now - state.since < MOVE.jump;
  state.since = now;
  state.queue.forEach(({element, name}) => element.classList.add(name));
  state.queue = [];
  endFades(state);
  const before = new Map(views(svg).map(view => [view.dataset.open, {view, set: setOf(view)}]));
  if (state.turned && !instant) for (const entry of before.values()) entry.boxes = itemBoxes(entry.set);
  const lit = litNow(svg);
  delete stage.dataset.rest;
  light(svg, stop);
  // Measured as it will end: the end's numbers, the frame and the names it cuts, then back to where it is.
  const opening = state.turned && opensMade(source, stop);
  boxesFor(state, opening);
  const opened = state.p === endOf(state.kind);                // wholly open before this stop
  if (opening) {
    const kind = views(svg).every(view => view.dataset.made === "boards") ? "boards" : "stack";
    // Mid-way into the other kind, the position is the one where the building stands as it does now.
    if (opened) state.p = endOf(kind);
    else if (kind !== state.kind) state.p = positionAt(cameraOf(state.p, state.kind), kind);
    state.kind = kind;
  }
  const end = opening ? endOf(state.kind) : 0;
  putNumbers(state, tracks(end, state.kind));
  const to = viewBox(stop, svg);
  cropNames(svg, stop, to, wholeFor(svg));
  setTurning(state, turningAt(svg, stop));
  state.target = end;
  const from = svg.getAttribute("viewBox").split(/[\s,]+/).map(Number);
  state.tween = {from, to, start: now, length: opening && opened ? MOVE.slide : MOVE.frame,
    e0: cameraAt(state.p), e1: cameraAt(state.target)};
  if (instant) {
    state.leaving = [];          // `light` has hidden what is not open; a view left before may be open again
    state.p = state.target;
    finish(state);
  } else {
    if (state.turned) {
      const shown = new Set(views(svg).map(view => view.dataset.open)), between = opening && opened;
      // A view left on the way up to another part goes at once; else it goes back the way it came.
      state.leaving = opening && !between ? []
        : [...before.values()].map(({view}) => view).filter(view => !shown.has(view.dataset.open));
      if (between) state.fades = fadesBetween(before, svg);
      state.leaving.forEach(view => view.style.display = "");
      if (between) state.fades.push(...state.leaving.map(element => ({element, from: 1, to: 0})));
      draw(state);
      drawFades(state, 0);
    } else {
      putNumbers(state, tracks(0, state.kind));
    }
    queueLit(state, stop, lit, now);
    frameAt(state, now);
  }
  state.last = now;
  state.frame = state.tween || state.turning.length ? requestAnimationFrame(tick) : 0;
}
