# FloraScan AI

Android-first-App für vorsichtige bildgestützte Pflanzenbeobachtungen und ein lokales Journal. Diese Arbeitskopie erzeugt **keine neuen Demo-Pflanzen oder simulierten Analysen**. Echte Analysen erfordern einen erreichbaren, vom Betreiber konfigurierten Server und einen Live-Vision-Provider.

## Voraussetzungen für echte Analysen

1. Projektabhängigkeiten mit `pnpm install --frozen-lockfile` installieren. Node- und Expo-Kompatibilität anhand des Projekts und `pnpm-lock.yaml` prüfen.
2. Auf dem Server `.env.example` als lokale `.env` verwenden. `VISION_PROVIDER` auf `openai`, `gemini`, `openrouter` oder für einen selbst betriebenen Ollama-Dienst auf `local` setzen. Cloud-API-Schlüssel ausschließlich serverseitig als Secret konfigurieren. Keine Schlüssel in die App oder ins Repository eintragen.
3. `VISION_MODEL` bzw. bei lokaler Inferenz `VISION_LOCAL_MODEL` optional auf ein verfügbares Modell setzen. Server-Allowlisten beachten: Standardmäßig ist nur der konfigurierte Provider und dessen gewähltes bzw. eingebautes Standardmodell freigegeben. Zusätzliche Freigaben über `VISION_ALLOWED_PROVIDERS` und `VISION_ALLOWED_MODELS_OPENAI`, `VISION_ALLOWED_MODELS_GEMINI`, `VISION_ALLOWED_MODELS_OPENROUTER` oder `VISION_ALLOWED_MODELS_LOCAL` sind optional und serverseitig zu kontrollieren.
4. API mit `pnpm dev:server` und Expo mit `pnpm dev:metro` starten. Unter Android bezeichnet `localhost` das Gerät selbst, nicht automatisch den Entwicklungsrechner. Eine vom Gerät erreichbare API-Adresse verwenden; unverschlüsseltes HTTP ist nur für lokale Entwicklungsadressen zugelassen. In der App unter „Setup“ die passende API-Adresse speichern. Für einen entfernten Server ist HTTPS erforderlich.
5. In „Setup“ den Serverstandard wählen oder einen explizit auf dem Server erlaubten Provider/Modell auswählen. Diese Auswahl prüft nicht automatisch, ob die Verbindung, das Modell oder der Schlüssel funktionieren.
6. Im Journal ein eigenes Pflanzenprofil anlegen und im Scan-Tab mindestens ein Foto aufnehmen. Beim Start einer Analyse werden Bilder an den eingestellten Server und gegebenenfalls den Vision-Provider übertragen.

Fehlt die Live-Konfiguration oder ist der Dienst nicht verfügbar, zeigt die App einen **sicheren Wartezustand statt erfundener Befunde**. Ältere `mock`-Serveranfragen erhalten nur einen Fallback; eine von einem älteren Server gelieferte Fixture-Antwort wird im Client nicht als Scanergebnis akzeptiert. Bestehende ältere Demo-Einträge im Journal werden aus Gründen des Datenschutzes und der Datenintegrität nicht automatisch gelöscht und bleiben gekennzeichnet.

## Funktionen und Grenzen

- Bis zu drei Bildwinkel pro Scan; JPEG-Neukodierung ist vorgesehen, um Metadaten vor dem Upload zu entfernen. Eine plattformübergreifende Prüfung der tatsächlichen Metadatenentfernung steht aus.
- Pflanzenprofile, Scans und Maßnahmen werden nativ in SQLite und im Web in AsyncStorage gespeichert. Die dauerhafte Verfügbarkeit referenzierter Bild-URIs nach Cache-Bereinigung oder Neustart ist **nicht nachgewiesen**.
- Neue Profile und Scan-Kontexte verwenden keine geratenen Wachstums-, Sorten-, Medien- oder Wochenwerte. Diese Informationen können freiwillig eingegeben werden; bestehende Werte bleiben unverändert.
- Der Tab „Wissen“ enthält allgemeine Hinweise und externe Quellenlinks. Er ist kein Live-Nachrichtenfeed und kein Mehrnutzerforum.
- Eine KI-Antwort ist probabilistisch; die vorhandenen Schwellen und Evidenzfelder belegen keine unabhängige Kalibrierung. Unsichere Ergebnisse bleiben beim Wartezustand. Keine medizinische oder rechtliche Beratung, keine garantierte Diagnose oder Ertragszusage.
- Web-Journale können durch ausdrücklichen Nutzeraufruf als Rohtext exportiert werden. Die Datei ist unverschlüsselt, kann sensible Daten enthalten und umfasst nicht garantiert Fotos. Es gibt keinen vollständigen automatischen Import-/Wiederherstellungsablauf.

