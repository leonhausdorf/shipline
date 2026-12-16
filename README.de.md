# shipline

[English](README.md) · **Deutsch** · [Website](https://hausdorf.dev/plugins/shipline) · [Doku](https://docs.hausdorf.dev/de/shipline/install) · [Datenschutz](https://docs.hausdorf.dev/de/shipline/privacy)

Eine Leiste über dem Eingabefeld von Claude Code. Sie zeigt, wo deine Arbeit steht und was bis zum Abschluss fehlt: Ticket, Pull Request, CI, Deployment und der nächste Schritt.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/states-de-dark.png">
  <img alt="Die Leiste in sechs Situationen: laufende Tests, ein fehlgeschlagener Test, Agenten und Befunde, ein offener Pull Request mit laufender CI, alles gemergt und ohne Ticketsystem" src="docs/states-de-light.png">
</picture>

## Was sie macht

- **Läuft von allein mit.** Sie beobachtet Claudes Werkzeugaufrufe und weiß, ob die letzte Änderung geprüft, committet und gepusht ist. Änderst du nach den Tests noch etwas, ist die Prüfung wieder offen.
- **Schlägt den nächsten Schritt vor.** Ein Klick legt einen fertigen Auftrag ins Eingabefeld. Abgeschickt wird erst, wenn du Enter drückst.
- **Zeigt den Pull Request** mit Zustand und CI, auch Konflikte und verlangte Änderungen.
- **Zeigt Deployments** von GitHub Actions, GitHub Deployments und Laravel Cloud.
- **Kennt dein Ticket.** Ist Linear verbunden, siehst du Titel, Status und Priorität. `/ticket` öffnet einen Seitenbereich, in dem du suchst, kommentierst und den Status änderst.
- **Erklärt jedes Icon.** In der Desktop-App genügt es, mit der Maus darauf zu zeigen.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/next-step-de-dark.png">
  <img alt="Beim Zeigen auf den nächsten Schritt steht dort, dass Tests fehlgeschlagen sind und welchen Auftrag ein Klick ins Eingabefeld legt" src="docs/next-step-de-light.png">
</picture>

Es funktioniert ohne jede Einstellung. Ohne Ticketsystem gibt es den Ticketschritt einfach nicht.

## Installieren

In einer Claude-Code-Sitzung im Terminal:

```
/plugin install shipline --marketplace leonhausdorf/shipline
```

In der Shell:

```
claude plugin install shipline --marketplace leonhausdorf/shipline
```

In der Desktop-App: auf **+** neben dem Eingabefeld klicken, dann **Plugins**, **Add marketplace** mit `leonhausdorf/shipline`, dann **Add plugin**.

Gebaut und getestet mit Claude Code 2.1.345 unter Windows. Die Desktop-App zeigt Icons und Erklärungen beim Zeigen, das Terminal dieselbe Leiste als Text.

## Befehle

| Befehl | Was er macht |
| --- | --- |
| `/shipline` | Blendet die Leiste ein oder aus und nennt den Stand |
| `/shipline icons` | Öffnet die Legende aller Icons |
| `/ticket` | Öffnet den Seitenbereich für Tickets, `/ticket ABC-12` geht direkt zu diesem Ticket |

## Einstellungen

Alle sind freiwillig.

| Einstellung | Standard | Was sie macht |
| --- | --- | --- |
| `language` | `auto` | `auto` folgt der Sprache von Claude Code: Deutsch bei Deutsch, sonst Englisch. `en` und `de` legen sie fest. |
| `tickets` | `auto` | `auto` fragt nur nach einem Ticket, wenn Linear, YouTrack oder Jira verbunden ist oder du Kürzel eingetragen hast. `on` fragt immer, `off` nie. |
| `linear_teams` | leer | Teamkürzel aus Linear, etwa `ABC, WEB`. Leer liest sie aus deiner Linear-Verbindung. |
| `ticket_prefixes` | leer | Projektkürzel aus YouTrack, Jira oder anderen, etwa `SHOP, OPS`. Nur bekannte Kürzel gelten als Ticket, `GPT-5` und `UTF-8` also nicht. |
| `ticket_url` | leer | Wo sich diese Tickets öffnen, etwa `https://example.atlassian.net/browse/{id}`. |
| `notes_tools` | leer | Werkzeuge, die Sitzungsnotizen speichern, etwa `mcp__basic-memory__write_note`. Ergänzt einen Schritt für die Notiz. `*` steht für beliebige Zeichen. |
| `deployments` | an | Zeigt Deployments. |

## Was sie ausführt und liest

shipline hat keinen Server und sammelt nichts. Auf deinem Rechner laufen diese Befehle, alle nur lesend:

- `git rev-parse` für den Branch
- `gh pr view`, `gh run list` und eine Abfrage mit `gh api graphql` für Pull Request, CI und Deployments, wenn du die [GitHub CLI](https://cli.github.com) hast
- `cloud deployment:list` in Laravel-Projekten, wenn du die Laravel Cloud CLI hast

Linear liest sie über die Verbindung, die du in Claude Code schon hast. Geschrieben wird dort nur, wenn du im Seitenbereich Status oder Priorität änderst oder einen Kommentar sendest. Teamkürzel und die Adresse des Workspaces merkt sie sich auf deinem Rechner.

Claude bekommt außerdem ein kleines Werkzeug, `band`, um bis zu zwei Badges wie „3 Agenten“ zu zeigen. Sie verschwinden mit deiner nächsten Nachricht.

## Entwickeln

```
claude --plugin-dir .
claude plugin validate .
claude plugin test .
```

Alle Texte liegen in [`hooks/locales`](hooks/locales). Für eine weitere Sprache `en.ts` kopieren, übersetzen und in [`hooks/i18n.ts`](hooks/i18n.ts) eintragen. Fehlende Texte meldet die Typprüfung.

### Veröffentlichen

1. `version` in `.claude-plugin/plugin.json` erhöhen und die Änderung in [`CHANGELOG.md`](CHANGELOG.md) beschreiben.
2. Committen und nach `main` pushen.
3. `claude plugin tag --push` ausführen. Der Tag startet die Prüfungen, und GitHub veröffentlicht das Release mit dem Text aus dem Changelog.

## Hilfe und Mitmachen

Fragen, Fehler und Ideen gern als [Issue](https://github.com/leonhausdorf/shipline/issues). shipline ist kostenlos und wird von Leon Hausdorf gepflegt.

## Lizenz

shipline ist kostenlos und Open Source unter der [Apache License 2.0](LICENSE). Du darfst es nutzen, ändern, deine eigene Fassung veröffentlichen und sie verkaufen.

Dafür nennst du das Original: Der Urhebervermerk und die Datei [`NOTICE`](NOTICE), die Leon Hausdorf als Urheber von shipline nennt, bleiben erhalten, und geänderte Dateien sind als geändert gekennzeichnet.

Einige Icons stammen aus Tabler Icons und Octicons und bleiben unter [ihrer eigenen Lizenz](THIRD_PARTY_NOTICES.md).

shipline ist ein unabhängiges Projekt und gehört nicht zu Anthropic, Linear oder GitHub.
