# FloraScan AI: offene Aufgaben und Aufwandsschätzung

**Stand: 18. Dezember 2026**

## Kurzfazit

Für eine erste Android-Version mit produktivem KI-Betrieb, sicheren Konten und Entitlements, einem einzelnen Billing-Kanal sowie einem redaktionell betreuten NRW-Newsfeed sind grob **78–142 Personentage** einzuplanen. Ein echtes moderiertes Forum ist darin enthalten. Das entspricht bei einer Person rechnerisch etwa **16–28 Arbeitswochen**; Abhängigkeiten, Store-Prüfungen und externe Freigaben verlängern die Kalenderzeit.

Ein Personentag (PT) entspricht acht Arbeitsstunden. Die Spannen umfassen Implementierung, gezielte Tests und grundlegende Integration. Sie sind Planungswerte, keine Festpreis- oder Lieferzusage. Wartezeiten, Store-Genehmigungen, Rechtsgutachten, Gebühren und dauerhafter Redaktions- oder Moderationsbetrieb sind nicht eingerechnet.

## Was bereits vorhanden ist

- Der Scan-Ablauf unterstützt Kamera, Galerieimport und bis zu drei Bildwinkel. Fotos werden vor dem Upload neu als JPEG kodiert. Die Analyse verwendet sichtbare Evidenz, Konfidenz und sichere `wait`-Fallbacks.
- Das Pflanzenjournal speichert Profile, Scans und erledigte Maßnahmen lokal. Eine Kontoanmeldung synchronisiert diese Daten nicht automatisch.
- Die Community-Ansicht enthält Lernkarten, zwei fest eingetragene Quellenkarten und drei markierte Demo-Forumthemen. Es gibt weder einen Live-Newsfeed noch echte Nutzerbeiträge.
- Das Backend startet standardmäßig im Mock-Modus. Für produktive Bildanalysen ist ein Betreiber-Provider samt serverseitigem Schlüssel und Kosten-/Qualitätskontrolle einzurichten.
- Die Expo-Konfiguration referenziert bereits Android-Adaptive-Icon-Layer. Das Foreground-Icon ist jedoch vollständig opak; das monochrome Asset hat keinen Alphakanal. Darstellung und Installationsbuild wurden nicht auf einem Android-Gerät oder Emulator geprüft.
- Konten, Rollen, serverseitige Entitlements, Admin-Seed, Billing, Checkout und Webhooks sind noch nicht umgesetzt.

## Aufwand nach Arbeitspaket

| Priorität | Arbeitspaket | Aufwand | Voraussetzungen und Ergebnis |
| --- | --- | ---: | --- |
| P0 | Android-Icon und native Geräteprüfung | **1–2 PT** | Transparente Adaptive- und Monochrome-Layer; Sichtprüfung auf unterstütztem Android und Installationsprüfung eines echten Builds. |
| P0 | Konten, Rollen, Admin-Seed und Entitlements | **21–36 PT** | Sichere Auth-Basis, serverautorisierte Rollen/Quoten, Admin-Seed aus Secrets, SecureStore-Client und Tests. |
| P1 | Billing für einen gewählten Android-Kanal | **20–43 PT zusätzlich** | Nach Auth/Entitlements; Preis-/Providerentscheidung, Kaufprüfung, signierte Ereignisse, Zustandsabgleich, Restore und Kauf-UX. |
| P1 | NRW-Newsfeed, redaktionell kuratiertes MVP | **10–16 PT** | Echte Daten aus Backend/API, Quellen- und Datumsfelder, Redaktionsfreigabe und Korrekturablauf. |
| P2 | Echtes Textforum, nach Auth-Grundlage | **21–36 PT zusätzlich** | Themen/Antworten, Melden/Blockieren, Moderationsablauf, Admin-Werkzeuge und Datenschutz. |
| P0 | Produktiver KI-Betrieb und Qualitätsmessung | **2–4 PT** | Serverseitige Provider-Konfiguration, Kostenlimits, Testfälle und Fehler-/Qualitätsüberwachung. |
| P0 | Übergreifende Integrations- und Releasehärtung | **3–5 PT** | Native Smoke-Tests, Rechte, Offline-/Fehlerzustände, Datenschutztexte und Freigabecheckliste. |
|  | **Gesamtsumme** | **78–142 PT** | Billing und Forum sind als Zusatzaufwand nach der gemeinsamen Auth-/Entitlement-Basis gerechnet. |

