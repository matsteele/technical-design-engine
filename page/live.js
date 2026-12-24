/* Tracker states read while the page is open. A missing or unknown answer leaves the saved state. */
const LIVE_EVERY = 300000;
const SAVED = ["data-state", "aria-label", "title"];
const stateLinks = () => [document, ...$$("template").map(t => t.content)].flatMap(root => $$("a.state[data-issue]", root));
let readingStates = false;
/* A link keeps what it was saved with on itself, so the copy a drawer makes of it has it too */
function restoreState(a) {
  if (!a.dataset.saved) return;
  JSON.parse(a.dataset.saved).forEach((value, i) => value === null ? a.removeAttribute(SAVED[i]) : a.setAttribute(SAVED[i], value));
  delete a.dataset.saved;
}
function showState(a, state, when) {
  a.dataset.saved = JSON.stringify(SAVED.map(name => a.getAttribute(name)));
  a.setAttribute("data-state", state);
  a.setAttribute("aria-label", `${a.textContent} (${words[state]})`);
  a.setAttribute("title", `${words[state]}, read ${when}`);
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
    restoreState(a);
    const state = got && Object.hasOwn(got, a.dataset.issue) ? got[a.dataset.issue] : null;
    if (Object.hasOwn(words, state)) showState(a, state, when);
  }
  readingStates = false;
}
readStates();
setInterval(readStates, LIVE_EVERY);
document.addEventListener("visibilitychange", readStates);
