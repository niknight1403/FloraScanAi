# FloraScan AI (FloraScanAi)

Android-first Expo-App speziell für Cannabispflanzen und Grow-Anfänger:innen. Der Scan-Flow nimmt Gesamtpflanze, Knoten/Stängel und Blattdetail auf, entfernt Bildmetadaten vor dem Upload und zeigt konkrete nächste Schritte samt sichtbarer Begründung, Risiko und Wartebedingungen. Pflanzenprofile, Scans und erledigte Maßnahmen bleiben lokal im SQLite-Journal (Expo Web verwendet einen lokalen AsyncStorage-Fallback).

## Demo ohne API-Credits

Auf dem Scan-Bildschirm **„Beispielanalyse öffnen“** wählen. Die angezeigten Beispielbefunde sind deutlich als Fixture gekennzeichnet und stammen nicht aus echten Fotos. Der Standardprovider ist `mock`. Ohne Server-Key, bei unzuverlässiger Antwort oder wenn Cannabis nicht explizit mit sichtbarer Evidenz bestätigt wird, liefert der Server stattdessen ausschließlich `wait` und bittet um bessere Bilder.

## Lokale Einrichtung

1. Abhängigkeiten installieren: `pnpm install`.
2. Optional `.env.example` als lokale `.env` kopieren und nur serverseitige Provider-Variablen setzen. `.env` wird ignoriert. Für einen Live-Provider wird nur der jeweils passende serverseitige Schlüssel benötigt: `VISION_OPENAI_API_KEY`, `VISION_GEMINI_API_KEY` oder `VISION_OPENROUTER_API_KEY`. `VISION_PROVIDER` kann auf `openai`, `gemini` oder `openrouter` stehen. Niemals einen Key als `EXPO_PUBLIC_*` setzen oder in die App-Einstellungen eintragen.
3. API und Expo getrennt starten, jeweils im Projektordner und in eigenen Terminals:

```bash
pnpm dev:server
pnpm dev:metro
```

Die API lauscht auf Port `3000`, Expo/Metro-Web auf Port `8081`. In einem Manus Mobile-Projekt werden die bereits deklarierten Einträge `api` und `metro` über Webdev gestartet; die Ports bleiben fest.

## Qualitätsprüfungen

```bash
npx expo install --check
pnpm check
pnpm lint
pnpm test
pnpm build
```

Gezielte Analyse-Tests: `pnpm test -- tests/plant-analysis.test.ts`.

## API

`POST /api/analyze-plant` akzeptiert bis zu drei `images`-Dateien in JPEG, PNG oder WebP sowie optionale Multipart-Felder `stage`, `medium`, `strain_type`, `week`, `provider` und `model`. Pro Bild sind maximal 8 MiB zulässig. MIME-Typ und Datei-Signatur, Feld-/Dateianzahl sowie eine IP-basierte Begrenzung werden auf dem Server geprüft. Das gemeinsame Zod-Schema liegt unter `shared/plant-analysis.ts`.

Die Provider-Analyse verwendet Gemini `generateContent` mit JSON-Ausgabe oder OpenAI-kompatible Chat-Completions für OpenAI/OpenRouter. Requests haben ein Zeitlimit und begrenzte Wiederholungen. API-Keys bleiben ausschließlich im Backend-Environment. Ein frei durch den App-Request bestimmbarer Provider-Endpunkt wird nicht akzeptiert; ein optionales `VISION_BASE_URL` ist ausschließlich ein serverseitiger Betreiberwert und sollte auf einen vertrauenswürdigen HTTPS-Provider zeigen.

Cannabis-spezifische Befunde erfordern eine explizite Pflanzenart-Einordnung mit mindestens 80% eigener Modellkonfidenz und sichtbarer Evidenz. Das ist weiterhin nur eine probabilistische KI-Einschätzung, keine garantierte Artbestimmung. Das Geschlecht wird nur bei klar sichtbaren Vorblüten geschätzt: Pistillen für weiblich, Pollensäcke für männlich und beide Evidenzen für intersexuell; passende typisierte Evidenzcodes und mindestens 80% Geschlechtskonfidenz sind erforderlich. Bei fehlender Evidenz, nicht bestätigter Pflanzenart oder unscharfen Knoten lautet das Ergebnis „Nicht bestimmbar“. Ein männlicher oder intersexueller Hinweis fordert zur zusätzlichen Prüfung und vorläufigen Trennung auf; allein aus der KI-Schätzung folgt keine Aussortierempfehlung.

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
