// Test data mirroring the seeded Payments demo on debrupforge.atlassian.net.

const SITE = 'https://debrupforge.atlassian.net';
const day = (iso) => String(Date.parse(`${iso}T00:00:00Z`));

function decisionPage(id, title, decisions) {
  return {
    id,
    title,
    url: `${SITE}/wiki/spaces/PAY/pages/${id}`,
    adf: {
      type: 'doc',
      version: 1,
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Intro.' }] },
        {
          type: 'decisionList',
          attrs: { localId: `list-${id}` },
          content: decisions.map((d, i) => ({
            type: 'decisionItem',
            attrs: { localId: `${id}-${i}`, state: 'DECIDED' },
            content: [
              { type: 'text', text: `${d.text} Decided ` },
              { type: 'date', attrs: { timestamp: day(d.date) } },
              { type: 'text', text: '.' },
              ...d.keys.flatMap((k) => [
                { type: 'text', text: ' ' },
                { type: 'inlineCard', attrs: { url: `${SITE}/browse/${k}` } },
              ]),
            ],
          })),
        },
      ],
    },
  };
}

export const pages = [
  decisionPage('688129', 'ADR-012: Card tokenisation moves to the vault service', [
    { text: 'Card tokenisation moves to the vault service.', date: '2026-09-15', keys: ['PAY-1', 'PAY-2'] },
  ]),
  decisionPage('590052', 'Checkout redesign: decision log', [
    { text: 'Guest checkout is removed; every buyer signs in.', date: '2026-10-02', keys: [] },
    { text: 'All EU card payments use 3DS2 from 1 December.', date: '2026-10-09', keys: ['PAY-3'] },
  ]),
  decisionPage('720897', 'Retro decisions, November 2026', [
    { text: 'The refunds API gets contract tests before the next release.', date: '2026-11-04', keys: ['PAY-4'] },
  ]),
];

export const workItems = {
  'PAY-1': { key: 'PAY-1', id: '10000', summary: 'Move card tokenisation into the vault service', status: 'Done', done: true },
  'PAY-2': { key: 'PAY-2', id: '10001', summary: 'Rotate vault encryption keys every 90 days', status: 'To Do', done: false },
  'PAY-3': { key: 'PAY-3', id: '10002', summary: 'Enforce 3DS2 for all EU card payments', status: 'To Do', done: false },
  'PAY-4': { key: 'PAY-4', id: '10003', summary: 'Add contract tests for the refunds API', status: 'Done', done: true },
};

const linkedPages = { 'PAY-1': ['688129'], 'PAY-2': ['688129'], 'PAY-3': ['590052'], 'PAY-4': ['720897'] };

export function fakeDeps(overrides = {}) {
  const byId = Object.fromEntries(pages.map((p) => [p.id, p]));
  return {
    getWorkItem: async (key) => (workItems[key] ? { ...workItems[key], url: `${SITE}/browse/${key}` } : null),
    getLinkedPages: async (key) => (linkedPages[key] || []).map((id) => ({ id, title: byId[id].title, url: byId[id].url })),
    getPage: async (id) => byId[id] || null,
    listSpacePages: async () => pages,
    getPagePeople: async () => ({ creator: 'Debrup', owners: ['Debrup'] }),
    countPullRequests: async () => 0,
    ...overrides,
  };
}
