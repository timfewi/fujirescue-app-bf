# 05 · Zwei grüne Belege, eine richtige Antwort

[Übersicht](README.md) · [Technische Abnahme](04-agent-und-fuji.md) · [Einreichung](02-regeln.md)

**Unsere Probe dauert 90 Sekunden.** Das ist kein offiziell bestätigtes Zeitlimit. Plan A nur nach Klärung mit Team1 und mit dem tatsächlich im Wettbewerb gebauten Stand zeigen.

## Vor der Probe

- [ ] Zwei echte, erfolgreiche Fuji-Transaktionen an dasselbe kompatible Guestbook auswählen. Idealerweise gleicher Absender, unterschiedliche harmlose Texte. Beide Hashes separat im Explorer öffnen.
- [ ] Falls eigene Beispiele nötig sind: Während der Bauzeit im eigenen oder ausdrücklich freigegebenen Workshop-Guestbook mit einer separaten Test-Wallet und Test-AVAX eintragen. Das geschieht außerhalb des Agenten. Keine Signatur vor Publikum nötig.
- [ ] Text A als Aufgabe festlegen. Festes Fenster um A vorab prüfen. Hash A **nicht** als Eingabe für die Suche hinterlegen. Hash B für die Gegenprobe bereithalten.
- [ ] Ohne Teilnehmerdaten proben. Grok-Zugriff, RPC und Explorer prüfen. Störende Benachrichtigungen ausschalten. Bei Bedarf einen echten Lauf des Wettbewerbsstands aufnehmen und als Aufnahme kennzeichnen.

| Demokarte · vor Ort ausfüllen | Wert |
|---|---|
| Wettbewerbsstand / Zeitpunkt | — |
| Fuji-Guestbook / Herkunft | — |
| Blockfenster von … bis … | — |
| A · gesuchter Text / Hash / Explorer | — |
| B · anderer Text / Hash / Explorer | — |

## Englisch · ohne Folien

| Zeit | Aktion | Sprechtext |
|---|---|---|
| 0–12 s | Eintrag zeigen, fehlenden Link als Szenario erklären. | “My first message is on the wall, but the transaction link is missing. Do I have to sign again?” |
| 12–25 s | Auf die Workshop-Quelle zeigen. | “Team1’s own tutorial explains how the wall can work while transaction links disappear. A missing link is not a failed transaction.” |
| 25–45 s | Frage mit Text A, ohne Hash stellen. Werkzeuge live zeigen. | “Grok has no transaction hash. It searches this workshop’s block range, finds a candidate and asks for its receipt.” |
| 45–58 s | Beleg A im Explorer öffnen. | “Here’s the Fuji block, the contract and the exact message. We found the entry. No second signature needed.” |
| 58–76 s | Jury Hash B einsetzen lassen. Gleiche Aufgabe beibehalten. | “This one is also green. Same guestbook. Does it count? Grok goes straight to the receipt. Can you spot the difference?” |
| 76–90 s | Texte vergleichen lassen und auflösen. | “Both succeeded, but the second message is different. Only one matches the task. Could we try this with five students at your next Vienna workshop?” |

**Falls nur 15 Sekunden bleiben:** “Both transactions are green. Only one matches the student's task. Fuji Rescue uses Grok to find the evidence on Avalanche and show when there’s no reason to sign again.”

## Wenn etwas ausfällt

| Situation | Ehrliche Reaktion |
|---|---|
| RPC langsam oder limitiert | Live „unklar“ zeigen. Keine Anfrageschleife. Bereits geöffneten Explorer oder klar datierte Aufnahme zeigen. |
| Grok nicht verfügbar | Ausfall anzeigen. Aufzeichnung als früheren Lauf des Wettbewerbsstands erklären, nicht als Live-Entscheidung. |
| Zwei Treffer statt einem | Rückfrage demonstrieren, dann Hash A eingeben. Das ist eine echte neue Verzweigung. |
| Explorer nicht verfügbar | Geprüfte Felder und kopierbaren Hash zeigen. Unabhängige Kontrolle später anbieten. |
| Kein realer Linkausfall beobachtet | “We’re simulating the missing link. These are real Fuji receipts.” Nur sagen, wenn die Belege echt sind. |

## Drei Juryfragen

**“Why not just fix the RPC?”** — “That can restore the links. It doesn't tell a student whether a particular receipt matches their task.”

**“What does Grok do?”** — “It decides whether to ask a question, search events or inspect a receipt. The application checks the evidence. Grok cannot turn a missing receipt into a success.”

**“What existed before today?”** — “We had a separate receipt-finder Lab before the event. Here’s what it did, what we agreed with the organizers, and what we built here.” Die tatsächliche [Abgrenzung und Versionshistorie](02-regeln.md) zeigen. Keine Zustimmung behaupten, wenn sie nicht vorliegt.

**Nur für Plan B:** “Can this class start on Fuji? Grok checks the network and the configured guestbook. Now switch to an address with no contract. It stops before the first student signs and tells the facilitator what to fix.” Nur den Startcheck zeigen, keine Aufnahmen aus dem Lab.
