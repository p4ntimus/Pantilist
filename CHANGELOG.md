# Changelog

## Unreleased – Family, Build 011

- Separater optionaler Familienbereich, E-Mail-Code-Anmeldung und Haushalts-/Einladungs-API vorbereitet. Standardmäßig deaktiviert (kein Supabase-Projekt konfiguriert). Keine Übertragung lokaler Einkaufslisten.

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
