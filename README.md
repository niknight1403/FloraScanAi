# FloraScan AI

Android-first-App für vorsichtige bildgestützte Pflanzenbeobachtungen und ein lokales Journal. Diese Arbeitskopie erzeugt **keine neuen Demo-Pflanzen oder simulierten Analysen**. Echte Analysen erfordern einen erreichbaren, vom Betreiber konfigurierten Server und einen Live-Vision-Provider.

## Voraussetzungen für echte Analysen

1. Projektabhängigkeiten mit `pnpm install --frozen-lockfile` installieren. Node- und Expo-Kompatibilität anhand des Projekts und `pnpm-lock.yaml` prüfen.
2. Auf dem Server `.env.example` als lokale `.env` verwenden. `VISION_PROVIDER` auf den tatsächlich gewählten Anbieter `openai`, `gemini` oder `openrouter` setzen und dessen `VISION_OPENAI_API_KEY`, `VISION_GEMINI_API_KEY` bzw. `VISION_OPENROUTER_API_KEY` ausschließlich serverseitig als Secret konfigurieren. Keine Schlüssel in die App oder ins Repository eintragen.
3. `VISION_MODEL` optional auf ein beim Anbieter verfügbares Modell setzen. Server-Allowlisten beachten: Standardmäßig ist nur der konfigurierte Provider und dessen gewähltes bzw. eingebautes Standardmodell freigegeben. Zusätzliche Freigaben über `VISION_ALLOWED_PROVIDERS` und `VISION_ALLOWED_MODELS_OPENAI`, `VISION_ALLOWED_MODELS_GEMINI`, `VISION_ALLOWED_MODELS_OPENROUTER` sind optional und serverseitig zu kontrollieren.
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

Diese Arbeitskopie wurde offline bearbeitet: kein pnpm, keine Projektabhängigkeiten, kein tatsächlicher Provideraufruf und kein Android-/Browser-Laufzeittest. Details und priorisierte offene Aufgaben stehen in `UMSTELLUNG_ECHTBETRIEB.md`. Frühere Projekt- und Sprintdokumente beschreiben teilweise den historischen Demo-Stand.