## Sicherheit und Betrieb

`VISION_BASE_URL` ist ein serverseitiger Betreiberwert und muss HTTPS ohne Zugangsdaten, Query oder Fragment verwenden. Provider-Weiterleitungen sind deaktiviert. Die Allowlist ersetzt weder Authentifizierung noch Kostenquoten oder verteiltes Rate-Limiting. Der alte `/manus-storage/*`-Proxy ist standardmäßig deaktiviert; ein ausdrückliches Opt-in ersetzt keine Objektberechtigungsprüfung und kann Starter-Funktionen beeinflussen. Vor einem öffentlichen Livebetrieb Zugriffsschutz, Providerbudget, Proxy, Datenschutz und rechtliche Anforderungen gesondert prüfen.

Web-Journal-Schreibvorgänge werden innerhalb einer App-Instanz serialisiert; sofern Web Locks unterstützt werden, auch zwischen kooperierenden Tabs derselben Origin. Ohne Web Locks oder mit älteren App-Versionen nur einen Tab bearbeiten. Die Schutzmechanismen sind nicht mit realen Browsern abgenommen.

## Stand der Fertigstellung

Der Durchlauf vom 18. Dezember 2026 hat den Scan-Ablauf bis zum sichtbaren Ergebnis lauffähig gemacht: Web-Upload, Loopback-Adressen, Reparatur von Modellantworten, strukturierte Ausgabe mit Schema-Fallback und ein geschärfter Prompt. Was geprüft wurde und was offen bleibt, steht in `FERTIGSTELLUNG_2026-12-18.md`.

## Release 1.1.0

Version 1.1.0 (Android `versionCode` 4) bündelt die Scan-Reparaturen vom 18. Dezember 2026; die Änderungsliste steht in `CHANGELOG.md`. Das GitHub-Release enthält ein Universal-APK für `arm64-v8a` und `armeabi-v7a` sowie den statischen Web-Export. Das APK ist mit dem Debug-Zertifikat signiert (`CN=Android Debug`) und damit zum Testen und für die direkte Installation gedacht, nicht für den Play Store; für spätere Updates muss derselbe Signaturschlüssel erhalten bleiben.

Ab 1.1.0 baut `.github/workflows/flora-release.yml` das Release reproduzierbar: Bei einem Tag `v*` laufen Prüfungen, Web-Export und Gradle-Release-Build, anschließend werden APK, Web-Export, Prüfsummen und Quellrevision an das GitHub-Release gehängt. Ein manueller Lauf baut nur und legt das Artifact ab.

Lokaler Nachweis für dieses Release: `pnpm check`, `pnpm lint`, `pnpm test` (59 bestanden, 1 übersprungen), `node --experimental-vm-modules --test tests/*.node.mjs` (55 bestanden), `pnpm build`, `expo export --platform web` und `./gradlew :app:assembleRelease` (Expo SDK 58, RN 0.88, compileSdk 37, targetSdk 36, minSdk 24).

## Tests und Prüfungen

Auf einem vernetzten Entwicklungsrechner:

```sh
pnpm install --frozen-lockfile
npx expo install --check
pnpm check
pnpm lint
pnpm test
pnpm build
```

`pnpm build` bündelt den Server; es erstellt kein Android-Release. Die zusätzlichen Offline-Tests benötigen Node 24 und laufen separat von Vitest:

```sh
node --experimental-vm-modules --test tests/offline-*.node.mjs
```

Der Stand vor dem Release wurde offline bearbeitet: kein tatsächlicher Provideraufruf. Für 1.1.0 liegen ein Android-Release-Build und ein Web-Export vor; Details in `CHANGELOG.md` und `FERTIGSTELLUNG_2026-12-18.md`. Details und priorisierte offene Aufgaben stehen in `UMSTELLUNG_ECHTBETRIEB.md`. Frühere Projekt- und Sprintdokumente beschreiben teilweise den historischen Demo-Stand.

## API

`POST /api/analyze-plant` akzeptiert bis zu drei `images`-Dateien in JPEG, PNG oder WebP sowie optionale Multipart-Felder `stage`, `medium`, `strain_type`, `week`, `provider` und `model`. Pro Bild sind maximal 8 MiB zulässig. MIME-Typ und Datei-Signatur, Feld-/Dateianzahl sowie eine IP-basierte Begrenzung werden auf dem Server geprüft. Das gemeinsame Zod-Schema liegt unter `shared/plant-analysis.ts`.

