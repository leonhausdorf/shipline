# shipline

[English](README.md) · **Deutsch** · [Website](https://hausdorf.dev/plugins/shipline) · [Doku](https://docs.hausdorf.dev/de/shipline/install) · [Datenschutz](https://docs.hausdorf.dev/de/shipline/privacy)

Eine Leiste über dem Eingabefeld von Claude Code. Sie zeigt, wo deine Arbeit steht und was bis zum Abschluss fehlt: Ticket, Pull Request, CI, Deployment und der nächste Schritt.

![Die Leiste in acht Situationen: laufende Tests, ein fehlgeschlagener Test, Agenten und Befunde, ein offener Pull Request mit laufender CI, Warten auf das Review, freigegeben und bereit zum Mergen, alles gemergt, und ohne Ticketsystem](docs/states-de-light.png)

## Was sie macht

- **Läuft von allein mit.** Sie beobachtet Claudes Werkzeugaufrufe und weiß, ob die letzte Änderung geprüft, committet und gepusht ist. Änderst du nach den Tests noch etwas, ist die Prüfung wieder offen.
- **Schlägt den nächsten Schritt vor.** Ein Klick legt einen fertigen Auftrag ins Eingabefeld. Abgeschickt wird erst, wenn du Enter drückst.
- **Zeigt den Pull Request** mit Zustand und CI, auch Konflikte und verlangte Änderungen.
- **Zeigt Deployments** von GitHub Actions, GitHub Deployments und Laravel Cloud.
- **Kennt dein Ticket.** Ist Linear oder YouTrack verbunden, siehst du Titel, Status und Priorität. Zeigst du auf die Nummer, erscheint eine Vorschau mit Zuständig und, aus Linear, Fälligkeit, Release, Unteraufgaben, letztem Kommentar und dem, was das Ticket blockiert. Für Linear-Tickets öffnet `/ticket` einen Seitenbereich, in dem du suchst, kommentierst und den Status änderst.
- **Erklärt jedes Icon.** In der Desktop-App genügt es, mit der Maus darauf zu zeigen. In VS Code öffnet der Knopf **?** dieselben Erklärungen als Bereich.
- **Zeigt deine Issues neben dem Chat (VS Code).** **Issues** öffnet deine offenen Tickets aus Linear und YouTrack mit Suche. **Übernehmen** macht ein Ticket zum aktiven und legt den Auftrag dazu ins Eingabefeld.

![Beim Zeigen auf den nächsten Schritt steht dort, dass Tests fehlgeschlagen sind und welchen Auftrag ein Klick ins Eingabefeld legt](docs/next-step-de-light.png)

![VS Code mit dem Bereich Issues neben dem Chat, hier mit englischer Oberfläche: Das übernommene Ticket steht in der Leiste, der Auftrag im Eingabefeld](docs/vscode-en-light.png)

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

In VS Code: im Befehlsmenü (`/`) der Claude-Code-Erweiterung **Manage plugins** öffnen, den Marketplace `leonhausdorf/shipline` hinzufügen und shipline installieren. Danach eine neue Sitzung starten.

Braucht Claude Code ab 2.1.335; `claude --version` zeigt deine Version, mit einer älteren kann die Leiste fehlen. Gebaut und getestet mit 2.1.345 unter Windows, für VS Code mit der Erweiterung 2.1.348. Die Desktop-App zeigt Icons und Erklärungen beim Zeigen, VS Code Icons, Knöpfe und Bereiche neben dem Chat, das Terminal dieselbe Leiste als Text. Der Eintrag im Rechtsklickmenü fehlt in VS Code; dort führt `/ticket ABC-12` zum Ticket.

## Ausprobieren

1. **Sehen, was fehlt.** Bitte Claude: „Korrigier den Tippfehler in der README“. Die Leiste zeigt, dass die Änderung noch nicht geprüft und committet ist, und schlägt den nächsten Schritt vor.
2. **Mit Klicks fertig werden.** Klick auf den nächsten Schritt, etwa Tests, Commit oder Pull Request, lies den Auftrag im Eingabefeld und drück Enter. Ist der Pull Request offen, verfolgt die Leiste CI und Review und schlägt den Merge vor, sobald nichts mehr im Weg steht.
3. **An einem Ticket arbeiten.** Ist Linear verbunden, ruf `/ticket ABC-12` mit einem deiner Tickets auf. Du siehst Titel, Status und Kommentare und kannst den Status gleich dort ändern. In VS Code auf **Issues** in der Leiste klicken und bei einem Ticket auf **Übernehmen**.

Für die ersten beiden brauchst du ein Git-Repository, für den Pull Request auch die [GitHub CLI](https://cli.github.com). shipline selbst braucht kein eigenes Konto.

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
| `ticket_prefixes` | leer | Projektkürzel aus Jira oder anderen, etwa `SHOP, OPS`. Ein verbundenes YouTrack braucht keine, shipline liest die Kürzel aus deinen offenen Issues. Nur bekannte Kürzel gelten als Ticket, `GPT-5` und `UTF-8` also nicht. |
| `ticket_url` | leer | Wo sich diese Tickets öffnen, etwa `https://example.atlassian.net/browse/{id}`. Ist sie gesetzt, gilt sie auch für YouTrack-Tickets. |
| `notes_tools` | leer | Werkzeuge, die Sitzungsnotizen speichern, etwa `mcp__basic-memory__write_note`. Ergänzt einen Schritt für die Notiz. `*` steht für beliebige Zeichen. |
| `deployments` | an | Zeigt Deployments. |

## Was sie ausführt und liest

shipline hat keinen Server, sammelt nichts und schickt nichts an den Autor.

Um deiner Arbeit zu folgen, sieht sie sich in deiner Sitzung Folgendes an:

- **Deine Eingaben**, nur um eine Ticketnummer wie `ABC-12` zu finden
- **Claudes Werkzeugaufrufe und deren Ergebnisse**, um Änderungen, Tests, Commits, Pushes, Pull Requests und Tickets zu bemerken
- **Die Namen deiner verbundenen Werkzeuge und die Spracheinstellung von Claude Code**

Der Text selbst wird weder gespeichert noch verschickt. Verwendet wird nur, was sie darin findet: Eine Ticketnummer schlägt sie in Linear oder YouTrack nach, einen Pull Request bei GitHub.

Auf deinem Rechner laufen diese Befehle, alle nur lesend:

- `git rev-parse` für den Branch und den aktuellen Commit, `git remote get-url origin` dafür, wo sich der Commit öffnet
- `gh pr view`, `gh run list` und eine Abfrage mit `gh api graphql` für Pull Request, CI und Deployments, wenn du die [GitHub CLI](https://cli.github.com) hast
- `cloud deployment:list` in Laravel-Projekten, wenn du die Laravel Cloud CLI hast

Aus YouTrack liest sie, falls verbunden, deine offenen Issues und das aktive Ticket, und schreibt dort nie. Solange der Bereich **Issues** offen ist, liest sie die Liste alle zwei Minuten und nach jeder Antwort neu.

Linear liest sie über die Verbindung, die du in Claude Code schon hast: das Ticket, für die Vorschau dazu den letzten Kommentar, Unteraufgaben, blockierende Tickets und den Zyklus, erneut wenn sich das Ticket geändert hat oder nach fünf Minuten. Geschrieben wird dort nur, wenn du im Seitenbereich Status oder Priorität änderst oder einen Kommentar sendest. Teamkürzel und die Adresse des Workspaces merkt sie sich auf deinem Rechner.

Claude bekommt außerdem ein kleines Werkzeug, `band`, um bis zu zwei Badges wie „3 Agenten“ zu zeigen. Sie verschwinden mit deiner nächsten Nachricht.

Die Befehle oben erreichen GitHub und Laravel Cloud mit der Anmeldung, die du dort schon hast. Diese Zugangsdaten liest und speichert shipline nie.

## Wenn etwas fehlt

| Was du siehst | Was hilft |
| --- | --- |
| Keine Leiste | `/shipline` ausführen. Das blendet die Leiste ein oder aus und nennt ihren Zustand. Nach der Installation eine neue Sitzung starten oder `/reload-plugins` ausführen. |
| Kein Pull Request, keine CI | `gh auth status` in der Shell ausführen. shipline braucht die GitHub CLI mit Anmeldung. |
| Kein Titel oder Status am Ticket | Prüfen, ob Linear oder YouTrack in Claude Code verbunden ist. `/shipline` nennt den letzten Fehler. |
| Ticketnummer wird nicht erkannt | Linear braucht für Tickets deiner Teams nichts. Ein verbundenes YouTrack kennt ein Projekt, sobald eins deiner offenen Issues darin liegt. Sonst und für Jira das Projektkürzel bei `ticket_prefixes` eintragen. |
| Keine Deployments | Für GitHub braucht es die GitHub CLI, für Laravel Cloud deren CLI mit Anmeldung. |

Mehr Hilfe steht in der [Doku](https://docs.hausdorf.dev/de/shipline/help).

## Entwickeln

```
claude --plugin-dir .
claude plugin validate .
claude plugin test .
```

Für VS Code den Ordner in den Benutzereinstellungen unter `claudeCode.environmentVariables` als `CLAUDE_CODE_PLUGIN_DIRS` eintragen und eine neue Sitzung starten. Was VS Code zeichnet, steht in [`hooks/vscode.tsx`](hooks/vscode.tsx).

### Rasterprüfung

`node dev/raster/run.mjs` zeichnet das Band und jede Karte aus dem echten Plugin-Code (über `claude plugin test`), zeigt sie in einem Headless-Chrome, -Edge oder -Chromium nach den Regeln der Desktop-App und misst jede Karte am Raster: 288 px breit, 24 px Icon-Spalte, 20 px Zeilen, 4 und 8 px Abstände, 25 px Trennlinien. Bilder und Befunde landen in `dev/raster/out`. In Claude Code läuft dieselbe Prüfung als Stop-Hook (`.claude/settings.json`), sobald sich der Zeichencode geändert hat.

Alle Texte liegen in [`hooks/locales`](hooks/locales). Für eine weitere Sprache `en.ts` kopieren, übersetzen und in [`hooks/i18n.ts`](hooks/i18n.ts) eintragen. Fehlende Texte meldet die Typprüfung.

### Veröffentlichen

1. `version` in `.claude-plugin/plugin.json` erhöhen und die Änderung in [`CHANGELOG.md`](CHANGELOG.md) beschreiben.
2. Committen und nach `main` pushen. Ein Ticket am Anfang der Commit-Nachricht, etwa `SHIP-12: …`, gilt als erledigt und kommt ins nächste Release. Also erst nennen, wenn die Arbeit fertig ist.
3. `claude plugin tag --push` ausführen. Der Tag startet die Prüfungen, GitHub veröffentlicht das Release mit dem Text aus dem Changelog, und das Linear-Release des Maintainers mit derselben Version wird mit den Tickets seit dem vorigen Tag abgeschlossen. Ohne das Secret `LINEAR_RELEASE_KEY` entfällt der Linear-Teil.

Direkt nach `main` pushen und `shipline--v*`-Tags anlegen, verschieben oder löschen dürfen nur Admins des Repos. Alle anderen arbeiten über Pull Requests, wie [CONTRIBUTING.md](CONTRIBUTING.md) beschreibt.

Um ein Release zu wiederholen oder ohne Änderungen auszuprobieren, den Workflow **Release** von Hand mit der Version und `dry_run` starten.

## Hilfe und Mitmachen

Fragen, Fehler und Ideen gern als [Issue](https://github.com/leonhausdorf/shipline/issues). Pull Requests folgen [CONTRIBUTING.md](CONTRIBUTING.md): auf Englisch, mit Issue, ohne KI-Attribution, mit Review vor dem Merge. Sicherheitslücken bitte vertraulich melden, wie in [SECURITY.md](SECURITY.md) beschrieben. shipline ist kostenlos und wird von Leon Hausdorf gepflegt.

## Lizenz

shipline ist kostenlos und Open Source unter der [Apache License 2.0](LICENSE). Du darfst es nutzen, ändern, deine eigene Fassung veröffentlichen und sie verkaufen.

Dafür nennst du das Original: Der Urhebervermerk und die Datei [`NOTICE`](NOTICE), die Leon Hausdorf als Urheber von shipline nennt, bleiben erhalten, und geänderte Dateien sind als geändert gekennzeichnet.

Einige Icons stammen aus Tabler Icons und Octicons und bleiben unter [ihrer eigenen Lizenz](THIRD_PARTY_NOTICES.md).

shipline ist ein unabhängiges Projekt und gehört nicht zu Anthropic, Linear oder GitHub.
