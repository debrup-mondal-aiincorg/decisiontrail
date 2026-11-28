# Privacy

Decision trail is a Forge app for Jira and Confluence. This page says what it reads, what it keeps and what it sends.

## What it reads

When someone opens the Decision trail panel, the Decision health page or the Rovo agent, the app reads, as that person and only within their own permissions:

- Jira work items (summary, status) and their remote links;
- Confluence page bodies in the space or pages being checked;
- Teamwork Graph data: the creator and owners of those pages, and pull requests linked to those work items.

## What it keeps

- Two site settings chosen by a Jira administrator: the number of days before open work counts as stalled, and whether shipped work needs a pull request. They are kept in Forge storage on Atlassian's platform.
- Nothing else. The app stores no personal data and caches nothing beyond a single request.
- Forge keeps the app's error logs, as it does for every Forge app. An error message can include a work item key or a short part of an Atlassian API error. The logs are used only to fix problems, and a site admin can turn off log access in admin.atlassian.com.

## What it sends

Nothing leaves Atlassian's platform. The app declares no external network access and makes no calls to AI services. Verdicts come from fixed rules in the code.

## Contact

Questions or problems: open an issue at https://github.com/debrup-mondal-aiincorg/decisiontrail/issues
