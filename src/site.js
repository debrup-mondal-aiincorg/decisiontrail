import api, { route } from '@forge/api';

// Site details for building links and Teamwork Graph identifiers. The cloud ID
// comes from the invocation context; the site URL is read once from Jira.
let cachedUrl = null;

export async function siteInfo(context) {
  const cloudId = context?.cloudId;
  if (!cloudId) throw new Error('No cloud ID in the invocation context.');
  if (!cachedUrl) {
    const res = await api.asApp().requestJira(route`/rest/api/3/serverInfo`);
    cachedUrl = (await res.json()).baseUrl;
  }
  return { cloudId, siteUrl: cachedUrl };
}
