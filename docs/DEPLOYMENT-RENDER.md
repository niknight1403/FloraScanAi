# Live-Betrieb: FloraScan API auf Render

Stand: 19. Dezember 2026

Die App braucht eine vom Telefon aus erreichbare API. `http://localhost:3000` zeigt auf dem
Android-Gerät auf das Gerät selbst, deshalb schlug die Serverprüfung in der App fehl. Die API läuft
jetzt öffentlich über HTTPS:

**Basis-URL: `https://florascan-api-se8p.onrender.com`**

Diese Adresse in der App unter **Setup → Server-URL** eintragen (ohne `/api`-Suffix) und
„Verbindung prüfen" tippen. Danach liefert „Server erreichbar" grün.

## Render-Dienst

| Feld | Wert |
| --- | --- |
| Dienst | `florascan-api` (`srv-dcitk6mq1p3s73ej9em0`) |
| Region | Frankfurt |
| Plan | Free |
| Repo / Branch | `niknight1403/FloraScanAi` / `main` |
| Build | `pnpm install --frozen-lockfile --prod=false && pnpm build` |
| Start | `node dist/index.js` |
| Health-Check | `/api/health` |
| Dashboard | https://dashboard.render.com/web/srv-dcitk6mq1p3s73ej9em0 |

`corepack enable` schlägt auf dem Render-Image fehl (`EROFS: read-only file system, unlink
'/usr/bin/pnpm'`). Das Image bringt bereits pnpm 9.12.0 mit, deshalb ruft der Build `pnpm` direkt auf.

### Umgebungsvariablen

| Variable | Zweck |
| --- | --- |
| `VISION_PROVIDER=gemini` | Live-Provider |
| `VISION_MODEL=gemini-3.5-flash-lite` | schnell genug für das 45-Sekunden-Limit des Adapters |
| `VISION_GEMINI_API_KEY` | Google-API-Schlüssel, nur serverseitig |
| `VISION_ALLOWED_PROVIDERS=gemini` | Allowlist |
| `NODE_ENV=production` | Produktionsmodus |

Render ersetzt bei `PUT /v1/services/{id}/env-vars` die **komplette** Liste. Variablen immer erst
lesen, dann mergen und die vollständige Liste zurückschreiben.

## Warum nicht `gemini-2.5-flash`

Google hat das Modell für neue Schlüssel abgeschaltet; die API antwortet mit
`404 ... no longer available to new users`. Der eingebaute Standard in
`server/plant-analysis/vision-policy.ts` ist deshalb `gemini-3.5-flash-lite`.

`gemini-3.5-flash` (ohne `-lite`) antwortet brauchbar, braucht aber rund 57 Sekunden für den
Scan-Prompt und läuft damit in das 45-Sekunden-Limit des Adapters. Über `VISION_TIMEOUT_MS`
(5000–300000 ms) lässt sich das Limit anheben, wenn ein langsameres Modell gewünscht ist.

## Aufwachen verhindern

Render schläft den Free-Dienst nach etwa 15 Minuten ohne Anfrage ein. Ein Kaltstart dauert deutlich
länger als die 8 Sekunden, die die Serverprüfung in der App abwartet. Deshalb pingt der Workflow
**FloraScan API Keep-Alive** alle 10 Minuten `GET /api/health` über die Backend-Funktion
`florascanKeepAlive`. Ohne diesen Ping erscheint die erste Prüfung nach einer Pause als
„Serverprüfung fehlgeschlagen"; ein zweiter Versuch weckt den Dienst.

## Prüfen

```bash
curl -s https://florascan-api-se8p.onrender.com/api/health
# {"ok":true,"timestamp":...}

curl -s -X POST https://florascan-api-se8p.onrender.com/api/analyze-plant \
  -F "images=@pflanze.jpg;type=image/jpeg" -F "stage=veg"
```

Eine echte Analyse antwortet mit `"mode":"live"` und dem Header `x-analysis-mode: live`. Kommt
`"mode":"safe_fallback"` zurück, fehlt die Live-Konfiguration, das Modell ist nicht erreichbar oder
die Modellantwort verletzt die Guardrails. Die Serverlogs zeigen dann `[vision] analyze ...` gefolgt
von `[vision] gemini analysis failed: vision_provider_<code>` oder `provider output rejected`.

## Grenzen

- Der Endpunkt ist öffentlich und nicht authentifiziert. Wer die URL kennt, kann Anfragen stellen und
  das Provider-Kontingent verbrauchen. Es gibt ein Ratenlimit von 8 Anfragen pro Minute und IP sowie
  maximal 4 gleichzeitige Analysen, aber keine Kostenbremse.
- Der Gemini-Schlüssel hängt am Free Tier. Dort gilt ein Tageskontingent von etwa 20 Anfragen pro
  Modell und Projekt; danach antwortet die API mit `429 RESOURCE_EXHAUSTED`. Für mehr Volumen ist ein
  Schlüssel mit Abrechnung nötig.
- Für einen Build mit eingebauter Serveradresse `EXPO_PUBLIC_API_BASE_URL` setzen. Ohne diese Variable
  verwendet `app.config.ts` die oben genannte Live-Adresse als Standard.
