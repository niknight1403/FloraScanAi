# Geplante und durchgeführte Änderungen — Offline-Arbeitskopie

Grundlage: vom Nutzer bereitgestelltes ZIP ohne Git-Metadaten. Original-Archiv bleibt unverändert.

## Vor der Änderung: P0 Web-Journal-Datenverlust
- Dateien: lib/journal-store.ts, app/(tabs)/journal.tsx, app/plant/[id].tsx, app/(tabs)/index.tsx.
- Risiko: Bei defektem, leerem oder nicht lesbarem Journalinhalt wird ein Demo-Journal darüber geschrieben. Bei Sperrung statt Überschreiben sind betroffene Journale vorläufig nicht bedienbar.
- Lösung: Seed ausschließlich bei fehlendem Schlüssel, Fehler ohne Überschreiben melden; Leseversuche nach einer Korrektur wieder zulassen und verständliche Fehlermeldungen im UI zeigen. Kein automatischer Reset oder Export sensibler Daten.

## Vor der Änderung: Fallback-Gesundheitswert im Journal
- Dateien: lib/analysis-display.ts, app/(tabs)/journal.tsx.
- Risiko: Ein ungültiger Gesundheitswert könnte als echter Befund erscheinen.
- Lösung: Demo und unsichere Ergebnisse als solche kennzeichnen und nur bei ausreichender Identität und Konfidenz einen Score ausgeben.

## Prüfgrenzen
Kein Netzwerk, pnpm, node_modules oder Gerät vorhanden. Dependency-freie Node-Tests ersetzen weder Vitest noch Typecheck, Expo-Integration oder Gerätetests.

## Vor der Änderung: Speicherfehler in der Ergebnisansicht
- Datei: app/(tabs)/index.tsx.
- Risiko: Nach einem Speicherfehler wechselt die Ansicht zum Ergebnis, ohne die bereits gesetzte Fehlermeldung zu zeigen; erledigte Maßnahmen werden optimistisch angezeigt, auch wenn das Speichern fehlschlägt.
- Lösung: Fehler im Ergebnis sichtbar ausgeben und den Erledigt-Status erst nach erfolgreicher Speicherung aktualisieren. Fixture ohne gespeicherten Scan bleibt nur temporär interaktiv.

## Vor der Änderung: Rohdaten älterer Web-Analysen erhalten
- Datei: lib/journal-store.ts.
- Risiko: Die für die Anzeige normalisierte Analyse eines vorhandenen Scans kann beim späteren Speichern eines anderen Eintrags zurück in den Speicher geschrieben werden und das Original ersetzen.
- Lösung: Beim Schreiben das strukturell geprüfte Original-Journal verwenden; Normalisierung weiterhin nur für Leseansichten. Keine automatische Datenmigration.

## Vor Runde 2: Gleichzeitige Web-Journal-Schreibvorgänge
- Dateien: lib/journal-store.ts, tests/offline-journal.node.mjs.
- Risiko: Mehrere gleichzeitige Änderungen in einer App-Instanz lesen denselben Stand und überschreiben sich.
- Lösung: Asynchrone Schreibwarteschlange innerhalb einer JavaScript-Instanz. Das löst weder Race-Conditions zwischen Tabs noch eine Mehrprozess-Transaktion; Datenformat bleibt unverändert.

## Vor Runde 2: Provider- und Modellwahl serverseitig begrenzen
- Dateien: server/plant-analysis/routes.ts, server/plant-analysis/vision-policy.ts, .env.example, README.md, Tests.
- Risiko: Unbekannte Clients können beliebige vom Anbieter akzeptierte Modelle und verfügbare Provider auswählen und Kosten auslösen. Eine Allowlist allein ist keine Authentifizierung oder Budgetkontrolle.
- Lösung: Standardmäßig ist außer Mock nur der konfigurierte Provider und dessen konfiguriertes/Standardmodell zulässig. Zusätzliche Provider und Modell-IDs müssen serverseitig explizit freigegeben werden. Nicht freigegebene Anfragen erhalten 403. Bestehende Clients mit anderen Modellen müssen angepasst oder serverseitig explizit freigegeben werden.

## Vor Runde 2: Starter-Storage-Proxy standardmäßig deaktivieren
- Dateien: server/_core/index.ts, server/_core/legacy-feature-policy.ts, .env.example, README.md, Tests.
- Befund: Der Proxy selbst prüft keine sichtbare Benutzer-/Objektberechtigung; server/storage.ts und Starter-Bildgenerierung erzeugen Proxy-URLs.
- Risiko: Potenziell ungeschützte Proxy-Nutzung bei aktivierter externer Storage-Konfiguration. Standard-Deaktivierung kann Starter-Funktionen, die diese URLs benötigen, unterbrechen.
- Lösung: Route wird standardmäßig nicht registriert. Ein explizites serverseitiges Opt-in ist nur für bestehende, zusätzlich abgesicherte interne Systeme vorgesehen. Der Schalter ersetzt keine Autorisierung; nicht für öffentlichen Betrieb empfehlen. Bestehende Daten werden nicht verändert.

