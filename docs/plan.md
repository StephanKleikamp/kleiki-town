# Plan

Name (von Stephan gewählt, 2026-12-10): **Kleiki-Town**,
geplante Adresse `kleiki-town.stephan-kleikamp.de`.
Jede Phase wird einzeln mit Stephan abgestimmt, vor dem Live-Schalten wird gefragt.

## Feste Regeln aus den Lizenzen

- „Micropolis“ nie in Domain, Subdomain, Repo-Name oder als Titel, nie größer als „Kleiki-Town“.
- Die Marke von Electronic Arts (siehe Lizenzhinweis) kommt in eigenen Texten nicht vor.
- Pflicht-Hinweis zur Marke mit Link auf Titelbild und unter „Über“.
- Als veränderte Fassung kennzeichnen, Link „Quellcode“ im Spiel.
- Das GitHub-Repo ist privat, solange das Spiel nicht veröffentlicht ist, und wird
  spätestens mit der Veröffentlichung öffentlich (GPL).

## Phasen

0. **Grundgerüst** – fertig (2026-12-10).
1. **3D-Karte** – fertig (2026-12-10), von Stephan auf Mac und iPad abgenommen. 120 × 100 Felder mit Three.js (InstancedMesh je Feldtyp: Gelände, Wasser,
   Wald, Straße, Schiene, Strom, Zonen nach Dichte, Sonderbauten), nur geänderte Felder neu
   zeichnen, Orbit/Pan/Zoom mit Maus und Touch. Eigene Low-Poly-Optik.
   Fertig, wenn eine Beispielstadt flüssig auf Mac und iPad läuft (iPad früh testen).
2. **Bauen** – gebaut (2026-12-10). Werkzeugleiste (Abriss, Straße, Schiene, Strom, W/G/I-Zonen, Polizei,
   Feuerwehr, Park, Stadion, Hafen, Flughafen, Kraftwerke), Vorschau unter dem Zeiger,
   Kosten, Linien ziehen.
3. **Spielsystem** – gebaut (2026-12-10): Budget/Steuern, Nachfrage, Bewertung, Grafiken,
   deutsche Meldungen, Tempo/Pause, Katastrophen, Szenarien, Karte erzeugen.
4. **Leben** – gebaut (2026-12-10): Fahrzeuge, Schiffe, Flugzeug, Hubschrauber, Tornado,
   Monster in 3D; Rauch, Feuer, Tag/Nacht, Geräusche; Einblendungen für Verkehr,
   Kriminalität, Verschmutzung, Bodenwert.
5. **Speichern & Extras** – gebaut (2026-12-10): Spielstände im Browser, `.cty`-Import/-Export,
   Screenshot, PWA. Der optionale KI-Berater über Groq ist nicht gebaut: Er braucht einen
   eigenen Server und einen Datenschutz-Absatz zu Groq.
6. **Veröffentlichung:** Repo öffentlich, Dockerfile (nginx), Coolify, Subdomain, Karte unter
   „Spiele“, Abschnitt in der Datenschutzerklärung (ohne Berater: keine Cookies, nur
   localStorage und Cache Storage, siehe README; keine Drittdienste), Cockpit-Tracker, Monitor auf
   status.stephan-kleikamp.de. CSP: `script-src 'self' 'wasm-unsafe-eval'`.
