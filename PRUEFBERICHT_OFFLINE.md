> Hinweis: Historischer Zwischenstand. Für die aktuelle Umstellung ohne Demoausgaben siehe `README.md` und `UMSTELLUNG_ECHTBETRIEB.md`.

# FloraScan AI – Prüfbericht zur ZIP-Arbeitskopie

## Grundlage und Grenzen
Grundlage ist das vom Nutzer bereitgestellte Archiv `FloraScanAi-source-2026-12-18.zip`, SHA-256 `08153f436bc3b13c542dbdd7dbc4a735861857c1417119e38696b76712fbf206`. Das ZIP enthält keine Git-Metadaten oder node_modules. Branch, Commit-Zugehörigkeit und nicht eingecheckte Änderungen lassen sich daher daraus nicht belegen. Auf GitHub wurde zuvor main mit Commit 13df5cc angezeigt; ein vollständiger Bytevergleich mit diesem Commit wurde nicht durchgeführt.

Die Dateistruktur wurde inventarisiert und die JS-/TS-/TSX-Quelldateien mit einem lokal vorhandenen esbuild syntaktisch transformiert (kein Typecheck oder Bundle). Inhaltlich wurden vor allem Dokumentation, Projektkonfiguration, Journal, Scan-/Journal-/Ergebnis- und Community-Ansichten, Shared-Analysevertrag, Analyse-Route, Vision-Adapter, Servereinstieg sowie verfügbare Tests untersucht. Dies ist kein vollständiges manuelles Audit jeder Datei und Abhängigkeit. Bilddateien wurden auf Format und Abmessungen geprüft, nicht visuell oder hinsichtlich ihrer Lizenz.

## Architektur und Status
- Expo Router / React Native / TypeScript mit Scan, lokalem Journal, Einstellungen und Community-Vorschau; Konfiguration in `package.json` und `app.config.ts`.
- `app/(tabs)/index.tsx`: Aufnahme oder Import, JPEG-Neukodierung und expliziter Analyseaufruf; `lib/plant-analysis-api.ts` sendet Bilder und Kontext als Multipart.
- `server/plant-analysis/routes.ts`: Express-Route mit maximal drei Bildern zu je 8 MiB, MIME-/Signaturprüfung, IP-Zeitfenster und vier parallelen Analysen pro Prozess. `vision-adapter.ts`: Provider mit Timeout, Wiederholung, begrenztem Antwortkörper und Fallback. `shared/plant-analysis.ts`: Zod-Schema und konservative Guardrails. Diese Schwellen sind keine unabhängig validierten Wahrscheinlichkeiten.
- `lib/journal-store.ts`: SQLite nativ, Web-AsyncStorage; Fotos werden als URIs referenziert. Bestehende Lebensdauer dieser URIs ist nicht empirisch geprüft.
- Das Forum wird in der UI als Beispiel gekennzeichnet. Vollständige FloraScan-Konten, serverseitige Free-/Pro-Entitlements, Abrechnung und ein Live-Forum sind laut Anforderungen nicht fertig. Es existiert zugleich Starter-OAuth-/tRPC-Code: dessen Existenz belegt keine fertige Produkt-Authentifizierung.

## Bestätigte Befunde und Status
### P0: Journal-Daten
1. **Behoben, eingeschränkt geprüft:** Das ursprüngliche `lib/journal-store.ts` schrieb bei ungültigem oder leerem Web-Journalinhalt Demo-Daten über den ursprünglichen Speicherwert. Jetzt wird nur beim erstmaligen Initialisieren bei fehlendem Schlüssel ein Seed erzeugt; sonst bleibt das Original erhalten und das Journal meldet einen Fehler. Web-Rohdaten können ausdrücklich unverschlüsselt exportiert werden; automatische Wiederherstellung und vollständiger Fotobackup fehlen.
2. **Behoben, eingeschränkt geprüft:** Zuvor konnte beim Speichern eines neuen Profils, Scans oder Maßnahmenstatus eine nur zur Anzeige normalisierte Altanalyse zurückgeschrieben und dadurch verändert werden. Die drei Schreibpfade verwenden jetzt die ursprünglichen Werte; die Sicherheitsnormalisierung für Leseansichten bleibt erhalten.
3. **Teilweise behoben, mit Testdoubles geprüft:** Schreibvorgänge einer JavaScript-Instanz werden serialisiert; bei vorhandener Web-Locks-API werden auch kooperierende Tabs derselben Origin für Initialisierung und Schreibvorgänge koordiniert. Ohne Web Locks oder bei älteren App-Versionen kein zuverlässiger Mehrtab-Schutz. Reale Browser-, Mehrtab- und Absturztests fehlen.
4. **Offen:** Native Foto-URIs und Web-Bilder können von Cache-/Browser-Lebenszyklen abhängen. Persistenz, Speicherplatz, fehlende Dateien, Löschung und Migration auf echten Geräten testen.

