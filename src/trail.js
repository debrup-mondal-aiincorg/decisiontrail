import { extractDecisions } from './adf.js';
import { assessDecision, STATUS } from './rules.js';

// Builds decision trails from data-access functions passed in as `deps`, so
// the same logic runs against real Atlassian APIs and against test fixtures.
//
// deps:
//   getWorkItem(key)        -> { key, id, summary, status, done, url } | null
//   getLinkedPages(key)     -> [{ id, title, url }]   Confluence pages linked from the work item
//   getPage(id)             -> { id, title, url, adf } | null
//   listSpacePages(space)   -> { pages: [{ id, title, url, adf }], truncated } (or a plain array)
//   getPagePeople(id)       -> { creator, owners: [] } (optional; may throw)
//   countPullRequests(item) -> number                  (optional; may throw)

const ATTENTION_ORDER = [STATUS.UNFOLLOWED, STATUS.STALLED, STATUS.SHIPPED_NO_CODE];

// Caches work-item lookups within one request so a key is fetched once.
function workItemLoader(deps) {
  const cache = new Map();
  return async (key) => {
    if (!cache.has(key)) {
      cache.set(key, (async () => {
        const item = await deps.getWorkItem(key);
        if (!item) return null;
        let pullRequests = 0;
        if (deps.countPullRequests) {
          try { pullRequests = await deps.countPullRequests(item); } catch { pullRequests = 0; }
        }
        return { ...item, pullRequests };
      })());
    }
    return cache.get(key);
  };
}

// Caches the decider lookup per page within one request; a page with several
// decisions costs one Teamwork Graph call.
function peopleLoader(deps) {
  const cache = new Map();
  return (pageId) => {
    if (!deps.getPagePeople) return Promise.resolve(null);
    if (!cache.has(pageId)) cache.set(pageId, deps.getPagePeople(pageId).catch(() => null));
    return cache.get(pageId);
  };
}

async function judge(decision, page, loaders, options) {
  const items = (await Promise.all(decision.jiraKeys.map(loaders.item))).filter(Boolean);
  return {
    ...decision,
    pageUrl: page.url,
    // A DACI page names its driver; otherwise the page creator is the decider.
    people: decision.driver ? { creator: decision.driver, owners: [] } : await loaders.people(page.id),
    workItems: items.map(({ key, summary, status, done, url, pullRequests }) => ({ key, summary, status, done, url, pullRequests })),
    verdict: assessDecision(decision, items, options),
  };
}

/**
 * The decisions behind one work item: every decision on a linked Confluence
 * page that links back to this item.
 */
export async function trailForWorkItem(key, deps, options = {}) {
  const workItem = await deps.getWorkItem(key);
  if (!workItem) return { workItem: null, decisions: [], note: `Work item ${key} was not found or you cannot see it.` };
  const loaders = { item: workItemLoader(deps), people: peopleLoader(deps) };
  const pages = await deps.getLinkedPages(key);
  const decisions = [];
  for (const link of pages) {
    const page = await deps.getPage(link.id);
    if (!page) continue;
    for (const decision of extractDecisions(page.adf, page)) {
      if (!decision.jiraKeys.includes(key)) continue;
      decisions.push(await judge(decision, page, loaders, options));
    }
  }
  const note = decisions.length ? null : `No Confluence decision links to ${key}.`;
  return { workItem, decisions, note };
}

/**
 * Decisions in a space that need attention: unfollowed first, then stalled,
 * then shipped without code. Healthy decisions are counted, not listed.
 */
export async function decisionsNeedingAttention(spaceKey, deps, options = {}) {
  const loaders = { item: workItemLoader(deps), people: peopleLoader(deps) };
  const listed = await deps.listSpacePages(spaceKey);
  const pages = Array.isArray(listed) ? listed : listed?.pages || [];
  const truncated = !Array.isArray(listed) && Boolean(listed?.truncated);
  const judged = [];
  for (const page of pages) {
    for (const decision of extractDecisions(page.adf, page)) {
      judged.push(await judge(decision, page, loaders, options));
    }
  }
  const attention = judged
    .filter((d) => ATTENTION_ORDER.includes(d.verdict.status))
    .sort((a, b) => ATTENTION_ORDER.indexOf(a.verdict.status) - ATTENTION_ORDER.indexOf(b.verdict.status));
  const onTrack = judged.filter((d) => !ATTENTION_ORDER.includes(d.verdict.status));
  const byStatus = Object.fromEntries(Object.values(STATUS).map((s) => [s, judged.filter((d) => d.verdict.status === s).length]));
  return { spaceKey, total: judged.length, healthy: onTrack.length, byStatus, attention, onTrack, truncated };
}
