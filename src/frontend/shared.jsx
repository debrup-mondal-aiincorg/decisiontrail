import React from 'react';
import { Box, DynamicTable, Heading, Inline, Link, Lozenge, SectionMessage, Stack, Text, xcss } from '@forge/react';

// How each follow-through status looks, shared by the Jira panel and the
// Confluence space page so both read the same way.
export const STATUS_STYLE = {
  unfollowed: { label: 'Unfollowed', lozenge: 'removed', message: 'error' },
  stalled: { label: 'Stalled', lozenge: 'moved', message: 'warning' },
  'in-progress': { label: 'In progress', lozenge: 'inprogress', message: 'information' },
  'shipped-without-code': { label: 'Shipped without code', lozenge: 'moved', message: 'warning' },
  shipped: { label: 'Shipped', lozenge: 'success', message: 'success' },
};

export const STATUS_ORDER = ['unfollowed', 'stalled', 'shipped-without-code', 'in-progress', 'shipped'];

const cardStyle = xcss({
  padding: 'space.200',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
});

export const StatusLozenge = ({ status }) => (
  <Lozenge appearance={STATUS_STYLE[status]?.lozenge || 'default'} isBold>
    {STATUS_STYLE[status]?.label || status}
  </Lozenge>
);

function workItemStatus(w) {
  return <Lozenge appearance={w.done ? 'success' : 'default'}>{w.status || (w.done ? 'Done' : 'Open')}</Lozenge>;
}

// One decision: what was decided, by whom and when, the linked work, and why
// it has its status.
export const DecisionCard = ({ decision }) => {
  const d = decision;
  const who = d.people?.creator ? ` by ${d.people.creator}` : '';
  const rows = d.workItems.map((w) => ({
    key: w.key,
    cells: [
      { key: 'key', content: <Link href={w.url}>{w.key}</Link> },
      { key: 'summary', content: <Text>{w.summary}</Text> },
      { key: 'status', content: workItemStatus(w) },
      { key: 'prs', content: <Text>{w.pullRequests ? `${w.pullRequests}` : '0'}</Text> },
    ],
  }));
  return (
    <Box xcss={cardStyle}>
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center">
          <StatusLozenge status={d.verdict.status} />
          <Text size="small">Decided {d.decidedOn || 'on an unknown date'}{who}</Text>
        </Inline>
        <Heading size="small">{d.text}</Heading>
        <Text>
          Recorded in <Link href={d.pageUrl}>{d.pageTitle}</Link>
        </Text>
        {rows.length ? (
          <DynamicTable
            head={{ cells: [
              { key: 'key', content: 'Work item' },
              { key: 'summary', content: 'Summary' },
              { key: 'status', content: 'Status' },
              { key: 'prs', content: 'Pull requests' },
            ] }}
            rows={rows}
          />
        ) : null}
        <SectionMessage appearance={STATUS_STYLE[d.verdict.status]?.message || 'information'}>
          {d.verdict.reasons.map((r) => <Text key={r}>{r}</Text>)}
        </SectionMessage>
      </Stack>
    </Box>
  );
};
