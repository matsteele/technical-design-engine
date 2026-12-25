/* Tracker states read while the page is open. A missing or unknown answer leaves the saved state. */
const LIVE_EVERY = 300000;
const SAVED = ["data-state", "aria-label", "title", "data-tip", "aria-description"];
const stateLinks = () => [document, ...$$("template").map(t => t.content)].flatMap(root => $$("a.state[data-issue]", root));
let readingStates = false;
/* A link keeps what it was saved with on itself, so the copy a drawer makes of it has it too */
function restoreState(a) {
  if (!a.dataset.saved) return;
  JSON.parse(a.dataset.saved).forEach((value, i) => value === null ? a.removeAttribute(SAVED[i]) : a.setAttribute(SAVED[i], value));
  delete a.dataset.saved;
}
function showState(a, state, when, title = a.dataset.name) {
  a.dataset.saved = JSON.stringify(SAVED.map(name => a.getAttribute(name)));
  a.setAttribute("data-state", state);
  a.setAttribute("aria-label", `${a.textContent} (${words[state]})`);
  const read = `${words[state]}, read ${when}`;
  if (!title && !a.dataset.tip) return a.setAttribute("title", read);
  const tip = [title, read].filter(Boolean).join("\n");        // the page's own tip, so no second one of the browser's
  a.removeAttribute("title");
  a.setAttribute("data-tip", tip);
  a.setAttribute("aria-description", tip);
}
/* A point's mark sums the states of its phrases as they now show; a canceled one counts for nothing */
const SUM_SHAPES = {done: "\u25CF ", started: "\u25CB ", "not started": "\u25CC "};
function sumStates() {
  $$("#text [data-sum]").forEach(mark => {
    const states = $$("a.state", mark.closest("li")).filter(a => !a.dataset.canceled).map(a => a.getAttribute("data-state"));
    const sum = states.every(s => s === "exists") ? "done" : states.some(s => s !== "not-started") ? "started" : "not started";
    mark.hidden = !states.length;
    mark.dataset.sum = sum;
    mark.firstChild.textContent = SUM_SHAPES[sum];
    mark.lastChild.textContent = sum;
  });
}
async function readStates() {
  if (readingStates || document.hidden) return;
  readingStates = true;
  let got = null;
  try {
    got = await liveStates([...new Set(stateLinks().map(a => a.dataset.issue))]);
  } catch {
    got = null;                                                 // silently: the saved states stand
  }
  const when = new Date().toLocaleString("en-GB", {dateStyle: "medium", timeStyle: "short"});
  for (const a of stateLinks()) {
    delete a.dataset.canceled;
    restoreState(a);
    const answer = got && Object.hasOwn(got, a.dataset.issue) ? got[a.dataset.issue] : null;
    const {state, title} = typeof answer === "object" ? answer || {} : {state: answer};
    if (state === "canceled") a.dataset.canceled = "true";         // the saved state shows, and no sum counts it
    else if (Object.hasOwn(words, state)) showState(a, state, when, typeof title === "string" && title ? title : undefined);
  }
  sumStates();
  readingStates = false;
}
readStates();
setInterval(readStates, LIVE_EVERY);
document.addEventListener("visibilitychange", readStates);
