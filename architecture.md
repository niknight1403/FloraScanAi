> Hinweis: Historischer Zwischenstand. Für die aktuelle Umstellung ohne Demoausgaben siehe `README.md` und `UMSTELLUNG_ECHTBETRIEB.md`.

# FloraScan AI — Architektur und Design

## Produktbild
FloraScan AI ist ein Android-first-Begleiter für Cannabispflanzen, besonders für Grow-Anfänger:innen in Deutschland und NRW. Die App übersetzt sichtbare Pflanzenbeobachtungen in vorsichtige nächste Schritte. Sie behauptet weder eine bewiesene Marktführerschaft noch eine zuverlässige Diagnose aus jedem Bild.

**Markenkern:** Ein ruhiger Cannabis-Pflanzenscanner, der sichtbare Beobachtungen erklärt und im Zweifel zum Warten rät. Persönlichkeit: präzise, umsichtig, botanisch.

## Visuelles System
**Designbewegung:** OLED Botanical Instrument — klare Instrumentenoberfläche mit subtilen botanischen Details statt verspieltem Garten-Dashboard.

**Prinzipien:** (1) Einhandbedienung, eine Primäraktion pro Ansicht. (2) Sichtbare Evidenz vor Interpretation. (3) Unsicherheit wird als eigener, klarer Status dargestellt. (4) dunkle Flächen und feine Rahmen statt schwerer Schatten.

**Farbphilosophie:** `#07090E` ist fast schwarz für OLED-Hintergründe; `#0B0F19` hebt Karten knapp ab. Jade/Mint `#48D99A` kodiert sichere Aktivität, warmes Amber kennzeichnet Beobachtung, gedämpftes Rot eine riskante oder dringende Situation. Textkontrast bleibt hoch.

**Layout:** vertikaler, bildzentrierter Scan-Ablauf; kontextnahe untere Aktionsleiste; kompakte Tab-Navigation. Vermeidet dekorative Dashboard-Kachelwände. Kamera-/Bildstatus ist direkt an den jeweiligen Bildwinkeln sichtbar.

**Signatur:** feine vierteilige Scan-Klammern; grüne Evidenzmarkierung; kompakter Score-Ring mit beschrifteter Bedeutung.

**Interaktion/Animation:** kurze 160–220-ms Zustandswechsel, ruhiger Fokuspunkt-Puls, kein dauerhaftes Blinken; große 48-dp-Touchziele. Bei unsicherer Analyse tritt „Erneut fotografieren“ an die Stelle eines Schnitt-CTA.

**Typografie:** native System-Sans, deutliche Titel-/Körperhierarchie, tabellarische Ziffern für Scores und Wochen. Keine kleine kontrastarme Metadaten.

**Markenzeile:** „Sieh hin. Handle mit Bedacht.“ Microcopy: „Erst beobachten, dann entscheiden.“ / „Bei unscharfem Bild warten wir lieber.“

**Wort-/Bildmarke:** ein schlankes Blatt-Symbol innerhalb eines offenen Scan-Rahmens; keine vorgerundeten Icon-Ecken, keine Wortmarken im App-Icon.

## Client
- Fester Expo Router / React Native / TypeScript / NativeWind-Starter. Kamera (`expo-camera`), Galerie (`expo-image-picker`), JPEG-Neukodierung ohne EXIF (`expo-image-manipulator`), SQLite (`expo-sqlite`).
- Tabs: Scan (`app/(tabs)/index.tsx`), Journal (`journal.tsx`), Community (`community.tsx`), Einstellungen (`settings.tsx`); Stackroute `app/plant/[id].tsx`.
- Kamera-Rechte werden im UI angefragt. Mehrere Winkelfotos werden in App-State gesammelt; vor Analyse werden sie erneut als JPEG ohne Metadaten kodiert. Browser/Preview bekommt einen expliziten Demonstrationszustand.
- `lib/journal-store.ts` isoliert SQLite und bietet für Expo Web einen lokalen AsyncStorage-Fallback. Bilder bleiben lokal referenzierte URIs; keine Übertragung ohne Nutzeraktion.
- App-Einstellungen speichern API-URL/Provider/Modell lokal; API-Schlüssel dürfen weder in AsyncStorage noch im Expo-Bundle vorkommen. Für nichtlokale Endpunkte wird HTTPS verlangt.

