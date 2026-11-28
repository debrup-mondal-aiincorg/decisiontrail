import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Form, FormFooter, FormSection, HelperMessage, Label, SectionMessage, Spinner, Stack, Text, Textfield, Toggle } from '@forge/react';
import { invoke } from '@forge/bridge';

// Jira admin page: how strict the follow-through rules are for this site.

const App = () => {
  const [settings, setSettings] = useState(null);
  const [days, setDays] = useState('');
  const [expectCode, setExpectCode] = useState(true);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke('getSettings').then((s) => {
      setSettings(s);
      setDays(String(s.staleAfterDays));
      setExpectCode(s.expectCode);
    }).catch((e) => setError(e.message || String(e)));
  }, []);

  const save = async () => {
    setSaved(false);
    try {
      const s = await invoke('saveSettings', { staleAfterDays: days, expectCode });
      setSettings(s);
      setDays(String(s.staleAfterDays));
      setExpectCode(s.expectCode);
      setSaved(true);
    } catch (e) {
      setError(e.message || String(e));
    }
  };

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!settings) return <Spinner label="Loading settings" />;

  return (
    <Stack space="space.200">
      <Text>These rules decide when a decision counts as stalled or shipped without code, everywhere Decision trail runs on this site.</Text>
      <Form onSubmit={save}>
        <FormSection>
          <Label labelFor="days">Days before open work counts as stalled</Label>
          <Textfield id="days" type="number" value={days} onChange={(e) => setDays(e.target.value)} />
          <HelperMessage>Between 1 and 365. Default 30.</HelperMessage>
          <Label labelFor="code">Shipped work needs a pull request</Label>
          <Toggle id="code" isChecked={expectCode} onChange={() => setExpectCode(!expectCode)} />
          <HelperMessage>Turn off for teams whose decisions are not delivered in code.</HelperMessage>
        </FormSection>
        <FormFooter>
          <Button appearance="primary" type="submit">Save</Button>
        </FormFooter>
      </Form>
      {saved ? <SectionMessage appearance="success"><Text>Saved.</Text></SectionMessage> : null}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
