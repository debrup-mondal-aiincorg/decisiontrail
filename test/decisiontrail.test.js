import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractDecisions } from '../src/adf.js';
import { assessDecision, STATUS } from '../src/rules.js';
import { trailForWorkItem, decisionsNeedingAttention } from '../src/trail.js';
import { formatTrail, formatAttention } from '../src/format.js';
import { normalizeSettings, DEFAULTS } from '../src/settings.js';
import { pages, fakeDeps } from './fixtures.js';

const NOW = new Date('2026-11-27T12:00:00Z');

test('extractDecisions reads text, date and linked work items', () => {
  const [decision] = extractDecisions(pages[0].adf, pages[0]);
  assert.equal(decision.text, 'Card tokenisation moves to the vault service.');
  assert.equal(decision.decidedOn, '2026-09-15');
  assert.deepEqual(decision.jiraKeys, ['PAY-1', 'PAY-2']);
  assert.equal(decision.pageId, '688129');
});

test('extractDecisions keeps decisions with no links and skips undecided items', () => {
  const doc = structuredClone(pages[1].adf);
  doc.content[1].content.push({ type: 'decisionItem', attrs: { localId: 'x', state: 'UNDECIDED' }, content: [{ type: 'text', text: 'Maybe later' }] });
  const decisions = extractDecisions(doc, pages[1]);
  assert.equal(decisions.length, 2);
  assert.deepEqual(decisions[0].jiraKeys, []);
});

test('extractDecisions finds keys in link marks too', () => {
  const doc = { type: 'doc', content: [{ type: 'decisionList', content: [{ type: 'decisionItem', attrs: { state: 'DECIDED' }, content: [
    { type: 'text', text: 'See ticket', marks: [{ type: 'link', attrs: { href: 'https://x.atlassian.net/browse/OPS-12' } }] },
  ] }] }] };
  assert.deepEqual(extractDecisions(doc, { id: '1', title: 't' })[0].jiraKeys, ['OPS-12']);
});

test('rules: no linked work is unfollowed', () => {
  const v = assessDecision({ decidedOn: '2026-10-02' }, [], { now: NOW });
  assert.equal(v.status, STATUS.UNFOLLOWED);
  assert.match(v.reasons[0], /56 days/);
});

test('rules: open work past the limit is stalled, within it is in progress', () => {
  const open = [{ key: 'PAY-3', done: false, pullRequests: 0 }];
  assert.equal(assessDecision({ decidedOn: '2026-10-09' }, open, { now: NOW }).status, STATUS.STALLED);
  assert.equal(assessDecision({ decidedOn: '2026-11-20' }, open, { now: NOW }).status, STATUS.IN_PROGRESS);
});

test('rules: done work without pull requests is flagged unless code is not expected', () => {
  const done = [{ key: 'PAY-4', done: true, pullRequests: 0 }];
  assert.equal(assessDecision({ decidedOn: '2026-11-04' }, done, { now: NOW }).status, STATUS.SHIPPED_NO_CODE);
  assert.equal(assessDecision({ decidedOn: '2026-11-04' }, done, { now: NOW, expectCode: false }).status, STATUS.SHIPPED);
  assert.equal(assessDecision({ decidedOn: '2026-11-04' }, [{ ...done[0], pullRequests: 2 }], { now: NOW }).status, STATUS.SHIPPED);
});

test('trailForWorkItem returns the decision behind PAY-2 with both linked items', async () => {
  const trail = await trailForWorkItem('PAY-2', fakeDeps(), { now: NOW });
  assert.equal(trail.decisions.length, 1);
  const [d] = trail.decisions;
  assert.equal(d.pageTitle, 'ADR-012: Card tokenisation moves to the vault service');
  assert.deepEqual(d.workItems.map((w) => w.key), ['PAY-1', 'PAY-2']);
  assert.equal(d.verdict.status, STATUS.STALLED);
  assert.equal(d.people.creator, 'Debrup');
});

test('trailForWorkItem explains a missing item and an item with no decision', async () => {
  assert.match((await trailForWorkItem('PAY-99', fakeDeps())).note, /not found/);
  const deps = fakeDeps({ getLinkedPages: async () => [] });
  assert.match((await trailForWorkItem('PAY-1', deps)).note, /No Confluence decision/);
});