### P0: Öffentlicher Server
5. **Teilweise behoben:** Eine serverseitige Provider-/Modell-Allowlist begrenzt nun Clientwünsche; Route und Policy wurden mit Testdoubles geprüft. Das ändert die Kompatibilität: andere Modelle und Provider müssen serverseitig freigegeben werden. **Offen:** Keine ausreichende Nutzerauthentifizierung oder belastbare Nutzer-/Kostenquoten; prozesslokales IP-Rate-Limit ist kein ausreichender Schutz gegen verteilte Nutzung. Ohne weitere Maßnahmen keine öffentliche Live-Konfiguration mit kostenpflichtigem Schlüssel einsetzen.
6. **Standardmäßig deaktiviert:** Der Starter-Storage-Proxy wird nur mit explizitem Opt-in registriert. Seine Route enthält keine sichtbare Benutzer-/Objektberechtigungsprüfung. Vor einer Aktivierung Zugriffspfad und Berechtigungen prüfen; bestimmte Starter-Bildfunktionen können ohne Proxy-Route nicht funktionieren. Ein Opt-in allein ist keine Sicherheitsmaßnahme.
7. **Teilweise behoben:** `VISION_BASE_URL` muss HTTPS ohne Zugangsdaten, Query und Fragment verwenden; automatische Weiterleitungen sind deaktiviert. Tests verwenden simulierte Provider. Betreiber müssen weiterhin selbst einen vertrauenswürdigen Endpunkt auswählen und Schlüssel schützen.

### P1: Anzeige und Zuverlässigkeit
8. **Behoben, eingeschränkt geprüft:** Der Fallback-Score 50 wurde in der Journalübersicht als Gesundheitswert dargestellt. `lib/analysis-display.ts` kennzeichnet Demo und unsichere Ergebnisse; nur ausreichend gestützte Live-Ergebnisse zeigen einen Score. Ergebnisansicht hatte bereits eine ähnliche Unsicherheitsprüfung. Keine Behauptung einer Diagnosequalität.
9. **Behoben, syntaxgeprüft:** Ein Fehler beim Speichern des Scans war nach dem Wechsel zur Ergebnisansicht nicht sichtbar. Die Meldung ist jetzt dort eingebunden; ein gespeicherter Erledigt-Status wird erst nach erfolgreicher Schreiboperation angezeigt. Ein UI-/Gerätetest steht aus.
10. **Teilweise behoben:** Client-Vorbereitung, Upload und Antwortlesen sind durch ein 150-Sekunden-Zeitlimit mit Abort-Signal begrenzt; Fehler führen zum sicheren Fallback. Simulierte Tests prüfen Zeitlimit und Signalweitergabe. **Offen:** Ein Client-Abbruch beendet keine bereits gestartete Provider-Anfrage auf dem Server und verhindert keine bereits angefallenen Kosten; kein Gerätetest.
11. **Offen:** EXIF-Entfernung ist durch Neukodierung beabsichtigt, aber nicht mit Bilddateien und auf allen Plattformen überprüft. Keine pauschale Garantie aussprechen, bevor diese Tests durchgeführt sind.
12. **Offen:** Expo-Audio-/Video-Plugins, Android-Berechtigungen und Starter-OAuth auf tatsächlichen Bedarf, Berechtigungen und Privacy-Folgen prüfen. Der Starter-Storage-Proxy ist standardmäßig deaktiviert; übrige Funktionen wurden nicht pauschal entfernt.

## Änderungen
- `lib/journal-store.ts`: keine automatischen Resets unlesbarer Web-Journale; Wiederholung nach fehlgeschlagener Initialisierung; Originaldaten bei Web-Schreibvorgängen erhalten; optionale Web Locks und expliziter Rohdatenexport.
- `lib/analysis-display.ts`, `app/(tabs)/journal.tsx`: sichere Badges; verständlicher Ladefehler und erneuter Versuch.
- `app/plant/[id].tsx`: Behandlung von Journal-Ladefehlern statt hängender Ladeansicht.
- `app/(tabs)/index.tsx`: Speicherfehler in Ergebnisansicht, abwartende Speicherung des Maßnahmenstatus, aktuelle Profile beim Tabwechsel und ein Hinweis auf die Bildübertragung.
- `lib/plant-analysis-api.ts`: Mock wird lokal ohne Fotoupload erzeugt; Live-Scan lädt aktuelle Einstellungen.
- `lib/app-settings.ts`, `app/(tabs)/settings.tsx`: URL-Validierung und sichtbare Speicherfehler.
- `lib/request-timeout.ts`, `lib/plant-analysis-api.ts`: zeitlich begrenzte Client-Anfrage mit Abbruchsignal; Serverarbeit wird dadurch nicht garantiert beendet.
- `tests/offline-journal.node.mjs`, `tests/offline-display.node.mjs`: neue Tests mit Node 24; bestehende Vitest-Suite unverändert.
- `server/plant-analysis/vision-policy.ts`, `provider-url.ts`, `vision-adapter.ts`, `routes.ts`: Serverfreigaben und Transportbeschränkungen.
- `server/_core/index.ts`, `legacy-feature-policy.ts`: Legacy-Proxy standardmäßig deaktiviert.
- `.env.example`, `README.md`, `AENDERUNGEN_OFFLINE.md`, `PRUEFBERICHT_OFFLINE.md`: Einrichtung, Auswirkungen und Prüfgrenzen.
- Weitere Offline-Tests und `tests/vision-policy.test.ts`; letztere für Vitest vorgesehen, aber hier nicht ausgeführt. `SPRINTBERICHT_10.md` ordnet die zehn weiteren Arbeitspakete ein.

