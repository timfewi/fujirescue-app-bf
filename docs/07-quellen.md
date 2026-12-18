# 07 · Quellen und Grenzen

[Übersicht](README.md) · Geprüft am **18. Dezember 2026**. Öffentlich sichtbare Seiten und Quelltexte, kein eingeloggtes Einreichungsformular. Die Stellen im Workshop und der Referenz-App sind auf konkrete Git-Stände verlinkt.

## Veranstaltung

| Primärquelle | Daraus übernehmen wir | Daraus folgt nicht |
|---|---|---|
| [Team1 · Challenge, Timeline, Rules](https://hub.team1.network/events/grok-build-hackathon-vienna-3o0w) | Zeitfenster, Teamgröße, Preise, Bewertung, Kernentwicklung, Avalanche und agentischer Ablauf. | Prüfverfahren für Altcode, garantierte Teilnahmeberechtigung oder eigene Vertragsdeployment-Pflicht. |
| [Luma · Grok Build Hackathon Vienna](https://luma.com/spacexai-vienna) | WU Library & Learning Center, Tagesablauf, Veranstalter, angekündigte Plätze und Preise. | Ein zugesicherter Bühnenplatz oder 90 Sekunden Redezeit. |
| [Team1 · Builder Kit](https://hub.team1.network/start) | Fuji-Einstieg, Werkzeuge, Einreichung mit Projektversionen, Repo- und Vertragsangaben. | Dass alle genannten Felder in dieser Challenge Pflicht sind. |
| [Cascade](https://cascade.team1.network/) und [Crypto Club Vienna](https://cryptoclubvienna.com/) | Orientierung für neue Nutzer bzw. studentische Web3-Community in Wien. | Bereitschaft zu einem Pilotprojekt oder Förderung. |

## Warum Eintrag und Link getrennt funktionieren

1. [Team1 · Guestbook-Anleitung, Zeilen 84–96](https://github.com/avalancheteam1/workshops/blob/16aca74d4e7f47719af171a20a0eaec2e583badf/workshops/guestbook/en/README.md#L84-L96): Die Anleitung beschreibt die Suche über rund 2.000 Blöcke und berichtet für den öffentlichen Fuji-RPC am **09.12.2026** ein Limit von 100 Blöcken pro `eth_getLogs`. Als Alternativen nennt sie einen anderen RPC oder die Suche auf Snowtrace.
2. [Guestbook.sol · Ereignis und Schreibvorgang](https://github.com/avalancheteam1/workshops/blob/16aca74d4e7f47719af171a20a0eaec2e583badf/workshops/guestbook/assets/Guestbook.sol#L30-L55): `Signed(address indexed signer, string message, uint256 timestamp)` enthält keinen Transaktionshash. Der Hash kommt aus den Log-Metadaten. Der Vertrag akzeptiert 1–280 **Bytes**, nicht unbedingt 280 Zeichen.
3. [Referenz-App · Feed.tsx](https://github.com/ahmedali8/avalancheteam1-builders-brunch-workshops/blob/4735d3486d2446ea8db8d4988649b7ae466d9550/packages/guestbook/app/app/components/Feed.tsx#L7-L67): `getEntries(0, 50)` liest die Einträge. Separat sucht die App `Signed` ab `tip − 2000` bis `latest`. Bei unveränderter Spitze sind das inklusive beider Grenzen 2.001 Blockhöhen. Ein Kommentar nennt 2.048 als Limit. **Der Kommentar und das Tutorial widersprechen sich.** Keiner der beiden Werte ist eine garantierte Eigenschaft der Avalanche-Blockchain.

## Technische Referenzen

- [Avalanche · Primary Network](https://build.avax.network/docs/primary-network): Fuji C-Chain `43113`, öffentlicher RPC `https://api.avax-test.network/ext/bc/C/rpc`, [Fuji Explorer](https://explorer-test.avax.network/c-chain).
- [JSON-RPC · Transaktionsbeleg](https://ethereum.org/developers/docs/apis/json-rpc/#eth-gettransactionreceipt): Felder eines EVM-Belegs und fehlende Ergebnisse. Das ist keine Quelle für Anbieterlimits.
- [Grok · Function Calling](https://docs.x.ai/developers/tools/function-calling): Das Modell fordert ein Werkzeug an, die Anwendung führt es aus und reicht Ergebnisse zurück. Ob die Werkzeuge in der Demo tatsächlich benutzt wurden, muss der Wettbewerbsstand zeigen.

## Beobachtungen und offene Punkte

| Aussage | Stand |
|---|---|
| 2.000 Blöcke abgelehnt, 100 erfolgreich | Früherer Test laut Teamplanung. Das [Lab-README](../README.md) erwähnt zusätzlich HTTP 429 bei vielen kleinen Abfragen. Kein erneuter RPC-Test für diese Dokumente. |
| Die Workshop-App zeigt unter den heutigen Bedingungen keinen Link | An Quelltext und Tutorial nachvollziehbar, aber hier nicht als laufende App reproduziert. Alter eines Eintrags und RPC-Fehler sind unterschiedliche mögliche Ursachen. |
| Viele Einsteiger signieren doppelt | Nicht belegt. Mit [Interviews und Pilot](06-pilot.md) untersuchen. |
| Andere Teams bauen denselben Agenten | Unbekannt. Die [0–10-Werte](01-strategie.md) sind Einschätzungen. |

**Falls ihr die RPC-Beobachtung vor Ort wiederholt:** Endpunkt ohne Zugangsdaten, Uhrzeit in MEZ, Vertrag, identischen Ereignisfilter, festen Endblock, inklusive Start- und Endhöhe sowie Ergebnis oder Fehler notieren. Nur zulässige Anfragen einzeln durchführen. Bei Drosselung anhalten. Zwei Einzelmessungen bestimmen noch keine allgemeingültige Höchstgrenze.
