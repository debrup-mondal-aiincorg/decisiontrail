import Resolver from '@forge/resolver';
import { atlassianDeps } from './atlassian.js';
import { siteInfo } from './site.js';
import { loadSettings } from './settings.js';
import { trailForWorkItem, decisionsNeedingAttention } from './trail.js';

// Backend for the Jira issue panel and the Confluence space page (read only).
// Settings live behind the admin page's own backend in adminresolver.js. Errors (including the one-time consent request) are left to
// Forge, which shows the Allow access prompt in the panel.
const resolver = new Resolver();

resolver.define('getTrail', async ({ context }) => {
  const key = context?.extension?.issue?.key;
  if (!key) return { workItem: null, decisions: [], note: 'Open this panel on a Jira work item.' };
  const deps = atlassianDeps(await siteInfo(context));
  return trailForWorkItem(key, deps, await loadSettings());
});

resolver.define('getSpaceHealth', async ({ context }) => {
  const spaceKey = context?.extension?.space?.key;
  if (!spaceKey) return { spaceKey: '', total: 0, healthy: 0, byStatus: {}, attention: [], onTrack: [] };
  const deps = atlassianDeps(await siteInfo(context));
  return decisionsNeedingAttention(spaceKey, deps, await loadSettings());
});

export const handler = resolver.getDefinitions();