test('trail survives Teamwork Graph failures', async () => {
  const deps = fakeDeps({
    getPagePeople: async () => { throw new Error('graph down'); },
    countPullRequests: async () => { throw new Error('graph down'); },
  });
  const trail = await trailForWorkItem('PAY-4', deps, { now: NOW });
  assert.equal(trail.decisions[0].people, null);
  assert.equal(trail.decisions[0].workItems[0].pullRequests, 0);
});

test('decisionsNeedingAttention orders unfollowed, stalled, then shipped without code', async () => {
  const result = await decisionsNeedingAttention('PAY', fakeDeps(), { now: NOW });
  assert.equal(result.total, 4);
  assert.deepEqual(result.attention.map((d) => d.verdict.status), [
    STATUS.UNFOLLOWED, STATUS.STALLED, STATUS.STALLED, STATUS.SHIPPED_NO_CODE,
  ]);
  assert.equal(result.healthy, 0);
});

test('decisionsNeedingAttention counts every status and lists on-track decisions', async () => {
  const deps = fakeDeps({ countPullRequests: async (item) => (item.key === 'PAY-4' ? 1 : 0) });
  const result = await decisionsNeedingAttention('PAY', deps, { now: NOW });
  assert.deepEqual(result.byStatus, {
    [STATUS.UNFOLLOWED]: 1, [STATUS.STALLED]: 2, [STATUS.IN_PROGRESS]: 0, [STATUS.SHIPPED_NO_CODE]: 0, [STATUS.SHIPPED]: 1,
  });
  assert.equal(result.onTrack.length, 1);
  assert.equal(result.onTrack[0].workItems[0].key, 'PAY-4');
});