Die Provider-Analyse verwendet Gemini `generateContent` mit JSON-Ausgabe oder OpenAI-kompatible Chat-Completions für OpenAI/OpenRouter. Requests haben ein Zeitlimit und begrenzte Wiederholungen. API-Keys bleiben ausschließlich im Backend-Environment. Ein frei durch den App-Request bestimmbarer Provider-Endpunkt wird nicht akzeptiert; ein optionales `VISION_BASE_URL` ist ausschließlich ein serverseitiger Betreiberwert und sollte auf einen vertrauenswürdigen HTTPS-Provider zeigen.

Cannabis-spezifische Befunde erfordern eine explizite Pflanzenart-Einordnung mit mindestens 80% eigener Modellkonfidenz und sichtbarer Evidenz. Das ist weiterhin nur eine probabilistische KI-Einschätzung, keine garantierte Artbestimmung. Das Geschlecht wird nur bei klar sichtbaren Vorblüten geschätzt: Pistillen für weiblich, Pollensäcke für männlich und beide Evidenzen für intersexuell; passende typisierte Evidenzcodes und mindestens 80% Geschlechtskonfidenz sind erforderlich. Bei fehlender Evidenz, nicht bestätigter Pflanzenart oder unscharfen Knoten lautet das Ergebnis „Nicht bestimmbar“. Ein männlicher oder intersexueller Hinweis fordert zur zusätzlichen Prüfung und vorläufigen Trennung auf; allein aus der KI-Schätzung folgt keine Aussortierempfehlung.

## Community

Der Community-Tab enthält derzeit NRW-/Rechtsquellenkarten und klar als Demo markierte Forumsthemen. Er ist weder ein Live-Newsfeed noch ein echtes Mehrnutzerforum. Konten, serverseitige Free-/Pro-Entitlements und Billing sind ebenfalls noch nicht implementiert.

## Projektstruktur

- `app/`: Expo Router; Scan, Journal, Einstellungen und Pflanzen-Detail.
- `server/plant-analysis/`: multipart API, Provideradapter, Retry, Safe-Fallback.
- `shared/`: gemeinsam genutzte Zod-Verträge und Demo-Fixture.
- `lib/journal-store.ts`: SQLite plus lokaler Browser-Fallback.
- `requirements.md`, `architecture.md`: konsolidierte Anforderungen und Design-/Systemarchitektur.

## Hinweis

Die Bildausgabe ist probabilistisch, keine medizinische Beratung und keine Garantie für Diagnose oder Ertrag. Kultivierungsmaßnahmen nur unter Beachtung der örtlich geltenden Gesetze durchführen. Nutzerfotos werden erst nach explizitem Scan-Aufruf übertragen; die Aufnahme wird lokal als JPEG neu kodiert, um EXIF-Metadaten zu entfernen.

## Fotoanalyse ohne Cloud-Schlüssel

Auf dem Rechner des FloraScan-Servers muss ein lokaler Bilddienst unter `http://127.0.0.1:11434/v1/chat/completions` laufen. Er muss Bilddaten als Data-URL und JSON-Antworten unterstützen. Mit installiertem Ollama den Dienst starten und das Modell einmalig mit `ollama pull gemma3:4b` herunterladen. Der Download benötigt Speicherplatz und Netzwerkvolumen.

Den API-Server mit `VISION_PROVIDER=local VISION_LOCAL_MODEL=gemma3:4b pnpm dev:server` starten. Unter Einstellungen die erreichbare FloraScan-API-Adresse und „Lokal am Server“ wählen und speichern. Für die installierte App eine geschützte HTTPS-Verbindung verwenden. Den Modellport nicht öffentlich freigeben. Die Fotos verlassen das Telefon und werden auf dem eigenen Server verarbeitet. Die lokale Route folgt keinen Weiterleitungen und wechselt bei Fehlern nicht zu einem Cloud-Dienst.

Für die Abnahme Gesamtansicht und scharfe Nahaufnahme eines Knotens derselben Pflanze verwenden. Schätzungen anhand unabhängig bestimmter Referenzbilder prüfen. Bei unklaren Vorblüten muss die Einschätzung offen bleiben. Die automatisierten Schnittstellentests prüfen keine botanische Trefferquote.

### Live-Prüfung mit eigenen Referenzfotos

