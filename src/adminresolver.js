import Resolver from '@forge/resolver';
import { loadSettings, saveSettings } from './settings.js';

// Backend for the Jira admin page only. Jira shows admin pages to site
// administrators alone; this function is not attached to any other module, and
// it also refuses calls that do not come from the admin page.
const ADMIN_MODULE = 'decision-trail-settings';
const resolver = new Resolver();

function fromAdminPage(context) {
  return String(context?.moduleKey || '').endsWith(ADMIN_MODULE);
}

resolver.define('getSettings', async ({ context }) => {
  if (!fromAdminPage(context)) throw new Error('Settings are only available on the Decision trail admin page.');
  return loadSettings();
});

resolver.define('saveSettings', async ({ payload, context }) => {
  if (!fromAdminPage(context)) throw new Error('Settings can only be changed on the Decision trail admin page.');
  return saveSettings(payload);
});

export const handler = resolver.getDefinitions();
