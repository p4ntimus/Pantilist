# Pantilist

Mobile-first Einkaufslisten-PWA mit Kategorien, Favoriten, mehreren Listen, Themes und Offline-Nutzung.

**Vorschau vom 22.12.2026 · Family 05 · Build 055 · SW v115**  
[App öffnen](https://pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app/) · [Einkaufsmodus und Lesbarkeit](#einkaufsmodus-und-lesbarkeit) · [Praxistest 049](#praxistest-049) · [Änderungsprotokoll](CHANGELOG.md)

## Geschlossene Alpha · 055

Ersthinweis für neue Browserprofile, Datenschutz-Kurzhilfe v9. Keine Erweiterung des Testkreises, solange Anbieterprüfung, Rechtsgrundlagen, Fristen und der vollständige Löschtest offen sind. Die private Testinformation bleibt erforderlich.

Der SQL-Test in tests/family/authorization.sql simuliert die manuelle Bearbeitung in pantilist_test mit künstlichen Konten und Rollback. Die Zuordnung removed_by muss ausdrücklich bereinigt werden. Die Simulation ersetzt keinen Test von Supabase Auth, Sitzungen, Sicherungen und Endgeräten.

## Sicherheit · 052

Bei „Angemeldet bleiben“ gilt ab Build 054 ein lokales Zeitfenster von 90 Tagen seit Anmeldung oder letzter Bedienung im sichtbaren Pantilist-Fenster. Auch die private Liste zählt. Nur Zeitpunkt und eine zufällige Sitzungskennung werden für die Aktivität lokal gespeichert. Eine Tokenrotation, das Laden der Seite oder die automatische Synchronisation verschiebt die Grenze nicht. Beim Upgrade bleibt bei gültigen 14-Tage-Sitzungen der ursprüngliche Fristbeginn erhalten. Abgelaufene Sitzungen werden verworfen. Eine serverseitige Sitzungsbegrenzung und ein Wechsel auf HttpOnly-Cookies sind offen. Keine Browserdaten auf gemeinsam genutzten Geräten belassen. Die Web-App nutzt Sicherheitsheader über die Projektkonfiguration in Pantilist/vercel.json.

Geschützte Exporte verwenden Web Crypto mit AES-256-GCM, eigener Zufallskennung für jede Schlüsselableitung (16 Byte Salt), 12 Byte IV und PBKDF2-SHA-256 (600000 Iterationen). Passwort und Datei werden lokal verarbeitet. Private Arbeitsdaten, Rohdaten für die Wiederherstellung und bewusst ungeschützte JSON-Kopien sind weiterhin unverschlüsselt. Lokale Daten sind nicht an ein Google-Konto gebunden.

### Löschanträge in der geschlossenen Alpha

1. Die Projektleitung prüft an jedem Testtag die offenen Anträge in family_private.deletion_requests. Die separate Alpha-Aufgabe in ChatGPT prüft stündlich, ob ein neutraler Sammelhinweis per Gmail nötig ist. Anträge speichern Konto-ID, Antragszeit und Versandstatus. Eine zufällige Sammelkennung gilt 20 Minuten für den Versand. Vor Versand erneut prüfen. Erst nach Versandbestätigung markieren. Bei unklarer Bestätigung sind Doppelmeldungen möglich. Den Eingang unabhängig vom E-Mail-Versand kontrollieren. Bei Umstellung die Aufgabe pausieren, das betriebliche Postfach prüfen, den privaten Empfänger ersetzen und die Datenschutzinformation anpassen. Prüfen, ob ein Antrag noch offen ist, bevor er bearbeitet wird. Keine Kennungen im Repository ablegen.
2. Identität über einen vereinbarten privaten Kontakt prüfen und Folgen klären. Bei der letzten Adminrolle Übergabe oder Entscheidung über gemeinsame Inhalte einholen. Datensparsam dokumentieren. Eine Rücknahme beendet den offenen Antrag.
3. Vor der Ausführung die Zuordnung von Mitgliedschaften, Einladungen, Push-Abos, Offline-Vormerkungen, Sitzungen und geteilten Daten prüfen. Bei unklarer Zuordnung keine Daten löschen. Die Kontolöschung erfolgt manuell. Erneuerbare Sitzungen widerrufen, aktuelle Zugriffe berücksichtigen und Rechte entziehen. Rücknahme unmittelbar vor Ausführung erneut prüfen. Durch Löschen des Auth-Kontos entfällt die Antragszeile automatisch.
4. Rechte, verbleibende Inhalte und Wiederherstellung aus Sicherungen isoliert nachprüfen. Abschluss privat bestätigen. Gerätekanäle und private Listen verwaltet der Nutzer auf dem Gerät. Alte Backups und anonyme Rückmeldungen sind gesondert zu behandeln. Vor Ausweitung Löschung und Wiederherstellung vollständig mit Testkonten proben und Fristen festlegen.

Geräte-Push bleibt ohne Konto verfügbar. Den internen Namensraum pantilist_device nicht in der Data API freigeben. PostgreSQL-Tests laufen getrennt von der Alpha. Auf zwei Smartphones mit Testdaten den Familienwechsel und Rechteentzug nach einer Offline-Phase prüfen.

## Gemeinsamer Einkauf · 051

Häkchen in der geladenen Familienliste werden vor dem Netzwerkaufruf lokal vorgemerkt. Läuft schon ein Abgleich, folgt eine weitere Prüfung. Bei Versionskonflikten gilt der Serverstand. Bestätigter Entzug der Lese- oder Abhakrechte verwirft ausstehende Häkchen des betroffenen Kontos für diese Familie. Ein Verbindungsfehler allein löscht sie nicht. Nach einem Offline-Neustart ist die Familienliste erst nach erneuter Prüfung verfügbar.

Praxistest mit zwei Geräten offen. Gleichzeitig denselben Artikel ändern, offline abhaken, wieder verbinden und den Stand vergleichen. Mit separater Testliste während der Trennung Abhakrecht entziehen und nach erneuter Freigabe auf unerwartete Änderungen prüfen. Den Android-Startbildschirm nach dem Manifest-Update auf „Pantilist“ prüfen.

## Stabilisierung · 050g

Private Kategorien lassen sich nur aus dem aktuellen Editor und derselben unveränderten Liste ablegen. Abbruch verwirft den Startindex. Fremde Inhalte lösen keine Änderung aus. Beim Ziehen am Griff zählt die ganze Zielzeile.

Nach einem vorübergehenden Verbindungsfehler bei der Push-Erstanmeldung kann eine Person ausdrücklich einen einzelnen Kanal für 24 Stunden vormerken. Lokal stehen nur Kanal und Ablaufzeit. Die App prüft die Vormerkung beim Start, bei Rückkehr in den Vordergrund und bei erkannten Verbindungswechseln. Die Browserfreigabe muss bereits vorliegen. Aufheben ist in den Benachrichtigungseinstellungen möglich. Keine Wiederholung einer unbestätigten Serveränderung ohne neue Aktion. Der Mobilfunkfehler P10 bleibt auf einem zweiten Gerät zu untersuchen.

## Ausgangslage vor 050g · 21.12.2026

**Geschlossene Alpha · Praxistest 049 läuft.** [App-Stand 050f](https://github.com/p4ntimus/Pantilist/commit/bcf121e925e1718bd4aa7d029bb8a498d80db3bd) in der Vorschau geprüft. [83 Funktionstests und 41 Chromium-Tests](https://github.com/p4ntimus/Pantilist/actions/runs/50678212925) sowie [Datenbanktests](https://github.com/p4ntimus/Pantilist/actions/runs/50678212935) bestanden. Die mobilen Tests simulieren Familienkonten und ziehen mit einem Mauszeiger. Der Griff ist noch mit dem Finger zu prüfen.

| Prüfpunkt | Ergebnis | Nächster Nachweis |
|---|---|---|
| Beitritt und Anfragen | Von den Beteiligten bestätigt | 2 l und 1 l Milch zusammenführen, nach Neustart 3 l auf beiden Geräten |
| Kategoriefarben und Sortierung | Automatisiert geprüft | Admin verschiebt eine Kategorie mit dem Finger über drei Plätze. Mitglied sieht nach Abgleich und Neustart Farbe und Reihenfolge. Privatliste unverändert. |
| Offline und Rollen | Gerätetest offen | Auf B offline abhaken, wieder verbinden und mit A abgleichen. Im Testhaushalt danach Leserecht entziehen und neu laden. |
| Feedback | Bei der Prüfung keine gespeicherten In-App-Berichte | Beide Personen bewerten den Gesamteindruck unabhängig. Rückmeldungen im Gespräch getrennt auswerten. |

### Befunde vor 050g und Reihenfolge

1. **Private Desktop-Sortierung** · Im isolierten Test von dragdrop.js blieb nach abgebrochenem nativem Ziehen der Startindex erhalten. Ein fremdes Ablegen auf Position 3 verschob anschließend A in der Testliste A, B, C ans Ende. Abbruch und fremde Drops absichern. Beim Test auch einen Listenwechsel einbeziehen. Der Touch-Griff nutzt eigene Pointer-Ereignisse.
2. **P10 bei der Erstaktivierung** · Ein zweites Profil im Mobilfunknetz prüfen. In Chrome ist der Verweis auf denselben Browser wenig hilfreich. Alternative mit WLAN nennen, ohne einen Netzfehler als Ursache festzuschreiben. Kein laufendes Abo für den Test löschen.
3. **Test 049 abschließen** · Die offenen Geräteprüfungen durchführen. Bei falschen Daten oder unerwartetem Zugriff den betroffenen Ablauf zuerst korrigieren. Vor zusätzlichen Haushalten bleiben Information, Kontakt, Widerruf, Löschweg und Anbieterprüfung offen.

## Praxistest vom 20.12.2026 · 050d4

Im Android-Test scheiterte die Erstregistrierung über mobile Daten in Chrome und in der installierten PWA mit P10. Über WLAN ließen sich beide Kanäle aktivieren. Nach Neustart über LTE blieben beide aktiv. Ein Systemhinweis erreichte das gesperrte Gerät bei geschlossener App über LTE. Der App-Punkt erschien und Antippen öffnete den passenden Hinweis. Die Ursache der fehlgeschlagenen Registrierung ist offen. Vergleich mit einem zweiten Gerät und Netz steht aus. Automatisches Vormerken der Auswahl ist ein Vorschlag. Abmeldung, Widerruf sowie der separate Update-Kanal bleiben eigenständige Tests.

## Kategorien sortieren · 050f

Den Griff ⠿ neben dem farbigen Namen mit Finger oder Maus ziehen. Die Pfeile bleiben für Einzelschritte. In der Familienliste gilt die Reihenfolge für alle Mitglieder. Die Funktion family_move_category prüft über die bestehende Kategorieverwaltung Adminrechte und Listenrevision und speichert alle Schritte in einer Transaktion. „Sonstiges“ bleibt dort am Ende.

## Kategoriefarben · 050e2

Einstellungen → Kategorien folgt der aktiven Liste. Bei geöffneter Familienliste gelangen Admins direkt zu deren gemeinsamer Verwaltung. Andere Mitglieder sehen einen Hinweis auf die Adminrechte. Die gemeinsame Palette gilt auch für vorhandene Artikel, deren gespeicherte Einzelwerte noch älter sind. Private Einstellungen bleiben getrennt.

Unter Einstellungen → Kategorien auf eine Kategorie tippen. Über das Farbfeld, die Vorschläge oder „Farbe selbst mischen“ eine eigene Farbe wählen und speichern. Die RGB-Regler und der sechsstellige Hex-Code funktionieren direkt in der App. Familienadmins bearbeiten die gemeinsame Palette unter Kategorien verwalten. Bereits gespeicherte Farben bleiben bis zum Speichern unverändert.

Private und gemeinsame Artikelzeilen verwenden die gewählte Farbe vollflächig, auch im Einkaufsmodus. Die Textfarbe folgt der Helligkeit. Hoher Kontrast verstärkt die Kontur. Auf dem Smartphone noch mit Rot, Magenta und Grün gegen die Farbauswahl prüfen.

## Benachrichtigungen · 050d4

Bei einem möglichen vorübergehenden Abbruch der Push-Anmeldung wartet Pantilist 1,5 Sekunden und prüft das Abo vor einem zweiten Versuch. Bleibt der Fehler bestehen, bitte den Code P01 bis P10 melden. Keine Website-Daten löschen. Die Codes stehen für Hintergrunddienst, Speicher, Registrierungslimit, Verbindung, Dienst nicht verfügbar, Dienstfehler, Schlüssel oder sonstigen Abbruch. Bei P06 versucht Pantilist eine getrennte Registrierung unter dem Scope _device-notices/ auf derselben Adresse. P09 bedeutet, dass der zweite Hintergrunddienst nicht gestartet werden konnte. P10 bedeutet, dass beide Anmeldungen denselben Dienstfehler melden. Beide verwenden weiterhin den Push-Dienst des Browsers.

Unter Einstellungen → Benachrichtigungen lassen sich Updates und Systemhinweise ohne Konto pro Browserprofil aktivieren. Anfragen bleiben an die Adminrolle der Familie gebunden. Die Abmeldung trennt Familienanfragen. Die App-Kanäle bleiben aktiv, wenn die Abmeldung erfolgreich ist. Die Gerätefunktion sendet keine Kontoanmeldung. Sie prüft bei jedem Zugriff die Schlüssel des Browser-Abos und speichert keine Konto-ID. Für die geschlossene Alpha begrenzt die Datenbank neue Anmeldungen auf 100 Geräte und drosselt sie ab 12 kürzlich geänderten Geräten pro Minute. Bestehende Geräte werden nicht in neue Kanäle übernommen.

Bei einer neuen Version erscheint „Was ist neu?“ einmal pro Browserprofil. Der Text ist unter „Über Pantilist“ erneut abrufbar. Ein neuer Versionshinweis muss zum jeweiligen Build passen. Vor Versand Texte im Service Worker und in der App prüfen. Der Worker zeigt nur fest definierte Meldungen. Bei der ersten Migration auf v96 kennen ältere Worker die neuen Kanäle noch nicht.

**Betrieb nur im Testprojekt.** Vor einem autorisierten Versand als Projektleitung genau einmal die private Datenbankfunktion `family_private.enqueue_announcement` mit dem Typ `app-update` oder `system-info` aufrufen. Der Rückgabewert zählt neu vorgemerkte Geräte, keine bestätigten Zustellungen. Keine automatischen Aussendungen beim Deployment. Keine Schlüssel, Nutzerdaten oder Freitexte an die Versandfunktion übergeben. Familienanfragen haben Vorrang. Offene Meldungen desselben Typs werden zusammengefasst. Drei Zustellversuche innerhalb einer Stunde, erneute Prüfung vor Versand. Wiederholte Aufrufe nach Abschluss lösen erneuten Versand aus.

## Google-Anmeldung im Test

Vor dem Login nennt die App die Daten des Basisprofils. Supabase Auth kann diese im Konto und im Zugriffstoken verarbeiten. Es gibt keine automatische Übernahme des Google-Vornamens in den Profileditor mehr. Bestehende Familienprofile bleiben unverändert. Die App fordert keine zusätzlichen Google-Berechtigungen an. Vor der Erweiterung den tatsächlichen Google-Zustimmungsbildschirm, die OAuth-Konfiguration und den Kontakt- und Löschweg prüfen. Die Trennung von Google ersetzt keine Kontolöschung.

## Geschlossene Alpha · 21.12.2026

Familienbeitritt, Push und Einkaufsanfragen wurden im Praxistest bestätigt. Der [Datenschutzhinweis](Pantilist/datenschutz.html) ist eine Kurzhilfe. Die persönliche Testinformation mit Kontaktdaten wird getrennt und privat bereitgestellt. Keine echten Testinhalte, keine weiteren Haushalte vor Abschluss der Prüfung. Keine Freigabe für den öffentlichen Betrieb.

- Bei Anfragen privat den Eingang, die Frist und die Bearbeitung festhalten. Identität mit möglichst wenigen Informationen prüfen. Keine Passwörter oder Zugriffscodes verlangen. Gemeinsame Daten, letzte Adminrolle, Gerätesitzungen und Sicherungen vor einer Löschung einzeln prüfen.
- Offene Prüfungen umfassen Zwecke und Rechtsgrundlagen pro Datenfluss, Gerätezugriffe, Empfänger und Verträge, Länder, Protokolle, Löschfristen, Sicherungen und den Umgang mit Vorfällen. Keine automatischen Löschungen im laufenden Test.
- Mit synthetischen Konten in zwei getrennten Haushalten Rollenwechsel, Austritt, widerrufene Rechte, Push nach Widerruf, Offline-Rückkehr, Kontowechsel, lokale Löschung und Wiederherstellung testen. Push-Wiederholung ist nur im selben geöffneten Fenster möglich.
- Prüfen, ob die persönliche Information beide Teilnehmenden erreicht hat. Kopien der Kontaktdaten gehören nicht ins öffentliche Repository.

## Historischer Stand vor dem Familientest · 17.12.2026

**Geschlossener Test 049 mit zwei Smartphones.** Die beiden Testpersonen tauschen sich über Discord aus und testen selbstständig mit 048o6. Die Projektleitung wertet ihre Berichte anschließend aus. Der [Pull Request #3](https://github.com/p4ntimus/Pantilist/pull/3) bleibt im Entwurf. Auf `main` steht Shopping 05 · Build 010.

| Bereich | Stand | Was noch fehlt |
| --- | --- | --- |
| Familienbereich | 048n bis 048o1 enthalten Übersicht, Ladeanzeige, Google-Anmeldung, Einrichtung und Einladungen. Die geplanten Rechtevorlagen aus 048p und die ersten Schritte aus 048q sind schon verfügbar. | Zweites echtes Konto, Einladung per Messenger und Kamera, Rechte vor und nach Freigabe |
| Bedienung | 048o2 vereinheitlicht Dialoge. 048o3 behält im hohen Kontrast die Farbwelt und unterstützt Vibration in beiden Modi. Vibration auf dem ersten Smartphone bestätigt. | Lesbarkeit im Laden, Rückgängig, Bildschirm wach halten und zweites Gerät |
| Erster Einkauf | 048o4 bietet 187 allgemeine Artikel und fünf Startvorschläge in einer frischen Liste. | Prüfen, ob eine neue Person die Vorschläge und Mengen ohne Erklärung nutzen kann |
| Gemeinsamer Einkauf | Anfragen, Push, Mengenzusammenführung, Offline-Abhaken und Wiederöffnung sind implementiert. | Tatsächliche Zustellung bei geschlossener App, Abgleich, Neustart und Rechteentzug |

**Nachweise für [5f5dba3](https://github.com/p4ntimus/Pantilist/commit/5f5dba3b406b8281aef2e29ebbc02fc11d8c4a1f)** · [77 Funktionstests und 30 mobile Chromium-Tests](https://github.com/p4ntimus/Pantilist/actions/runs/50080057534) sowie [Datenbank- und Berechtigungsprüfungen](https://github.com/p4ntimus/Pantilist/actions/runs/50080057563) bestanden. Die Browserläufe simulieren Familienkonten. Die Entwicklungs-API und die Push-Komponenten wurden separat geprüft.

## Anmeldung für den Familientest

Seit Build 048o1 · bestätigt für 050f

Die Familienansicht bietet vorerst ausschließlich „Mit Google anmelden“ an. „Auf diesem Gerät angemeldet bleiben“ ist optional. Bei fehlender Verbindung oder nicht verfügbarem Google-Login erscheint ein Hinweis mit „Erneut versuchen“. Private Listen bleiben ohne Konto nutzbar.

E-Mail-Feld, Anmeldecode, Versandhinweis und zugehörige Formularaktionen wurden aus der Oberfläche entfernt. Die Einstellungen des Maildienstes und der Authentifizierung in Supabase bleiben unverändert. Ein Familien-Einladungscode dient weiterhin ausschließlich dem Beitritt.

Private Listen funktionieren ohne Konto. Für „Familie“ braucht jede Person ein eigenes Konto. Der Projektleiter hat den Google-Webclient erstellt und die Einstellungen in Supabase gespeichert. Die Google-Anmeldung in Edge InPrivate und das Neuladen per F5 wurden mit dem bisherigen Admin-Konto und seiner Familienliste bestätigt. [Einrichtung und Test](supabase/README.md#google-anmeldung-in-der-vorschau).

## Jemanden einladen

1. Als Admin unter **Familie → Mitglied einladen** die Vorlage wählen und auf **Einladung erstellen** tippen. „Nur anfragen“ ist voreingestellt. „Listen ansehen“ schlägt zusätzlich Zugriff auf alle Familienlisten vor. „Gemeinsam einkaufen“ umfasst auch das Abhaken.
2. **Einladung teilen** und beispielsweise WhatsApp auswählen. Alternativ **Link kopieren** oder **Einladungscode anzeigen** verwenden. Der Link und der Code gelten für denselben einmaligen Beitritt innerhalb von 48 Stunden. Nur privat weitergeben.
3. In der geschützten Vorschau zuerst den separaten Testzugang im selben Browser öffnen. Dann den Einladungslink aufrufen und mit dem eigenen Konto anmelden. Öffnet der Messenger einen anderen Browser, den Link im freigeschalteten Browser einfügen. Alternativ den Code in Pantilist unter **Einer Familie beitreten** eingeben.
4. Namen der Familie prüfen. Erst **Familie beitreten** löst den Beitritt aus. Schließen verbraucht die Einladung nicht. Neue Mitglieder dürfen zunächst Artikel anfragen.

**Rechte nach dem Beitritt prüfen.** Die Familie neu öffnen oder aktualisieren. Unter **Mitglieder** zeigt „Rechte prüfen“ den offenen Vorschlag. Das Mitglied auswählen, die Person überprüfen und **Rechte freigeben** oder **Nur Anfragen erlauben** bestätigen. Abbrechen lässt die Entscheidung offen. Wer stattdessen eigene Rechte speichert, erledigt damit den Vorschlag. Für die nächste Einladung gilt wieder „Nur anfragen“.

**Direkt vor Ort.** Unter **QR-Code anzeigen** erscheint derselbe Link zum Scannen mit der Kamera. Die App erzeugt den QR-Code lokal. **Fertig** entfernt die Anzeige und den Code vom Gerät. Die Einladung bleibt gültig.

**Offene Einladungen unter Mitglieder → Verwalten.** Admins sehen hier die kurze Kennung, das Erstellungsdatum und die Ablaufzeit. Die Kennung steht auch beim Erstellen über den Teilen-Optionen. Zum Sperren **Widerrufen** wählen und bestätigen. Das sperrt Link, Code und QR-Code gemeinsam. Nach dem Schließen kann die App den Link nicht wiederherstellen. Bei Verlust die alte Einladung widerrufen und eine neue erstellen.

## Familienprofile

Unter **Familie → Mitglieder** steht dein Profil ganz oben. Tippe auf deine Zeile, um den Anzeigenamen oder das Foto zu ändern. Danach folgen die anderen Admins und die übrigen Mitglieder, jeweils nach Namen sortiert.

Die zweite Zeile zeigt die Rolle oder die gespeicherte Rechtevorlage. Bei „Individuelle Rechte“ kannst du deine eigene Kombination in deinem Profil nachlesen. Admins können pro Mitglied die Rechte anpassen. Unter „Rolle und Mitgliedschaft“ lassen sich Adminrechte ändern oder Mitglieder entfernen. Diese Aktionen erfordern eine Bestätigung mit Namen.

**Profilfoto.** Optional ein Foto im Format JPG, PNG oder WebP bis 12 MB auswählen, die Vorschau prüfen und das Profil speichern. Ohne Bild erscheinen farbige Initialen. Mit „Bild entfernen“ und anschließendem Speichern wechselt das Profil zurück zu den Initialen.

Wer die Familie verwaltet, kann unter **Familienprofil ergänzen** Namen oder Bilder für andere Mitglieder eintragen. Nur Bilder mit Zustimmung der abgebildeten Person verwenden. Eigene Angaben haben getrennt für Name und Bild Vorrang. Beim Verlassen der Familie wird das zugehörige Profil mit der Mitgliedschaft gelöscht.

## Familienbereich auf dem Smartphone

17.12.2026 · Family 04 · Build 048o · Service Worker v86

Öffnen der Familie · Bei einer bereits bekannten Auswahl laufen die Abfragen für die Mitgliedschaft und die zugehörigen Profile parallel. Vor der Anzeige werden Konto und Familienzuordnung abgeglichen. Erst nach der Rechteprüfung lädt Pantilist die Einkaufslisten. Push-Status und Einkauf sowie anschließend Artikel und Anfragen laufen jeweils parallel. Ein Fehler oder eine ausstehende Antwort ist keine Bestätigung für ein Konto ohne Familie.

Messung im mobilen Edge-Test mit simuliertem Admin-Konto und 200 ms zusätzlicher Wartezeit je API-Aufruf. Vom Tippen bis zur nutzbaren Übersicht beim erneuten Öffnen lag der Median aus je drei Läufen bei 1.074 ms in 048n1 und 648 ms in 048o. Keine Aussage über die reale Dauer auf einem Smartphone.

Einrichtung · „Neu gründen“ führt durch Familienname, erste Einkaufsliste und optionale Einladung. „Später einladen“ führt zur Übersicht. Über „Mit Code beitreten“ kann man direkt den Code prüfen und den Familiennamen vor der Bestätigung sehen.

Einladung · Unter „Mitglied einladen“ erscheinen nur die Auswahl der Rechte und die Einladung. Nach dem Erstellen zeigt die App Ablaufzeit und nächsten Schritt. Vor „Fertig“ den Link teilen oder kopieren. Für erweiterte Rechte nach dem Beitritt unter „Mitglieder“ die Person prüfen und freigeben. Direkte Links, QR-Code und manuelle Eingabe bleiben erhalten. Die Praxistests mit Messenger, Kamera und zwei Konten bleiben offen.

17.12.2026 · Family 04 · Build 048n1 · Service Worker v85

Beim Öffnen der Familie zeigt die App während der Mitgliedschaftsabfrage „Familie wird geladen …“. Erst wenn die Abfrage erfolgreich keine Mitgliedschaft ergibt, öffnet sich die Ersteinrichtung. Bestehende Mitglieder können über „Mein Konto“ weiterhin eine weitere Familie gründen oder einer beitreten. Bei einem Ladefehler bleibt die Einrichtung verborgen und „Aktualisieren“ ermöglicht einen neuen Versuch.

Regressionstest mit 2,2 Sekunden Verzögerung, simulierter Serverantwort 503 und anschließendem Neuversuch. Die Änderung betrifft die Anzeige und verkürzt nicht die Serverlaufzeit.

17.12.2026 · Family 04 · Build 048n · Service Worker v84

Die Übersicht zeigt je nach Berechtigung Anfragen, Einkaufslisten, Mitglieder, Mitglied einladen und Mein Konto. Zurück oder Escape führt zur Übersicht. Die Glocke öffnet weiterhin direkt das Anfragezentrum. Bei reinem Anfragerecht steht das Formular vor dem Menü.

Teile von 048o bis 048q sind vorgezogen. „Mitglied einladen“ führt direkt zur Auswahl. Die drei Einladungsvorlagen heißen „Nur anfragen“, „Listen ansehen“ und „Gemeinsam einkaufen“. Nach dem Beitritt sind erweiterte Rechte weiterhin ausdrücklich freizugeben. „Listen bearbeiten“ ergänzt für bestehende Mitglieder Hinzufügen, Bearbeiten und Löschen von Artikeln. Einzelne Rechte sind über „Individuell einstellen“ erreichbar. Die Auswahl allein speichert nichts.

Wer eine Familie gründet, gelangt zum Anlegen der ersten Liste und kann danach direkt einladen. Die Benachrichtigungen stehen bei verfügbaren Geräten und passenden Rechten unter „Mein Konto“. Offen bleiben die Prüfung der Einladung per Messenger und Kamera, der Zeitbedarf bei der Ersteinrichtung und Praxistest 049 mit zwei Geräten.

17.12.2026 · Family 04 · Build 048m · Service Worker v83

Im Familienbereich steht „Artikel anfragen“ mit der Schaltfläche „Anfrage senden“. Die Vorlage „Nur anfragen“ erlaubt eine Anfrage mit optionalem Hinweis ohne Einblick in Listen. Mit Leserecht und Anfragerecht bezieht sich das Formular auf die ausgewählte Liste. Eigene offene und verschobene Anfragen stehen unter „Meine Anfragen“.

Admins und Mitglieder mit Hinzufügerecht sehen „Artikel hinzufügen“. Die App prüft dabei doppelte Artikel wie in der Hauptansicht. Bei reinem Leserecht gibt es keine Eingabe. Die Artikel stehen vor der Kategorieverwaltung. Entschiedene Anfragen bleiben für alle Listen der Familie zusammengefasst.

Prüfen, dass jede Rolle höchstens eine passende Eingabe sieht, ein direkter Eintrag keine Anfrage erzeugt und ein wiederholter Versand nach Verbindungsfehler keine zweite Anfrage anlegt. Die bestehenden Rechte, Einladungen und gespeicherten Listen bleiben unverändert.

Offene und verschobene Anfragen erscheinen für Personen mit Entscheidungsrecht einmal im Anfragezentrum. Unter **Familie → Anfragen → Entschiedene Anfragen** stehen genehmigte und abgelehnte Anfragen aller Listen des ausgewählten Haushalts. Mit Leserecht sieht jedes Mitglied die eigenen Anfragen, mit Entscheidungsrecht auch die der anderen. „Nur anfragen“ erhält weiterhin keinen Listenzugriff.

Der Verlauf ist beim Öffnen geschlossen und lädt fünf Einträge pro Seite. **Ausblenden** merkt sich die Entscheidung nur im aktuellen Browserprofil für dieses Konto und diesen Haushalt. **Alle wieder einblenden** setzt diese Auswahl zurück. Die Einkaufsliste und der Verlauf der anderen bleiben unverändert. Im privaten Browserfenster endet die Speicherung mit der privaten Sitzung.

## Gemeinsam einkaufen

Unter Familie → Mitglieder → Person auswählen → Rechte vergeben Admins für jedes Mitglied die Rechte im aktuellen Haushalt. Neue Mitglieder können zunächst nur Artikel anfragen. Die Zielliste und die Kategorie wählt eine entscheidungsberechtigte Person. Mit Leserecht erscheinen gemeinsame Listen in der Hauptansicht. Abhaken, direktes Hinzufügen, Bearbeiten, Entscheiden und Erstellen von Listen sind separat schaltbar. Private Listen bleiben lokal.

## Arbeitsplan für Build 044 bis 049

Private und gemeinsame Listen verwenden dieselbe Einkaufsansicht. Die Standardliste ist die Vorlage für Artikelzeilen, Farben, Fortschritt und Bedienung. Rollen und Synchronisierung bleiben im Familienbereich sichtbar. Beim Einkauf erscheinen Hinweise nur bei Problemen oder ausstehenden Änderungen.

044 (umgesetzt) · Gemeinsame Listen nach Kategorien gruppieren und innerhalb jeder Gruppe alphabetisch sortieren. Erledigte Artikel einklappen und bei der Suche berücksichtigen. Ein Familiensymbol kennzeichnet die gemeinsame Liste.

045a (umgesetzt) · Individuelle Rechte für Familienmitglieder und Anfragen ohne Listenzugriff.

045b (umgesetzt in 047a) · Familie → Einkaufslisten → Kategorien verwalten. Als Admin Namen, Symbol und Farbe bearbeiten, über die Pfeile verschieben und beim Löschen ein Ziel wählen. Bei gleichnamigen Favoriten in der Zielkategorie wird der Vorgang abgebrochen.

046 (vorgezogen) · Auf die Menge tippen und über − oder + ändern. Zum Löschen „⋯“ öffnen. „Erledigte löschen“ steht unter den aufgeklappten erledigten Artikeln. Die letzte Löschung lässt sich 15 Sekunden lang in der Ansicht rückgängig machen. Bearbeiten und Löschen sind getrennte Rechte. Diese Aktionen benötigen eine Verbindung.

047b (umgesetzt) · Beim direkten Hinzufügen und beim Genehmigen prüft Pantilist alle offenen Artikel der Zielliste. Stimmen Name, Einheit und Kategorie überein, zeigt die App die Mengen vor und nach dem Zusammenführen. Bearbeitungsrecht ist zum Zusammenführen nötig. Separat hinzufügen und Abbrechen bleiben möglich. Bei mehreren Treffern wird der älteste offene Eintrag angeboten.

047 · „Artikel hinzufügen“ zeigt bis zu fünf Familienfavoriten. Beim Tippen kommen frühere Einkäufe und aktuelle Artikel derselben Liste dazu. Antippen übernimmt Kategorie, Farbe, Menge und Einheit. Mit „Bearbeiten“ lässt sich ein Favorit über den Stern im Formular speichern oder entfernen. Private Daten bleiben lokal.

048 (umgesetzt) · Die Glocke neben der Suche öffnet die offenen Anfragen. Sie zählt alle Haushalte mit Entscheidungsrecht und zeigt bis 99 die genaue Anzahl, darüber 99+. Bei null bleibt die Glocke ohne Zahl. Verschobene Anfragen zählen nicht mit. Die Auswahl im Anfragezentrum zeigt die Zahl pro Haushalt. Eine Push-Nachricht öffnet dieselbe Ansicht, bei Bedarf nach der Anmeldung. Die Nachricht selbst enthält keine Haushalts- oder Einkaufsdaten.

048a · Beim Öffnen und nach Updates wird die zuletzt im Listenkopf gewählte Familienliste nach erneuter Rechteprüfung geladen. Einmal ab 048a auswählen. Die Auswahl gilt pro Konto und Browserprofil. Private Listenauswahl und ausdrückliches Abmelden löschen die Vormerkung. Ohne Netz bleibt die private Liste verfügbar.

049 · Praxistest mit zwei Smartphones und beiden Rollen. Anmeldung, Anfragen, Freigabe, Push, Abhaken, Offline-Abgleich und Listenwechsel prüfen.

## Vergleich der Einkaufslisten · Build 048o4

| Funktion | Privat | Familie |
| --- | --- | --- |
| Anzeige | Suche, Fortschritt, Gruppierung, erledigte Artikel | Gleiche Ansicht, zusätzlich Rechte und Abgleich. Derzeit maximal 100 Artikel in der Ansicht. |
| Hinzufügen | Texteingabe, Mengen und Einheiten, Vorschläge | Direkte Eingabe oder Anfrage je nach Berechtigung. Persönliche Treffer stammen nur aus der gewählten Familienliste. Allgemeine Vorschläge funktionieren offline. |
| Artikel | Abhaken, Menge ändern, bearbeiten, löschen, rückgängig machen, zwischen privaten Listen verschieben | Abhaken, Menge ändern, bearbeiten, löschen und rückgängig machen je nach Recht. Noch kein Verschieben zwischen Familienlisten. |
| Kategorien | Name, Farbe, Symbol, Reihenfolge und Ziel beim Löschen | Verwaltung durch Admins je Liste. „Sonstiges“ bleibt am Ende. Kategorieänderungen gelten für alle Mitglieder. |
| Früher gekauft | Einzelne Käufe entfernen oder Historie leeren | Einzelne Käufe mit Löschrecht entfernen. Kein vollständiges Leeren. |
| Doppelte Artikel | Gleicher Name, Kategorie und Einheit werden zusammengefasst | Rückfrage vor dem Zusammenführen offener Artikel. |
| Speicherung | Lokal, Sicherung und Import von privaten Listen | Cloud, Offline-Abhaken für geladene Artikel. Familienlisten sind nicht in der privaten Sicherung enthalten. |

## Einkaufsmodus und Lesbarkeit

**Entscheidung vom 15.12.2026.** Pantilist soll auch für Menschen mit nachlassender Sehkraft gut bedienbar sein. Der Einkaufsmodus ist für private und gemeinsame Listen verfügbar. Der Praxistest 049 mit zwei Konten bleibt separat offen.

**Schon in der Vorschau enthalten**

- 048i und 048j · Kompakte Mitgliederansicht und zweigeteilte Einstellungen mit Anzeige von Design, Schriftgröße und Build.
- 048k · Kompakt, Normal, Groß und Extra groß mit Vorschau und gespeicherter Auswahl. Die Menge rückt bei Platzmangel unter den Namen. Nur der Kreis hakt ab. Die Menge erscheint weiterhin etwas kleiner als der Artikelname.

**Ab Build 048l**

Bei gefüllter privater oder gemeinsamer Liste startet „Einkaufen“ die vereinfachte Ansicht. Sie zeigt größere Häkchen und Fortschritt. Der letzte Haken lässt sich unten zurücknehmen, sofern die Zeile noch verfügbar ist und die Rechte und der Abgleich es erlauben. Die bestehenden Löschaktionen, die Mengenbearbeitung und der Listenwechsel sind im Modus ausgeblendet oder gesperrt. Beenden und Neuladen führen in die normale Ansicht.

Hoher Listenkontrast und Mengen in Artikelgröße bleiben unabhängig vom Modus auf diesem Gerät gespeichert. Beides lässt sich unter Darstellung und im Einkaufsmodus einstellen. Hoher Kontrast erhält die Farbwelt der Liste, der Vorschau und der Einkaufsleiste. Außerhalb der farbigen Artikelzeilen zeigen die vier dunklen Designs weiße Schrift auf dunklem Grund und die beiden hellen Designs schwarze Schrift auf Weiß.

Unter Einstellungen → Darstellung lässt sich „Beim Abhaken vibrieren“ aktivieren. „Vibration testen“ probiert die Dauer auch bei ausgeschaltetem Häkchen aus. Kurz, Mittel und Lang entsprechen 25, 60 und 100 ms. Der Schalter im Einkaufsmodus gilt ebenfalls für beide Ansichten. Bildschirm wach halten bleibt auf den Einkaufsmodus beschränkt.

**Abnahmekriterien für 048o3**

- Nach einem Nutzerklick zum Abhaken genau einen Impuls anfordern, sobald der private Speicher oder die lokale Warteschlange der Familie den Eintrag angenommen hat. Kein Impuls beim Zurücksetzen, bei Rückgängig oder durch die Synchronisation.
- Die Einstellungen bleiben nach einem Neustart erhalten. Ohne Browserunterstützung erscheint ein Hinweis. Der Testknopf bestätigt nur die Anforderung. Die tatsächliche Vibration ist auf dem Gerät zu prüfen.
- Der Chromium-Test in `tests/mobile.browser.mjs` prüft die sechs Kontrastvarianten und die Vibrationsaufrufe mit simulierter Geräte-API. Die Schlüssel `pantilist.tripBuzz` und `pantilist.tripContrast` bleiben erhalten. `pantilist.buzzDuration` speichert die Dauer in Millisekunden, standardmäßig 60.

**Prüfplan und offene Designfrage**

| Priorität | Funktion | Woran wir die Umsetzung prüfen |
| --- | --- | --- |
| Hoch | Hoher Kontrast | Option unter Darstellung. Artikel, Mengen, Häkchen und Fortschritt bleiben in allen sechs Designs deutlich erkennbar. Erledigte Artikel sind auch ohne Farbe unterscheidbar. |
| Hoch | Einkaufsmodus | In der aktiven Liste ein- und ausschalten. Größere Häkchen und ein deutlich sichtbarer Fortschritt. Selten benötigte Bearbeitungsfunktionen ausblenden. Die Liste, Rückgängig und wichtige Hinweise zum Abgleich bleiben erreichbar. |
| Hoch | Bildschirm wach halten | Bei unterstützten Geräten optional während des Einkaufs. Beim Beenden freigeben. Bei Ablehnung oder fehlender Unterstützung bleibt die Liste bedienbar. |
| Mittel | Mengen in Artikelgröße | Unabhängig vom Modus einschaltbar. „1 kg“ und „1,5 kg“ müssen in allen vier Größen vollständig lesbar sein. |
| Mittel | Einhandbedienung und Rückmeldung | Modus beenden und Fehler rückgängig machen mit einer Hand testen. Kurze Vibration beim erfolgreichen Abhaken optional anbieten, sofern das Gerät sie unterstützt. |
| Niedrig | Symbol zum Bearbeiten | Drei Punkte und Bearbeitungssymbol mit neuen Nutzern vergleichen. Erst danach entscheiden, welches verständlicher ist. |

**Abnahme vor Freigabe**

- Auf 320, 360 und 430 Pixeln mit langen Namen und Mengen prüfen. Alle wichtigen Tippflächen mindestens 44 × 44 CSS-Pixel groß halten. Freie Flächen dürfen keinen Artikel abhaken.
- Beim Wechsel des Modus bleiben Liste, Schriftgröße und Einkaufsstand erhalten. Familienrechte gelten unverändert. Wer nur lesen darf, kann auch im Einkaufsmodus nichts abhaken.
- Auf echten Smartphones im Freien und im Laden testen. Menschen mit geringerer Sehkraft bitten, eine Menge abzulesen, einen Artikel abzuhaken und das Abhaken rückgängig zu machen. Beobachtungen vor der Freigabe dokumentieren.

## Feedback zur Testversion · 048o6

**Abschluss des Tests** · Jede Person öffnet für sich Einstellungen → Feedback → Gesamteindruck. Die Frage „Würdest du Pantilist beim nächsten Einkauf freiwillig wieder nutzen?“ mit Ja, Vielleicht oder Nein beantworten. Keine Antwort ist voreingestellt. Begründung, erster Änderungswunsch und Rolle sind freiwillig. Auf „Gesamteindruck senden“ tippen und Bestätigung abwarten. Die Antworten sind für andere Testpersonen nicht sichtbar.

**Prüfkriterien für die Abschlussbewertung** · Ohne Auswahl erfolgt kein Versand. Ein Wechsel zwischen Einzelmeldung und Gesamteindruck erhält beide Entwürfe im offenen Formular. Kopieren und Senden betreffen jeweils nur die gewählte Ansicht. Die Auswertung filtert nach topic = Gesamteindruck und outcome = Ja, Vielleicht oder Nein. Ältere allgemeine Meldungen bleiben erhalten. Antworten zählen als Meldungen, eine eindeutige Personenzahl lässt sich daraus nicht ableiten.

**Einzelmeldung**

Unter **Einstellungen → Feedback** wählen die Testpersonen „Gut gelaufen“, „Unklar“, „Fehler“ oder „Idee“, einen Bereich und optional die eigene Rolle. Pro Meldung eine Beobachtung mit höchstens 1.500 Zeichen beschreiben. Für Fehler helfen Reihenfolge, Erwartung und tatsächliches Ergebnis. Keine Namen, privaten Einkaufsdaten, Zugangscodes oder Einladungslinks eintragen. Beide können unabhängig voneinander beliebig viele Meldungen abgeben.

**Versand** · Nach Google-Anmeldung in der Testversion „Feedback senden“ wählen. Erst „Dein Feedback ist angekommen“ bestätigt den Empfang. Bei fehlender Bestätigung mit unverändertem Text im selben Formular erneut senden. Ohne Anmeldung oder offline „Text kopieren“ nutzen und den Bericht selbst privat weitergeben. Vor dem Neuladen oder Abmelden ungesendete Texte kopieren. Der Entwurf bleibt nur im offenen Tab.

**Auswertung** · Nur die Projektleitung greift auf Pantilist-Dev zu. Für die Auswertung die Spalten created_at, build, topic, outcome, perspective und note aus `family_private.alpha_feedback` nach Testzeitraum und Build filtern. Freitext als Rückmeldung behandeln. Die App sendet keine Liste, Profilbilder oder E-Mail-Adressen mit. Die Datenbank speichert zusätzlich einen technischen Schlüssel gegen doppelte Übermittlungen. Rollenangaben sind freiwillig und verleihen keine Rechte. Es gibt keinen automatischen Versand an Discord oder ChatGPT.

**Prüfkriterien** · Ohne Anmeldung ist nur Kopieren möglich. Der Versand erfordert eine registrierte Sitzung und gültige Felder. Bei Netzwerkfehlern bleibt der Text im Formular. Wiederholen erzeugt bei identischem Bericht und derselben Vorgangskennung keinen zweiten Datensatz. Familienmitglieder und Familienadmins haben keinen Lesezugriff. Prüffälle in `tests/mobile.browser.mjs` und `tests/family/authorization.sql`.

## Praxistest 049

**Begonnen, teilweise bestätigt.** Für weitere Prüfungen Build 055 verwenden. Das [Entwicklerhandbuch, Abschnitt 8.1](https://docs.google.com/document/d/1aBd_ES-ucbKYlOCVTpeUW9UfHZ2HiDP018nOEs-FNZ8/edit) enthält das gemeinsame Protokoll. Beide nutzen eigene Google-Konten. A gründet eine separate Testfamilie und lädt B ein. Beide dürfen sich über Discord helfen. Die Projektleitung gibt während des Tests keine Bedienhinweise.

**Vor dem Start** · Die Vercel-Vorschau ist geschützt. Der früher dokumentierte Freigabelink ist abgelaufen. Beide Geräte müssen im verwendeten Browser die Vorschau öffnen können. Unter „Einstellungen → Über Pantilist“ die Kennung 048o6 prüfen. Ein Familienlink ersetzt den Vorschauzugang nicht. Bei einer Vercel-Anmeldeseite zuerst den Zugang klären. Keine Browserdaten löschen.

**Testdaten** · Die Lesefreigabe umfasst alle Listen der Familie. Für einen isolierten Versuch eine eigene Testfamilie nutzen. Private Listen bleiben lokal. Eine private Datensicherung umfasst keine Familienlisten.

| Schritt | Aufgabe | Erwartetes Ergebnis |
| --- | --- | --- |
| 1 · Einstieg | B öffnet auf einer frischen privaten Liste „Artikel“, wählt Brot und tippt „2 l Mi“. A erstellt nach der Anmeldung eine Einladung mit „Gemeinsam einkaufen“. | Fünf Startvorschläge, 2 l Milch und leerer Kaufverlauf. Zeit und Rückfragen festhalten. Ziel für die Einladung sind höchstens zwei Minuten ohne Hilfe. |
| 2 · Beitritt | B öffnet den Link per Messenger oder scannt den QR-Code. A prüft Profil und Namen und bricht die Rechtefreigabe zunächst ab. | B kann nur anfragen und sieht weder Listen noch Familienfavoriten. Die Einladung ist einmalig. Den zweiten Weg mit einer separaten Einladung prüfen. |
| 3 · Push | A legt 2 l Milch an, registriert das Gerät für Benachrichtigungen und schließt die App. B fragt 1 l Milch an. | Auf A erscheint ein allgemeiner Hinweis ohne Artikeldaten. Die Nachricht öffnet die richtige Anfrage. Bei fehlender Push-Nachricht die Glocke gesondert prüfen und beide Ergebnisse notieren. |
| 4 · Entscheidung | A verschiebt die Anfrage, genehmigt sie dann für dieselbe Kategorie und Einheit und bestätigt das Zusammenführen. | Die Zähler stimmen. Genau 3 l Milch bleiben auch nach Neuladen erhalten. |
| 5 · Einkauf | A bestätigt „Gemeinsam einkaufen“. B nutzt eine Liste mit 15 Artikeln im Laden. Große Schrift, hohen Kontrast, Rückgängig und Vibration probieren. Einen bereits geladenen Artikel im Flugmodus abhaken und wieder online gehen. | B sieht und hakt ab, kann aber keine Kategorien verwalten. Nach Abgleich sehen beide denselben Stand. Zeit, Fehlbedienungen und Rückfragen notieren. |
| 6 · Neustart | Beide wählen die Familienliste und schließen den Browser vollständig. Danach mit einer privaten Liste wiederholen. | Bei gültiger gespeicherter Sitzung öffnet sich die zuletzt gewählte Liste. Am Folgetag die Anmeldung erneut prüfen. Updatefall beim nächsten Build nachholen. |
| 7 · Entzug | A entzieht B am Ende das Leserecht. B gleicht online ab und startet neu. | Familienartikel sind nicht mehr sichtbar. Die private Liste bleibt erhalten. |

**Auswertung** · Jede Person meldet ihre Erfahrungen über Einstellungen → Feedback und gibt zum Abschluss unter „Gesamteindruck“ eine eigene Einschätzung ab. Je Schritt bestanden, Fehler oder offen sowie Build, Browser, Gerät, Soll und Ist notieren. Keine Codes, Links mit Zugriffstoken oder privaten Einkaufsdaten erfassen. Bei Datenverlust, falschen Mengen oder unberechtigtem Zugriff den betroffenen Ablauf stoppen und vor einer Freigabe korrigieren. Nach dem Einkauf fragen, wo die Testperson gezögert hat und ob sie Pantilist wieder nutzen würde.

**Danach** · Ergebnisse auswerten, Fehler nach Auswirkung ordnen und betroffene Abläufe erneut testen. Preisvergleich und Sparmanager bleiben spätere Vorhaben. Die Produktionsfreigabe ist eine separate Entscheidung.

## Rechte für Familienmitglieder

Entscheidung für Build 045a · Admins legen die Rechte für jedes Familienmitglied einzeln fest. „Nur anfragen“ und „Gemeinsam einkaufen“ sind mögliche Voreinstellungen. Einzelne Rechte lassen sich nachträglich ändern. Private Listen bleiben unabhängig.

Wer nur Artikel anfragen darf, erreicht „Artikel anfragen“ direkt im Familienbereich. Artikel und optional Menge, Einheit und Hinweis genügen. Die App lädt dafür keine Familienlisten.

Wer gemeinsam einkauft, kann die freigegebene Liste sehen, Artikel abhaken und wieder öffnen. Abhaken setzt Leserechte voraus. Der Entzug des Leserechts entzieht auch das Abhaken. Daraus folgen keine Rechte zum Bearbeiten, Löschen, Freigeben oder Verwalten der Kategorien.

Bei der Umstellung behalten bestehende Mitglieder Anfrage-, Lese- und Abhakrechte. Bei einem neuen Beitritt oder nach Rückstufung gilt „Nur anfragen“.

Prüfkriterien · Der Server prüft jede Freigabe beim Lesen und Schreiben. Nach einem Entzug werden auch vorgemerkte Offline-Änderungen beim Abgleich neu geprüft. Tests mit zwei unterschiedlich berechtigten Mitgliedern müssen zeigen, dass sich ihre Rechte unabhängig ändern lassen und Anfragen ohne Listenzugriff beim Admin ankommen.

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

## Historischer Entwicklungsstand vom 13.12.2026

[Family 04 · Build 048e · SW v75](https://pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app) · [Entwurf #3](https://github.com/p4ntimus/Pantilist/pull/3). Produktion: Shopping Build 010.

Für [0686f8b](https://github.com/p4ntimus/Pantilist/commit/0686f8b50ef15e0744ceae591d6b354d252da851) sind [75 Funktions- und 25 mobile Chromium-Tests](https://github.com/p4ntimus/Pantilist/actions/runs/49153988710) sowie die [Datenbanktests](https://github.com/p4ntimus/Pantilist/actions/runs/49153988768) bestanden. Der Test zur Wiederöffnung umfasst einen neuen Tab, ein echtes Service-Worker-Update, Offline-Start und Wiederverbindung, private Auswahl und Rechteentzug. Das Familienkonto wurde im Browser simuliert.

Nach Auswahl der Option unter der E-Mail-Adresse blieb der Haushalt im Praxistest nach vollständigem Neustart von Microsoft Edge ohne neuen Code erreichbar. Die Erneuerung nach Ablauf des Zugangstokens ist noch im Alltag zu prüfen.

Die Anmeldung übersteht ein Neuladen im selben Tab bis zum Ablauf der Sitzung. „Auf diesem Gerät angemeldet bleiben“ speichert auf Wunsch auch die erneuerbare Sitzung im Browserprofil. Abmelden entfernt die gespeicherte Sitzung. Nur auf privaten Geräten auswählen.

Am 09.12. erreichte eine manuelle Push-Nachricht über Edge das Windows-Benachrichtigungscenter. Am 10.12. wurde in Pantilist-Dev der Dispatch-Token in Vault hinterlegt. Der Probeaufruf lieferte HTTP 200. Datenbankversand und Minutenjob wurden aktiviert. Der erste Lauf um 19:28 Uhr war erfolgreich und fand keine offenen Aufträge. Dieser Lauf belegt noch keine automatische Zustellung an ein zweites Konto.

Offen bleiben eine echte Einkaufsanfrage mit zwei Konten und die Zustellung am Smartphone. Seit Build 036 meldet die App den Registrierungsstatus ohne pauschale Aussage zum Versand. Der dokumentierte Status bezieht sich auf den letzten bestätigten Test in der Entwicklungsumgebung.

## Mobile Bedienung

Ein Tipp auf den Listennamen öffnet direkt darunter die Auswahl. „Neue Liste erstellen“ legt eine private Liste an. Unter „Aktive Liste verwalten“ stehen der vollständige Name, Umbenennen und Löschen. Das Plus unten öffnet die Artikeleingabe.

Unter „Einstellungen → Darstellung → Schriftgröße“ stehen Kompakt, Normal, Groß und Extra groß zur Auswahl. Die Vorschau zeigt die gewählte Größe und das Design. Kompakt verkleinert die Artikel, Mengen und Kategorieüberschriften in privaten und gemeinsamen Einkaufslisten und verringert die Zeilenabstände. Menüs und Dialoge behalten die normale Größe. Normal bleibt voreingestellt. Groß und Extra groß vergrößern auch die Dialoge und Einstellungen. Die untere Navigation begrenzt die Schriftgröße je nach Breite.

Die Menge steht neben dem Artikel, solange beides zusammenpasst. Andernfalls rückt die Menge unter den Namen. Nur der Kreis hakt den Artikel ab. Die Auswahl der Größe bleibt auf diesem Gerät gespeichert.

Die Einstellungen zeigen Design, Schriftgröße und Buildnummer direkt in der Übersicht. Oben stehen Darstellung und Kategorien. Darunter folgen Benachrichtigungen, Datensicherung und Über Pantilist. Die Unterseite „Familien-Push“ führt zum Familienbereich. Zurück führt zur Übersicht, das Kreuz direkt zur Einkaufsliste. Version und Updateprüfung stehen unter „Über Pantilist“. Sobald eine neue Version bereitsteht, führt ein Hinweis unter der Liste direkt dorthin. Die Installation erfordert eine Bestätigung. Die Geräteanmeldung erfolgt weiterhin im Familienbereich für Admins.

Die Listenauswahl öffnet sich direkt unter dem Listennamen. In privaten Listen markiert nur die Abhakfläche einen Artikel als erledigt. Die Menge lässt sich in der Zeile ändern.

Unter „Einstellungen → Kategorien“ ordnen die Pfeile die Kategorien der aktiven privaten Liste. Antippen öffnet den Editor für Name, Symbol und Farbe. Beim Löschen wählst du zuerst die Zielkategorie für vorhandene Artikel, frühere Käufe und gespeicherte Favoriten. Die letzte Kategorie bleibt geschützt.

### Artikelvorschläge ab dem ersten Einkauf · 048o4

Der lokale Grundkatalog umfasst 187 Artikel. Eine frische Liste bietet unter der Eingabe fünf direkt antippbare Beispiele. Bereits eingetragene Namen fallen aus dieser Startauswahl heraus. Der Katalog legt weder Artikel noch Favoriten oder Käufe an. In privaten Listen fügt ein Tipp den Artikel hinzu. Im Familienbereich füllt er die Eingabe aus und der Nutzer bestätigt wie gewohnt.

Beim Tippen haben eigene Treffer Vorrang. Freie Plätze gehen an passende Wortanfänge aus dem Katalog. „2 l Mi“ übernimmt beim Auswählen von Milch die eingegebene Menge. „Aepf“ findet Äpfel. Der Katalog nutzt ausschließlich vorhandene Kategorien. Wer nur anfragen darf, bekommt beim Tippen ausschließlich allgemeine Vorschläge.

**Abnahme und Tests** · Auf einem frischen Gerät nach dem ersten Laden offline öffnen. Brot direkt auswählen, Milch über „2 l Mi“ ergänzen und prüfen, dass der Verlauf leer ist. Die Vorschläge mit einer zweiten Liste, eigenen Favoriten und eingeschränkten Familienrechten vergleichen. Automatisiert in `tests/history.test.mjs`, `tests/app-shell.test.mjs` und `tests/mobile.browser.mjs`. Der Katalog liegt in `Pantilist/assets/js/catalog.js` und ist Teil des Offline-Caches.

Seit Build 037 gibt es weder eine Favoritenleiste noch eine Favoriten-Unterseite. Bestehende Favoriten aus lokalen Listen und Sicherungen bleiben als Vorschläge erhalten. Beim Tippen zeigt die App je privater Liste bis zu fünf Treffer. Exakte Namen stehen vor Wortanfängen und sonstigen Treffern. Innerhalb dieser Gruppen zählen zuerst die Kaufhäufigkeit und dann der letzte Kauf.

„Erledigte löschen“ übernimmt abgehakte Artikel in die lokale Historie. Ein bloßes Abhaken zählt noch keinen Kauf. Pro Name und Kategorie erscheint ein Vorschlag mit der zuletzt gekauften Menge und Einheit. Eine ausdrücklich eingegebene Menge wie „2 l Milch“ hat Vorrang. Unter „Frühere Einkäufe“ entfernt × nach Bestätigung nur den jeweiligen Verlaufseintrag. Artikel der aktuellen Liste und alte Favoriten können weiterhin als Vorschläge erscheinen.

Die [Änderungshistorie](CHANGELOG.md) dokumentiert die Entwicklung bis 050f. Die [Roadmap](https://docs.google.com/document/d/1aBd_ES-ucbKYlOCVTpeUW9UfHZ2HiDP018nOEs-FNZ8/edit) enthält die offenen mobilen Prüfungen und die nächsten Vorschläge.

## Historischer Stand – 08.12.2026

- Produktion: Shopping 05 · Build 010, SW v15, main (https://pantilist.vercel.app). Lokale Listen bleiben ohne Konto nutzbar.
- Entwicklung: Family 04 · Build 017, SW v23, Branch feature/family-foundation, Draft-PR #3 (https://github.com/p4ntimus/Pantilist/pull/3). Preview: https://pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app .
- Family: echter E-Mail-Code-Login, Haushaltsgründung und Wiederanmeldung mit einem Konto bestätigt. Gemeinsame Listen, Anfrage-/Genehmigungslogik, Administrator-Anfragezentrum, Checkliste, versionsgeprüfte Änderungen, 30-Sekunden-Vordergrundabgleich und persistente Offline-Artikelwarteschlange implementiert und automatisiert geprüft. Keine automatische Übertragung privater Listen. Kein vollständig offlinefähiger Neustart, keine dauerhafte Anmeldung.
- Push: private Abonnements, Queue, Claim/Validate/Ack mit Lease, Cooldown, TTL und begrenzten Wiederholungen, generischer Service-Worker-Empfang vorbereitet. Versand und Geräteanmeldung deaktiviert; keine Edge Function, kein Cron, keine VAPID-Konfiguration oder echte Zustellung bestätigt.
- Geprüfter Quellstand 9abc82d576312d0763acad67c1a3fd7fbf3e06bd: 51 JS + 18 Chromium = 69/69, PostgreSQL-CI und anonymer Cloud-API-Smoke erfolgreich. Sechs Cloud-Migrationsversionen entsprechen GitHub. Kein vollständiges Sicherheitsaudit oder realer Mehrgeräte-/Mehrkontentest.
- Offen vor Family-Freigabe: sicherer Push-Sender und Opt-in/Opt-out, reale Zwei-Konten-/Mobiltests, Datenschutz/AVV, Kontolöschung, Auth-/Session-Härtung, Rollen/Sync/Offline-Fehlerpfade, Usability und Betriebsgrenzen. Erst nach Freigabe auf main.
- Budget, Smart (Preisvergleich/Barcode/Kassenbon) und Home (Vorräte/Mahlzeiten) bleiben geplante Meilensteine.

Datenbankdetails: [supabase/README.md](supabase/README.md). [Entwicklerhandbuch und Roadmap](https://docs.google.com/document/d/1aBd_ES-ucbKYlOCVTpeUW9UfHZ2HiDP018nOEs-FNZ8/edit).
