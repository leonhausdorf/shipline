# Changelog

Versions follow [Semantic Versioning](https://semver.org): a patch fixes something, a minor version adds something, a major version changes settings or behavior you may rely on.

## Unreleased

- In the preview's footer a logo turns into an arrow while you point at it, and the links show no underline
- The preview's lines are quieter and run across the whole card

## 1.1.0

- Hover over the ticket number or title to see the ticket: priority, status, title, assignee, due date, release or cycle, sub-issues, a short description and the latest comment
- Blocked tickets, overdue or due dates and SLAs at risk show as colored chips, only when they apply
- Priority, number and status in the band share one hover area; the preview's footer shows the current commit with a copy button and opens it on GitHub, GitLab, Gitea, Forgejo, Codeberg, Bitbucket or Azure DevOps, next to a button for the ticket in Linear
- The preview reads Linear again only when the ticket changed or after five minutes, never while you hover
- For contributors: `node dev/raster/run.mjs` draws the band and every card from the real code and checks them against the grid; in Claude Code it runs as a Stop hook

## 1.0.2

- The readme says exactly what shipline looks at, and has examples and help for common problems
- `plugin.json` names the services that are reached: GitHub, Laravel Cloud and Linear
- Security problems can be reported privately, see [SECURITY.md](SECURITY.md)

## 1.0.1

- shipline is now open source under the Apache License 2.0. You may change it, publish your own version and sell it, as long as you keep the notice that credits the original.
- The readme links to the website, the docs and the privacy page

## 1.0.0

First public release.

- Band above the prompt with ticket, pull request, CI, deployment and the next step, on the desktop app and in the terminal
- One click puts the request for the next step into the prompt
- Ticket panel for Linear with search, status, priority and comments
- Deployments from GitHub Actions, GitHub Deployments and Laravel Cloud
- English and German, light and dark theme
- Works without any settings and without a ticket system
