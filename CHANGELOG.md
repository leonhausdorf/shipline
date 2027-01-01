# Changelog

Versions follow [Semantic Versioning](https://semver.org): a patch fixes something, a minor version adds something, a major version changes settings or behavior you may rely on.

## Unreleased

- One spacing scale for the band, the cards and every window, in the desktop app, VS Code and the terminal: 4, 8, 12, 16 and 24 px, the same in every font. Headings look alike everywhere, all cards are equally wide, and text in badges no longer runs into the edge on macOS
- **All the way to PR**: a second button puts every open step into one request, from the checks to the ticket comment. Claude stops when something fails and does not merge
- More deployment commands are recognized: `vercel` alone, Railway, EAS, Firebase, SST, Serverless, CDK, kubectl, Terraform and Helm
- Open review comments on the pull request: the band shows their number and suggests going through them before the merge, also in a new session
- When CI is red, the card and the request name the checks that failed
- Status and chips of the ticket preview are no longer cut off on macOS
- The ticket panel starts with the head of the hover card: status, priority, due date, blockers and release. The description follows right below, a long one folds, and mentions of other tickets are links
- Choosing a ticket shows the same list as VS Code, with icons and in groups, on every surface
- Narrow bands keep what matters: the terminal always shows the ticket number and a red CI, VS Code never needs more than two lines, and on the desktop the steps badge makes room for the title
- The legend explains the states of a pull request
- The band leads all the way to the merge: an open pull request is no longer "Done" once CI passes. It shows **Waiting for review**, then **Merge** as the next step, and **Done** after the merge. A draft suggests **Mark ready**, a branch behind its target **Update branch**
- An approved pull request and an outdated branch have their own icon and explanation, and a review that comes in shows up without a new message
- VS Code: the overview opens again when a ticket's description or comment contains inline code
- The README names the oldest supported Claude Code, 2.1.335, and every change is tested with it
- `/shipline` names Linear and YouTrack separately, so an error from YouTrack no longer shows up as one from Linear
- The band also starts when another plugin already has `/ticket` or `/shipline`; `/shipline` says which command is taken
- Only commands that really run count: `cat jest.config.js`, `npm install -D vitest`, a commit message about tests or `git push --dry-run` no longer tick off a step. More checks are recognized, among them Ruff, mypy, Biome, Deno, Gradle, Maven, Swift, Xcode, RSpec, Flutter, Make, Turborepo and Nx

## 1.2.3

- The ticket preview is as wide as the app lets a card be (360 px), description and comment are in body text size, and inline code in them shows as code

## 1.2.2

- Every card is spaced like the ticket preview: 6 px from a heading to its text and between list items, 12 px around each line

## 1.2.1

- The band keeps its height when a status or count badge shows, instead of growing by 2 px
- For contributors: `node dev/raster/serve.mjs` serves a live preview of the band and every card at http://localhost:4517/, drawn from the real code with the rules of the desktop app: hover, cards, light and dark, 100 and 120 % zoom. Build a change there first, then look at it in the app

## 1.2.0

- The band in the Claude Code extension for VS Code: icons, the pull request with CI, deployments and the next step as a button. In a narrow side bar it wraps instead of cutting off
- VS Code cannot show cards on hover, so the **?** button opens their content as a pane: what is next, the ticket preview, pull request, CI, deployment, tasks and the current commit
- In VS Code the band is there from the start of a session, and **Issues** lists your open tickets beside the chat; **Use** puts the request for one into the prompt
- YouTrack tickets show title, status and priority too, and appear in the ticket lists; shipline only reads there
- A connected YouTrack needs no `ticket_prefixes`: shipline learns the project keys from your open issues. If a key belongs to Linear and YouTrack, the single ticket decides, and Linear wins for the same number
- In the preview's footer a logo turns into an arrow while you point at it, and the links show no underline
- Every card divides with the same quiet line, running across the whole card
- The ticket preview opens on priority, number and status only, so a quick move along the band no longer shows it twice
- Connections that come up shortly after the start are found without a first message
- For contributors: [CONTRIBUTING.md](CONTRIBUTING.md) sets the rules for pull requests, and a Rules check verifies them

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
