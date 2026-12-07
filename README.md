# Pantilist

Mobile-first Einkaufslisten-PWA mit Kategorien, Favoriten, mehreren Listen, Themes und Offline-Nutzung.

## Entwicklung

Vanilla JavaScript (ES-Module), HTML und CSS. Die App liegt in `Pantilist/`, Einstieg ist `index.html`. Keine Build-Abhängigkeiten für die App selbst.

- `assets/js/main.js`: Start, Listenverwaltung und Update-Steuerung
- `storage.js`, `state.js`: lokale Datenhaltung und Migration
- `list.js`, `categories.js`, `favorites.js`: Fachlogik
- `ui.js`, `dragdrop.js`, `settings.js`: Oberfläche
- `assets/css/style.css`, `assets/css/themes/`: aktive Styles
- `service-worker.js`, `manifest.json`: installierbare Offline-App

## Tests

Aus der Repository-Wurzel mit Node.js 22:

```sh
node --experimental-default-type=module --test tests/*.test.mjs
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
node --test tests/mobile.browser.mjs
```

Auf Linux können zusätzliche Chromium-Systembibliotheken nötig sein (`npx playwright install --with-deps chromium`). Die Browsertests starten ihren eigenen lokalen HTTP-Server; sie verändern keine echten Einkaufsdaten. GitHub Actions führt beide Testgruppen für Pull Requests aus.

## Entwicklungsversion und Freigabe

Buildkennung in `Pantilist/index.html`, Cache-Version in `Pantilist/service-worker.js`. Beide bei Änderungen am App-Shell gemeinsam erhöhen. Versionswechsel im Browser testen; keine Browserdaten zur Aktualisierung löschen. Preview-Deployments dienen der Prüfung, `main` ist der Produktionsbranch. Merge erst nach Freigabe.

Pantilist bleibt auch künftig ohne Familienkonto als lokale Einkaufsliste nutzbar. Familienanfragen, Synchronisation, Preisvergleich und Budget sind geplante Funktionen, nicht Teil dieser Entwicklungsversion.
