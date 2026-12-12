# Pantilist

Mobile-first Einkaufslisten-PWA mit Kategorien, Favoriten, mehreren Listen, Themes und Offline-Nutzung.

## Gemeinsam einkaufen

Nach der Anmeldung erscheinen im Listenwähler die gemeinsamen Listen des unter „Familie“ gewählten Haushalts. Dort können Admins auch eine gemeinsame Liste anlegen. Über „Artikel“ fügt ein Admin direkt hinzu, ein Mitglied stellt einen Wunsch. Beide wählen Kategorie, Farbe, Menge und Einheit und können am Kontrollkreis abhaken. Admins können über „⋯“ auch bestehende Artikel bearbeiten. Eigene Kategorien werden aus den geladenen Artikeln der gemeinsamen Liste angeboten. Private Listen bleiben lokal. Nach einem Neustart startet die App mit der privaten Liste.

## Arbeitsplan für Build 044 bis 049

Private und gemeinsame Listen verwenden dieselbe Einkaufsansicht. Die Standardliste ist die Vorlage für Artikelzeilen, Farben, Fortschritt und Bedienung. Rollen und Synchronisierung bleiben im Familienbereich sichtbar. Beim Einkauf erscheinen Hinweise nur bei Problemen oder ausstehenden Änderungen.

044 (umgesetzt) · Gemeinsame Listen nach Kategorien gruppieren und innerhalb jeder Gruppe alphabetisch sortieren. Erledigte Artikel einklappen und bei der Suche berücksichtigen. Ein Familiensymbol kennzeichnet die gemeinsame Liste.

045a · Individuelle Rechte für Familienmitglieder und Wünsche ohne Listenzugriff.

045b · Admins verwalten Kategorien, Farben und Reihenfolge je Familienliste. Alle Geräte übernehmen Änderungen. Bestehende Zuordnungen bei der Umstellung erhalten.

046 · Mengen direkt ändern, Bearbeiten und Löschen mit Rückgängig-Funktion gemäß Rolle. Bei möglichen Duplikaten nachfragen, bevor Mengen zusammengeführt werden. Unterschiedliche Einheiten oder Kategorien bleiben getrennt.

047 · Frühere Einkäufe, Vorschläge und automatische Kategoriezuordnung aus der jeweiligen Familienliste. Private Daten bleiben auf dem Gerät.

048 · Glocke mit Zahl offener Anfragen und direktem Zugang zum Anfragezentrum, auch über Push.

049 · Praxistest mit zwei Smartphones und beiden Rollen. Anmeldung, Wünsche, Freigabe, Push, Abhaken, Offline-Abgleich und Listenwechsel prüfen.

## Geplante Rechte für Familienmitglieder

Entscheidung für Build 045a · Admins legen die Rechte für jedes Familienmitglied einzeln fest. „Nur Wünsche“ und „Gemeinsam einkaufen“ sind mögliche Voreinstellungen. Einzelne Rechte lassen sich nachträglich ändern. Private Listen bleiben unabhängig.

Wer nur Wünsche senden darf, erreicht „Wunsch senden“ direkt im Familienbereich. Artikel und optional Menge, Einheit und Hinweis genügen. Die App verlangt keine Listenauswahl und lädt keine Listeninhalte oder daraus abgeleiteten Vorschläge. Der Admin entscheidet über Freigabe, Zielliste und Kategorie. Build 044 verlangt noch eine Zielliste beim Einreichen. Dafür müssen Datenmodell, API und Oberfläche angepasst werden.

Wer gemeinsam einkauft, kann die freigegebene Liste sehen, Artikel abhaken und wieder öffnen. Abhaken setzt Leserechte voraus. Der Entzug des Leserechts entzieht auch das Abhaken. Daraus folgen keine Rechte zum Bearbeiten, Löschen, Freigeben oder Verwalten der Kategorien.

