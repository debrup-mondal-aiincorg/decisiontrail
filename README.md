# Decision trail

Decision trail traces a Jira work item back to the Confluence decision behind it, shows who decided and when, and flags decisions nobody acted on.

Teams record decisions in Confluence and track the work in Jira, but nothing checks whether each decision was carried out. Atlassian's [State of Teams 2025](https://www.atlassian.com/blog/state-of-teams-2025) reports that teams "waste 25% of their time just searching for answers."

## What it does

- **Jira panel** on any work item:
  - the decisions behind it, with who made each one and when;
  - the other work items linked to each decision, with status and pull requests;
  - a follow-through verdict and its reason.
- **Decision health page** in each Confluence space: every decision in the space, the ones that need attention first.
- **Rovo agent** "Decision trail". With the demo data, for example: "Why does PAY-3 exist?" or "Which decisions in space PAY need attention?"
- **MCP tools**: the agent's two actions, `get-decision-trail` and `get-decisions-needing-attention`, exposed through `rovo:mcp` for Rovo Studio agents and outside MCP clients.
- **Admin settings** in Jira: how many days open work may run before a decision counts as stalled, and whether shipped work needs a pull request.

## Verdicts

| Verdict | Rule |
|---|---|
| Unfollowed | The decision links to no work item. |
| Stalled | Linked work is still open after the limit (default 30 days from the decision date). |
| In progress | Linked work is open, within the limit. |
| Shipped without code | All linked work is done, but none of it has a pull request. |
| Shipped | All linked work is done, with pull requests. |

Verdicts come from fixed rules in `src/rules.js`, with no language model.

## How it works

```mermaid
flowchart LR
  subgraph Atlassian site
    J[Jira work item] -- remote link --> C[Confluence page]
    C -- decision items or DACI outcome<br/>with Jira links --> J
  end
  P[Jira panel] --> R[Resolver]
  S[Decision health page] --> R
  A[Rovo agent and MCP tools] --> X[Actions]
  R --> T[trail.js]
  X --> T
  T -->|as the user| JR[Jira REST: work items, remote links]
  T -->|as the user| CR[Confluence REST v2: page bodies]
  T -->|as the user| TG[Teamwork Graph: page creator and owners,<br/>pull requests linked to work items]
  T --> RU[rules.js: verdict]
  K[(Forge storage: settings)] --> T
```

1. From a work item, follow its remote links to Confluence pages; from a space, read its pages.
2. Read each page body (Atlassian Document Format) and pick out decisions: decision items, and the Outcome of pages made from Confluence's DACI template when their Status is Complete.
3. For each decision, look up its linked work items, the pull requests linked to them, and who decided (DACI driver, or the page creator from the Teamwork Graph).
4. Judge follow-through with the site's settings.

## Permissions and data

- Every product call runs as the signed-in user (`asUser`), so a trail only shows what that user may see in Jira, Confluence and the Teamwork Graph.
- Scopes: `read:jira-work`, `read:page:confluence`, `read:space:confluence`, `read:graph:page:confluence`, `read:graph:user:atlassian`, `read:graph:issue:jira`, `read:graph:pull-request:external`, `storage:app`.
- The manifest declares no external fetch permissions, and the app makes no Forge LLM calls.
- Settings can only be read or changed through the Jira admin page, whose backend rejects calls from other modules.

## Run it

Needs Node 22 or 24 and the Forge CLI (`npm install -g @forge/cli`, then `forge login`).

```
npm install
npm test                      # unit tests on fixture data
forge deploy -e development
forge install --site <your-site>.atlassian.net --product jira -e development
forge install --site <your-site>.atlassian.net --product confluence -e development
```

On a Jira work item, select the Apps button below the title, then Decision trail, to add the panel.

## Known limitations

- Decisions must be decision items or DACI pages, linked to Jira work by a link inside the decision (or the DACI Outcome, Action items or Resources) or by a remote link on the work item.
- A space scan reads the first 200 pages and says so when it stops early.
- Pull-request counts need a code host connected to Jira (for example GitHub for Atlassian).
- The Teamwork Graph API is in Preview. Pages created by an app account have no creator in the graph, so the decider is blank for them.
- The first agent call after a deploy can time out on a cold start; in our tests Rovo retried and the second call worked.
