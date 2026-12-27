/* The contents of the Scan reading: a list at the right of the text, and on a narrow window a strip under the bar that
   opens into it. page/reading.js gives it the groups it names the bar's tabs by, and calls what it returns with the
   section in view. */
function listContents(groups, tabbed, goTo) {
  const make = (tag, props = {}, ...children) => {
    const element = Object.assign(document.createElement(tag), props);
    element.append(...children);
    return element;
  };
  const links = new Map();                                      // each section's link
  const entry = section => {
    const number = $(".eyebrow b", section)?.textContent;       // as the number line over the title has it
    const link = make("a", {href: `#scan/${section.id}`}, ...number ? [make("span", {className: "n", textContent: number})] : [],
      $("h2", section).textContent);
    links.set(section, link);
    return make("li", {}, link);
  };
  const heads = [];                                             // a group's name, its link and the list under it
  const list = make("ul", {id: "contents-list"}, ...groups.flatMap(group => {
    if (!tabbed || group.name === null) return group.sections.map(entry);
    const link = make("a", {textContent: group.name}), sections = make("ul", {}, ...group.sections.map(entry));
    const item = make("li", {}, link, sections);
    heads.push({group, item, link, sections});
    return [item];
  }));
  const now = make("span", {className: "now"});
  const arrow = make("span", {className: "arrow"});
  arrow.setAttribute("aria-hidden", "true");
  const strip = make("button", {type: "button", className: "strip"}, make("b", {textContent: "Contents"}), now, arrow);
  strip.setAttribute("aria-controls", list.id);
  const nav = make("nav", {id: "contents"}, strip, list);
  nav.setAttribute("aria-label", "Contents");
  $("main").prepend(nav);
  document.body.classList.add("has-contents");

  let current = null;
  /* The list scrolls inside itself, and the current line stays in sight */
  const inSight = () => {
    const link = links.get(current);
    if (!link?.offsetHeight) return;
    const [line, room] = [link.getBoundingClientRect(), list.getBoundingClientRect()];
    if (line.top < room.top) list.scrollTop -= room.top - line.top;
    else if (line.bottom > room.bottom) list.scrollTop += line.bottom - room.bottom;
  };
  const open = shown => {
    nav.classList.toggle("open", shown);
    strip.setAttribute("aria-expanded", shown);
    if (shown) inSight();
  };
  open(false);
  strip.onclick = () => open(!nav.classList.contains("open"));
  list.onclick = event => {
    const link = event.target.closest("a[href]");
    if (!link) return;
    open(false);
    if (link.hash !== location.hash) return;                    // the address changes, and the page follows it
    event.preventDefault();
    goTo(document.getElementById(link.hash.slice("#scan/".length)));
  };
  document.addEventListener("click", event => { if (!nav.contains(event.target)) open(false); });
  addEventListener("keydown", event => {
    if (event.key !== "Escape" || !nav.classList.contains("open")) return;
    open(false);
    strip.focus();
  });
  matchMedia("(min-width:900px)").addEventListener("change", () => open(false));

  /* What the bar and the strip cover, for where a section comes to rest */
  const measure = () => document.documentElement.style.setProperty("--strip", `${strip.offsetHeight && nav.offsetHeight}px`);
  new ResizeObserver(measure).observe(nav);
  measure();

  const update = here => {
    links.forEach((link, section) => {
      link.parentElement.hidden = section.hidden;
      section === here ? link.setAttribute("aria-current", "true") : link.removeAttribute("aria-current");
    });
    for (const {group, item, link, sections} of heads) {
      const first = group.sections.find(s => !s.hidden), inside = group.sections.includes(here);
      item.classList.toggle("here", inside);
      sections.hidden = !inside;
      if (first) link.href = `#scan/${first.id}`;               // a group with none left is dimmed, and leads nowhere
      else link.removeAttribute("href");
      first ? link.removeAttribute("aria-disabled") : link.setAttribute("aria-disabled", "true");
    }
    now.textContent = here ? $("h2", here).textContent : "";
    if (here === current) return;
    current = here;
    inSight();
  };
  $$("#filter button").forEach(b => b.addEventListener("click", () => update(inView())));
  return update;
}
