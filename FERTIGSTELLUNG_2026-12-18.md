# Fertigstellung 18. Dezember 2026

Arbeitsstand auf Basis von `bcac57c` (Merge PR #1). Ziel war ein tatsächlich lauffähiger Echtbetrieb ohne Cloud-Schlüssel: lokaler Vision-Dienst auf dem Server, App-Scan vom Foto bis zum Ergebnis.

## Behoben

1. **Web-Scan wurde nie übertragen** (`lib/plant-analysis-api.ts`): Im Browser wurden Fotos als `{uri,name,type}`-Objekt an `FormData` gehängt. Browser senden das als Textfeld, der Server antwortete mit `400 images_required`. Web-Aufrufe senden jetzt echte `Blob`-Teile; native Aufrufe bleiben unverändert.
2. **Loopback-HTTP war in Release-Builds gesperrt** (`lib/api-url.ts`): `http://localhost:3000`, `127.0.0.1` und `10.0.2.2` (Android-Emulator) sind wieder erlaubt, alle anderen Hosts bleiben HTTPS-only.
3. **Modellantworten wurden verworfen** (`shared/plant-analysis.ts`): Neuer `coerceProviderAnalysis` repariert typische Modellfehler (Enum-Unionen wie `"seedling|veg|flower"`, Zahlen als String, einzelne statt mehrzeilige Schritte, leere Funde) und verwirft ungültige Empfehlungen, statt die ganze Antwort zu verwerfen. Zusätzlich `PLANT_ANALYSIS_JSON_SCHEMA` für strukturierte Ausgabe.
4. **Falscher Fallback-Grund**: Ein bereits sicherer Wartezustand wurde von der Identitätsprüfung umformuliert. Jetzt bleibt der konkrete Grund (z. B. „zu unsicher“) erhalten.
5. **Strukturierte Ausgabe** (`server/plant-analysis/vision-adapter.ts`): Der Adapter fordert zuerst `response_format: json_schema`, fällt bei Ablehnung durch den Provider auf `json_object` zurück. `temperature: 0` für reproduzierbare Ergebnisse.
6. **Prompt geschärft**: Wachstumsphase wird aus der sichtbaren Struktur abgeleitet (Sämling/Wachstum/Blüte) statt aus fehlendem Kontext; Enum-Felder sind als „one of …“ formuliert; Antworten in der Du-Form. Vorher lieferte das lokale Modell ohne Stage-Kontext `unknown` und damit immer den Wartezustand.
7. **Diagnose**: `[vision] analyze`, `[vision] provider output rejected` (mit Rohantwort) und `[vision] downgraded to safe fallback` protokollieren, warum ein Ergebnis verworfen wurde.

## Tests

- `tests/provider-output.test.ts` (neu): Reparatur von Modellausgaben, unbrauchbare Nutzlast, lokale Modell-Allowlist, Schema-zu-JSON-Fallback.
- `tests/plant-analysis.test.ts`: Loopback-Endpunkte, spezifischer Fallback-Grund.
- `tests/offline-adapter.node.mjs`: Stub um die neuen Exporte ergänzt.

Ergebnis: `pnpm test` 59 bestanden (1 übersprungen), `node --experimental-vm-modules --test tests/*.node.mjs` 55 bestanden, `pnpm check`, `pnpm lint`, `pnpm build` ohne Fehler.

## Laufzeitprüfung

- API mit `VISION_PROVIDER=local VISION_LOCAL_MODEL=gemma3:4b`: `POST /api/analyze-plant` liefert `mode: live`, Cannabis 0,8–0,95, Wachstumsphase `veg`.
- Web-Build (`expo export --platform web`) im Browser durchgespielt: Pflanzenprofil anlegen, Foto aus der Galerie, Analyse, Ergebnis mit Gesundheit 75 und 85 % Bildkonfidenz. Der Upload enthält genau ein JPEG (223 KB).
- Für den Web-Aufruf muss der Server den Origin kennen: `EXPO_WEB_PREVIEW_URL=http://localhost:8091 node dist/index.js`.

## Offen

- Der statische Web-Export (`web.output: "static"`) meldet beim Hydrieren `React error #418`. Ursache ist die Vorab-Renderung durch Expo Router zusammen mit den zur Laufzeit eingefügten Styles von react-native-web; die Seite rendert danach vollständig im Client, Funktion ist nicht betroffen. Wer die Meldung loswerden will, setzt `web.output` auf `"single"` (SPA) und braucht dafür eine Rewrite-Regel auf dem Hosting.
- Die Trefferquote von `gemma3:4b` ist begrenzt und modellabhängig. Ohne Stage-Kontext ist die Antwort weniger stabil als mit gewählter Phase. Ein größeres Vision-Modell verbessert das, ohne Codeänderung über `VISION_LOCAL_MODEL`.
- Konten, Entitlements, Billing, NRW-Feed und Forum bleiben offen, siehe `remaining-work-estimates.md`.
