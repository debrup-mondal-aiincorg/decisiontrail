import api, { assumeTrustedRoute, route } from '@forge/api';

const MAX_SPACE_PAGES = 200;

// Real data access for trail.js. Every call runs as the signed-in user, so a
// trail only ever shows what that user is allowed to see in Jira, Confluence
// and the Teamwork Graph.

export class ConsentNeededError extends Error {
  constructor() {
    super('Decision trail needs your permission once. Open the Decision trail panel on any Jira work item and choose Allow, then ask again.');
    this.name = 'ConsentNeededError';
  }
}

function isConsentError(e) {
  return e?.name === 'NEEDS_AUTHENTICATION_ERR' || /authentication required/i.test(e?.message || '');
}

async function call(fn) {
  try {
    return await fn();
  } catch (e) {
    if (isConsentError(e)) throw new ConsentNeededError();
    throw e;
  }
}

async function readJson(res, what) {
  if (res.status === 404 || res.status === 403) return null;
  const text = await res.text();
  if (!res.ok) throw new Error(`${what} failed (${res.status}): ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const PAGE_ID_IN_URL = /\/wiki\/.*pages\/(\d+)/;

/**
 * Builds the deps object that trail.js expects.
 * @param {{siteUrl: string, cloudId: string}} site
 */
export function atlassianDeps({ siteUrl, cloudId }) {
  const user = () => api.asUser();

  // Teamwork Graph: operation names must look like company_operation, and the
  // query context header names the site.
  async function graph(operationName, query, variables) {
    const res = await call(() => user().requestTeamworkGraph(
      query, variables, operationName, null, { 'X-Query-Context': `ari:cloud:platform::site/${cloudId}` }));
    const json = await res.json();
    if (json.errors?.length && !json.data) throw new Error(json.errors[0].message);
    return json.data || {};
  }

  return {
    async getWorkItem(key) {
      const res = await call(() => user().requestJira(route`/rest/api/3/issue/${key}?fields=summary,status`));
      const issue = await readJson(res, `read ${key}`);
      if (!issue) return null;
      return {
        key: issue.key,
        id: issue.id,
        summary: issue.fields?.summary || '',
        status: issue.fields?.status?.name || '',
        done: issue.fields?.status?.statusCategory?.key === 'done',
        url: `${siteUrl}/browse/${issue.key}`,
      };
    },

    async getLinkedPages(key) {
      const res = await call(() => user().requestJira(route`/rest/api/3/issue/${key}/remotelink`));
      const links = (await readJson(res, `read links of ${key}`)) || [];
      const pages = [];
      for (const link of links) {
        const url = link.object?.url || '';
        const match = PAGE_ID_IN_URL.exec(url);
        if (match && !pages.some((p) => p.id === match[1])) pages.push({ id: match[1], title: link.object?.title || '', url });
      }
      return pages;
    },

    async getPage(id) {
      const res = await call(() => user().requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=atlas_doc_format`));
      const page = await readJson(res, `read page ${id}`);
      if (!page?.body?.atlas_doc_format?.value) return null;
      return {
        id: page.id,
        title: page.title,
        url: `${siteUrl}/wiki${page._links?.webui || `/pages/${page.id}`}`,
        adf: JSON.parse(page.body.atlas_doc_format.value),
      };
    },

    async listSpacePages(spaceKey) {
      const spaces = await readJson(await call(() => user().requestConfluence(route`/wiki/api/v2/spaces?keys=${spaceKey}`)), 'find space');
      const spaceId = spaces?.results?.[0]?.id;
      if (!spaceId) return [];
      // Follow Confluence's cursor links, up to MAX_SPACE_PAGES pages.
      const raw = [];
      let list = await readJson(await call(() => user().requestConfluence(
        route`/wiki/api/v2/spaces/${spaceId}/pages?body-format=atlas_doc_format&limit=50`)), 'list pages');
      raw.push(...(list?.results || []));
      while (list?._links?.next && raw.length < MAX_SPACE_PAGES) {
        const next = list._links.next.replace(/^\/wiki/, '');
        list = await readJson(await call(() => user().requestConfluence(assumeTrustedRoute(`/wiki${next}`))), 'list more pages');
        raw.push(...(list?.results || []));
      }
      const pages = raw.slice(0, MAX_SPACE_PAGES)
        .filter((p) => p.body?.atlas_doc_format?.value)
        .map((p) => ({
          id: p.id,
          title: p.title,
          url: `${siteUrl}/wiki${p._links?.webui || `/pages/${p.id}`}`,
          adf: JSON.parse(p.body.atlas_doc_format.value),
        }));
      return { pages, truncated: Boolean(list?._links?.next) || raw.length > MAX_SPACE_PAGES };
    },

    async getPagePeople(pageId) {
      const id = `ari:cloud:confluence:${cloudId}:page/${pageId}`;
      const data = await graph('debrup_pagePeople', `
        query debrup_pagePeople($id: ID!) {
          creator: confluencePageCreator(id: $id, first: 1) { edges { node { ... on AtlassianUser { name } } } }
          owners: confluencePageOwners(id: $id, first: 5) { edges { node { ... on AtlassianUser { name } } } }
        }`, { id });
      const names = (conn) => (conn?.edges || []).map((e) => e?.node?.name).filter(Boolean);
      return { creator: names(data.creator)[0] || null, owners: names(data.owners) };
    },

    async countPullRequests(workItem) {
      const id = `ari:cloud:jira:${cloudId}:issue/${workItem.id}`;
      const data = await graph('debrup_workItemPullRequests', `
        query debrup_workItemPullRequests($id: ID!) {
          jiraWorkItemLinkedExternalPullRequests(id: $id, first: 25) { edges { node { ... on ExternalPullRequest { id } } } }
        }`, { id });
      return (data.jiraWorkItemLinkedExternalPullRequests?.edges || []).filter((e) => e?.node).length;
    },
  };
}
