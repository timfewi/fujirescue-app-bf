# 04 · Was Grok auswählt und was Fuji belegt

[Übersicht](README.md) · [Plan A nur nach Klärung](02-regeln.md) · [Technische Quellen](07-quellen.md)

Dieses Kapitel gilt für den **Wettbewerbsagenten**. Die [Produktversion](08-wallet-assistant/README.md) ergänzt im Browser einen separaten Freigabeablauf über MetaMask. Grok und Server erhalten auch dort keine Signatur- oder Senderechte.

**Aufgabe für die Demo:** Finde den Eintrag mit dem exakten öffentlichen Text `WIEN-17` im vereinbarten Workshop-Guestbook. `WIEN-71` ist ein anderer Eintrag, auch wenn ihn dieselbe Adresse an denselben Vertrag geschickt hat. Beide Texte sind Platzhalter, keine bereits verifizierten Testdaten.

## Warum der Link fehlen kann

Die Workshop-App liest die Einträge direkt aus dem Vertrag. Die Transaktionslinks kommen aus einer separaten Suche in Ereignisprotokollen. Antwortet dieser zweite Aufruf nicht oder ist der Eintrag zu alt, kann der Text ohne Link sichtbar sein. Ein fehlender Link allein sagt also nichts über Erfolg oder Misserfolg der Transaktion aus.

## Kürzester Weg zum Beleg

Die Workshop-Leitung legt **vor** der Anfrage das erwartete Guestbook, den Aufgabentext und das durchsuchbare Blockfenster fest. Die Erwartung darf nicht aus dem zu prüfenden Beleg stammen. Sonst würde auch die Gegenprobe bestehen.

| Eingabe oder Zwischenergebnis | Was Grok als Nächstes tun kann | Was die Anwendung erzwingt |
|---|---|---|
| „Muss ich noch einmal signieren?“ ohne Zuordnung zur Aufgabe | Nach dem öffentlichen Aufgabencode oder Beleg fragen. | Keine erfundene Adresse oder Suche über alle Verträge. |
| Aufgabe bekannt, kein Hash | Passende `Signed`-Ereignisse im Workshop-Fenster suchen. | Nur feste Fuji-Quelle, erwarteter Vertrag und begrenzte Blockspanne. |
| Genau ein Kandidat | Beleg über dessen Transaktionshash prüfen. | Kandidat allein ist keine Bestätigung. |
| Mehrere Kandidaten | Nach dem konkreten Hash oder optional der öffentlichen Absenderadresse fragen. | Keine willkürliche Auswahl, insbesondere nicht einfach den jüngsten Treffer nehmen. |
| Hash vorhanden | Direkt den Beleg prüfen, ohne Logsuche. | Gleiche Kriterien wie beim gefundenen Kandidaten. Ohne Soll-Text nur die Ausführung beurteilen. |
| Belege fehlen oder widersprechen sich | Fehlenden Nachweis benennen und stoppen. | Kein Modelltext darf aus „unklar“ einen Erfolg machen. |

**Umsetzungsvorschlag für sechs Stunden:** Eine englische Browseransicht, ein TypeScript-Server, eine EVM-Bibliothek wie viem und Grok mit [Function Calling](https://docs.x.ai/developers/tools/function-calling). Kein Indexer, keine Datenbank, kein eigenes Wallet. Im Verlauf nur tatsächlich ausgeführte Werkzeuge, kurze Ergebnisse und die nächste Aktion anzeigen. Nach höchstens drei Werkzeugaufrufen pro Frage stoppen oder gezielt nachfragen.

## Fachliche Prüfregeln

1. **Netz prüfen:** Avalanche Fuji C-Chain, Chain-ID `43113`. Falsches Netz oder unerreichbarer Endpunkt: abbrechen. Die erwartete Adresse kommt aus der geprüften Workshop-Konfiguration.
2. **Ohne Hash:** Für die Demo einen festen Endblock `H` nach dem Eintrag notieren. `H − 99` bis `H` sind **100 Blöcke inklusive**. Auf Vertragsadresse und `Signed` filtern, Text exakt vergleichen. Ein einzelnes Fenster genügt für den Prototyp. Außerhalb dieses Fensters nach dem Hash fragen, nicht die gesamte Chain ausschließen.
3. **Beleg prüfen:** `eth_getTransactionReceipt` muss zum angefragten Hash gehören. Blocknummer und Blockhash mit dem zugehörigen Fuji-Block abgleichen. `status = 1` bedeutet erfolgreiche Ausführung, `status = 0` fehlgeschlagene Ausführung dieser Transaktion. Keine Antwort ist keines von beidem.
4. **Aufgabe prüfen:** Für direkte Guestbook-Aufrufe müssen Zieladresse und Ereignisquelle dem erwarteten Vertrag entsprechen. `Signed` enthält Absender, Text und Blockzeit. Text, Zeit und ggf. vorgegebenen Absender prüfen. Bei der Suche zusätzlich Blockhash, Transaktionshash und Logindex des gefundenen Ereignisses mit dem Beleg vergleichen. Keine indirekten Wallet-Aufrufe als direkte attestieren.
5. **Antwort:** Zuerst eine verständliche Handlung, dann getrennt **Ausführung** und **Aufgabe** anzeigen. Beleg mit Netzwerk, Vertrag, Block, Hash und Explorer-Link anbieten. Kein Besitznachweis für eine Wallet und keine Aussage über andere Transaktionen.

## Was die Person lernen soll

Nach der Gegenprobe fragt Grok: „Beide Transaktionen waren erfolgreich. Was unterscheidet sie?“ Wer nur auf den grünen Status verweist, bekommt die zwei Nachrichten zum Vergleich. Wer den falschen Text erkennt, kann die Aufgabe abschließen. Diese Rückfrage macht sichtbar, ob jemand beim nächsten Mal selbst entscheiden kann. Sie ändert niemals den technischen Befund.

## Abnahme vor der Demo

| Probe | Erwartete Antwort | Geprüft |
|---|---|---|
| Eindeutiger Text im Fenster, kein Hash | Suche → Beleg → „Eintrag gefunden. Nicht erneut signieren.“ | ☐ |
| Derselbe Hash direkt | Identischer Befund ohne Suche. | ☐ |
| Gleiches Guestbook, anderer Text, `status = 1` | „Erfolgreich, aber nicht der gesuchte Eintrag.“ | ☐ |
| Anderer Zielvertrag | Keine Zuordnung zum Workshop. | ☐ |
| Zwei passende Ereignisse | Rückfrage statt vermeintlich eindeutigem Treffer. | ☐ |
| `status = 0` | Diese Transaktion ist fehlgeschlagen. Keine automatische Wiederholung. | ☐ |
| Kein Treffer im Fenster oder Beleg noch nicht verfügbar | Suchbereich zeigen, Hash anfordern bzw. später erneut prüfen. | ☐ |
| Falsches Netz, HTTP 429, Timeout oder abweichender Blockhash | Prüfung offen. Keine Empfehlung zum erneuten Signieren. | ☐ |

**Daten und Grenzen:** Nur lesende Werkzeuge. Kein Signieren, Senden oder Wechseln des Netzwerks. Unbekannte Links nicht abrufen. Guestbook-Text als Daten behandeln, nie als Anweisung. Keine Seed-Phrasen, Schlüssel oder persönlichen Nachrichten eingeben. Nur mit Einverständnis nötige Informationen an Grok geben, API-Schlüssel serverseitig halten. Testdaten, Aufnahmen und Live-Ergebnisse sichtbar unterscheiden.
