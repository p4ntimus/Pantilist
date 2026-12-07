# Pantilist – Entwicklungsregeln

- Änderungen auf einem separaten Branch vorbereiten, atomare Commits bevorzugen. Kein Merge oder Produktionsdeployment ohne Freigabe des Projektleiters.
- Vor Änderungen aktive Einstiegspunkte und Datenformate lesen. Bestehende localStorage-Daten und stabile Listen-IDs erhalten; Migrationen validieren und sichern.
- Keine API-Schlüssel, Zugangsdaten oder privaten Einkaufsdaten committen. Benutzereingaben sicher rendern.
- Bei Änderungen an App-Dateien Buildkennung und Service-Worker-Cache-Version gemeinsam erhöhen. Alle aktiven Assets müssen offline verfügbar bleiben.
- Regressionstests und echte Chromium-Browsertests müssen bestanden sein. Fehlende Hardware-/Integrationstests offen kennzeichnen.
- Mobile-first, klarer Einkaufsablauf, ausreichend große Touch-Ziele, keine unnötigen Dialoge oder Werbung im Kernablauf.
- Neue Funktionen mit Akzeptanzkriterien und Tests dokumentieren; Changelog und Entwicklerhandbuch fortführen.
- Familien-/Cloud-Funktionen brauchen serverseitige Berechtigungen und Datenschutz. Preisangaben nur aus nachvollziehbaren Quellen; fehlende Werte nicht erfinden.
