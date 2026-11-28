// Plain-text summaries for the Rovo agent and the MCP tools. Every line is
// labelled so the agent cannot mistake a page title for the decision itself.

const LABEL = {
  unfollowed: 'UNFOLLOWED',
  stalled: 'STALLED',
  'in-progress': 'IN PROGRESS',
  'shipped-without-code': 'SHIPPED WITHOUT CODE',
  shipped: 'SHIPPED',
};

function decisionLines(d, index) {
  const who = d.people?.creator ? ` by ${d.people.creator}` : '';
  const lines = [
    `${index + 1}. Status: ${LABEL[d.verdict.status]}`,
    `   Decision: ${d.text}`,
    `   Decided: ${d.decidedOn || 'unknown date'}${who}`,
    `   Page: ${d.pageTitle} (${d.pageUrl})`,
  ];
  if (!d.workItems.length) lines.push('   Work items: none linked');
  for (const w of d.workItems) {
    const prs = `${w.pullRequests || 0} pull request${w.pullRequests === 1 ? '' : 's'}`;
    lines.push(`   Work item: ${w.key} ${w.summary} [${w.status}, ${prs}] (${w.url})`);
  }
  for (const r of d.verdict.reasons) lines.push(`   Why: ${r}`);
  return lines;
}

export function formatTrail(trail) {
  if (!trail.workItem) return trail.note;
  const head = `${trail.workItem.key} "${trail.workItem.summary}" (${trail.workItem.status})`;
  if (!trail.decisions.length) return `${head}\n${trail.note}`;
  return [`Decisions behind ${head}:`, ...trail.decisions.flatMap(decisionLines)].join('\n');
}

export function formatAttention(result) {
  if (!result.total) return `No decisions found in space ${result.spaceKey}.`;
  const limit = result.truncated ? ' Only the first 200 pages of the space were checked.' : '';
  const head = `Space ${result.spaceKey}: ${result.total} decision(s), ${result.attention.length} need attention, ${result.healthy} on track.${limit}`;
  if (!result.attention.length) return head;
  return [head, ...result.attention.flatMap(decisionLines)].join('\n');
}