Die Summe setzt ein textbasiertes Forum ohne Direktnachrichten, Likes, Bildanhänge oder Push-Benachrichtigungen voraus. Falls lokale Journale aktiv in eine Cloud migriert werden sollen, kommen für Einwilligung und Datenmigration voraussichtlich **2–5 PT** hinzu. Eine produktionsreife Cloud-Sync-Funktion als Pro-Leistung ist ein separater Umfang von etwa **5–10 PT**.

## P0: Android-Icon und native Verifikation — 1–2 PT

**Aufgaben:** Foreground-Motiv mit echter Transparenz und sicherem Motivabstand exportieren. Das monochrome Themed-Icon als transparente einfarbige Maske anlegen. Vorhandene Hintergrundfarbe und Expo-Pfade beibehalten oder begründet anpassen. Anschließend die Konfiguration statisch prüfen und das Icon in mehreren Maskenformen, auf hellem/dunklem Hintergrund sowie mit Android-Themed-Icons testen.

**Abnahme:** Keine eingebackenen abgerundeten Ecken. Das Motiv wird in Kreis-, Squircle- und Quadratmasken nicht abgeschnitten. Android kann die monochrome Ebene tönen; auf älteren Systemen bleibt das normale Adaptive Icon lesbar. Ein APK lässt sich installieren und startet mit der richtigen Paketkennung.

**Abhängigkeit:** Ein Android-Gerät oder Emulator und ein nativer Build. APK oder AAB ist nach dem nächsten Ziel zu wählen. Native Release-Builds werden im Manus-Dashboard durch den Nutzer gestartet; eine Web-Preview ersetzt diese Prüfung nicht.

## P0: Konten und serverautorisierte Entitlements — 21–36 PT

**Aufgaben:** Produkt-/Datenmodell festlegen, Auth-Endpunkte für Registrierung, Login, Refresh, Logout und `/api/me` bauen sowie Nutzersitzungen sicher speichern und widerrufen. Passwörter werden mit Argon2id oder bcrypt mit Work-Factor mindestens 12 gehasht. Access-Tokens sind kurzlebig. Refresh-Tokens rotieren und liegen serverseitig nur gehasht vor. Der native Client speichert Tokens in SecureStore.

Ergänzend braucht es Rollen `user`, `pro` und `admin`, einen serverseitigen Entitlement-Resolver, Free-Scanlimits und Feature-Gates. Der Admin-Seed muss idempotent und ausschließlich über Server-Environment-Secrets laufen. Das Mobil-UI benötigt Login, Registrierung, Profil, Logout und verständliche Ablauf-/Fehlerzustände.

**Abnahme:** Manipulierte Client-Tier-Flags ändern weder Scanlimit noch Adminzugriff. Refresh-Rotation, Replay-Schutz, Logout, Ablauf und Admin-Bypass sind getestet. Fehlende oder unsichere Seed-Secrets brechen den Start sicher ab. Das lokale Journal bleibt bei Kontoerstellung unverändert und wird nicht ohne klare Zustimmung hochgeladen.

**Vor Umsetzung zu entscheiden:** Free-Limit und Tagesgrenze, Pro-Funktionsumfang, Passwortwiederherstellung, E-Mail-Verifikation, Kontolöschung sowie Verhalten bei parallelen Sitzungen. „Drei Scans pro Tag“ und unbegrenzte Pro-Scans sind bisher Hypothesen, keine endgültigen Produktbeschlüsse.

## P1: Billing für einen Kanal — 20–43 PT zusätzlich

Die Spanne gilt **nach** Fertigstellung der gemeinsamen Auth- und Entitlement-Basis und für einen zunächst gewählten Android-Vertriebskanal. Sie beinhaltet Billing-spezifisches Datenmodell, Anbieteradapter, Kauf-/Belegprüfung, Benutzeroberfläche, Tests und Betriebsabläufe. Ein zweiter Kanal oder Anbieter braucht eine neue Schätzung.

**Aufgaben:** Preis, Währung, Laufzeit, Testphase, Pro-Funktionen, Kündigung und mögliche Kulanzregeln beschließen. Danach Provider-/Store-Produkte serverseitig Nutzern zuordnen. Kaufstatus darf nur aus verifizierten Anbieterereignissen oder vertrauenswürdiger Anbieterabfrage entstehen. Success-Redirects und Clientmeldungen sind kein Zahlungsbeleg.

