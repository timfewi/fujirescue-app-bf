# 01 · Was die Jury in einer Minute verstehen soll

[Übersicht](README.md) · [Offizielle Bewertung](https://hub.team1.network/events/grok-build-hackathon-vienna-3o0w)

Ein grünes Häkchen sagt: Eine Transaktion wurde erfolgreich ausgeführt. Die Frage im Workshop lautet aber: **War das der Eintrag, den ich gerade gesucht habe?** Diesen Unterschied zeigen wir, statt ihn nur zu erklären.

## Die fünf Wertungen in einer Demo

Die Gewichtungen stammen von Team1. Die letzte Spalte ist unser eigener Abnahmetest, keine Aussage über die Bewertung des Gesamtpreises.

| Kriterium | Gewicht | Was auf dem Bildschirm passiert | Woran wir uns messen |
|---|---:|---|---|
| Technical Execution | 25 % | Erfolg, Gegenbeispiel und fehlende Daten ergeben verschiedene Antworten. | Kein falsches „bestätigt“ in den [Testfällen](04-agent-und-fuji.md). |
| Avalanche Integration | 20 % | Fuji, Zielvertrag, Block und `Signed`-Event neben dem Explorer-Link. | Eine Jurorin kann den Beleg unabhängig öffnen und vergleichen. |
| AI & Agentic Functionality | 20 % | Grok sucht ohne Hash, prüft mit Hash direkt und fragt bei Mehrdeutigkeit nach. | Andere Eingabe, anderer Werkzeugverlauf. Keine vorab abgespielte Sequenz. |
| Market Need & Problem | 20 % | Originalpassage aus dem Workshop und eine beobachtete Entscheidung eines Neulings. | Nur tatsächlich beobachtete Ergebnisse nennen. Ohne Test bleibt der Bedarf eine Hypothese. |
| Innovation & Creativity | 15 % | Zweiter grüner Beleg, gleiche Adresse, falscher Eintrag. | Die Person kann erklären, weshalb sie nicht erneut signieren sollte. |

**Crypto Challenge:** Mit dem konkreten Team1-Workshop beginnen und den Beleg live auf Fuji zeigen. **Gesamtpreis:** Die Jury darf die Eingabe ändern. Zeigen, dass Grok bei Unsicherheit nachfragt oder stoppt. Keine zweite App für den zweiten Preis bauen.

## Wie wahrscheinlich ist eine ähnliche Idee?

Subjektive Einschätzung aus der Planung: 0 = kaum Überschneidung erwartet, 10 = sehr naheliegendes Thema. **Keine Wahrscheinlichkeiten, keine Gewinnprognose.** Die angekündigten 300 Plätze sind keine Liste konkurrierender Projekte.

| Idee | Überschneidung | Konsequenz für uns |
|---|---:|---|
| Trading-Bot | 10/10 | Keine Marktprognosen. |
| KI-Wallet | 9/10 | Lesender Zugriff genügt. |
| Autonome Zahlungen | 9/10 | Kein Budget und keine Transaktionsrechte für den Agenten. |
| Blockchain-Analyse mit Grok | 8/10 | Kein allgemeines Analyse-Dashboard. |
| Avalanche-Entwicklerassistent | 6/10 | Eine konkrete Nutzerentscheidung statt allgemeiner Beratung. |
| Workshop Copilot | 3/10 | Erst bei belegtem Bedarf auf mehrere Teilnehmende erweitern. |
| Fuji Rescue im Team1-Guestbook | 2/10 | Den dokumentierten Fehlerfall mit einer echten Gegenprobe verbinden. |

## Drei Einwände, die wir selbst testen

- **„Man könnte einfach den RPC wechseln.“** Ja. Der Workshop nennt das bereits. Das behebt einen möglichen Darstellungsfehler, beantwortet aber nicht, ob ein vorgelegter Beleg zu einer bestimmten Nachricht gehört.
- **„Das kann ein Explorer.“** Bei bekanntem Hash ist er oft die schnellste Lösung. Unser Test beginnt ohne Hash. Der Explorer bleibt die unabhängige Kontrolle.
- **„Wozu Grok?“** Wenn ein Formular immer dieselben Abfragen startet, ist das berechtigt. Grok muss aus einer unvollständigen Frage entscheiden, welche Information fehlt, und den nächsten Schritt nach dem Werkzeugergebnis ändern. Die Blockchain-Fakten entscheidet kein Sprachmodell.

**Für die Wettbewerbsdemo streichen, bevor die Demo leidet:** weitere Chains, Zahlungen, eigener Token, Wallet-Login, Mentoren-Dashboard, generischer Chat und Animation. Der vollständige [Produktplan für das Lab](08-wallet-assistant/README.md) läuft getrennt. Der [Pilot](06-pilot.md) liefert Feedback für die Umsetzung.
