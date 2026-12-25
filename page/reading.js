/* Finding one's way in a long page. The page embeds this after its own script, whose names it uses. */
{
  const reading = $('nav[aria-label="Reading"]');
  new ResizeObserver(() => document.documentElement.style.setProperty("--bar", `${reading.offsetHeight}px`)).observe(reading);

  /* The sections of each group, in page order. Those before the first group name belong to a group with no name. */
  const groups = [];
  for (const e of $$("#text > .group, #text > section")) {
    const name = e.matches(".group") ? e.textContent.trim() : null;
    if (name !== null && groups.at(-1)?.name !== name) groups.push({name, sections: []});
    else if (name === null) (groups.at(-1) || groups[groups.push({name, sections: []}) - 1]).sections.push(e);
  }
  const named = groups.filter(g => g.name !== null);
  const updates = [];                                           // what follows the reader
  const update = () => updates.forEach(work => work(inView()));
  const goTo = section => section?.scrollIntoView({behavior: "instant", block: "start"});
  const make = (tag, props) => Object.assign(document.createElement(tag), props);

  /* Group names in the bar, and in Scan a list of the stops of each group at the top */
  if (named.length > 1) {
    const bar = make("div", {id: "groups"});
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Groups");
    const contents = make("div", {id: "contents"});
    const buttons = named.map(group => {
      const button = make("button", {type: "button", textContent: group.name});
      button.onclick = () => goTo(group.sections.find(s => !s.hidden));
      const list = document.createElement("ul");
      list.append(...group.sections.map(s => {
        const item = document.createElement("li");
        item.append(make("a", {href: `#${s.id}`, textContent: $("h2", s).textContent}));
        return item;
      }));
      contents.append(make("p", {textContent: group.name}), list);
      return button;
    });
    bar.append(...buttons);
    $("#modes").after(bar);
    $("#text").prepend(contents);
    document.body.classList.add("grouped");
    let marked = null;
    updates.push(here => {
      const at = named.findIndex(g => g.sections.includes(here));
      buttons.forEach((b, i) => b.setAttribute("aria-current", i === at));
      if (at === marked || at < 0) return;
      marked = at;                                              // the bar scrolls sideways to the current name
      const [name, room] = [buttons[at].getBoundingClientRect(), bar.getBoundingClientRect()];
      if (name.left < room.left || name.right > room.right) bar.scrollLeft += name.left - room.left - 8;
    });
    $$("#filter button").forEach(b => b.addEventListener("click", () => {
      contents.hidden = b.dataset.filter !== "all";
      buttons.forEach((button, i) => button.disabled = named[i].sections.every(s => s.hidden));
      update();
    }));
  }

  addEventListener("scroll", update, {passive: true});
  new MutationObserver(update).observe(document.body, {attributes: true, attributeFilter: ["class"]});
  update();
  if (location.hash) fromHash();                                // what was added above the text moved the target
}
