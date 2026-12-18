> Hinweis: Historischer Zwischenstand. Für die aktuelle Umstellung ohne Demoausgaben siehe `README.md` und `UMSTELLUNG_ECHTBETRIEB.md`.

# Zehn autonome Arbeitspakete – FloraScan AI

Die Pakete wurden nacheinander in der bereitgestellten ZIP-Arbeitskopie umgesetzt. Es handelt sich um kleine technische Entwicklungsschritte, **nicht um zehn produktiv abgenommene Scrum-Sprints**. Ein Release, ein echter Browser-/Gerätetest und ein vollständiges Sicherheitsreview fehlen. Änderungen sind zusätzlich in `AENDERUNGEN_OFFLINE.md` und `PRUEFBERICHT_OFFLINE.md` erklärt.

| Nr. | Arbeitspaket | Ergebnis und Prüfumfang |
|---|---|---|
| 1 | Web-Journal: kooperierende Tabs | Web Locks schützen Initialisierung und Schreiboperationen, wenn vom Browser unterstützt. Zwei simulierte Module mit gemeinsamem Speicherdouble behalten gleichzeitige Änderungen. Ohne Web Locks oder bei älterer Version keine Garantie. |
| 2 | Fehlende Daten nach Initialisierung | Ein während des Betriebs verschwundener Speicherwert wird beim nächsten Lesen/Schreiben nicht automatisch durch Demo-Daten ersetzt. Regressionstest mit Speicherdouble. |
| 3 | Nichtdestruktiver Rohdatenzugriff | Unlesbare Web-Daten können ohne Parseversuch oder Änderung gelesen werden. Ein Offline-Test prüft den unveränderten Inhalt. |
| 4 | Manuelle Sicherung in der Web-UI | Nutzer können den Rohtext ausdrücklich herunterladen; Warnhinweis zu unverschlüsselten, sensiblen Daten und möglicherweise fehlenden Fotos. UI/Download im Browser noch nicht ausgeführt. |
| 5 | API-Einstellungen | Der Speichervorgang validiert und normalisiert die URL; ungeeignete Adressen werden nicht gespeichert. Fehler werden im UI angezeigt. Offline-Speichertests, kein Geräte-/UI-Test. |
| 6 | Aktuelle Einstellungen und Profile | Jeder Scan lädt die zuletzt gespeicherten Einstellungen; die Pflanzenliste wird beim Wechsel in den Scan-Tab aktualisiert. Syntax geprüft, kein Laufzeittest. |
| 7 | Datenschutz im Mock-Modus | Mock erzeugt seine als Fixture gekennzeichnete Beispielanalyse lokal, ohne ausgewählte Bilder hochzuladen. Client-Test mit Netzwerkdouble. |
| 8 | Datenschutzhinweis | Scan-Ansicht erklärt Server-/Provider-Übertragung bei Live-Analysen sowie den lokalen Mock. Syntax geprüft, kein UI-Test. |
| 9 | Verständliche Unsicherheit | Ergebnis-Icon für Live-Analysen nicht mehr als `verified` gestaltet; KI-Schätzung bleibt vorläufig. Keine Messung der Nutzerverständlichkeit oder visueller Gerätetest. |
| 10 | Regression und Betriebsdokumentation | Separate Node-Tests und README-/Architektur-/Prüfbericht aktualisiert; alle 47 Offline-Tests bestanden. Bestehende Vitest-Suite, Typecheck und Builds nicht ausgeführt. |

## Wichtige Grenzen
- Kein Zugriff auf Git-Metadaten im Ursprungs-ZIP; es wurde nichts zu GitHub gepusht und kein Branch erstellt.
- Die Umgebung hat kein pnpm, keine Projektabhängigkeiten und keinen Netz-/Gerätezugriff. Die Tests verwenden unter anderem Speicherdoubles; keine echte React-Native-, Expo-, Mehrtab-, Provider- oder Android-Integration ist abgenommen.
- Bilder sind weiterhin als URIs referenziert; dauerhafte Ablage und umfassendes Backup der Bilddateien sind nicht nachgewiesen. Web-Export ist kein vollständiger Import-/Wiederherstellungsworkflow.
- Die Server-Allowlist aus der vorherigen Runde ersetzt keine Authentifizierung, globalen Quoten oder verteiltes Rate-Limiting. Der Legacy-Storage-Proxy bleibt standardmäßig aus. Kein öffentlicher Livebetrieb mit kostenpflichtigen Schlüsseln ohne weitere Absicherung.
- Keine Cloud-Synchronisierung, kein öffentliches Forum, kein Billing und keine Modellvalidierung implementiert oder behauptet.

## Nächster Prüfablauf auf einem vernetzten Entwicklungsrechner
1. Original- und Arbeitskopie versionieren, diff prüfen und Journal/Testdaten sichern.
2. `pnpm install --frozen-lockfile`, `npx expo install --check`, `pnpm check`, `pnpm lint`, `pnpm test`, `pnpm build` ausführen. `pnpm build` ist nur der Server-Build.
3. Mit Node 24 zusätzlich `node --experimental-vm-modules --test tests/offline-*.node.mjs` ausführen.
4. Multi-Tab (mit und ohne Web Locks), defekten Journalinhalt/Export, SQLite, Foto-Persistenz nach Cache-Bereinigung, Mock ohne Upload, Einstellungen und Client-Timeout auf realen Browsern und Android-Geräten testen.
5. Vor Deployment Sicherheits- und Kostenschutz, Datenschutz, Rechtsfragen sowie Store-Richtlinien gesondert überprüfen.
