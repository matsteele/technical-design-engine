// A mark that turns: only in the Scroll reading, at a stop whose subject is a process that uses its part. The
// page gets one rule that names those stops, so the sheet, the Scan stills and a drawing on its own stay still.
const DEGREES = 22;
const SECONDS = 1.8; // one way; it comes back the same way

const PROCESS = /<g id="part-([^"]+)"[^>]*? data-place="process"/g;
const TURNING = /data-turn="([^"]+)" data-turn-by="([^"]*)"/g;

const quoted = (value) => `"${value.replace(/["\\<]/g, (found) => `\\${found.codePointAt(0).toString(16)} `)}"`;

/** The stops at which a mark turns: those that light a process of `by`, and no process that is not. */
function stopsFor(by, processes, stops) {
  return stops.filter(({ lit = [] }) => {
    const subjects = lit.filter((id) => processes.has(id));
    return subjects.length > 0 && subjects.every((id) => by.includes(id));
  });
}

/** The style a page needs for the turning marks of its drawing; empty where none turns at any stop. */
export function turnStyle(svg, stops) {
  const processes = new Set([...svg.matchAll(PROCESS)].map(([, id]) => id));
  const selectors = [...svg.matchAll(TURNING)].flatMap(([, part, by]) => stopsFor(by.split(' '), processes, stops)
    .map((stop) => `body.scroll #stage[data-stop=${quoted(stop.id)}] .drawing [data-turn=${quoted(part)}]`));
  if (!selectors.length) return '';
  return `@keyframes design-turn{to{transform:rotate(${DEGREES}deg)}}\n`
    + `@media (prefers-reduced-motion:no-preference){${selectors.join(',')}`
    + `{animation:design-turn ${SECONDS}s ease-in-out infinite alternate}}\n`;
}
