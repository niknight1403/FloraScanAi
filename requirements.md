> Hinweis: Historischer Zwischenstand. Für die aktuelle Umstellung ohne Demoausgaben siehe `README.md` und `UMSTELLUNG_ECHTBETRIEB.md`.

# FloraScan AI — Produktanforderungen

## Produktziel und Zielgruppe
FloraScan AI ist eine Android-first-App für Cannabispflanzen. Sie richtet sich besonders an Grow-Anfänger:innen in Deutschland und soll sichtbare Pflanzenbeobachtungen in vorsichtige, verständliche nächste Schritte übersetzen. Die App ist kein allgemeines Pflanzenlexikon. Sie gibt keine medizinischen Aussagen und keine Rechtsberatung ab. Kultivierungshinweise erinnern an die Einhaltung örtlicher Gesetze.

Eine marktführende Stellung und wiederkehrende Erlöse sind Ziele, keine belegten Marktresultate. Die App darf sich nicht „erste ihrer Art“ nennen. Der prüfbare Differenzierungsansatz ist eine anfängerfreundliche, vorsichtige Bildanalyse mit NRW-bezogenen Quellen, transparenter Unsicherheit und datensparsamem Journal.

## Aufnahme und cannabis-spezifische Analyse
- Hochformatige Einhandnavigation mit Live-Kameravorschau, Bildausschnitt-Hilfe, Fokus-Hinweis, Blitzschalter und Nahaufnahme-Hinweis.
- Ein Scan kann Gesamtpflanze, Knoten-/Stängel-Nahaufnahme und Blattdetail enthalten; zusätzlich ist ein Galerieimport möglich. Für die Geschlechtsschätzung ist eine scharfe Knoten-Nahaufnahme besonders wichtig.
- Bilder werden vor dem Upload lokal neu als JPEG kodiert; EXIF- und andere Bildmetadaten werden entfernt. Die API akzeptiert nur unterstützte Bildtypen, begrenzt Größe und Anzahl, validiert Dateisignatur und begrenzt Anfragen.
- `POST /api/analyze-plant` nimmt Multipart-Bilder und optional Wachstumsphase, Medium, Sortentyp, Woche, Provider und Modell an. Der gemeinsame Zod-Vertrag enthält Wachstumsstadium, allgemeine Konfidenz, explizite Pflanzenart-Einordnung samt Konfidenz und sichtbarer Evidenz, Gesundheitswert, Befunde, Empfehlungen und Disclaimer.
- Die Analyse ist ausschließlich auf Cannabispflege ausgerichtet. Cannabis-spezifische Empfehlungen erfordern eine explizite Cannabis-Einordnung mit mindestens 0,80 Pflanzenart-Konfidenz und sichtbarer Evidenz. Bei ungeklärter Art, schlechter Bildqualität, fehlender Evidenz, unbekanntem Stadium oder allgemeiner Konfidenz unter 0,58 darf die App keine cannabis-spezifische Maßnahme oder Befund ausgeben; stattdessen folgt ein sicherer `wait`-Fallback mit Retake-Hinweis.
- Die Geschlechtsschätzung unterscheidet `female`, `male`, `intersex` und `undetermined`; sie verwendet ein eigenes Konfidenzfeld, menschenlesbare Evidenz und typisierte Evidenzcodes für sichtbare Vorblüten. Weiblich braucht Pistillen, männlich Pollensäcke, intersexuell beides. Blattform, Alter, Höhe oder Wuchsform allein reichen nicht. Fehlen passende Vorblüten-Evidenzcodes oder ist die Geschlechtskonfidenz unter 0,80, muss das Ergebnis `undetermined` lauten.
- Jede Geschlechtsausgabe wird als Hinweis/Schätzung gekennzeichnet. Bei männlichem oder intersexuellem Verdacht soll FloraScan zur Prüfung weiterer sichtbarer Blütenstände und vorläufiger Trennung raten. Die App darf nicht allein auf Basis ihrer KI zum Aussortieren auffordern.
- Unsichere Bildqualität, niedrige Konfidenz, ungeklärte Pflanzenart oder fehlende Live-Anbindung darf keine riskante Schnittanweisung erzeugen. Stattdessen ist `wait` mit Retake-Hinweis erforderlich.
- Adapter sind austauschbar für OpenAI-kompatible Provider, OpenRouter und Gemini. API-Schlüssel bleiben ausschließlich im Server-Environment. Ein klar gekennzeichneter Fixture-/Mock-Modus erlaubt testsichere Vorschau ohne Credits.

## Journal, Pflanzenprofile und Einstellungen
- Pflanzenprofile und datierte Scans werden auf dem Gerät in SQLite gespeichert. Ein Browser-Fallback nutzt lokale AsyncStorage-Daten; Cloud-Sync ist nicht Voraussetzung.
- Einträge enthalten Profil, Fotos, Analyse und abhaktbare Maßnahmen. Pflanzen-Details zeigen den Verlauf und vergleichen möglichst denselben Bildwinkel.
- Das Journal zeigt bei Maßnahmen neben Titel und Erledigt-Status auch Schritte, Risiko und Wartebedingungen.
- Einstellungen umfassen API-Basisadresse, Provider, Modell und Demo-Fallback. Schlüssel werden nicht in der App gespeichert. Unsichere API-Adressen werden abgewiesen; lokale HTTP-Entwicklung ist nur in einer klar begrenzten Entwicklungsumgebung erlaubt.

