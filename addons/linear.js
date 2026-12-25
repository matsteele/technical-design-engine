// Tracker states from the viewer's Linear connector. It only reads. The build sets LIVE_SERVER.
const TOOLS = ["RetrieveEntities", "get_issue"];          // the connector's read today, and the older name
const IN_ONE_CALL = 10;
const ISSUE_KEY = /^[A-Z][A-Z0-9]*-\d+$/;
/* The connector refused this viewer: do not ask again */
const DENIED = ["approval_required", "consent_required", "not_in_manifest", "needs_reauth", "server_not_connected",
  "selection_required", "not_granted", "capability_disabled", "capability_removed", "held_export", "user_changed"];
/* It may not have the tool by this name */
const OTHER_NAME = ["blocked_by_policy", "tool_error", "bad_request", "upstream_error"];
let refused = false;

/* The page's state of an issue. "canceled" (and "Won't Do") says nothing about what was built: the phrase keeps
   its saved state. Null keeps it too. */
function stateOfIssue(issue) {
  if (!issue.statusType) return null;
  if (["canceled", "duplicate"].includes(issue.statusType) || issue.status === "Won't Do") return "canceled";
  if (issue.statusType === "completed") return "exists";
  return issue.statusType === "started" ? "in-progress" : "not-started";
}

function inputsFor(tool, keys) {
  if (tool !== TOOLS[0]) return keys.map(id => ({id}));
  const batches = [];
  for (let i = 0; i < keys.length; i += IN_ONE_CALL) {
    batches.push({
      entities: keys.slice(i, i + IN_ONE_CALL).map(id => ({type: "Issue", id})),
      selectByType: {Issue: {identifier: true, title: true, status: true, statusType: true}},
    });
  }
  return batches;
}

function issuesIn(tool, result) {
  const answer = result && (result.structuredContent || result.payload);
  if (answer && typeof answer === "object") {
    if (tool === TOOLS[0] && Array.isArray(answer.entities)) return answer.entities;
    if (tool !== TOOLS[0] && answer.statusType) return [answer];
  }
  throw {code: "shape"};
}

/* The first call goes alone: it is the one that may ask the viewer. All of them must succeed. */
async function readIssues(mcp, tool, keys) {
  const [first, ...rest] = inputsFor(tool, keys);
  const call = async input => issuesIn(tool, await mcp.callTool(LIVE_SERVER, tool, input, {cache: false}));
  const start = await call(first);
  return start.concat(...await Promise.all(rest.map(call)));
}

async function readByEitherName(mcp, keys) {
  try {
    return await readIssues(mcp, TOOLS[0], keys);
  } catch (error) {
    if (error.retryable || !OTHER_NAME.includes(error.code)) throw error;
    return readIssues(mcp, TOOLS[1], keys);
  }
}

async function liveStates(keys) {
  const asked = keys.filter(key => ISSUE_KEY.test(key));
  if (refused || !asked.length || !window.claude?.use) return {};
  const mcp = await window.claude.use("mcp");
  if (!mcp) return {};
  let issues;
  try {
    issues = await readByEitherName(mcp, asked);
  } catch (error) {
    refused = DENIED.includes(error.code);
    throw error;
  }
  const states = {};
  for (const issue of issues) {
    const key = issue?.identifier || issue?.id, state = issue && stateOfIssue(issue);
    if (state && asked.includes(key)) states[key] = issue.title ? {state, title: issue.title} : state;
  }
  return states;
}