Webhook-Verarbeitung muss den unveränderten Request-Body nach Anbietervorgabe signaturprüfen, Zeitstempel-/Replay-Schutz umsetzen und Ereignisse atomar sowie idempotent deduplizieren. Zustände für Trial, aktiv, Zahlungsrückstand, Kündigung zum Laufzeitende, Ablauf, Erstattung und Rückbuchung sind festzulegen. Restore, Reconciliation, Support-/Erstattungsabläufe und Store-Sandbox-Tests gehören zum MVP.

**Abnahme:** Ein Kauf schaltet Funktionen erst nach Serverprüfung frei. Doppel-, verspätete und umgeordnete Webhooks führen nicht zu falschem Abozustand. Kündigung, Grace-Period, Refund und Restore werden gegen Testprodukte durchgespielt. Bis zur Freigabe zeigt die App keine aktive Kaufzusage.

**Offene Blocker:** Anbieter, Vertriebskanal, Preise, Steuer-/Verbraucherinformationen, Supportablauf und konkrete Pro-Matrix. Das Mobile-Projekt unterstützt die eingebaute Stripe-/Shopify-Integration nicht. Die Anhänge nennen mehrere Anbieter nur als Beispiele; es wurde keiner gewählt. Der enthaltene Billing-Sketch ist keine Produktionsimplementation: Raw-Body-Prüfung, Event-Namensraum, Ereignisreihenfolge sowie Restore/Refund/Reconciliation müssen vor Umsetzung neu geprüft werden. Store- und Rechtsprüfung sind externe Abhängigkeiten und nicht in den PT enthalten.

## P1: NRW-Newsfeed — 10–16 PT

**Aufgaben:** Eine verifizierte Primärquellenliste, NRW-Relevanz, Prüfrhythmus und redaktionelle Zuständigkeit festlegen. Die heutigen Karten als echte Datensätze in Backend und Datenbank übernehmen. Ein Eintrag benötigt mindestens Titel, kurze redaktionelle Zusammenfassung, Originalquelle, Herausgeber, Status, Gebiet/Tags sowie Veröffentlichungs-, Aktualisierungs- und zuletzt-geprüft-Datum.

Für ein MVP werden Quellen redaktionell eingepflegt oder automatisch nur als Entwurf vorgeschlagen. Eine berechtigte Person prüft und veröffentlicht. Die API liefert nur freigegebene Einträge; das Mobil-UI zeigt Quelle, Datum, Status und Original-Link. Korrekturen, überholte Meldungen, Duplikate und Fehlerzustände erhalten einen klaren Ablauf.

**Abnahme:** Demo-Inhalte werden nicht als Nachrichten ausgegeben. Jede Meldung hat eine erreichbare Originalquelle und sichtbare Herkunfts-/Datumsangaben. Nur geprüfte Inhalte erscheinen öffentlich. Ein leerer oder ausgefallener Feed behauptet keine Aktualität.

**Voraussetzungen:** Redaktionseigner, Quellenliste, Aktualitätsaussage und Korrekturprozess. Diese Schätzung setzt ein leichtes Admin-CRUD auf dem bestehenden Backend voraus, kein vollständiges CMS. Externe Feed-Lizenzen oder ein umfangreiches Redaktionssystem erhöhen den Aufwand.

## P2: Echtes Forum — 21–36 PT zusätzlich nach Auth

**Aufgaben:** Für einen ersten Umfang nur Textthemen und Antworten umsetzen. Dazu gehören Servermodelle, autorisierte API, Pagination, Bearbeiten/Löschen, Rate-Limits, Melden/Blockieren sowie mobile Listen-, Detail- und Schreibansichten. Demo-Themen bleiben getrennt und werden nicht als Nutzerbeiträge importiert.

Vor Öffnung braucht es Community-Regeln, Teilnahme-/Altersinformationen, Meldegründe, Triage, Eskalation und Einspruchsweg. Eine Moderationsansicht muss Meldungen annehmen, Inhalte ausblenden, Nutzer verwarnen oder sperren und Aktionen nachvollziehbar protokollieren. Bilder, Standortfelder und Direktnachrichten sind für das erste MVP ausgeschlossen.

**Abnahme:** Nicht angemeldete oder gesperrte Konten können nicht schreiben. Jeder Beitrag lässt sich melden; Nutzer können andere blockieren. Moderation kann Fälle bearbeiten und Entscheidungen auditieren. Forumbeiträge bleiben sichtbar als Nutzermeinungen getrennt von amtlichen oder redaktionellen Meldungen. Keine GPS-/EXIF-Daten werden veröffentlicht.

**Betriebsabhängigkeit:** Benannte Moderationsverantwortliche, Vertretung, Reaktionsziele und wiederkehrende Arbeitszeit. Diese laufenden Kosten sind nicht in den Implementierungstagen enthalten. Ohne Betriebsplan sollte der Bereich als Vorschau gekennzeichnet bleiben.