## Anfängerhilfen, NRW-Informationen und Community
- Der Einstieg führt Grow-Anfänger:innen mit Alltagssprache, kleinen Lernschritten und sichtbarer Begründung durch Beobachtung und Journalführung.
- Der Community-Tab bündelt datierte Rechts-/NRW-Quellen und Community-Funktionen. Amtliche Meldungen, redaktionelle Hinweise und Nutzerbeiträge bleiben sichtbar getrennt.
- Der aktuelle Bereich enthält kuratierte Quellenkarten, keinen Live-News-Feed. Das Forum zeigt nur Demo-Beispielthemen und ist kein öffentliches Mehrnutzer-Forum.
- Ein Live-Forum benötigt vor Veröffentlichung Konten, klare Teilnahme-/Altersregeln, Melden, Blockieren, Moderationsabläufe und Schutz vor Standort- und EXIF-Veröffentlichungen.
- Ein automatisierter NRW-News-Feed benötigt verifizierte Primärquellen, Original-Links, Veröffentlichungs- und Aktualisierungsdatum sowie einen Korrekturprozess.

## Konten, Rollen und Entitlements — noch nicht umgesetzt
- Authentifizierungsendpunkte: Registrierung, Login, Token-Erneuerung, Logout und `GET /api/me`. Fehlerhafte oder nicht authentifizierte Zustände müssen clientseitig nutzbar erklärt werden.
- Passwörter werden serverseitig mit Argon2id oder bcrypt mit Work-Factor von mindestens 12 gehasht. Access-Tokens sind kurzlebig; Refresh-Tokens sind rotierend und serverseitig nur gehasht gespeichert. Mobile Tokens liegen in SecureStore, nicht in AsyncStorage.
- Rollen: `user`, `pro`, `admin`; Entitlements werden serverseitig entschieden. Clientseitige Tier-Flags dürfen weder Scan-Quote noch Admin-Rechte vergeben.
- Start-Hypothese für Free: drei Scans pro Tag. Pro-Funktionen, Limits, Paywall-Texte und Preise müssen vor Veröffentlichung festgelegt und getestet werden. Admin-Bypass gilt nur serverseitig.
- Ein idempotenter Admin-Seed wird ausschließlich aus Server-Environment konfiguriert. Die vorgesehene Admin-Adresse ist `niko.oeben@gmail.com`; das Passwort muss als Deployment-Secret bereitgestellt werden und darf nie im Repository, in Beispielen oder im Client-Bundle stehen.
- Eine spätere Anmeldung darf bestehende lokale Journaldaten nicht ohne klare Zustimmung in eine Cloud übertragen.

## Billing — noch nicht umgesetzt
- Abrechnung bleibt provider-agnostisch, bis Anbieter, Preis, Vertriebskanal und erforderliche Prüfungen festgelegt sind.
- Checkout-Status und Entitlements werden serverautorisiert. Webhooks müssen Signaturen verifizieren und doppelte Ereignisse idempotent verarbeiten.
- Kein aktives Billing, Abo oder Zahlungsversprechen in der aktuellen App anzeigen.

## Geschäftliche und rechtliche Richtung
- Wiederkehrende Erlöse sind ein Produktziel, keine garantierte Wirkung. Ein Pro-Abo ist zunächst eine zu validierende Hypothese; sichere Grundinformationen und ein brauchbarer Fallback bleiben zugänglich.
- Cannabiswerbung oder Sponsoring wird nicht eingeplant. Monetarisierte cannabisbezogene Produktfunktionen benötigen vor Verkauf eine geeignete Rechtsprüfung.
- Der Marktvergleich zeigt bereits starke Grow-Journale, Erinnerungen und Community-Angebote. FloraScan muss einen konkreten, vertrauenswürdigen Zusatznutzen liefern, statt vorhandene Funktionen als neu oder einzigartig zu bezeichnen.

## UX und visuelles System
- OLED-Dunkelthema: Hintergrund `#07090E`, Kartenflächen `#0B0F19`, feine kontrastreiche Rahmen, gut lesbare Status-Badges und klare Primäraktionen.
- Ruhige, präzise botanische Tech-Anmutung, sparsame jadegrüne Akzentfarbe und ausreichend große Touchziele.
- Tabs: „Scan“, „Journal“, „Community“ und „Einstellungen“; Detailansicht per Stack.

## Sicherheits- und Qualitätskriterien
- Keine `.env`, API-Schlüssel oder Signaturkeystores versionieren; `.env.example` und Secret-Scan-Konfiguration bereitstellen.
- Maximal drei Bilder je Anfrage; Multipart-/MIME-/Signaturprüfung, harte Dateigrenze, Größenlimit, begrenzte Upload-Parallelität und zeitlich begrenztes IP-Rate-Limit.
- Provider-Timeout bleibt bis zum vollständigen Lesen der Antwort aktiv; Antwortkörper sind größenbegrenzt. Provider-Schlüssel werden über sichere Header und nie über URL-Query übertragen.
- Zod-Validierung auf gemeinsamem Client-/Server-Vertrag; Tests für Alt-Scan-Defaults, Cannabis-Identitäts- und Geschlechts-Guardrails, Fixture, Provider-Auswahl, sichere Fehler und Bildsignatur. Gespeicherte Alt-Scans werden beim Lesen neu validiert und bei fehlender Identität vorsichtshalber auf `wait` normalisiert.
- Produktiver Vision-Betrieb setzt einen vom Betreiber bereitgestellten Server-Key voraus. Ohne Schlüssel ist die sichtbare Mock-/Safe-Fallback-UX verfügbar.

## Lieferumfang und Status
Das aktuelle Projekt enthält Expo-Router/React-Native/TypeScript mit Scan-/Kameraflow, lokalem Journal, Einstellungen, Analyse-API, Community-Vorschau, kuratierten Quellenkarten und Beispielthemen. Registrierung, Mehrnutzer-Forum, Live-Newsfeed, Abonnement-Entitlements und Billing sind noch nicht implementiert.
