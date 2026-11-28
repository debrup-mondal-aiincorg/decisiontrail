// Site-wide settings for the follow-through rules, kept in Forge storage so
// the panel, the space page and the agent all judge decisions the same way.

export const DEFAULTS = { staleAfterDays: 30, expectCode: true };
const KEY = 'follow-through-settings';

/** Clamps and type-checks settings coming from storage or the admin form. */
export function normalizeSettings(raw = {}) {
  const days = Math.round(Number(raw.staleAfterDays));
  return {
    staleAfterDays: Number.isFinite(days) ? Math.min(365, Math.max(1, days)) : DEFAULTS.staleAfterDays,
    expectCode: typeof raw.expectCode === 'boolean' ? raw.expectCode : DEFAULTS.expectCode,
  };
}

export async function loadSettings() {
  try {
    const { kvs } = await import('@forge/kvs');
    return normalizeSettings({ ...DEFAULTS, ...((await kvs.get(KEY)) || {}) });
  } catch {
    return { ...DEFAULTS };
  }
}

export async function saveSettings(raw) {
  const { kvs } = await import('@forge/kvs');
  const settings = normalizeSettings(raw);
  await kvs.set(KEY, settings);
  return settings;
}
