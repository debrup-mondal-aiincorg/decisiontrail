import { atlassianDeps, ConsentNeededError } from './atlassian.js';
import { siteInfo } from './site.js';
import { loadSettings } from './settings.js';
import { trailForWorkItem, decisionsNeedingAttention } from './trail.js';
import { formatTrail, formatAttention } from './format.js';

// Rovo actions (also exposed as MCP tools). Each returns plain text.

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const SPACE = /^~?[A-Za-z0-9]+$/;

async function run(payload, work) {
  try {
    const deps = atlassianDeps(await siteInfo(payload?.context));
    return await work(deps, await loadSettings());
  } catch (e) {
    if (e instanceof ConsentNeededError) return e.message;
    console.error(`Decision trail action failed: ${e.message}`);
    return `Decision trail could not finish: ${e.message}`;
  }
}

export async function getDecisionTrail(payload) {
  const key = String(payload?.workItemKey || '').trim().toUpperCase();
  if (!KEY.test(key)) return `"${payload?.workItemKey || ''}" is not a Jira work item key such as PAY-3.`;
  return run(payload, async (deps, settings) => formatTrail(await trailForWorkItem(key, deps, settings)));
}

export async function getDecisionsNeedingAttention(payload) {
  const space = String(payload?.spaceKey || '').trim();
  if (!SPACE.test(space)) return `"${space}" is not a Confluence space key such as PAY.`;
  // Personal space keys (~...) are case-sensitive; team space keys are upper case.
  const key = space.startsWith('~') ? space : space.toUpperCase();
  return run(payload, async (deps, settings) => formatAttention(await decisionsNeedingAttention(key, deps, settings)));
}