## API und Analyse
- `shared/plant-analysis.ts` ist Quelle des Zod-Vertrags für Request-Felder und Analyseantworten. Neue Identitäts-/Vorblütenfelder haben sichere Defaults; gespeicherte Alt-Scans werden beim Lesen validiert und ohne belastbare Cannabis-Einordnung auf `safe_fallback` normalisiert.
- `server/plant-analysis/` enthält Express-Multipart-Route, Provider-Adapter, Prompt, Fixture und Sicherheitsgrenzen.
- Multipart: maximal drei Bilder, 8 MiB pro Bild, MIME- und Dateisignaturprüfung, Memory-Upload mit Parallelitätsgrenze und pro-IP-Zeitfensterlimit. Rate-Limit-Daten sind begrenzt und werden bereinigt. Der Server erlaubt nur bekannte Provider; keine Request-gesteuerte Provider-URL.
- OpenAI/OpenRouter nutzen Chat-Completions JSON-Modus; Gemini nutzt `generateContent` mit JSON-Mime-Type und API-Key-Header. Provider-Antwortkörper und Laufzeit sind begrenzt; Timeout gilt bis zum vollständigen Lesen der Antwort.
- Cannabis-spezifische Hinweise erfordern `plant_identification="cannabis"`, mindestens `0.80` Pflanzenart-Konfidenz und konkrete sichtbare Evidenz; zusätzlich müssen allgemeine Konfidenz mindestens `0.58` und Stadium bekannt sein. Sonst liefert der Server `safe_fallback`, keine Befunde und nur `wait`.
- Geschlecht wird nur für eine ausreichend bestätigte Cannabispflanze und aus klar sichtbaren Vorblüten geschätzt. Weiblich erfordert den Code `female_pistils`, männlich `male_pollen_sacs`, intersexuell beide. Eine separate Konfidenz unter `0.80`, fehlender Code oder ein nicht zur Schätzung passender Code setzt das Ergebnis auf `undetermined` zurück.
- Bei männlichem oder intersexuellem Verdacht zeigt die UI „Hinweis“ und empfiehlt zusätzliche Prüfung sowie vorläufige Trennung. Sie empfiehlt kein Aussortieren allein aufgrund der KI-Schätzung.
- Mock liefert eine gekennzeichnete Fixture. Fehlender Schlüssel, Fehler, unbestätigte Pflanzenart, niedrige Konfidenz oder schlechte Bildqualität ergeben `safe_fallback`, leere Befunde und ausschließlich `wait`. `mode="live"` bezeichnet eine erfolgreiche Provider-Antwort, keine Garantie für produktiven Betrieb oder eine richtige Diagnose; die UI nennt sie „KI-Analyse“.
- Endpoint: `POST /api/analyze-plant`; `/api/health` dient dem Statuscheck. `.env.example` dokumentiert nicht-geheime Serveroptionen.

## Datenmodell
- `plants`: lokale UUID, Name, Stadium, Sortenlabel, Erstellzeit.
- `scans`: UUID, `plant_id`, Zeitstempel, Bildwinkel-URI-Liste, validiertes Analyse-JSON, erledigte Empfehlungs-IDs.
- `scan_actions` sind über Empfehlung plus `completed_actions` lokal abbildbar; Toggle ist idempotent und bleibt am Scan erhalten.
- Profil-, Scan- und Maßnahmenänderungen sind lokale Daten. Eine spätere Anmeldung synchronisiert bestehende Daten nicht ohne ausdrückliche Zustimmung.
- Vergleichsansichten zeigen Vorher/Nachher nur, wenn beide Scans denselben Bildwinkel enthalten. Die Timeline zeigt Schritte, Risiko und Wartebedingungen einer Empfehlung, nicht nur den Titel. Unsichere Ergebnisse bieten als Primäraktion „Erneut fotografieren“.

## Community, Konten und Abrechnung
- Der aktuelle Community-Tab enthält Lernkarten, Quellenlinks zur Cannabis-Regulierung und Demo-Forumthemen. Er ist kein Live-News-Feed und kein Mehrnutzerforum.
- Öffentliche Community-Funktionen benötigen Konten, Teilnahme-/Altersregeln, Melden, Blockieren, Moderation und Datenschutzregeln. Quellen-/Redaktionsinhalte und Nutzerbeiträge bleiben getrennt.
- Auth, Rollen, Entitlements, Free-/Pro-/Admin-Zugriffsregeln, Admin-Seed, Checkout und Webhooks sind Anforderungen, aber noch nicht implementiert. Umsetzung erfolgt serverseitig mit gehashten Passwörtern, kurzlebigen Access-Tokens, rotierenden gehashten Refresh-Tokens und nativer SecureStore-Ablage.
- Free-/Pro-Entitlements und Scanlimits sind serverautorisiert; initiale Free-Hypothese sind drei Scans pro Tag. Preis, Anbieter und konkrete Pro-Funktionen sind offen.
- Admin-Seeding ist idempotent und nutzt nur Server-Environment-Werte; ein Admin-Passwort ist kein Code- oder Bundle-Wert. Billing-Webhooks benötigen Signaturprüfung und Ereignis-Deduplizierung.

## Lokal testen und ausführen
- Expo Web/Metro auf dem unveränderlichen Preview-Port `8081`, Express API auf `3000`, gestartet über die vorhandenen `runtime/dev-commands` `metro` und `api`.
- `pnpm check`, `pnpm lint`, `pnpm test`, `pnpm build` und `npx expo install --check` sind Qualitätsgates. API ist unter `/api/analyze-plant` sowie `/api/health` erreichbar.
- Keine Secrets in Git; `.env.example` dokumentiert nicht-geheime Serveroptionen. Das Journal benötigt keine produktive Datenbankmigration.


## Ergänzung zur Offline-Arbeitskopie

Der Mock-Provider erzeugt die markierte Fixture im Client ohne Fotoupload. Live-Analysen senden Fotos weiterhin an den konfigurierten Server und gegebenenfalls den dort zugelassenen Provider. Web-Journalschreibvorgänge nutzen eine Warteschlange pro JS-Instanz und – wenn vorhanden – die Web-Locks-API für kooperierende Tabs derselben Origin. Ohne Web Locks oder bei älteren Versionen kein verlässlicher Mehrtab-Schutz. Ein nutzerinitiierter Web-Rohdatenexport ist unverschlüsselt und sichert nicht garantiert Fotodateien. Geräte- und Browserprüfungen stehen aus. Provider-/Modell-Allowlist, HTTPS-Pflicht und deaktivierter Legacy-Storage-Proxy sind in `README.md` beschrieben; sie ersetzen keine Authentifizierung und keine Kostenquoten.