## Tatsächliche Prüfungen
- Sieben der neun neuen Journal-Regressionstests scheiterten auf dem Original-ZIP; zwei waren erfolgreich. Dieselben neun waren nach den Änderungen erfolgreich.
- Vor der zweiten Runde scheiterten beide Tests für gleichzeitige Schreibvorgänge innerhalb einer Instanz; danach bestanden sie. Insgesamt **47/47 Offline-Tests** nach den zehn weiteren Arbeitspaketen, einschließlich Policy-, Route-, Adapter-, Client-Timeout- und Anzeige-Tests mit Testdoubles.
- Journal-Tests laden den tatsächlichen TypeScript-Journalcode, ersetzen aber AsyncStorage, React Native, SQLite und Analysevalidierung durch Testdoubles; sie prüfen kein echtes Browser-/SQLite-Verhalten. Anzeige-Tests prüfen die Hilfsfunktion, nicht das gerenderte UI.
- Node-Syntaxtransformation mit lokalem esbuild: 97 Quelldateien erfolgreich transformiert; das ist weder Typecheck noch vollständiger Build.
- `pnpm install --frozen-lockfile`, `npx expo install --check`, `pnpm check`, `pnpm lint`, `pnpm test` und `pnpm build` konnten mangels pnpm, Paketen und Netzwerk nicht ausgeführt werden. Kein Android-/iOS-/Web-Runtime-, UI-, Provider-, Last- oder Live-Test.
- `pnpm build` ist laut `package.json` ein Server-Bundle, kein Android-Release.

### Offline-Regressionstests erneut ausführen
Mit Node 24 im Projektverzeichnis:

```sh
node --experimental-vm-modules --test tests/offline-*.node.mjs
```

Diese `.node.mjs`-Dateien sind nicht Teil des vorhandenen `pnpm test`-Vitest-Globs und müssen separat ausgeführt werden. Anschließend auf einem vernetzten Entwicklungsrechner die im README genannten Installations- und Qualitätsprüfungen sowie Geräte- und Migrationstests durchführen.

## Roadmap und Entscheidungen
1. Vor öffentlichem Livebetrieb: Zugriffsschutz, echte Quoten und Budgetgrenzen; Storage-Proxy-Autorisierung und Reverse-Proxy-Konfiguration prüfen. Die vorhandene Modellfreigabe allein reicht nicht aus.
2. Journal: Web-Locks-Unterstützung auf echten Browsern testen, Mehrtab-Fallback und Wiederherstellung ohne automatischen Reset verbessern; dauerhafte Bildablage mit Migrations- und Geräteprüfungen.
3. UX: Der Scan weist vor Übertragung auf App-Server und mögliche Weiterleitung hin; konkreten Empfänger transparent darstellen sowie Bedienbarkeit/Screenreader und unsichere Zustände auf Android und Web testen.
4. Optionales Konto und Cloud-Sync: nur mit expliziter Einwilligung und ohne automatische Übertragung alter Journale; erst Datenschutz- und Sicherheitskonzept entscheiden.
5. Moderierte Community: Zugang, Altersregeln, Melden/Blockieren und Moderation vor öffentlichem Betrieb. Billing nur nach Entscheidung zu Anbieter, Store-Regeln, Kosten und Rechtsprüfung.
6. Unabhängige Analyse-Evaluation mit rechtmäßig genutzten Bilddaten, geeigneten Referenzurteilen, Unsicherheits- und Fehleranalyse; Modell-Konfidenzen nicht als kalibriert behaupten.

Produkteigentümer-Entscheidungen: Soll der erste Betrieb privat oder öffentlich sein? Welche Provider/Modelle und welches Budget sind zulässig? Muss Journalsynchronisierung überhaupt erfolgen? Welche Plattformen sind Release-Pflicht? Welche Wiederherstellungs-/Exportfunktion ist gewünscht?
