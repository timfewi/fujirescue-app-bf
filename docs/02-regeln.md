# 02 · Was wir abgeben dürfen und wie wir es belegen

[Übersicht](README.md) · [Team1: Timeline & Rules](https://hub.team1.network/events/grok-build-hackathon-vienna-3o0w) · [Luma](https://luma.com/spacexai-vienna)

## Verbindlicher Rahmen am 18.12.2026

- 1–4 Personen, Team ab 12:00 Uhr fix. Einreichungsfenster laut Hub 10:00–18:00 Uhr, **Entwicklung 12:00–18:00 Uhr** (Wien). Die frühe Öffnung des Formulars ist kein vorgezogener Baustart.
- Funktionsfähiger Prototyp oder Machbarkeitsnachweis bis zur Abgabe. Aussagekräftige Avalanche-Integration (Mainnet oder Testnet) und KI-Agent bzw. agentischer Ablauf als Kern. Folien allein reichen nicht.
- Die Regel zum Entwicklungszeitraum lautet wörtlich:

> The core functionality must be developed during the hackathon. Existing libraries, frameworks, and APIs may be used.

## Entscheidung vor der ersten Implementierung

Das [Lab](../README.md) kann bereits Belege finden, Guestbook-Einträge prüfen und optional Grok einsetzen. Das ist mehr als Recherche. Ein neues Repository oder eine andere Oberfläche allein macht diesen Kern nicht neu. Die folgenden Vorsichtsmaßnahmen sind unsere Empfehlung, kein zusätzliches Regelwerk des Veranstalters.

**Rückfrage an die Challenge-Leitung:**

> We built a separate receipt-finder prototype before the event. It already looks up Fuji receipts, matches guestbook entries and can use Grok. We won't submit or reuse its code, prompts, tests, assets or services. Would an independently built workshop task verifier be eligible despite the overlap? If not, would you prefer a pre-workshop readiness check for facilitators?

| Antwort | Konsequenz |
|---|---|
| Überlappung ausdrücklich geklärt und akzeptiert | **Plan A:** Aufgabenprüfung und geführte Gegenprobe aus [04](04-agent-und-fuji.md) während des Wettbewerbs eigenständig entwickeln. Bedingungen der Leitung festhalten. |
| Abgelehnt oder unklar | **Plan B:** Eigenständiger Startcheck für Workshop-Leitende. Keine Belegsuche, kein Lab als Dienst. Bei verbleibenden Zweifeln vor Einreichung erneut klären. |

**Plan B in einer Minute:** „Can my class start?“ Grok klärt das erwartete Workshop-Deployment, prüft das Fuji-Netz und entscheidet dann, ob Vertragscode und ein lesbarer `total()`-Aufruf geprüft werden. Zeigt eine zweite Konfiguration auf eine Adresse ohne Code, stoppt der Agent vor dem Aufruf und nennt die zu korrigierende Einstellung. Bei RPC-Ausfall bleibt der Check offen. Ziel: einen Konfigurationsfehler vor der ersten Signatur erkennen. Ein lesbarer Zähler belegt weder eine korrekte Schreibfunktion noch die Identität des Vertrags. Dieses Szenario ersetzt Plan A vollständig.

**In beiden Fällen:** Separater Arbeitsbereich, tatsächlicher Start dokumentiert, keine Übernahme aus dem Lab, Abhängigkeiten und fremde Workshop-Verträge mit Herkunft nennen. Nur für den vereinbarten Umfang arbeiten. Keine vorhandene Historie umschreiben. Keine Keys, privaten Kontaktdaten oder internen Gesprächsnotizen veröffentlichen.

## Wie lässt sich „vor Ort gebaut“ prüfen?

**Ein konkretes öffentliches Prüfverfahren ist auf den beiden Eventseiten nicht beschrieben.** [Der Hub](https://hub.team1.network/start) kann Versionen einer Einreichung sichern und Repo- und Vertragslinks anzeigen. Das belegt einen eingereichten Stand, nicht automatisch dessen Entstehung. Ein Blockzeitstempel datiert eine Transaktion, kein Programm. Auch Git-Zeiten allein belegen weder Ort noch Eigenleistung.

Besser: echte Zwischenschritte mit fachlichen Änderungen, funktionierende Zwischenstände vor Ort, reproduzierbare Prüfungen und eine spontane Eingabe der Jury kombinieren. Die folgenden Felder nur mit tatsächlichen Daten ausfüllen.

| Protokoll · MEZ | Zeitpunkt | Verantwortlich | Beleg / Ergebnis |
|---|---|---|---|
| Vorarbeit offengelegt, Antwort und gewählter Umfang | — | — | — |
| Tatsächlicher Start, leerer Arbeitsstand, externe Quellen | — | — | — |
| Erster echter Fuji-Lesezugriff | — | — | Commit und Block: — |
| Zwei unterschiedliche Grok-Werkzeugverläufe | — | — | Commit und Test: — |
| Gegenprobe und unvollständige Daten | — | — | Ergebnis: — |
| Eingereichte Version | — | — | Commit, Hub-Link und Bestätigung: — |

## Kurzbeschreibung für den Hub · Entwurf für Plan A

Nur nach erfolgreicher Probe verwenden. Klammern durch überprüfbare Angaben ersetzen und nicht gezeigte Funktionen streichen.

> Fuji Rescue helps students answer one question: “Do I need to sign again?” Grok chooses whether to ask for context, search Avalanche Fuji events or inspect a receipt. Students compare two successful transactions and learn why only one matches the workshop task. The agent never signs. Before the event we built a separate receipt-finder Lab. During the hackathon we built [specific new work]. We used [external contract and libraries]. Try it here: [competition demo].

## Abgabe · eine Person ist verantwortlich

- [ ] Zuständig: **—**. Registrierung, festes Team, richtigen Wettbewerb, tatsächliche Pflichtfelder und ggf. gesonderten Weg zum Gesamtpreis vor Ort prüfen.
- [ ] Im **Wettbewerbsprojekt** Startanleitung, erforderliche Konfiguration ohne Schlüssel, Quellen, Eigenleistung, Vorarbeiten und Grenzen nennen. Nicht auf das Lab als Demo verweisen.
- [ ] Demo und Repo mit den vorgesehenen Juryrechten testen. Falls gefordert: Fuji-Adresse, Explorer-Link, Video und Zugänge überprüfen. Fremde Verträge nicht als eigenes Deployment deklarieren.
- [ ] **17:30 Uhr:** Einreichung absenden, gespeicherte Version öffnen und Bestätigung sichern. Bei Problemen sofort die Organisatoren ansprechen. Nach Änderungen Version erneut prüfen.
- [ ] **18:00 Uhr:** Entwicklung beenden. Im Judging den abgegebenen Stand vorführen, nicht nachträglich vervollständigen.
