/* Finding one's way in a long page. The page embeds this after its own script, whose names it uses. */
{
  const reading = $('nav[aria-label="Reading"]');
  new ResizeObserver(measureRoom).observe(reading);

  /* The sections of each group, in page order: a group heading names it, or without headings the sections do. Those
     before the first name belong to a group with no name. */
  const groups = [];
  for (const e of $$("#text > .group, #text > section")) {
    const name = e.matches(".group") ? e.textContent.trim() : e.dataset.group ?? null;
    if (!groups.length || (name !== null && groups.at(-1).name !== name)) groups.push({name, sections: []});
    if (e.matches("section")) groups.at(-1).sections.push(e);
  }
  const named = groups.filter(g => g.name !== null);
  const updates = [];                                           // what follows the reader
  const update = () => updates.forEach(work => work(inView()));
  const goTo = section => section?.scrollIntoView({behavior: "instant", block: "start"});
  const make = (tag, props) => Object.assign(document.createElement(tag), props);

  /* Group names in the bar */
  if (named.length > 1) {
    const bar = make("div", {id: "groups"});
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Groups");
    const buttons = named.map(group => {
      const button = make("button", {type: "button", textContent: group.name});
      button.onclick = () => goTo(group.sections.find(s => !s.hidden));
      return button;
    });
    bar.append(...buttons);
    reading.prepend(bar);
    document.body.classList.add("grouped");
    /* A row with more tabs than fit fades the edge that has more behind it, and keeps the current tab clear of it */
    const FADE = 28;                                            // px, as wide as the fade in the style
    const fades = () => {
      bar.classList.toggle("more-before", bar.scrollLeft > 1);
      bar.classList.toggle("more-after", bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 1);
    };
    const showCurrent = () => {
      const tab = $("[aria-current=true]", bar);
      if (tab) {
        const [name, room] = [tab.getBoundingClientRect(), bar.getBoundingClientRect()];
        const clear = Math.max(0, Math.min(FADE, (room.width - name.width) / 2)); // less where the name nearly fills it
        const past = name.right - (room.right - clear), short = room.left + clear - name.left;
        if (short > 0) bar.scrollLeft -= short;
        else if (past > 0) bar.scrollLeft += past;
      }
      fades();
    };
    bar.addEventListener("scroll", fades, {passive: true});
    const resized = new ResizeObserver(showCurrent);            // the window, and a font that arrives
    [bar, ...buttons].forEach(e => resized.observe(e));
    /* The title gives way where the tabs do not fit beside it. The room beside it is counted in either state, so the
       two do not take turns. The spare px are for the current tab, which is bold and so wider than it was. */
    const title = $(".title", reading), SPARE = 10;
    const crowd = () => {
      if (!title) return;
      const tabs = buttons.reduce((sum, b) => sum + b.offsetWidth, 0) + (buttons.length - 1) * parseFloat(getComputedStyle(bar).columnGap);
      const beside = bar.clientWidth - (title.classList.contains("crowded") ? title.offsetWidth : 0);
      title.classList.toggle("crowded", tabs + SPARE > beside);
    };
    // The bar's own size does not change with the title, so watching it cannot start a loop
    new ResizeObserver(crowd).observe(reading);
    document.fonts.ready.then(crowd);
    crowd();
    let marked = null;
    updates.push(here => {
      const at = named.findIndex(g => g.sections.includes(here));
      buttons.forEach((b, i) => b.setAttribute("aria-current", i === at));
      if (at === marked || at < 0) return;
      marked = at;
      showCurrent();
    });
    /* Scan and Scroll give the bar other room without the reader moving */
    $$("#modes button").forEach(b => b.addEventListener("click", showCurrent));
    $$("#filter button").forEach(b => b.addEventListener("click", () => {
      buttons.forEach((button, i) => button.disabled = named[i].sections.every(s => s.hidden));
      update();
    }));
  }

  /* In a narrow Scroll the drawing covers the top of the window, and its height is the key's too */
  new ResizeObserver(measureRoom).observe(stage);

  /* In Scroll: a dot for each stop of the current group, and keys that step through the stops */
  if (sections.length > 1) {
    const dots = make("div", {id: "dots"});
    dots.setAttribute("role", "group");
    dots.setAttribute("aria-label", "Stops");
    const all = sections.map((section, n) => {
      const button = make("button", {type: "button"}), name = `${n + 1}. ${$("h2", section).textContent}`;
      button.dataset.ref = name;                                // the page's own tip, on hover and focus
      button.setAttribute("aria-label", name);
      button.onclick = () => goTo(section);
      button.classList.toggle("asks", Boolean($('[data-mark~="input"]', section)));
      return button;
    });
    dots.append(...all);
    $("#rail").append(dots);
    let shownDot = null;
    const dotInSight = dot => {
      const [box, room] = [dot.getBoundingClientRect(), dots.getBoundingClientRect()];
      dots.scrollLeft += box.left + box.width / 2 - (room.left + room.width / 2);
      dots.scrollTop += box.top + box.height / 2 - (room.top + room.height / 2);
    };
    updates.push(here => {
      const members = named.length > 1 ? groups.find(g => g.sections.includes(here))?.sections : sections;
      all.forEach((button, n) => {
        button.hidden = sections[n].hidden || !members?.includes(sections[n]);
        button.setAttribute("aria-current", sections[n] === here);
      });
      const at = all[sections.indexOf(here)];                  // a long row of dots scrolls to the current one
      if (!at || at === shownDot) return;
      shownDot = at;
      dotInSight(at);
    });
    $$("#filter button").forEach(b => b.addEventListener("click", update));

    const STEPS = {ArrowDown: 1, PageDown: 1, " ": 1, ArrowUp: -1, PageUp: -1};
    const TYPING = "input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=separator]";
    /* The stop a key leads to, or nothing: then the browser does what it always does with the key */
    function destination(key, back) {
      const here = inView(), shown = sections.filter(s => !s.hidden), at = shown.indexOf(here);
      if (key === "Home" || key === "End") return shown.at(key === "Home" ? 0 : -1);
      if (key === "ArrowLeft" || key === "ArrowRight") {
        const open = groups.filter(g => g.sections.some(s => !s.hidden));
        const to = open[open.findIndex(g => g.sections.includes(here)) + (key === "ArrowLeft" ? -1 : 1)];
        return to?.sections.find(s => !s.hidden);
      }
      const step = STEPS[key] * (key === " " && back ? -1 : 1);
      if (!step) return null;
      // A stop taller than its room is read to its end by the key's own scrolling before the next one comes.
      const box = here.getBoundingClientRect(), top = parseFloat(getComputedStyle(here).scrollMarginTop);
      if (step > 0 && box.bottom > innerHeight + 1) return null;
      if (step < 0 && box.top < top - 2 && box.height > innerHeight - top) return null;
      return shown[at + step];
    }
    addEventListener("keydown", event => {
      const {key, target} = event;
      if (!document.body.classList.contains("scroll") || drawer.open || event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey || (event.shiftKey && key !== " ")) return;
      if (target.closest?.(TYPING) || (key === " " && target.closest?.("button,a,summary,[role=button]"))) return;
      const to = destination(key, event.shiftKey);
      if (!to) return;
      event.preventDefault();
      goTo(to);
    });
  }

  /* The divider between the drawing and the text: the width of the text, in percent of the window */
  if (readings) {
    const KEY = "design-split", AT_REST = 37, LEAST = 25, MOST = 60, STEP = 2;
    // Storage may be refused; the width then lasts as long as the page is open.
    const kept = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
    const keep = value => {
      try {
        if (value === null) localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, value);
      } catch {}
    };
    const divider = make("div", {id: "divider", tabIndex: 0});
    const attributes = {role: "separator", "aria-orientation": "vertical", "aria-label": "Width of the text"};
    for (const [name, value] of Object.entries(attributes)) divider.setAttribute(name, value);
    /* The style also holds the text's column to px, which differ under 1100: the limits are both, in percent, and the
       width is the text's own, whatever the style rests it at */
    const limits = () => {
      const [least, most] = innerWidth < 1100 ? [280, 760] : [340, 760];          // as the style's clamp
      return [Math.max(LEAST, least / innerWidth * 100), Math.min(MOST, most / innerWidth * 100)];
    };
    const tenths = value => Math.round(value * 10) / 10;
    const real = () => $("#text").getBoundingClientRect().width / innerWidth * 100;
    const report = () => {
      if (!document.body.classList.contains("scroll")) return;
      const [least, most] = limits();
      Object.entries({min: least, max: most, now: real()}).forEach(([name, v]) => divider.setAttribute(`aria-value${name}`, tenths(v)));
    };
    new ResizeObserver(report).observe($("#text"));
    let width = AT_REST;
    const apply = value => {
      width = tenths(value);
      document.documentElement.style.setProperty("--split", `${width}vw`);
      report();
    };
    const set = value => {
      const [least, most] = limits();
      apply(Math.min(most, Math.max(least, value)));
    };
    // A kept width is not cut to this window's limits, which the style holds by itself: a wider one has room again
    if (Number(kept())) apply(Math.min(MOST, Math.max(LEAST, Number(kept()))));
    let dragged = false;
    divider.onpointerdown = event => {
      event.preventDefault();                                   // no text is selected on the way
      divider.setPointerCapture(event.pointerId);
      divider.focus();
      dragged = false;
    };
    divider.onpointermove = event => {
      if (!divider.hasPointerCapture(event.pointerId)) return;
      // The text ends at main's padding, and starts half a rail right of the line.
      const main = $("main"), rail = $("#rail"), end = main.getBoundingClientRect().right - parseFloat(getComputedStyle(main).paddingRight);
      set((end - event.clientX - rail.offsetWidth / 2) / innerWidth * 100);
      dragged = true;
    };
    divider.onpointerup = () => { if (dragged) keep(width); };
    divider.onkeydown = event => {
      const at = real(), [least, most] = limits();
      const to = {ArrowLeft: at + STEP, ArrowRight: at - STEP, Home: least, End: most}[event.key]; // the line moves with the arrow
      if (to === undefined) return;
      event.preventDefault();
      set(to);
      keep(width);
    };
    divider.ondblclick = () => {
      width = AT_REST;
      document.documentElement.style.removeProperty("--split");
      report();
      keep(null);
    };
    $("#rail").prepend(divider);
  }

  /* From the drawing to the text: a part some point is about leads to the nearest such point */
  if (source) {
    const PARTS = "g[data-part]:not([data-open]), g[data-item]";
    const points = $$("#text li[data-about]");
    const idOf = group => group.dataset.item ?? group.dataset.part;
    /* The nearest point about a part, one of the section `from` first; none where the filter hid them all */
    function nearest(id, from) {
      const at = sections.indexOf(from), away = point => Math.abs(sections.indexOf(point.closest("section")) - at);
      return points.filter(p => p.dataset.about.split(" ").includes(id) && !p.closest("[hidden]"))
        .sort((a, b) => away(a) - away(b))[0];
    }
    /* Only a part with a point looks clickable, and it has a name to show on hover. The keyboard reaches it too,
       where its picture does not open larger as a whole and the stop has not left it out. */
    function mark() {
      for (const group of $$(PARTS, stage).concat($$("figure.still :is(g[data-part], g[data-item])"))) {
        const goes = !group.matches("[data-open]") && Boolean(nearest(idOf(group), sections[0]));
        group.classList.toggle("goes", goes);
        const keyed = goes && !group.closest(".zoom, .away");
        for (const [name, value] of [["tabindex", "0"], ["role", "link"]]) {
          if (keyed) group.setAttribute(name, value);
          else group.removeAttribute(name);
        }
        if (!goes || $(":scope > title", group)) continue;
        const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
        title.textContent = $$("text", group).map(t => t.textContent).join(" ").trim() || idOf(group);
        group.prepend(title);
      }
    }
    function show(point) {
      // In Scroll its scroll margin puts it just above the reading line, so that its section's stop is shown
      const block = document.body.classList.contains("scroll") ? "start" : "center";
      point.scrollIntoView({behavior: "instant", block});
      point.classList.add("reached");
      setTimeout(() => point.classList.remove("reached"), 2000);
    }
    function lead(target) {
      const group = target.closest?.(PARTS);
      if (!group?.classList.contains("goes")) return;
      const figure = group.closest("figure.still");
      if ((figure || group.closest("#stage"))?.classList.contains("zoom")) return; // a small picture opens larger instead
      const here = figure ? figure.closest("section") : document.getElementById(stage.dataset.stop);
      const point = nearest(idOf(group), here);
      if (point) show(point);
    }
    document.addEventListener("click", event => lead(event.target));
    document.addEventListener("keydown", event => { if (event.key === "Enter") lead(event.target); });
    mark();
    // The stage gets its drawing, then comes to rest at each stop; a picture turns out to be one that opens larger.
    new MutationObserver(mark).observe(stage, {childList: true, attributes: true, attributeFilter: ["data-rest", "class"]});
    for (const figure of $$("figure.still")) new MutationObserver(mark).observe(figure, {attributeFilter: ["class"]});
    $$("#filter button").forEach(b => b.addEventListener("click", mark));
  }

  /* A font of the design's own arrives after the pictures were measured, so they are measured again */
  if (source && $('meta[name="design-font"]')) {
    document.fonts.ready.then(() => {
      stills.forEach(([svg, stop]) => fit(svg.parentElement, stop));
      if (!current || !stage.firstChild) return;
      cropNames($("svg", stage), current, viewBox(current, $("svg", stage)), wholeFor($("svg", stage)));
    });
  }

  /* In Scroll the address follows the reader, once the page has come to rest, so that a copied one shares the stop */
  const AT_REST_AFTER = 200;                                    // ms without a scroll
  let settling;
  function share() {
    if (!document.body.classList.contains("scroll")) return;
    const id = inView().id, {mode, at} = readAddress(hashNow());
    const here = at === id || at.startsWith(`${id}/`);          // a point of this stop stays in the address
    if (here && (mode || opensIn) === "scroll") return;
    writeAddress(addressOf("scroll", here ? at : id));
  }
  addEventListener("scroll", () => {
    clearTimeout(settling);
    settling = setTimeout(share, AT_REST_AFTER);
  }, {passive: true});

  addEventListener("scroll", update, {passive: true});
  new MutationObserver(update).observe(document.body, {attributes: true, attributeFilter: ["class"]});
  update();
  measureRoom();                                                // at once: the target of an address stands under the bar
  if (location.hash) fromHash();                                // what was added above the text moved the target
}