## P0: Produktiver KI-Betrieb und Releasehärtung — 5–9 PT zusammen

Der Mock-Modus muss für den Betrieb durch einen gewählten serverseitigen Vision-Provider ergänzt werden. Dazu gehören Schlüsselkonfiguration außerhalb des App-Bundles, Kosten-/Ratenlimits, repräsentative Testfälle und Monitoring für Timeout, Schemafehler und sichere Fallbacks. Die Pflanzenart- und Geschlechtskonfidenz bleibt probabilistisch; die Guardrails müssen auch mit echten Providerantworten in einem Testdatensatz geprüft werden.

Die übergreifende Releasehärtung umfasst native Kamera-/Galerie-/Metadatenprüfung, SQLite-Verhalten, API-Erreichbarkeit, sichere Fehlerzustände, Privacy-/Store-Angaben und einen Smoke-Test des vollständigen Android-Flows. Ein realer Android-Build und Gerätescreenshot sind Teil der Abnahme, nicht nur der Web-Preview.

**Abnahme:** Die produktive Analyse funktioniert mit einem serverseitigen Key. Fehlende Schlüssel oder Providerfehler liefern weiterhin einen sicheren Fallback. Es gibt ein Kostenlimit und eine benannte Person, die Fehler-/Qualitätsmeldungen bearbeitet. Der App-Start, Fotoaufnahme, Galerieimport, Analyse und lokales Journal sind auf einem Android-Gerät geprüft.

## Empfohlene Reihenfolge

1. **Sofort:** Android-Icon korrigieren und Geräte-/Installationsprüfung vorbereiten. Parallel Produktentscheidungen zu Limits, Pro-Leistungen, Preis, Vertriebskanal und News-Redaktion sammeln.
2. **Gemeinsame Basis:** Auth, SecureStore, Rollen, Admin-Seed und serverseitige Entitlements umsetzen. Diese Basis wird von Billing und Forum benötigt.
3. **Produktive Analyse:** Provider und Kostenbudget festlegen; reale Bildqualität mit Testfällen bewerten, ohne die bestehenden Sicherheits-Fallbacks zu lockern.
4. **Erste nutzbare Erweiterungen:** Den kuratierten NRW-Newsfeed und Billing nach ihren Entscheidungen parallel entwickeln, sofern Teamkapazität verfügbar ist.
5. **Forum erst nach Betriebsfreigabe:** Text-MVP und Moderation bauen. Vor öffentlicher Aktivierung müssen Regeln, Zuständigkeiten, Datenschutz und Eskalationen bereitstehen.
6. **Release:** Native Gerätetests, Datenschutz-/Store-Unterlagen, Nutzerfreigaben und Dashboard-Builds abschließen. Veröffentlichung ist ein eigener Schritt.

## Annahmen und nicht eingerechnete Arbeit

- Die Nutzeranhänge enthalten Entwürfe und Beispiele, keine fertigen Integrationen. Teile davon verwenden Fastify-Pfade, während FloraScan derzeit Express/tRPC/Drizzle nutzt. Code muss in die bestehende Architektur übertragen und mit isolierten Migrationstests geprüft werden.
- Billing-Schätzung setzt einen einzelnen Kanal und Anbieter voraus. Mehrere Anbieter, Kontenverknüpfung, iOS-Store-Unterstützung oder Cloud-Sync verändern den Umfang.
- Forum-Schätzung nimmt ein Text-MVP an. DMs, Bilder, Push, öffentliche Profile und größere Moderationswerkzeuge sind nicht enthalten.
- Externe Rechts-, Verbraucher-, Datenschutz- und Store-Prüfung ist nicht in den Personentagen enthalten. Sie ist vor Verkauf und öffentlichem Forum zu terminieren. Laufende Redaktion, Moderation, Support, Hosting- und Providerkosten sind ebenfalls ausgeschlossen.
- Die Entwicklungszeit addiert sich nicht direkt zur Kalenderzeit. Newsfeed und Icon können teilweise parallel laufen. Billing und Forum hängen von Auth, Rollen und Betriebsentscheidungen ab.

## Projektgrundlagen

Diese Planung baut auf [`requirements.md`](requirements.md), [`architecture.md`](architecture.md), [`README.md`](README.md) und [`product-strategy.md`](product-strategy.md) auf. Sie erweitert den dokumentierten Status, ohne noch nicht implementierte Funktionen als live auszugeben.