Bei laufendem lokalem Modell prüft `pnpm exec tsx scripts/check-local-vision.ts female bild1.jpg male bild2.jpg` den vollständigen HTTP-Upload über einen temporären Server auf dem eigenen Rechner. Pro Bild das erwartete Ergebnis voranstellen (`female`, `male`, `intersex` oder `undetermined`). Nur unabhängig bestätigte Fotos verwenden. Die Modellanfrage enthält weder Dateinamen noch Sollwerte. Das Skript meldet Abweichungen, fehlende Empfehlungen und Ersatzergebnisse mit einem Fehlercode. Es prüft die technische Verarbeitung und die Übereinstimmung mit den Sollwerten. Die inhaltliche Qualität der Empfehlungen separat beurteilen.

Für langsame lokale CPU-Analysen gilt eine Frist von fünf Minuten je Scan. Bei Zeitüberschreitung wird der lokale Auftrag nicht erneut gesendet. Ein vorgeschalteter Proxy muss lange Anfragen erlauben.

### Cannabis-Fotoanalyse und Schnittprüfung

Der Scan betrachtet Art und Phase, sichtbare Stresszeichen und mögliche
Schnittstellen getrennt. Das konfigurierte Bildmodell erzeugt diese Hinweise
in einer Anfrage; die App simuliert keine weiteren Modellagenten. Der Server
prüft Schnittvorschläge anschließend mit festen Regeln. Er zeigt höchstens
einen Vorschlag, nur bei ausreichend sicherer Einschätzung in der
Wachstumsphase ohne erkennbaren Stress und nur mit Bezug auf zwei tatsächlich
übermittelte Aufnahmen derselben Stelle. Die Fotoreferenzen stammen vom Modell
und sind keine unabhängige Bestätigung oder automatische Bildmarkierung.

Nimm eine Übersicht, eine Nahaufnahme der Knoten/Vorblüten und ein Bild
auffälliger Blätter auf. Für eine Schnittprüfung sollte die betreffende Stelle
in zwei Aufnahmen wiederzufinden sein. Ohne eindeutige Stelle gilt: vorerst
nichts schneiden. Ein Bildscore ist keine Diagnose und ersetzt keine Prüfung
an der Pflanze. Für die Bildanalyse muss weiterhin ein Vision-Anbieter
eingerichtet sein. Neue Clients fordern das zusätzliche Profil an; bestehende
Clients erhalten das bisherige Antwortformat.

### Android per USB verbinden (ohne öffentliches Hosting)

Auf deinem Rechner sind Node.js/Corepack, Android Platform Tools (`adb`) und ein
lokaler Ollama-Dienst nötig. Verbinde dein Android-Gerät per USB, aktiviere
USB-Debugging für deinen eigenen Rechner und bestätige den Verbindungsdialog.
Installiere ein bildfähiges Modell, etwa mit `ollama pull gemma3:4b`. Dann im
Repository:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm local:android
```

Der lokale Start prüft ADB und die gemeldete Bildfähigkeit des Modells, startet
die FloraScan-API ausschließlich auf Loopback und richtet die USB-Weiterleitung
ein, ohne vorhandene Portzuordnungen zu überschreiben. Erst danach in der App
unter **Setup → Serveradresse** `http://127.0.0.1:3000` eingeben, den
Server-Standard wählen, die Verbindung prüfen und speichern. Rechner, Server
und USB-Verbindung müssen beim Scan aktiv sein. Die Erreichbarkeitsprüfung
sendet keine Fotos und ist kein Nachweis der Erkennungsqualität.

## Private Fotogalerie

Unter **Galerie → Fotos hinzufügen** können bis zu 16 Bilder gemeinsam ausgewählt werden.
Die App speichert verkleinerte JPEG-Kopien im lokalen App-Speicher, keine Foto-URIs aus einem temporären Cache.
Der Import verschickt keine Fotos und startet keine Analyse. Für eine Serveranalyse den Scan-Tab und dessen bewusste Upload-Aktion verwenden.

## 10-Sekunden-Live-Scan

Im Scan-Tab einen Aufnahmewinkel wählen und **10-Sekunden-Live-Scan** starten.
Die App bewertet während der Kameravorschau in kurzen Abständen kleine Einzelbilder.
Pfeile und Hinweise im Sucher reagieren auf erkennbare grüne Bildbereiche und helfen
beim Zentrieren und Einrahmen. Das ist keine KI-Pflanzenerkennung oder Messung
des realen Abstands; grüner Hintergrund, Licht und Bildausschnitt beeinflussen das Ergebnis.
Nach 10 Sekunden übernimmt die App das am besten bewertete passende Einzelbild für
den gewählten Winkel. Sonst bleiben vorhandene Bilder unverändert. Abbruch und
Verlassen des Tabs übernehmen kein Bild. Die App speichert kein Video, nimmt
keinen Ton auf und sendet nichts, bis man separat **Fotos analysieren** antippt.
