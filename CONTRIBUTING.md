# Contributing to shipline

These rules make every change traceable and reviewed the same way, no matter who writes it. A pull request that does not follow them gets "Request changes" with a pointer to the rule.

## Language

English everywhere on GitHub: issues, pull request titles and descriptions, review comments, commit messages and code comments. Everyone involved should be able to follow what happens. Only the interface texts in [`hooks/locales`](hooks/locales) stay in their languages.

## Every change has an issue

- Work is planned in Linear, team shipline (SHIP). Team members put the SHIP number at the start of the pull request title: `SHIP-12: Add YouTrack as a ticket source`.
- Outside contributors open a GitHub issue first and link it in the pull request description (`Refs #12`). Small fixes such as typos may skip the issue.
- Larger changes and new features: agree on the direction in the issue before writing code.
- One concern per pull request. No unrelated cleanup, renames or reformatting.

A ticket at the start of a merged title counts as finished and goes into the next release (see [Releasing](README.md#releasing)). If a pull request only does part of an issue, split the issue.

## Authorship

- Author and committer are real people with their own Git identity.
- No AI attribution: no `Co-Authored-By` lines for AI tools and no "Generated with …" in commits, titles or descriptions. Whatever tools helped, you are responsible for every line you submit.

## Pull requests

- Fill in the template: what and why, how you tested it, what you did not test.
- Claims come with evidence: "tests pass" names the command and its result.
- Pull requests are squash-merged. The title becomes the commit title on `main`, so write it as one: imperative, specific, under about 70 characters.
- Push fixes after a review as new commits. Do not force-push over a review in progress.

## Checks

- `claude plugin validate .` and `claude plugin test .` pass. CI runs them on Linux, Windows and macOS and must be green.
- The **Rules** check verifies the title or issue link and the absence of AI attribution.
- When behavior changes, tests change with it.
- Build a change to the drawing in the live preview first: `node dev/raster/serve.mjs`, then open http://localhost:4517/. It draws the real plugin code with the rules of the desktop app, with hover, light and dark, and 100 or 120 % zoom. Look at it in the app once it is right there.
- When the drawing changes (band, cards, [`hooks/vscode.tsx`](hooks/vscode.tsx)), `node dev/raster/run.mjs` reports no findings, and the description says which surfaces and themes you looked at: desktop app, VS Code, terminal, light and dark.

## Spacing and hierarchy

Distances come from [`hooks/space.ts`](hooks/space.ts) and nowhere else. A number of its own next to a gap, margin or padding needs a reason in a comment.

| Step | px | For |
| --- | --- | --- |
| tight | 4 | a heading and its text, one-line entries of a list |
| near | 8 | neighbours in a row, parts of one group, list entries of two lines |
| group | 12 | above and below a line, parts of one subject |
| apart | 16 | between clusters in a row, between blocks of a card |
| section | 24 | between the sections of a window |

Inside a badge or chip: 8 px to the edge, 4 px from icon to word. The terminal counts whole cells.

Text has five roles: the title (one per window), a name (bold), the heading of a section (bold and quiet), content (plain), and what accompanies it (quiet).

`node dev/raster/run.mjs` measures every distance and every text against this, on the desktop and in VS Code, in two fonts. `RASTER_THEME=light` draws the pictures in the light theme.

## Changelog and versions

- A change users will notice gets one line under "Unreleased" in [`CHANGELOG.md`](CHANGELOG.md).
- Leave `version` in `.claude-plugin/plugin.json` alone. The maintainer sets it when releasing.

## Review and merge

- Every pull request needs green checks and an approving review from the code owner ([`CODEOWNERS`](.github/CODEOWNERS)). Open review threads must be resolved.
- The maintainer merges.
- Review comments are answered in the pull request, not in private messages, so the decision stays visible.

## License and security

Your contribution is licensed under the [Apache License 2.0](LICENSE), like the rest of shipline. Report security problems privately, as described in [SECURITY.md](SECURITY.md).
