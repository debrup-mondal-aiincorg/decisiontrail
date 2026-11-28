// Reads decisions out of a Confluence page body in Atlassian Document Format
// (ADF). A decision is a `decisionItem` node; we keep its text, the date it
// was decided (from a `date` node inside it) and any Jira work items it links.

const JIRA_KEY_IN_URL = /\/browse\/([A-Z][A-Z0-9_]+-\d+)/;

// Walks every node in an ADF tree, depth first.
function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  if (Array.isArray(node.content)) node.content.forEach((child) => walk(child, visit));
}

// Pulls a Jira key from a link node or a text node with a link mark.
function jiraKeyFrom(node) {
  const urls = [];
  if (['inlineCard', 'blockCard', 'embedCard'].includes(node.type) && node.attrs?.url) urls.push(node.attrs.url);
  if (node.type === 'text' && Array.isArray(node.marks)) {
    for (const mark of node.marks) if (mark.type === 'link' && mark.attrs?.href) urls.push(mark.attrs.href);
  }
  for (const url of urls) {
    const match = JIRA_KEY_IN_URL.exec(url);
    if (match) return match[1];
  }
  return null;
}

// Converts an ADF date node's millisecond timestamp to YYYY-MM-DD (UTC).
function isoDate(timestamp) {
  const ms = Number(timestamp);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

// Plain text of a node, ignoring template placeholders.
function textOf(node) {
  const parts = [];
  walk(node, (n) => { if (n.type === 'text' && n.text) parts.push(n.text); });
  return parts.join('').replace(/\s+/g, ' ').trim();
}

function keysIn(nodes) {
  const keys = [];
  for (const node of nodes) {
    walk(node, (n) => {
      const key = jiraKeyFrom(n);
      if (key && !keys.includes(key)) keys.push(key);
    });
  }
  return keys;
}

const DONE_STATUS = /^(complete|completed|decided|done|approved)$/i;

/**
 * Reads the decision on a page made from Confluence's DACI template: a
 * properties table (Status, Driver, Due date, ...) and an "Outcome" section.
 * Returns null unless the page is a DACI page whose status says it is decided
 * and whose outcome is filled in.
 */
export function extractDaciDecision(doc, page) {
  let table = null;
  walk(doc, (n) => {
    if (table || n.type !== 'table') return;
    const labels = (n.content || []).map((row) => textOf(row.content?.[0]).toLowerCase());
    if (labels.includes('status') && labels.includes('driver')) table = n;
  });
  if (!table) return null;

  const row = (label) => (table.content || []).find((r) => textOf(r.content?.[0]).toLowerCase() === label);
  const cell = (label) => row(label)?.content?.[1];

  const statuses = [];
  walk(cell('status'), (n) => { if (n.type === 'status' && n.attrs?.text) statuses.push(n.attrs.text.trim()); });
  if (statuses.length !== 1 || !DONE_STATUS.test(statuses[0])) return null;

  let driver = null;
  walk(cell('driver'), (n) => { if (!driver && n.type === 'mention' && n.attrs?.text) driver = n.attrs.text.replace(/^@/, '').trim(); });
  let decidedOn = null;
  walk(cell('due date'), (n) => { if (!decidedOn && n.type === 'date') decidedOn = isoDate(n.attrs?.timestamp); });

  // Sections are the top-level nodes between one heading and the next.
  const section = (title) => {
    const nodes = doc.content || [];
    const start = nodes.findIndex((n) => n.type === 'heading' && textOf(n).toLowerCase() === title);
    if (start < 0) return [];
    const out = [];
    for (let i = start + 1; i < nodes.length && nodes[i].type !== 'heading'; i += 1) out.push(nodes[i]);
    return out;
  };
  const outcome = section('outcome');
  const text = outcome.map(textOf).filter(Boolean).join(' ');
  if (!text) return null;

  return {
    id: `daci-${page.id}`,
    state: 'DECIDED',
    source: 'daci',
    text,
    decidedOn,
    driver,
    jiraKeys: keysIn([...outcome, ...section('action items'), cell('resources')].filter(Boolean)),
    pageId: page.id,
    pageTitle: page.title,
  };
}

/**
 * Returns the decisions in one page.
 * @param {object} doc ADF document (already parsed from JSON)
 * @param {{id: string, title: string}} page the page the document belongs to
 */
export function extractDecisions(doc, page) {
  const decisions = [];
  walk(doc, (node) => {
    if (node.type !== 'decisionItem') return;
    const parts = [];
    const jiraKeys = [];
    let decidedOn = null;
    walk(node, (inner) => {
      if (inner === node) return;
      if (inner.type === 'text' && inner.text) parts.push(inner.text);
      if (inner.type === 'date' && !decidedOn) decidedOn = isoDate(inner.attrs?.timestamp);
      const key = jiraKeyFrom(inner);
      if (key && !jiraKeys.includes(key)) jiraKeys.push(key);
    });
    decisions.push({
      id: node.attrs?.localId || null,
      state: node.attrs?.state || 'DECIDED',
      text: parts.join('').replace(/\s+/g, ' ').replace(/\s*Decided\s*\.?\s*$/, '').trim(),
      decidedOn,
      jiraKeys,
      pageId: page.id,
      pageTitle: page.title,
    });
  });
  const decided = decisions.filter((d) => d.state === 'DECIDED');
  const daci = extractDaciDecision(doc, page);
  if (daci) decided.push(daci);
  return decided;
}