Vorschlag für die Oberfläche · Familie → Mitglieder → Person → Rechte. „Nur Wünsche“ als Startwert für neue Mitglieder. Für bestehende Mitglieder ist die Übernahme bisheriger Rechte vor der Umstellung festzulegen.

Prüfkriterien · Der Server prüft jede Freigabe beim Lesen und Schreiben. Nach einem Entzug werden auch vorgemerkte Offline-Änderungen beim Abgleich neu geprüft. Tests mit zwei unterschiedlich berechtigten Mitgliedern müssen zeigen, dass sich ihre Rechte unabhängig ändern lassen und Wünsche ohne Listenzugriff beim Admin ankommen.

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

## Entwicklungsstand vom 12.12.2026

[Family 04 · Build 044 · SW v60](https://pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app) · [Entwurf #3](https://github.com/p4ntimus/Pantilist/pull/3). Produktion: Shopping Build 010.

Nach Auswahl der Option unter der E-Mail-Adresse blieb der Haushalt im Praxistest nach vollständigem Neustart von Microsoft Edge ohne neuen Code erreichbar. Die Erneuerung nach Ablauf des Zugangstokens ist noch im Alltag zu prüfen.

Die Anmeldung übersteht ein Neuladen im selben Tab bis zum Ablauf der Sitzung. „Auf diesem Gerät angemeldet bleiben“ speichert auf Wunsch auch die erneuerbare Sitzung im Browserprofil. Abmelden entfernt die gespeicherte Sitzung. Nur auf privaten Geräten auswählen.

Am 09.12. erreichte eine manuelle Push-Nachricht über Edge das Windows-Benachrichtigungscenter. Am 10.12. wurde in Pantilist-Dev der Dispatch-Token in Vault hinterlegt. Der Probeaufruf lieferte HTTP 200. Datenbankversand und Minutenjob wurden aktiviert. Der erste Lauf um 19:28 Uhr war erfolgreich und fand keine offenen Aufträge. Dieser Lauf belegt noch keine automatische Zustellung an ein zweites Konto.

Offen bleiben eine echte Einkaufsanfrage mit zwei Konten und die Zustellung am Smartphone. Seit Build 036 meldet die App den Registrierungsstatus ohne pauschale Aussage zum Versand. Der dokumentierte Status bezieht sich auf den letzten bestätigten Test in der Entwicklungsumgebung.

## Mobile Bedienung

Ein Tipp auf den Listennamen öffnet direkt darunter die Auswahl. „Neue Liste erstellen“ legt eine private Liste an. Unter „Aktive Liste verwalten“ stehen der vollständige Name, Umbenennen und Löschen. Das Plus unten öffnet die Artikeleingabe.

Unter „Einstellungen → Darstellung“ zeigt eine Vorschau die gewählte Schriftgröße und das Design. Die drei Größen gelten für die Einkaufsansicht, Dialoge und Einstellungen. Auf schmalen Bildschirmen stehen Mengen bei großer Schrift unter dem Namen. Die untere Navigation begrenzt die Schriftgröße je nach Breite.

Die Einstellungen haben fünf Unterseiten. Zurück führt zur Übersicht, das Kreuz direkt zur Einkaufsliste. Version und Updateprüfung stehen unter „Über Pantilist“. Sobald eine neue Version bereitsteht, führt ein Hinweis unter der Liste direkt dorthin. Die Installation erfordert eine Bestätigung. Die Geräteanmeldung erfolgt weiterhin im Familienbereich für Admins.

Die Listenauswahl öffnet sich direkt unter dem Listennamen. In privaten Listen markiert nur die Abhakfläche einen Artikel als erledigt. Die Menge lässt sich in der Zeile ändern.

Unter „Einstellungen → Kategorien“ ordnen die Pfeile die Kategorien der aktiven privaten Liste. Antippen öffnet den Editor für Name, Symbol und Farbe. Beim Löschen wählst du zuerst die Zielkategorie für vorhandene Artikel, frühere Käufe und gespeicherte Favoriten. Die letzte Kategorie bleibt geschützt.

Seit Build 037 gibt es weder eine Favoritenleiste noch eine Favoriten-Unterseite. Bestehende Favoriten aus lokalen Listen und Sicherungen bleiben als Vorschläge erhalten. Beim Tippen zeigt die App je privater Liste bis zu fünf Treffer. Exakte Namen stehen vor Wortanfängen und sonstigen Treffern. Innerhalb dieser Gruppen zählen zuerst die Kaufhäufigkeit und dann der letzte Kauf.

„Erledigte löschen“ übernimmt abgehakte Artikel in die lokale Historie. Ein bloßes Abhaken zählt noch keinen Kauf. Pro Name und Kategorie erscheint ein Vorschlag mit der zuletzt gekauften Menge und Einheit. Eine ausdrücklich eingegebene Menge wie „2 l Milch“ hat Vorrang. Unter „Frühere Einkäufe“ entfernt × nach Bestätigung nur den jeweiligen Verlaufseintrag. Artikel der aktuellen Liste und alte Favoriten können weiterhin als Vorschläge erscheinen.

Die [Änderungshistorie](CHANGELOG.md) fasst Build 024 bis 040 zusammen. Die [Roadmap](https://docs.google.com/document/d/1aBd_ES-ucbKYlOCVTpeUW9UfHZ2HiDP018nOEs-FNZ8/edit) enthält die offenen mobilen Prüfungen und die nächsten Vorschläge.

## Historischer Stand – 08.12.2026

- Produktion: Shopping 05 · Build 010, SW v15, main (https://pantilist.vercel.app). Lokale Listen bleiben ohne Konto nutzbar.
- Entwicklung: Family 04 · Build 017, SW v23, Branch feature/family-foundation, Draft-PR #3 (https://github.com/p4ntimus/Pantilist/pull/3). Preview: https://pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app .
- Family: echter E-Mail-Code-Login, Haushaltsgründung und Wiederanmeldung mit einem Konto bestätigt. Gemeinsame Listen, Anfrage-/Genehmigungslogik, Administrator-Anfragezentrum, Checkliste, versionsgeprüfte Änderungen, 30-Sekunden-Vordergrundabgleich und persistente Offline-Artikelwarteschlange implementiert und automatisiert geprüft. Keine automatische Übertragung privater Listen. Kein vollständig offlinefähiger Neustart, keine dauerhafte Anmeldung.
- Push: private Abonnements, Queue, Claim/Validate/Ack mit Lease, Cooldown, TTL und begrenzten Wiederholungen, generischer Service-Worker-Empfang vorbereitet. Versand und Geräteanmeldung deaktiviert; keine Edge Function, kein Cron, keine VAPID-Konfiguration oder echte Zustellung bestätigt.
- Geprüfter Quellstand 9abc82d576312d0763acad67c1a3fd7fbf3e06bd: 51 JS + 18 Chromium = 69/69, PostgreSQL-CI und anonymer Cloud-API-Smoke erfolgreich. Sechs Cloud-Migrationsversionen entsprechen GitHub. Kein vollständiges Sicherheitsaudit oder realer Mehrgeräte-/Mehrkontentest.
- Offen vor Family-Freigabe: sicherer Push-Sender und Opt-in/Opt-out, verifizierte Mail-Absenderdomain für weitere Empfänger, reale Zwei-Konten-/Mobiltests, Datenschutz/AVV, Kontolöschung, Auth-/Session-Härtung, Rollen/Sync/Offline-Fehlerpfade, Usability und Betriebsgrenzen. Erst nach Freigabe auf main.
- Budget, Smart (Preisvergleich/Barcode/Kassenbon) und Home (Vorräte/Mahlzeiten) bleiben geplante Meilensteine.

Datenbankdetails: [supabase/README.md](supabase/README.md). [Entwicklerhandbuch und Roadmap](https://docs.google.com/document/d/1aBd_ES-ucbKYlOCVTpeUW9UfHZ2HiDP018nOEs-FNZ8/edit).