test('agent text keeps the decision separate from its page', async () => {
  const text = formatAttention(await decisionsNeedingAttention('PAY', fakeDeps(), { now: NOW }));
  assert.match(text, /^1\. Status: UNFOLLOWED$/m);
  assert.match(text, /^ {3}Decision: Guest checkout is removed; every buyer signs in\.$/m);
  assert.match(text, /^ {3}Page: Checkout redesign: decision log \(/m);
  assert.match(text, /^ {3}Work items: none linked$/m);
  const trail = formatTrail(await trailForWorkItem('PAY-3', fakeDeps(), { now: NOW }));
  assert.match(trail, /Work item: PAY-3 Enforce 3DS2 for all EU card payments \[To Do, 0 pull requests\]/);
});

// A page shaped like Confluence's DACI template (properties table inside a
// details extension, then Background ... Action items ... Outcome sections).
function daciPage({ statuses = ['Complete'], outcome = 'Card tokens never leave the vault service.', actionKey = 'PAY-1' } = {}) {
  const t = (text) => ({ type: 'text', text });
  const p = (...content) => ({ type: 'paragraph', content });
  const row = (label, ...content) => ({ type: 'tableRow', content: [
    { type: 'tableHeader', content: [p(t(label))] },
    { type: 'tableCell', content: [p(...content)] },
  ] });
  const status = (text) => ({ type: 'status', attrs: { text, color: 'green' } });
  const h = (text) => ({ type: 'heading', attrs: { level: 2 }, content: [t(` ${text}`)] });
  return {
    id: '777',
    title: 'DACI: Where card tokens live',
    url: 'https://x/wiki/spaces/PAY/pages/777',
    adf: { type: 'doc', content: [
      { type: 'bodiedExtension', attrs: { extensionKey: 'details' }, content: [{ type: 'table', content: [
        row('Status', ...statuses.flatMap((s, i) => (i ? [t(' / '), status(s)] : [status(s)]))),
        row('Impact', status('High')),
        row('Driver', { type: 'mention', attrs: { id: 'abc', text: '@Debrup Mondal' } }),
        row('Approver', { type: 'placeholder', attrs: { text: '@ approver' } }),
        row('Due date', { type: 'date', attrs: { timestamp: String(Date.parse('2026-10-20T00:00:00Z')) } }),
        row('Resources', { type: 'placeholder', attrs: { text: 'Type /link' } }),
      ] }] },
      h('Background'), p(t('Tokens are stored in two places today.')),
      h('Action items'),
      { type: 'taskList', content: [{ type: 'taskItem', content: [t('Ship it '), { type: 'inlineCard', attrs: { url: `https://x.atlassian.net/browse/${actionKey}` } }] }] },
      h('Outcome'), ...(outcome ? [p(t(outcome))] : [{ type: 'paragraph', content: [{ type: 'placeholder', attrs: { text: 'Summarize the outcome.' } }] }]),
    ] },
  };
}

test('DACI: a completed page with an outcome becomes a decision', () => {
  const page = daciPage();
  const [d] = extractDecisions(page.adf, page);
  assert.equal(d.source, 'daci');
  assert.equal(d.text, 'Card tokens never leave the vault service.');
  assert.equal(d.decidedOn, '2026-10-20');
  assert.equal(d.driver, 'Debrup Mondal');
  assert.deepEqual(d.jiraKeys, ['PAY-1']);
});

test('DACI: untouched template, in-progress status or empty outcome is not a decision', () => {
  for (const opts of [{ statuses: ['Not started', 'In progress', 'Complete'] }, { statuses: ['In progress'] }, { outcome: '' }]) {
    const page = daciPage(opts);
    assert.equal(extractDecisions(page.adf, page).length, 0, JSON.stringify(opts));
  }
});

test('DACI: the driver is shown as the decider and shipped work with a PR is SHIPPED', async () => {
  const page = daciPage();
  const base = fakeDeps({ countPullRequests: async (item) => (item.key === 'PAY-1' ? 1 : 0) });
  const deps = { ...base, listSpacePages: async () => [page], getPagePeople: async () => ({ creator: 'Someone else', owners: [] }) };
  const result = await decisionsNeedingAttention('PAY', deps, { now: NOW });
  assert.equal(result.onTrack.length, 1);
  assert.equal(result.onTrack[0].people.creator, 'Debrup Mondal');
  assert.equal(result.onTrack[0].verdict.status, STATUS.SHIPPED);
});

test('settings are clamped, typed and defaulted', () => {
  assert.deepEqual(normalizeSettings({}), DEFAULTS);
  assert.deepEqual(normalizeSettings({ staleAfterDays: '45', expectCode: false }), { staleAfterDays: 45, expectCode: false });
  assert.equal(normalizeSettings({ staleAfterDays: 0 }).staleAfterDays, 1);
  assert.equal(normalizeSettings({ staleAfterDays: 9999 }).staleAfterDays, 365);
  assert.equal(normalizeSettings({ staleAfterDays: 'abc', expectCode: 'yes' }).staleAfterDays, 30);
  assert.equal(normalizeSettings({ expectCode: 'yes' }).expectCode, true);
});

test('a longer stall limit turns a stalled decision into in progress', async () => {
  const strict = await trailForWorkItem('PAY-3', fakeDeps(), { now: NOW, staleAfterDays: 30 });
  const relaxed = await trailForWorkItem('PAY-3', fakeDeps(), { now: NOW, ...normalizeSettings({ staleAfterDays: 60 }) });
  assert.equal(strict.decisions[0].verdict.status, STATUS.STALLED);
  assert.equal(relaxed.decisions[0].verdict.status, STATUS.IN_PROGRESS);
});

test('the decider is looked up once per page, not once per decision', async () => {
  let calls = 0;
  const deps = fakeDeps({ getPagePeople: async () => { calls += 1; return { creator: 'Debrup', owners: [] }; } });
  await decisionsNeedingAttention('PAY', deps, { now: NOW });
  assert.equal(calls, 3); // three pages, four decisions
});

test('a space scan that stopped early says so', async () => {
  const deps = fakeDeps({ listSpacePages: async () => ({ pages: [pages[0]], truncated: true }) });
  const result = await decisionsNeedingAttention('PAY', deps, { now: NOW });
  assert.equal(result.truncated, true);
  assert.match(formatAttention(result), /first 200 pages/);
});

test('work items are fetched once per request', async () => {
  let calls = 0;
  const base = fakeDeps();
  const deps = { ...base, getWorkItem: async (k) => { calls += 1; return base.getWorkItem(k); } };
  await decisionsNeedingAttention('PAY', deps, { now: NOW });
  assert.equal(calls, 4);
});
