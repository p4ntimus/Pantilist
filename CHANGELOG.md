# Changelog

## Unreleased – Family, Build 023 – 10.12.2026

- „Auf diesem Gerät angemeldet bleiben“ ist direkt unter der E-Mail-Adresse sichtbar. Die ganze Zeile lässt sich antippen.
- Praxistest in Edge bestanden. Nach dem Browserneustart öffnete sich der Haushalt ohne neuen E-Mail-Code.

## Unreleased – Family, Build 022 – 09.12.2026

- Ungültige oder abgelaufene Anmeldecodes erhalten eine eigene Meldung. Bei erneuter Anforderung leert die App das Codefeld.

## Unreleased – Family, Build 021 – 09.12.2026

- Sitzung im Tab wiederherstellen und auf Wunsch im Browserprofil verlängern.
- Erster bestätigter WNS-Empfang mit Build 020. Pausierte Zeitsteuerung für Pantilist-Dev vorbereitet.

## Unreleased – Family, Build 017 – 08.12.2026

- Push-Grundlage: private Abonnements, generische Gerätewarteschlange, serverseitige Claim-/Validate-/Ack-Logik mit Versandlimits und Ablauf; nur Service-Rolle darf Versandaufträge bearbeiten.
- Service Worker zeigt ausschließlich generische Push-Ereignisse auf der Entwicklungsadresse. Geräteanmeldung und Versand bleiben deaktiviert; keine echte Push-Zustellung.
- Stand nach Migrationsabgleich: 69/69 App-Tests, DB-CI und anonymer Cloud-API-Smoke erfolgreich (9abc82d). Kein neuer App-Build durch den reinen Dokumentations-/Migrationsabgleich.

## Unreleased – Family, Build 016

- Haushaltsweites Admin-Anfragezentrum mit offenen/verschobenen Anfragen, direkter Entscheidung und Aufgabenanzahl. Kein Push oder Ungelesen-Status.

## Unreleased – Family, Build 015

- Persistente, konten-/haushalts-/listenbezogene Offline-Outbox für bereits geladene gemeinsame Artikel. Replay bei Verbindung, Konfliktschutz; kein vollständiger Offline-Neustart.

## Unreleased – Family, Build 014

- Gemeinsame Artikel abhaken/wieder öffnen, Fortschritt, Versionskonflikte und automatischer 30-Sekunden-Vordergrundabgleich.

## Unreleased – Family, Build 013

- Separate gemeinsame Listen und Einkaufsanfragen, Admin-Genehmigung/-Verschiebung/-Ablehnung. Atomare Anlage genau eines genehmigten Artikels; keine lokalen Listen übertragen.

## Unreleased – Family, Build 012

- Cloud-Anmeldung ausschließlich am Family-Preview-Host aktiviert. Resend-Testabsender und zwei E-Mail-Code-Vorlagen. Echter Login, Haushaltsgründung und Wiederanmeldung mit einem Konto bestätigt. Zweites Konto/Domain weiterhin offen.

## Unreleased – Family, Build 011

- Separater optionaler Familienbereich, E-Mail-Code-Anmeldung und Haushalts-/Einladungs-API vorbereitet. Zu diesem historischen Stand deaktiviert. Keine Übertragung lokaler Einkaufslisten.

## Shopping, Build 010 – 07.12.2026

- Recovery-Ansicht nach fehlgeschlagenem Start: Originaldaten exportieren und validierte Sicherung explizit wiederherstellen, Original zusätzlich archivieren.
- Schutz vor veraltetem Speicherstand: Schreibprüfung, Storage-Event/Fokus-Prüfung, Sperrhinweis mit Neuladen. Kein atomarer Mehrtab- oder Cloud-Sync.

## Shopping, Build 009

- App-eigene Eingabe-, Bestätigungs- und Meldungsdialoge, Fallback bei fehlender Dialog-Unterstützung.
- Lokaler JSON-Export aller Listen inkl. Historie; validierter, additiver Import mit kollisionsfreien Kopien und Rollback bei Speicherfehler. Keine Überschreibung vorhandener Listen.

## Shopping, Build 008

- Artikelbearbeitung im App-Dialog mit Speichern/Abbrechen, Name, Menge, Einheit, Kategorie und Listenwechsel.
- Einzelne und erledigte Artikel löschen und letzte Löschung je Liste während der Sitzung rückgängig machen; spätere Ergänzungen bleiben erhalten.
- Kategorie-Reihenfolge per Touch-Pfeilen und Drag-and-drop, mit sofortiger Aktualisierung.

## Shopping, Build 007

- Lokale Einkaufshistorie aus abgeschlossenen und entfernten Artikeln, Vorschläge aus Historie/Favoriten/Liste, explizite Mengen- und Einheitenerkennung.
- Kategorieüberschriften, Erledigt-Gruppe und filterabhängige Gruppensichtbarkeit. Historie optional löschbar, keine Cloud.

## Shopping, Build 006

- Kompakte mobile Hauptansicht, Eingabe im Mittelpunkt, Fortschritt und Abhakflächen.
- Artikel nach offen/erledigt und Kategorien sortiert dargestellt; Suche bleibt beim Rendern aktiv, leere Favoriten ausgeblendet, keine Werbeplatzhalter.
- Alle sechs Themes mit gemeinsamem Layout. Wieder hinzugefügte erledigte Stückartikel werden reaktiviert.

## Foundation, Build 005 – 07.12.2026

- Schutz vor doppelten Listennamen und reservierten Objektschlüsseln, sichere Kategorien- und Favoritenmigration.
- Validierte Datenmigration mit Sicherung und Schreibsperre bei Ladefehlern.
- HTML-Ausgabe abgesichert; manuelle Artikeleingabe korrigiert.
- Vollständiger Offline-App-Cache, sichtbare Buildkennung und Update-Steuerung.
- Listen umbenennen und nach Bestätigung löschen; letzte Liste bleibt erhalten.
- Automatisierte JavaScript- und Chromium-Browsertests; Testversionen unabhängig von Build-/Cache-Nummern.
- Ungenutzte alte JavaScript- und CSS-Dateien entfernt. Root-Icons als Kompatibilitätsreserve beibehalten; aktive Icons liegen unter assets/img.
- README und Entwicklungsregeln ergänzt.

Foundation wurde auf main übernommen. Löschen von Listen ist endgültig; Export/Wiederherstellung bleiben geplant.