## Vor Runde 2: Provider-Endpunkt und Weiterleitungen
- Dateien: server/plant-analysis/vision-adapter.ts, server/plant-analysis/provider-url.ts, Tests.
- Risiko: Ein serverseitig falsch konfiguriertes VISION_BASE_URL kann Schlüssel und Bilder über unverschlüsseltes HTTP senden; automatisch verfolgte Redirects können Header an andere Endpunkte weiterreichen.
- Lösung: Provider-Basis-URLs müssen HTTPS ohne eingebettete Zugangsdaten, Query und Fragment verwenden; Redirects werden nicht verfolgt. Bestehende interne HTTP-Provider werden dadurch bewusst nicht mehr unterstützt. Es erfolgt ein sicherer Fallback; kein automatischer Ersatzendpunkt.

## Vor Runde 3: Client-Zeitlimit und Bildübertragung
- Dateien: lib/request-timeout.ts, lib/plant-analysis-api.ts, app/(tabs)/index.tsx, Tests.
- Risiko: Die Client-Anfrage kann bisher unbegrenzt hängen; außerdem ist der Übertragungsweg vor dem Scan nicht hinreichend erklärt.
- Lösung: 150-Sekunden-Client-Zeitlimit einschließlich Antwortlesen und vorbereitender Data-URI-Konvertierung; Abort-Signal an fetch und sicherer Fallback bei Fehler. Die Frist berücksichtigt die derzeit bis zu drei serverseitigen 45-Sekunden-Provider-Versuche, garantiert aber keinen Stopp des Servers oder bereits ausgelöster Kosten. Hinweis vor dem Scan nennt App-Server, mögliche Providerweiterleitung und lokalen Demo-Aufruf. Geräte-Tests sind noch erforderlich.

## Zehn autonome Arbeitspakete – vor Beginn
1–2. Web-Journal: Gemeinsame Browser-Web-Locks für Seed und Schreibvorgänge; ohne Web-Locks nur Schutz innerhalb einer Instanz. Lesezugriff darf nach der Initialisierung keinen fehlenden Speicherwert automatisch neu befüllen.
3–4. Wiederherstellung: Nutzerinitiierter Export des unveränderten Web-Journal-Rohtexts, auch wenn er nicht parsebar ist; Exportdatei ist unverschlüsselt und kann sensible Daten enthalten.
5–6. Einstellungen: API-Adresse beim Speichern validieren, Fehler sichtbar darstellen und beim nächsten Scan die aktuelle Einstellung laden.
7–8. Mock-Datenschutz: Mock-Ergebnis ohne Upload auf dem Gerät erzeugen; genaue Kennzeichnung bleibt bestehen.
9–10. Qualität und Dokumentation: Regressionstests, UI-Hinweise und verbleibende Release-Blocker dokumentieren.
Dies sind eng begrenzte technische Arbeitspakete, keine Behauptung vollständiger, auf Geräten abgenommener Produkt-Sprints. Foto-Persistenz, echte Nutzerauthentifizierung, Kostenquoten und Release bleiben ohne Infrastruktur/Gerätetests offen.

## Vor der Änderung: Keine simulierten Ergebnisse oder neu angelegten Demodaten
- Dateien: lib/journal-store.ts, server/plant-analysis/vision-adapter.ts, Scan-/Einstellungs-/Quellenansichten, Tests und Dokumentation.
- Risiko: Demo-Scans und Forum-Beispielbeiträge könnten als echte Funktionen aufgefasst werden. Ein fehlender Live-Provider darf aber nicht als funktionierende KI erscheinen.
- Lösung: Neue Journale bleiben leer; bestehende Journale werden nicht gelöscht. Der ältere Mock-Provider liefert nur noch einen ehrlichen sicheren Fallback, niemals simulierte Befunde. Die App bietet keine Demoanalyse und kein Demo-Forum mehr an. Eine reale Live-Analyse benötigt einen vom Betreiber konfigurierten Server, Provider und Schlüssel; diese werden nicht erfunden oder beschafft.

## Vor der Änderung: Keine geratenen Pflanzenangaben
- Dateien: lib/journal-store.ts, Scan-/Journal-/Detailansichten, Tests.
- Risiko: Ein neues Profil wurde ungefragt als Wachstum/photoperiodisch gespeichert und Scan-Kontext mit Erde und Woche 4 vorbelegt. Das kann echte Analyseanfragen verfälschen.
- Lösung: Neue Profile beginnen mit `unknown`, der Scan-Kontext mit leeren optionalen Werten. Bestehende Angaben werden nicht migriert oder überschrieben. Historische Demo-Einträge bleiben aus Datenschutz-/Integritätsgründen erhalten und gekennzeichnet.
