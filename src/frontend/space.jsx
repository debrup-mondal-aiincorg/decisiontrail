import React, { useEffect, useState } from 'react';
import ForgeReconciler, { EmptyState, Heading, Inline, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { DecisionCard, STATUS_ORDER, StatusLozenge } from './shared';

// Confluence space page: every decision in the space, with the ones that need
// attention first.

const Summary = ({ result }) => (
  <Inline space="space.150" alignBlock="center" shouldWrap>
    <Text>{result.total} decision{result.total === 1 ? '' : 's'} in {result.spaceKey}:</Text>
    {STATUS_ORDER.filter((s) => result.byStatus[s]).map((s) => (
      <Inline key={s} space="space.050" alignBlock="center">
        <StatusLozenge status={s} />
        <Text>{result.byStatus[s]}</Text>
      </Inline>
    ))}
  </Inline>
);

const App = () => {
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke('getSpaceHealth').then(setResult).catch((e) => setError(e.message || String(e)));
  }, []);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Decision health could not load">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!result) return <Spinner label="Checking the decisions in this space" />;
  if (!result.total) {
    return (
      <EmptyState
        header="No decisions in this space yet"
        description="Record decisions with the Decision element on a page (type /decision), link the Jira work that delivers them, and they will show here."
      />
    );
  }

  return (
    <Stack space="space.300">
      <Summary result={result} />
      {result.truncated ? (
        <SectionMessage appearance="information">
          <Text>This space has more than 200 pages; Decision trail checked the first 200.</Text>
        </SectionMessage>
      ) : null}
      <Heading size="medium">Needs attention ({result.attention.length})</Heading>
      {result.attention.length
        ? result.attention.map((d) => <DecisionCard key={d.id || d.text} decision={d} />)
        : <Text>Every decision in this space has been acted on.</Text>}
      <Heading size="medium">On track ({result.onTrack.length})</Heading>
      {result.onTrack.map((d) => <DecisionCard key={d.id || d.text} decision={d} />)}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
