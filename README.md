# shipline

**English** · [Deutsch](README.de.md) · [Website](https://hausdorf.dev/plugins/shipline) · [Docs](https://docs.hausdorf.dev/shipline/install) · [Privacy](https://docs.hausdorf.dev/shipline/privacy)

A band above the Claude Code prompt that shows where your work stands and what is left to ship it: ticket, pull request, CI, deployment and the next step.

![The band in eight situations: tests running, a failed test, agents and findings, an open pull request with running CI, waiting for review, approved and ready to merge, everything merged, and without a ticket system](docs/states-en-light.png)

## What it does

- **Follows along by itself.** It watches Claude's tool calls and knows whether the last change has been checked, committed and pushed. Change something after the tests, and the check is open again.
- **Suggests the next step.** Click it, and a ready-made request lands in your prompt. Nothing is sent until you press Enter.
- **Shows the pull request** with its state and CI, including conflicts and requested changes.
- **Shows deployments** from GitHub Actions, GitHub Deployments and Laravel Cloud.
- **Knows your ticket.** With Linear or YouTrack connected you see title, status and priority. Hover over the number for a preview with the assignee and, from Linear, due date, release, sub-issues, the latest comment and what blocks it. For Linear tickets, `/ticket` opens a panel where you can search, comment and change the status.
- **Explains every icon.** Hover over anything in the desktop app to see what it means. In VS Code, the **?** button opens the same explanations as a pane.
- **Shows your issues beside the chat (VS Code).** **Issues** opens your open tickets from Linear and YouTrack, with a search. **Use** makes a ticket the active one and puts the request for it into the prompt.

![Hovering over the next step explains that a test run failed and which request a click puts into the prompt](docs/next-step-en-light.png)

![VS Code with the Issues pane beside the chat: the ticket in use is in the band, its request in the prompt](docs/vscode-en-light.png)

It works without any setup. Without a ticket system, the ticket step simply is not there.

## Install

In a Claude Code terminal session:

```
/plugin install shipline --marketplace leonhausdorf/shipline
```

From a shell:

```
claude plugin install shipline --marketplace leonhausdorf/shipline
```

In the desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `leonhausdorf/shipline`, then **Add plugin**.

In VS Code: open **Manage plugins** in the command menu (`/`) of the Claude Code extension, add the marketplace `leonhausdorf/shipline` and install shipline. Then start a new session.

Needs Claude Code 2.1.335 or newer; `claude --version` shows yours, and with an older one the band can stay away. Built and tested with 2.1.345 on Windows, for VS Code with extension 2.1.348. The desktop app shows icons, and explanations on hover; VS Code shows icons, buttons and panes beside the chat; the terminal shows the same band as text. The right-click menu entry is missing in VS Code; `/ticket ABC-12` takes you to the ticket there.

## Try it

1. **See what is left.** Ask Claude to "fix the typo in the README". The band shows that the change is not checked or committed yet and suggests the next step.
2. **Ship with clicks.** Click the next step, such as running the tests, committing or opening a pull request, read the request in your prompt and press Enter. **All the way to PR** puts all open steps into one request. Once the pull request is open, the band follows CI and review and suggests the merge when nothing stands in its way.
3. **Work on a ticket.** With Linear connected, run `/ticket ABC-12` with a ticket of yours. You see title, status and comments, and can change the status right there. In VS Code, click **Issues** in the band and **Use** next to a ticket.

The first two need a Git repository, and the pull request also needs the [GitHub CLI](https://cli.github.com). No extra account is needed for shipline itself.

## Commands

| Command | What it does |
| --- | --- |
| `/shipline` | Shows or hides the band and prints its state |
| `/shipline icons` | Opens the legend for all icons |
| `/ticket` | Opens the ticket panel, `/ticket ABC-12` goes straight to that ticket |

## Settings

Everything is optional.

| Setting | Default | What it does |
| --- | --- | --- |
| `language` | `auto` | `auto` follows Claude Code's own language setting: German for German, English for everything else. `en` and `de` set it. |
| `tickets` | `auto` | `auto` asks for a ticket only when Linear, YouTrack or Jira is connected or you named ticket prefixes. `on` always asks, `off` never does. |
| `linear_teams` | empty | Linear team keys such as `ABC, WEB`. Empty reads them from your Linear connection. |
| `ticket_prefixes` | empty | Project keys from Jira or others, such as `SHOP, OPS`. A connected YouTrack needs none, shipline learns its keys from your open issues. Only known prefixes count as tickets, so `GPT-5` or `UTF-8` do not. |
| `ticket_url` | empty | Where those tickets open, such as `https://example.atlassian.net/browse/{id}`. Set, it applies to YouTrack tickets too. |
| `notes_tools` | empty | Tools that save session notes, such as `mcp__basic-memory__write_note`. Adds a notes step. `*` matches anything. |
| `deployments` | on | Shows deployments. |

## What it runs and reads

shipline has no server, collects nothing and sends nothing to its author.

To follow your work, it looks at the following inside your session:

- **Your prompts**, only to find a ticket number such as `ABC-12`
- **Claude's tool calls and their results**, to notice edits, tests, commits, pushes, pull requests and tickets
- **The names of your connected tools and Claude Code's language setting**

The text itself is neither stored nor sent anywhere. Only what it finds is used: a ticket number is looked up in Linear or YouTrack, and a pull request on GitHub.

On your machine it runs these commands, all of them read-only:

- `git rev-parse` for the branch and the current commit, `git remote get-url origin` for where that commit opens
- `gh pr view`, `gh run list` and a `gh api graphql` query for pull request, CI and deployments, if you have the [GitHub CLI](https://cli.github.com)
- `cloud deployment:list` in Laravel projects, if you have the Laravel Cloud CLI

From YouTrack, if connected, it reads your open issues and the active ticket, and it never writes there. While the **Issues** pane is open, the list is read again every two minutes and after each answer.

It reads Linear through the connection you already have in Claude Code: the ticket, and for the preview its latest comment, sub-issues, blocking tickets and cycle, again when the ticket changed or after five minutes. It writes to Linear only when you change a status or priority or send a comment in the ticket panel. Team keys and the workspace address are remembered on your machine.

Claude also gets one small tool, `band`, to show up to two badges such as "3 agents". They disappear with your next message.

The commands above reach GitHub and Laravel Cloud with the login you already have there. shipline never reads or stores those credentials.

## If something is missing

| What you see | What helps |
| --- | --- |
| No band | Run `/shipline`. It shows or hides the band and prints its state. After installing, start a new session or run `/reload-plugins`. |
| No pull request or CI | Run `gh auth status` in your shell. shipline needs the GitHub CLI with a login. |
| No ticket title or status | Check that Linear or YouTrack is connected in Claude Code. `/shipline` prints the last error. |
| A ticket number is not recognized | Linear needs nothing for your teams' tickets. A connected YouTrack knows a project once one of your open issues is in it; otherwise, and for Jira, add the project key to `ticket_prefixes`. |
| No deployments | GitHub needs the GitHub CLI, Laravel Cloud needs its own CLI with a login. |

More help is in the [docs](https://docs.hausdorf.dev/shipline/help).

## Development

```
claude --plugin-dir .
claude plugin validate .
claude plugin test .
```

For VS Code, add the folder to `claudeCode.environmentVariables` in your user settings as `CLAUDE_CODE_PLUGIN_DIRS` and start a new session. What VS Code draws is in [`hooks/vscode.tsx`](hooks/vscode.tsx).

### Raster check

`node dev/raster/run.mjs` draws the band and every card from the real plugin code (through `claude plugin test`), shows them in a headless Chrome, Edge or Chromium with the rules of the desktop app and measures every distance against the scale in [CONTRIBUTING.md](CONTRIBUTING.md#spacing-and-hierarchy), in two fonts, and each card against its grid: 332 px wide, 24 px icon column, 20 px lines. The windows and the VS Code band are drawn and measured too. Images and findings land in `dev/raster/out`. In Claude Code the same check runs as a Stop hook (`.claude/settings.json`) whenever the drawing code changed.

`node dev/raster/serve.mjs` serves the same drawing as a live preview at http://localhost:4517/ and draws again when the code changes: cards open on hover, hover groups light together, links underline, and a toolbar switches light and dark and 100 or 120 % zoom. In Claude Code it starts as `shipline-vorschau` from `.claude/launch.json`.

All texts live in [`hooks/locales`](hooks/locales). To add a language, copy `en.ts`, translate it and register it in [`hooks/i18n.ts`](hooks/i18n.ts). The type checker reports missing texts.

### Releasing

1. Raise `version` in `.claude-plugin/plugin.json` and describe the change in [`CHANGELOG.md`](CHANGELOG.md).
2. Commit and push to `main`. A ticket at the start of a commit message, such as `SHIP-12: …`, counts as finished and goes into the next release, so name it once its work is done.
3. Run `claude plugin tag --push`. The tag starts the checks, GitHub publishes the release with the notes from the changelog, and the maintainer's Linear release of the same version is completed with the tickets since the previous tag. Without the secret `LINEAR_RELEASE_KEY` the Linear part is skipped.

Only repository admins may push to `main` directly and create, move or delete `shipline--v*` tags. Everyone else works through pull requests, as [CONTRIBUTING.md](CONTRIBUTING.md) describes.

To retry a release or try it without changing anything, run the workflow **Release** by hand with the version and `dry_run`.

## Help and contributions

Questions, bugs and ideas are welcome as [issues](https://github.com/leonhausdorf/shipline/issues). Pull requests follow [CONTRIBUTING.md](CONTRIBUTING.md): in English, with an issue, without AI attribution, reviewed before merge. Please report security problems privately, as described in [SECURITY.md](SECURITY.md). shipline is free and maintained by Leon Hausdorf.

## License

shipline is free and open source under the [Apache License 2.0](LICENSE). You may use it, change it, publish your own version and sell it.

In return, credit the original: keep the copyright notice and the [`NOTICE`](NOTICE) file, which names Leon Hausdorf as the author of shipline, and mark the files you changed.

Some icons come from Tabler Icons and Octicons and stay under [their own license](THIRD_PARTY_NOTICES.md).

shipline is an independent project and not affiliated with Anthropic, Linear or GitHub.
