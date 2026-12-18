# Umstellung auf echte Analysen – Stand der Offline-Arbeitskopie

## Umgesetzt
- Neuer Web- und nativer Journalspeicher beginnt leer; es werden keine Demo-Pflanzen oder Demo-Scans angelegt. Vorhandene Journale einschließlich früherer Demo-Einträge bleiben unverändert erhalten.
- Demo-Schaltfläche und Mock-Auswahl wurden aus den aktiven Scan- und Einstellungsansichten entfernt. Alte lokale Mock-Einstellungen werden beim Lesen auf `server` umgestellt, ohne die gespeicherten Rohdaten zu überschreiben.
- Der Client sendet bei `server` keine erfundene Provider- oder Modell-ID. Alte Server-Fixture-Antworten werden in einen sicheren Wartezustand umgewandelt.
- Der serverseitige Kompatibilitätswert `mock` liefert keine Fixture-Befunde, sondern nur einen sicheren Fallback, wenn kein Live-Provider konfiguriert ist.
- Das Demo-Forum wurde aus der Benutzeroberfläche entfernt. Vorhandene externe Quellenlinks bleiben als Quellenliste; weder Forum noch Live-News werden behauptet.
- Neue Scan-Kontexte und Pflanzenprofile enthalten keine geratenen Wachstums-, Sorten-, Medien- oder Wochenwerte; Profileingaben sind optional. Alte Journaldaten werden nicht migriert oder entfernt.
- Die in einer früheren Arbeitskopie verbliebene ungültige `settings`-Referenz im Scan-Header wurde beseitigt. Der Header behauptet keine ungeprüfte Betriebsbereitschaft.

## Was bewusst nicht erfunden wurde
Eine echte KI-Analyse setzt vom Betreiber gewählte Infrastruktur, einen Anbieterzugang, eine erreichbare URL und ein serverseitig hinterlegtes Secret voraus. Diese wurden nicht vorgegeben, beschafft oder getestet. Ein Fallback ist keine simulierte Analyse und keine Aussage über eine Pflanze. Test-Fixtures und Testdoubles bleiben ausschließlich für die Qualitätssicherung im Repository; alte gespeicherte Demo-Einträge werden aus Gründen des Datenbestands nicht automatisch entfernt.

## Tatsächliche Prüfungen
- 54 separate Node-Offline-Tests bestanden. Sie verwenden teilweise Testdoubles für React Native, SQLite, Netzwerk und Validierung. Kein echter Provider wurde kontaktiert.
- JavaScript-/TypeScript-/TSX-Syntax wurde mit lokal vorhandenem esbuild transformiert. Server, Scan, Journal, Einstellungen, Wissen und Pflanzendetail wurden außerdem mit extern belassenen Paketen probeweise gebündelt, um lokale Imports zu prüfen. Dies ist **kein** Typecheck, keine vollständige Integration und kein UI-Test.
- `pnpm install`, die bestehende Vitest-Suite, Expo-Prüfung, Lint, Typecheck, Server- und Android-Build sowie reale Browser-/Gerätetests konnten ohne Netzwerk, pnpm und Projektabhängigkeiten nicht ausgeführt werden.

## Offene Blocker für die Zusage „alles funktioniert“
1. Live-Anbieter, Modell, Kostenrahmen und Deployment wählen; Anbieterzugang als Server-Secret einrichten. Keine Schlüssel in den Chat schicken.
2. Netzfähige Entwicklungsumgebung mit Projektabhängigkeiten bereitstellen; Typecheck, bestehende Tests, Build und reale Providerintegration durchführen und Fehler beheben.
3. Persistenz und Berechtigungen für Fotos auf echten Android-Geräten und im Browser testen und gegebenenfalls eine dauerhafte Bildablage entwickeln. EXIF-Entfernung anhand echter Dateien nachweisen.
4. Öffentlichen Betrieb durch Authentifizierung, serverseitige Quoten, Budgetkontrolle, geeignete Proxy-Konfiguration und Datenschutzkonzept absichern. Bestehende Modell-Allowlist allein genügt nicht.
5. Web-Locks-Fallback, SQLite-Journal, manuelle Sicherung, Barrierefreiheit, Datenschutz- und Quellenlinks praktisch testen. Rechtslage und Store-Anforderungen fachlich prüfen.

Die anderen Berichte im Projekt sind historische Zwischenstände, soweit sie noch Mock-Ausgaben oder Beispielansichten beschreiben. Aktueller Einstieg: `README.md` und dieses Dokument.
