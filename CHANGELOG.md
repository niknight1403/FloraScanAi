# Änderungen

## 1.1.1 — Release-Kandidat

- Live-Kamera pausiert bei Tabwechsel und im Hintergrund.
- Fehler beim Scan verwerfen die aufgenommenen Fotos nicht. Der Server-Verbindungscheck hilft beim Einrichten.
- Lokale Bildanalyse erhält mehr Zeit für CPU-basierte Vision-Modelle.
- Android-Freigabe verlangt die hinterlegte Signatur; vorhandene Releases werden nicht überschrieben.

## 1.1.0 — 18. Dezember 2026

Erste veröffentlichte Version. Schwerpunkt: der Scan-Ablauf funktioniert vom Foto bis zum sichtbaren Ergebnis, auch im Web und ohne Cloud-Schlüssel.

### Behoben

- **Web-Scan übertrug keine Bilder** (`lib/plant-analysis-api.ts`): Im Browser wurden Fotos als `{uri,name,type}` an `FormData` gehängt, was als Textfeld ankommt. Web-Aufrufe senden jetzt echte `Blob`-Teile; native Aufrufe bleiben unverändert.
- **Loopback-HTTP war in Release-Builds gesperrt** (`lib/api-url.ts`): `localhost`, `127.0.0.1`, `[::1]` und `10.0.2.2` (Android-Emulator) sind wieder über HTTP erreichbar, alle anderen Hosts bleiben HTTPS-only.
- **Gültige Modellantworten wurden verworfen** (`shared/plant-analysis.ts`): `coerceProviderAnalysis` repariert typische Modellfehler (Enum-Unionen wie `"seedling|veg|flower"`, Zahlen als String, einzeilige statt mehrzeilige Schritte, leere Funde) und verwirft nur ungültige Empfehlungen statt der ganzen Antwort.
- **Fallback-Grund wurde überschrieben**: Ein bereits sicherer Wartezustand behält jetzt seinen konkreten Grund (z. B. „zu unsicher“).

### Neu

- `PLANT_ANALYSIS_JSON_SCHEMA` für strukturierte Modellausgabe.
- Der Vision-Adapter fordert `response_format: json_schema` und fällt bei Provider-Ablehnung auf `json_object` zurück; `temperature: 0` für reproduzierbare Ergebnisse.
- Diagnose-Logs `[vision] analyze`, `[vision] provider output rejected` (mit Rohantwort) und `[vision] downgraded to safe fallback`.
- Geschärfter Prompt: Wachstumsphase aus der sichtbaren Struktur (Sämling/Wachstum/Blüte), Enum-Felder als „one of …“, Antworten in der Du-Form.
- `tests/provider-output.test.ts` (Ausgabereparatur, unbrauchbare Nutzlast, lokale Modell-Allowlist, Schema-zu-JSON-Fallback).

### Geprüft

`pnpm test` 59 bestanden (1 übersprungen), `node --experimental-vm-modules --test tests/*.node.mjs` 55 bestanden, `pnpm check`, `pnpm lint`, `pnpm build` und `expo export --platform web` ohne Fehler. Details und offene Punkte: `FERTIGSTELLUNG_2026-12-18.md`.

### Hinweis zum Android-Build

Das APK im GitHub-Release ist ein Release-Build mit Debug-Zertifikat (`CN=Android Debug`), gedacht zum Testen und für direkte Installation. Für eine Store-Veröffentlichung ist ein eigener Upload-Key nötig; ein Wechsel des Zertifikats verhindert später das Update über eine bereits installierte App.
