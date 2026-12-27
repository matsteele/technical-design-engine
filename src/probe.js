// Runs inside the built page. `full.js` sends this function's own source to Chrome, so it may use nothing
// from outside itself, apart from what the page's script declares (`stops` and `viewBox`).
export function installProbe(messages) {
  const LETTERS = 0.75; // of the font size: the height the letters of a line cover, so that close lines do not count
  const INSET_WIDE = 0.02;
  const PAST = 1; // px a name may pass the frame before it counts as cut
  const SMALLEST = { wide: 11, narrow: 9 }; // px: a name of an opened view smaller than this cannot be read
  const NARROW_BELOW = 768; // a narrower window is a phone's: its names may be smaller
  const SETTLE_WITHIN = 3000;
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const named = (element) => element.textContent.replace(/\s+/g, ' ').trim().slice(0, 60);
  const removed = (element) => {
    const style = getComputedStyle(element);
    return style.display === 'none' || style.opacity === '0';
  };
  /** Chrome's own answer says true for SVG text in a hidden group, so each group above it is asked too. */
  function onShow(element) {
    if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
    // Chrome calls SVG text visible where a parent is display:none; it then has no box.
    if (!element.getClientRects().length) return false;
    for (let at = element; at instanceof SVGElement; at = at.parentNode) if (removed(at)) return false;
    return true;
  }
  const overlaps = (a, b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;

  /** The four corners, on the screen, of the letters of one text element. */
  function corners(text) {
    const box = text.getBBox();
    const matrix = text.getScreenCTM();
    const high = Math.min(box.height, LETTERS * parseFloat(getComputedStyle(text).fontSize));
    const [x, y] = [box.x + box.width * INSET_WIDE, box.y + (box.height - high) / 2];
    const [right, bottom] = [box.x + box.width * (1 - INSET_WIDE), y + high];
    return [[x, y], [right, y], [right, bottom], [x, bottom]]
      .map(([px, py]) => new DOMPoint(px, py).matrixTransform(matrix));
  }

  function bounds(points) {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  }

  /** Two four-sided shapes overlap unless one of their sides' directions separates them. */
  function touching(a, b) {
    for (const shape of [a, b]) {
      for (let i = 0; i < shape.length; i += 1) {
        const from = shape[i];
        const to = shape[(i + 1) % shape.length];
        const along = (p) => p.x * (from.y - to.y) + p.y * (to.x - from.x);
        const [one, two] = [a.map(along), b.map(along)];
        if (Math.max(...one) <= Math.min(...two) || Math.max(...two) <= Math.min(...one)) return false;
      }
    }
    return true;
  }

  const samePlace = (a, b) => a.text === b.text
    && a.corners.every((p, i) => Math.hypot(p.x - b.corners[i].x, p.y - b.corners[i].y) < PAST);

  /** Every name on show. The same words written twice in one place, as a backing under them is, are one name. */
  function names(svg) {
    const all = $$('text', svg).filter((text) => text.textContent.trim() && onShow(text))
      .map((text) => ({ text: named(text), corners: corners(text) }));
    return all.filter((name, i) => !all.slice(0, i).some((earlier) => samePlace(earlier, name)));
  }

  /** A group is shown when it is drawn and its middle is inside the frame. */
  function inFrame(group, frame) {
    const box = group.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    return onShow(group) && (box.width > 0 || box.height > 0) && x >= frame.left && x <= frame.right && y >= frame.top && y <= frame.bottom;
  }

  /** The lit and open parts of `stop` that the picture does not show. A made view's own part has to be on show.
      A base lit beside a made view may run past the frame. */
  function unshown(svg, stop) {
    const frame = svg.getBoundingClientRect();
    const opened = (stop.open || []).map((view) => {
      const groups = $$(`g[data-open="${view}"]`, svg);
      return { view, groups, part: groups[0]?.dataset.part, made: groups[0]?.dataset.made, apart: groups[0]?.hasAttribute('data-apart') };
    });
    const partShows = (part, test) => $$(`g[data-part="${part}"]:not([data-open])`, svg).some((g) => test(g) && inFrame(g, frame));
    const missing = opened.filter(({ groups }) => !groups.some((g) => inFrame(g, frame))).map(({ view }) => view);
    // A part that comes apart is the view: it is hidden while the view is open.
    for (const { made, part, apart } of opened) if (made && !apart && !partShows(part, () => true)) missing.push(part);
    const alone = svg.hasAttribute('data-alone'); // the frame keeps to the view and its part
    const held = innerWidth < NARROW_BELOW && stop.narrow; // a phone's own frame holds only what it lists
    const slab = (id) => opened.some((o) => o.made) && svg.querySelector(`g.slab[data-part="${id}"]`);
    const phased = stop.phase ? $$(`g[data-part][data-phase~="${stop.phase}"]:not([data-open])`, svg).map((g) => g.dataset.part) : [];
    for (const id of [...stop.lit || [], ...phased]) {
      if (slab(id)) continue;
      const file = svg.querySelector(`[data-file="${id}"]`);
      if (file) {
        if (!held && !onShow(file)) missing.push(id);
        continue;
      }
      const gates = svg.querySelector(`g[data-gates="${id}"]`);
      if (id.includes('>') || gates) { // a line, or gates shut on one: on show wherever the frame holds its building
        const [from, to] = id.split('>');
        const drawn = gates ? [gates] : $$(`[data-from="${from}"]`, svg).filter((line) => line.dataset.to?.split(' ').includes(to));
        if (!alone && !held && !drawn.some((line) => onShow(line) && overlaps(line.getBoundingClientRect(), frame))) missing.push(id);
        continue;
      }
      const item = $$(`g[data-item="${id}"], g[data-key="${id}"]`, svg);
      if (item.length) { // a sheet of a view, or a link of one
        if (!item.some((g) => (g.classList.contains('lit-item') || g.classList.contains('linked')) && inFrame(g, frame))) missing.push(id);
      } else if (!alone && (!held || held.includes(id)) && !opened.some((o) => (!o.made || o.apart) && o.part === id)) {
        if (!partShows(id, (g) => g.classList.contains('lit') || g.dataset.when === 'now')) missing.push(id);
      }
    }
    return missing;
  }

  /** The lit parts a made view's frame leaves out so that its names can be read. A phone's frame does as it must. */
  function leftOut(svg, stop) {
    if (innerWidth < NARROW_BELOW || !svg.hasAttribute('data-alone')) return [];
    const frame = svg.getBoundingClientRect();
    const own = (stop.open || []).flatMap((view) => $$(`g[data-open="${view}"]`, svg))
      .flatMap((view) => [view.dataset.part, view.dataset.with]);
    return [...new Set(litParts(stop))].filter((id) => {
      const groups = $$(`g[data-part="${id}"]:not([data-open])`, svg);
      return groups.length && !own.includes(id) && !groups.some((g) => g.classList.contains('slab') || inFrame(g, frame));
    });
  }

  /** With a font of the design's own: the names that run past the faces of their part or sheet, and in the usual
      font would not. */
  function outgrown(svg) {
    if (!document.querySelector('meta[name="design-font"]')) return [];
    const holder = 'g[data-part]:not([data-open]), g[data-item]';
    return $$('text', svg).filter((text) => {
      const group = text.closest(holder);
      const faces = group && $$(':scope > polygon, :scope > .body > polygon', group);
      if (!faces?.length || !onShow(text)) return false;
      const past = () => {
        const name = bounds(corners(text));
        const face = faces.map((each) => each.getBoundingClientRect());
        return name.left < Math.min(...face.map((b) => b.left)) - PAST
          || name.right > Math.max(...face.map((b) => b.right)) + PAST;
      };
      if (!past()) return false;
      text.style.fontFamily = 'Helvetica, Arial, sans-serif';
      const usually = past();
      text.style.fontFamily = '';
      return !usually;
    }).map((text) => `"${named(text)}"`);
  }

  /** The names of the made views on show, and those too small to read. */
  function viewNames(svg) {
    const all = $$('g[data-made] text', svg).filter(onShow);
    const least = innerWidth < NARROW_BELOW ? SMALLEST.narrow : SMALLEST.wide;
    const small = all.filter((text) => {
      const matrix = text.getScreenCTM();
      return parseFloat(getComputedStyle(text).fontSize) * Math.hypot(matrix.c, matrix.d) < least;
    });
    return { looked: all.length, small: small.map((text) => `"${named(text)}"`) };
  }

  /** The smallest name outside the opened views that cannot be read. */
  function tiny(svg) {
    const frame = svg.getBoundingClientRect();
    const small = $$('text', svg)
      .filter((text) => !text.closest('g[data-made]') && text.textContent.trim() && onShow(text) && overlaps(bounds(corners(text)), frame))
      .map((text) => {
        const matrix = text.getScreenCTM();
        return { name: `"${named(text)}"`, px: parseFloat(getComputedStyle(text).fontSize) * Math.hypot(matrix.c, matrix.d) };
      })
      .filter(({ px }) => px < SMALLEST.narrow);
    return small.sort((a, b) => a.px - b.px)[0] ?? null;
  }

  /** The turning marks of a picture, and those that play where they should not, or stand where they should play. */
  function motion(svg, stop) {
    const all = $$('[data-turn]', svg);
    const moving = svg.closest('#stage') && !matchMedia('(prefers-reduced-motion:reduce)').matches;
    const wrong = all.flatMap((mark) => {
      const by = mark.dataset.turnBy.split(' ');
      const subjects = (stop.lit || []).filter((id) => svg.querySelector(`[data-part="${id}"][data-place="process"]`));
      const due = Boolean(moving && subjects.length && subjects.every((id) => by.includes(id)));
      const plays = mark.hasAttribute('data-turning');
      if (plays === due) return [];
      return [`'${mark.dataset.turn}' ${plays ? 'turns' : 'stands still'}`];
    });
    return { looked: all.length, wrong };
  }

  /** One picture at one stop: what is cut, what overlaps, what is not shown. */
  function picture(svg, stop) {
    const frame = svg.getBoundingClientRect();
    const all = names(svg).filter((name) => overlaps(bounds(name.corners), frame));
    const cut = all.filter(({ corners: points }) => {
      const box = bounds(points);
      return box.left < frame.left - PAST || box.right > frame.right + PAST
        || box.top < frame.top - PAST || box.bottom > frame.bottom + PAST;
    }).map((name) => `"${name.text}"`);
    const overlap = all.flatMap((a, i) => all.slice(i + 1)
      .filter((b) => touching(a.corners, b.corners)).map((b) => `"${a.text}" on "${b.text}"`));
    const stops = unshown(svg, stop).map((id) => `'${id}'`);
    const left = leftOut(svg, stop).map((id) => `'${id}'`);
    return { looked: all.length, cut, overlap, stops, left, names: viewNames(svg), tiny: tiny(svg), wider: outgrown(svg), motion: motion(svg, stop) };
  }

  /** Hover every phrase of `sections` and name each stressed part the picture beside it does not show. */
  function hover(sections) {
    const found = [];
    let looked = 0;
    for (const element of sections.flatMap((section) => $$('.points-at', section))) {
      looked += 1;
      element.dispatchEvent(new MouseEvent('mouseenter'));
      for (const group of $$('g.lit-hover')) {
        const svg = group.closest('svg');
        if (!onShow(svg)) continue;
        const beside = svg.closest('section');
        const faded = !group.dataset.item && svg.querySelector('g.lit') && !group.classList.contains('lit');
        const elsewhere = beside && beside !== element.closest('section');
        if (!onShow(group) || faded || elsewhere) found.push(`"${named(element)}" stresses '${group.dataset.part ?? group.dataset.item}'`);
      }
      element.dispatchEvent(new MouseEvent('mouseleave'));
    }
    return { looked, found: [...new Set(found)] };
  }

  const click = (selector) => document.querySelector(selector).click();
  const sideways = (width) => document.documentElement.scrollWidth > width;

  /** A frame and the next: the page has by then measured what a change of reading brought on show. */
  const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

  /** One still of Scan. Its names are read in the larger picture it opens: in the still they may be small. */
  async function still(figure, stop, name, { pictures, missing }) {
    if (!figure) {
      missing.push(`${name} has no picture in Scan`);
      return;
    }
    const found = picture(figure.querySelector('svg'), scanStop(stop));
    figure.click();
    await drawn();
    const larger = document.querySelector('#drawer[open] .zoomed svg');
    if (larger) pictures.push({ where: `${name} (Scan)`, ...found, names: viewNames(larger), tiny: tiny(larger) });
    else missing.push(`${name} does not open larger in Scan`);
    document.querySelector('#drawer').close();
  }

  async function scan(width) {
    click('[data-mode="scan"]');
    await drawn();
    const pictures = [];
    const missing = [];
    if (document.querySelector('#drawing svg')) {
      await still(document.querySelector('#text > figure.whole'), {}, 'The whole drawing', { pictures, missing });
    }
    for (const stop of stops) {
      const figure = document.querySelector(`#${CSS.escape(stop.id)} figure.still`);
      if (inScan.has(stop.id)) await still(figure, stop, `'${stop.id}'`, { pictures, missing });
      else if (figure) missing.push(`'${stop.id}' has a picture in Scan that shows nothing new`);
    }
    const sections = $$('#text section');
    return { pictures, missing, hovers: [{ where: 'Scan', ...hover(sections) }], sideways: sideways(width) };
  }

  const readings = () => !document.querySelector('#modes').hidden;
  const frameNow = (svg) => svg.getAttribute('viewBox').split(' ').map(Number);
  const frameIs = (svg, stop) => frameNow(svg).every((v, i) => Math.abs(v - viewBox(stop, svg)[i]) < 0.01);
  // `data-rest` is on the stage while its clock is still.
  const stageShows = (stage, stop) => stage.dataset.stop === stop.id && stage.hasAttribute('data-rest')
    && frameIs(stage.querySelector('svg'), stop);

  /** Names fade in and out as the camera moves: what is on show is read once that is over. */
  function faded(stage) {
    const running = stage.getAnimations({ subtree: true })
      .map((animation) => animation.finished.catch(() => {}));
    return Promise.race([Promise.all(running), new Promise((done) => setTimeout(done, SETTLE_WITHIN))]);
  }

  /** Wait for the camera to arrive. False when it never does. */
  function arrive(stage, stop) {
    const end = performance.now() + SETTLE_WITHIN;
    return new Promise((done) => {
      const look = () => {
        if (stageShows(stage, stop)) return requestAnimationFrame(() => faded(stage).then(() => done(true)));
        return performance.now() > end ? done(false) : setTimeout(look, 50);
      };
      look();
    });
  }

  /** The sections read while the stage shows the stop of `id`. */
  function sectionsOf(id) {
    const all = $$('#text section');
    const first = all.findIndex((section) => section.id === id);
    const next = all.findIndex((section, i) => i > first && section.dataset.picture);
    return all.slice(id === stops[0].id ? 0 : first, next < 0 ? all.length : next);
  }

  async function scroll(width) {
    const out = { pictures: [], missing: [], hovers: [], sideways: false };
    if (!readings()) return out;
    click('[data-mode="scroll"]');
    const stage = document.querySelector('#stage');
    for (const stop of stops) {
      document.getElementById(stop.id).scrollIntoView({ behavior: 'instant', block: 'start' });
      if (!await arrive(stage, stop)) {
        out.missing.push(`'${stop.id}' is not reached in Scroll`);
        continue;
      }
      const where = `'${stop.id}' (Scroll)`;
      out.pictures.push({ where, ...picture(stage.querySelector('svg'), stop) });
      out.hovers.push({ where, ...hover(sectionsOf(stop.id)) });
      out.sideways ||= sideways(width);
    }
    return out;
  }

  window.probe = {
    ready: () => document.documentElement.dataset.ready !== undefined,
    run: async (width) => {
      if (document.documentElement.dataset.ready === undefined) return { unfinished: messages.unfinished };
      const scanned = await scan(width);
      const scrolled = await scroll(width);
      return { scan: scanned, scroll: scrolled };
    },
  };
}
