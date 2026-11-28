import React, { useEffect, useState } from 'react';
import ForgeReconciler, { EmptyState, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { DecisionCard } from './shared';

// Jira issue panel: the decisions behind this work item.

const App = () => {
  const [trail, setTrail] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke('getTrail').then(setTrail).catch((e) => setError(e.message || String(e)));
  }, []);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Decision trail could not load">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!trail) return <Spinner label="Looking for the decisions behind this work item" />;
  if (!trail.workItem) return <Text>{trail.note}</Text>;
  if (!trail.decisions.length) {
    return (
      <EmptyState
        header={`No decision links to ${trail.workItem.key} yet`}
        description="Add a link to this work item inside a decision on a Confluence page, and the decision will show here with its follow-through status."
      />
    );
  }

  const count = trail.decisions.length;
  return (
    <Stack space="space.200">
      <Text>
        {count === 1 ? '1 decision is' : `${count} decisions are`} behind {trail.workItem.key}.
      </Text>
      {trail.decisions.map((d) => <DecisionCard key={d.id || d.text} decision={d} />)}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
