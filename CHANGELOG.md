# Changelog

## 22.12.2026 · Family 05 · Build 055 · Service Worker v115

- Ersthinweis mit Zugang zur Datenschutz-Kurzhilfe v9, ohne zusätzliche Einwilligung oder neue Speicherkennung.
- Regressionstest für Kontolöschung nach Übergabe der Administration im isolierten Testschema. Alpha bleibt geschlossen.

## 22.12.2026 · Family 05 · Build 054 · Service Worker v114

Die freiwillige gespeicherte Anmeldung endet nach 90 Tagen ohne aktive Bedienung. Eingaben gelten auch offline und im selben Browserprofil über mehrere Tabs hinweg. Hintergrundabfragen und automatische Tokenwechsel verlängern die Frist nicht. Gültige ältere Sitzungen werden übernommen. Datenschutzhilfe Version 8.

## 22.12.2026 · Family 05 · Build 053 · Service Worker v113

Datenschutzhilfe Version 7 und interne Sammelhinweise für offene Kontolöschanträge. Keine Empfängeradresse im Quellcode. Die separate Alpha-Aufgabe übernimmt den Versand. Konten werden weiterhin manuell geprüft.

## 22.12.2026 · Family 05 · Build 052a · Service Worker v112

Das Passwortfeld ist auch beim Wiederherstellen nach einem fehlgeschlagenen Start verfügbar. Normale Eingaben bleiben bis zur Wiederherstellung gesperrt.

## 22.12.2026 · Family 05 · Build 052 · Service Worker v111

Geräte-Push über eine öffentliche Funktion mit Aufruferrechten, getrennte interne Ausführung. Löschantrag für das eigene Konto mit Bestätigung, Status und Rücknahme. Lokale Grenze von 14 Tagen für die gespeicherte Anmeldung. Passwortgeschützte Sicherung und Wiederherstellung, Sicherheitsheader und Datenschutzhilfe Version 6. Das Schließen der Versionshinweise bricht das Laden der Familienliste nicht mehr ab.

## 21.12.2026 · Family 05 · Build 051c · Service Worker v110

Die Hauptnavigation bleibt in Familie und Einstellungen erreichbar. Der aktive Bereich ist markiert. Der direkte Wechsel schließt den bisherigen Bereich. Der Link aus den Benachrichtigungseinstellungen öffnet die Familie weiterhin mit Rückkehr zur Unterseite.

## 21.12.2026 · Family 05 · Build 051 · Service Worker v107

Der Kurzname lautet Pantilist. Startadresse und Geltungsbereich bleiben gleich. Häkchen während eines laufenden Abgleichs werden vorgemerkt. Bei einem Konflikt wird der Serverstand neu dargestellt. Bestätigter Rechteentzug bereinigt die betroffene Warteschlange.

## 21.12.2026 · Family 05 · Build 050g · Service Worker v106

Abgebrochene oder fremde Desktop-Ziehvorgänge werden verworfen. Bei Griffen wird die gesamte Zielzeile berücksichtigt. Bei P10 gibt es einen WLAN-Hinweis und eine freiwillige, einzeln widerrufbare Vormerkung für 24 Stunden. Erst nach Bestätigung erscheint das Häkchen. Datenschutzhinweis auf Version 5 aktualisiert.

## 21.12.2026 · Projektprüfung · weiterhin Build 050f

Testprotokoll und Roadmap aktualisiert. Der Empfang eines Systemhinweises über LTE wurde bestätigt. Die Erstaktivierung über mobile Daten bleibt offen. Beim Abbrechen der privaten Desktop-Sortierung kann ein alter Startindex erhalten bleiben. Die Reproduktion und die nächsten Zwei-Geräte-Tests stehen im [Projektstand](README.md#projektstand--21122026). Keine Änderung am App-Code.

## 20.12.2026 · Family 05 · Build 050f · Service Worker v104

Vollfarbige Kategorienamen mit heller oder dunkler Schrift. Neue Griffe für Touch und Maus in privaten und gemeinsamen Listen. Eine Verschiebung über mehrere Plätze wird beim Loslassen gespeichert. Pfeile bleiben erhalten.

## 20.12.2026 · Family 05 · Build 050e2 · Service Worker v103

Einstellungen → Kategorien öffnet bei aktiver Familienliste für Admins deren Kategorieverwaltung. Die Familienliste zeigt auch die ursprünglichen Pastellfarben unverändert. Hinweis bei laufendem Abgleich und bei fehlenden Adminrechten.

## 20.12.2026 · Family 05 · Build 050e1 · Service Worker v102

Freie Kategoriefarbe über Farbfeld, separate RGB-Regler und Hex-Code mit Live-Vorschau. Die neuen Regler sind auch in der gemeinsamen Kategorieverwaltung für Admins verfügbar.

## 20.12.2026 · Family 05 · Build 050e · Service Worker v101

Die gesamte Artikelzeile zeigt die gespeicherte Kategoriefarbe. Namen, Mengen und Bedienelemente verwenden Schwarz oder Weiß entsprechend der Helligkeit. Hoher Kontrast verstärkt den Rahmen. Die Darstellung gilt auch für Familienlisten, erledigte Artikel und den Einkaufsmodus.

## 20.12.2026 · Family 05 · Build 050d4 · Service Worker v100

Praxistest auf Android bestanden für den Empfang eines Systemhinweises bei geschlossener PWA über LTE einschließlich App-Punkt und Weiterleitung. Erstaktivierung im WLAN erfolgreich, über mobile Daten weiterhin P10.

Bei P06 kann eine eigene Registrierung für Updates und News die Anmeldung übernehmen. Sie verwendet denselben Browser-Push-Dienst, bearbeitet keine Familienanfragen und verwaltet keinen Offline-Cache. P09 und P10 unterscheiden Fehler beim Start und beim erneuten Anmelden.

## 20.12.2026 · Family 05 · Build 050d3 · Service Worker v99

Updates und News warten auf die Aktivierung des Hintergrunddienstes. Bei vorübergehendem AbortError folgt ein einzelner Wiederholungsversuch mit erneuter Abo-Prüfung. Bei erneutem Abbruch gibt es einen Diagnosecode und eine Schaltfläche für den gewählten Kanal.

## 20.12.2026 · Family 05 · Build 050d2 · Service Worker v98

Updates und News lassen sich ohne Google-Anmeldung verwalten. Die App verwendet vorhandene Push-Abos auch nach einer fehlenden Serverbestätigung weiter und prüft den tatsächlichen Status. Getrennte Fehlerhinweise und „Erneut prüfen“ ersetzen die Sammelmeldung. Familienanfragen bleiben an die Adminrolle gebunden.

## 20.12.2026 · Family 05 · Build 050d1 · Service Worker v97

Feste Breite der Kontrollkästchen auf schmalen Geräten. Der Systemhinweis benennt das Thema des Gerätetauschs bereits in der Vorschau.

## 20.12.2026 · Family 05 · Build 050d · Service Worker v96

Neue freiwillige Push-Kanäle für Updates und Systemhinweise. Die bisherige Freigabe für Einkaufsanfragen bleibt getrennt. „Was ist neu?“ informiert beim Versionswechsel und ist unter „Über Pantilist“ wieder abrufbar.

## 20.12.2026 · Family 05 · Build 050c · Service Worker v95

Google-Basisprofil vor der Anmeldung erklärt. Keine Vorbelegung des Anzeigenamens aus Google. Die App räumt abgebrochene Anmeldungen beim nächsten regulären Start im selben Tab auf. Der Datenschutzbereich erklärt Sitzungen und die Trennung von Google.

## 20.12.2026 · Family 05 · Build 050b · Service Worker v94

Datenschutz in der Kopfzeile der Einstellungen hält auf kleinen Displays den Platz für die Menüpunkte frei.

## 20.12.2026 · Family 05 · Build 050a · Service Worker v93

Offline verfügbare Datenschutz-Kurzhilfe in Einstellungen, Familie, Einladungen, Push und Feedback. Feedback prüft typische Links und E-Mail-Adressen vor dem Kopieren und Senden. Entwürfe werden bei einem Wechsel der Kontoidentität verworfen. Bei fehlgeschlagener Push-Abmeldung kann der Serveraufruf im offenen Fenster wiederholt werden. Die Kontolöschung erfolgt auf Anfrage.

## 17.12.2026 · Family 04 · Build 048o6 · Service Worker v92

Einstellungen → Feedback bietet jetzt eine eigene Abschlussbewertung. Die Testpersonen entscheiden unabhängig, ob sie Pantilist wieder nutzen würden, und können ihre Gründe und einen Änderungswunsch ergänzen. Einzelmeldungen und Gesamteindruck lassen sich getrennt senden oder kopieren.

## 17.12.2026 · Family 04 · Build 048o5 · Service Worker v91

Unter Einstellungen → Feedback können angemeldete Testpersonen Positives, Unklarheiten, Fehler und Ideen zur Testversion direkt an die Projektleitung senden. Ohne Anmeldung oder offline lässt sich der Bericht kopieren. Die App zeigt keine Berichte anderer Personen. Test 049 findet zu zweit über Discord statt. Beide geben ihre Abschlussbewertung unabhängig ab.

## 17.12.2026 · Vorbereitung von Praxistest 049

[Prüfplan und Abnahmekriterien](README.md#praxistest-049) auf Build 048o4 aktualisiert. Die Vibration wurde auf einem Smartphone bestätigt. Der gemeinsame Test mit zwei Geräten steht aus. Die Dokumentation ändert weder App noch Cache-Version.

## 17.12.2026 · Family 04 · Build 048o4 · Service Worker v90

Neue Listen zeigen sofort fünf Beispiele zum Antippen. 187 vorinstallierte Artikelnamen ergänzen persönliche Treffer ab dem ersten Buchstaben. Der Katalog funktioniert offline, berücksichtigt Mengen und vorhandene Kategorien und ist auch für Familienanfragen verfügbar. Private Einkaufsdaten bleiben getrennt.

## 17.12.2026 · Family 04 · Build 048o3 · Service Worker v89

Hoher Listenkontrast behält dunkle Designs auch in der Vorschau und im Einkaufsmodus bei. Optional vibriert das Gerät nach lokal gespeichertem Abhaken in privaten und gemeinsamen Listen. Unter Darstellung gibt es drei Impulsdauern, einen Testknopf und Hinweise bei fehlender Unterstützung. Im Einkaufsmodus ordnet Rückgängig den zuletzt abgehakten Familienartikel über seine ID zu.

## 17.12.2026 · Family 04 · Build 048o2 · Service Worker v88

Listen zeigen Kategoriesymbole, deutlichere Farbstreifen, rechtsbündige Mengen und eine hervorgehobene Auswahl. Familie und Einstellungen nutzen auf Handys die volle Fläche. Schnellaktionen öffnen sich unten, Bestätigungen mittig. Die Familienübersicht zeigt offene und verschobene Anfragen getrennt. Aktualisieren steht neben Schließen. Kurze Übergänge berücksichtigen die Systemeinstellung für reduzierte Bewegung.

## 17.12.2026 · Family 04 · Build 048o1 · Service Worker v87

Die Familienansicht bietet vorerst ausschließlich „Mit Google anmelden“ an. „Auf diesem Gerät angemeldet bleiben“ ist optional. Bei fehlender Verbindung oder nicht verfügbarem Google-Login erscheint ein Hinweis mit „Erneut versuchen“. Private Listen bleiben ohne Konto nutzbar.

E-Mail-Feld, Anmeldecode, Versandhinweis und zugehörige Formularaktionen wurden aus der Oberfläche entfernt. Die Einstellungen des Maildienstes und der Authentifizierung in Supabase bleiben unverändert. Ein Familien-Einladungscode dient weiterhin ausschließlich dem Beitritt.

## 17.12.2026 · Family 04 · Build 048o · Service Worker v86

Öffnen der Familie · Bei einer bereits bekannten Auswahl laufen die Abfragen für die Mitgliedschaft und die zugehörigen Profile parallel. Vor der Anzeige werden Konto und Familienzuordnung abgeglichen. Erst nach der Rechteprüfung lädt Pantilist die Einkaufslisten. Push-Status und Einkauf sowie anschließend Artikel und Anfragen laufen jeweils parallel. Ein Fehler oder eine ausstehende Antwort ist keine Bestätigung für ein Konto ohne Familie.

Messung im mobilen Edge-Test mit simuliertem Admin-Konto und 200 ms zusätzlicher Wartezeit je API-Aufruf. Vom Tippen bis zur nutzbaren Übersicht beim erneuten Öffnen lag der Median aus je drei Läufen bei 1.074 ms in 048n1 und 648 ms in 048o. Keine Aussage über die reale Dauer auf einem Smartphone.

Einrichtung · „Neu gründen“ führt durch Familienname, erste Einkaufsliste und optionale Einladung. „Später einladen“ führt zur Übersicht. Über „Mit Code beitreten“ kann man direkt den Code prüfen und den Familiennamen vor der Bestätigung sehen.

Einladung · Unter „Mitglied einladen“ erscheinen nur die Auswahl der Rechte und die Einladung. Nach dem Erstellen zeigt die App Ablaufzeit und nächsten Schritt. Vor „Fertig“ den Link teilen oder kopieren. Für erweiterte Rechte nach dem Beitritt unter „Mitglieder“ die Person prüfen und freigeben. Direkte Links, QR-Code und manuelle Eingabe bleiben erhalten. Die Praxistests mit Messenger, Kamera und zwei Konten bleiben offen.

## 17.12.2026 · Family 04 · Build 048n1 · Service Worker v85

Beim Öffnen der Familie zeigt die App während der Mitgliedschaftsabfrage „Familie wird geladen …“. Erst wenn die Abfrage erfolgreich keine Mitgliedschaft ergibt, öffnet sich die Ersteinrichtung. Bestehende Mitglieder können über „Mein Konto“ weiterhin eine weitere Familie gründen oder einer beitreten. Bei einem Ladefehler bleibt die Einrichtung verborgen und „Aktualisieren“ ermöglicht einen neuen Versuch.

Regressionstest mit 2,2 Sekunden Verzögerung, simulierter Serverantwort 503 und anschließendem Neuversuch. Die Änderung betrifft die Anzeige und verkürzt nicht die Serverlaufzeit.

## 17.12.2026 · Family 04 · Build 048n · Service Worker v84

Die Übersicht zeigt je nach Berechtigung Anfragen, Einkaufslisten, Mitglieder, Mitglied einladen und Mein Konto. Zurück oder Escape führt zur Übersicht. Die Glocke öffnet weiterhin direkt das Anfragezentrum. Bei reinem Anfragerecht steht das Formular vor dem Menü.

Teile von 048o bis 048q sind vorgezogen. „Mitglied einladen“ führt direkt zur Auswahl. Die drei Einladungsvorlagen heißen „Nur anfragen“, „Listen ansehen“ und „Gemeinsam einkaufen“. Nach dem Beitritt sind erweiterte Rechte weiterhin ausdrücklich freizugeben. „Listen bearbeiten“ ergänzt für bestehende Mitglieder Hinzufügen, Bearbeiten und Löschen von Artikeln. Einzelne Rechte sind über „Individuell einstellen“ erreichbar. Die Auswahl allein speichert nichts.

Wer eine Familie gründet, gelangt zum Anlegen der ersten Liste und kann danach direkt einladen. Die Benachrichtigungen stehen bei verfügbaren Geräten und passenden Rechten unter „Mein Konto“. Offen bleiben die Prüfung der Einladung per Messenger und Kamera, der Zeitbedarf bei der Ersteinrichtung und Praxistest 049 mit zwei Geräten.

## Planung · 17.12.2026

048n bis 048q · Familiennavigation, Einladungen, Rechtevorlagen und Ersteinrichtung vor Praxistest 049 vereinbart. Siehe Arbeitsplan in der README. Noch keine App-Änderung in diesem Planungsschritt.

## 17.12.2026 · Family 04 · Build 048m · Service Worker v83

Im Familienbereich steht „Artikel anfragen“ mit der Schaltfläche „Anfrage senden“. Die Vorlage „Nur Anfragen“ erlaubt eine Anfrage mit optionalem Hinweis ohne Einblick in Listen. Mit Leserecht und Anfragerecht bezieht sich das Formular auf die ausgewählte Liste. Eigene offene und verschobene Anfragen stehen unter „Meine Anfragen“.

Admins und Mitglieder mit Hinzufügerecht sehen „Artikel hinzufügen“. Die App prüft dabei doppelte Artikel wie in der Hauptansicht. Bei reinem Leserecht gibt es keine Eingabe. Die Artikel stehen vor der Kategorieverwaltung. Entschiedene Anfragen bleiben für alle Listen der Familie zusammengefasst.

Prüfen, dass jede Rolle höchstens eine passende Eingabe sieht, ein direkter Eintrag keine Anfrage erzeugt und ein wiederholter Versand nach Verbindungsfehler keine zweite Anfrage anlegt. Die bestehenden Rechte, Einladungen und gespeicherten Listen bleiben unverändert.

## 17.12.2026 · Family 04 · Build 048l · Service Worker v82

Bei gefüllter privater oder gemeinsamer Liste startet „Einkaufen“ die vereinfachte Ansicht. Sie zeigt größere Häkchen und Fortschritt. Der letzte Haken lässt sich unten zurücknehmen, sofern die Zeile noch verfügbar ist und die Rechte und der Abgleich es erlauben. Die bestehenden Löschaktionen, die Mengenbearbeitung und der Listenwechsel sind im Modus ausgeblendet oder gesperrt. Beenden und Neuladen führen in die normale Ansicht.

Hoher Listenkontrast und Mengen in Artikelgröße bleiben unabhängig vom Modus auf diesem Gerät gespeichert. Beides lässt sich unter Darstellung und im Einkaufsmodus einstellen. Bildschirm wach halten und Vibration beim Abhaken sind optional und geräteabhängig.

Offen bleiben Praxistest 049, echte Bildschirm- und Vibrationstests, Lesbarkeit im Sonnenlicht und der Symbolvergleich.

## Planung vom 15.12.2026 · Historischer Stand

- Optionaler Einkaufsmodus mit größeren Häkchen, sichtbarem Fortschritt, Schutz vor Fehlbedienung und der Möglichkeit, den Bildschirm wach zu halten und Vibration einzuschalten.
- Hoher Kontrast, Mengen in Artikelgröße und besser erreichbare Bedienelemente. Das Bearbeitungssymbol bleibt eine offene Designfrage.
- [Prioritäten und Abnahmekriterien](README.md#einkaufsmodus-und-lesbarkeit) · Der Gerätetest 049 bleibt offen.

## Unreleased – Family 04 · Build 048k · SW v81 · 15.12.2026

- Neue Stufe Kompakt für private und gemeinsame Listen. Normal bleibt der Standard. Gespeicherte Einstellungen gelten weiter.
- Der verfügbare Platz entscheidet bei jeder Zeile, ob die Menge unter den Namen rückt. Auch mit großer Schrift bleiben kurze Kombinationen nebeneinander.
- Die mobile Prüfung umfasst alle vier Größen und sechs Designs, lange Namen, die Vorschau, gespeicherte Größe und Tippflächen ab 44 × 44 CSS-Pixeln.

## Family 04 · Build 048j · SW v80 · 15.12.2026

- Die fünf Einstellungen sind in zwei Gruppen aufgeteilt. Die Kurztexte zeigen das aktive Design, die Schriftgröße und die Buildnummer.
- Farbige Symbole und einheitliche Pfeile erleichtern die Orientierung. Die Überschrift „Familien-Push“ passt auch bei großer Schrift auf schmale Displays.
- Die Darstellung braucht weniger Platz. Export und Import sind optisch unterscheidbar. Sicherungsformat und Daten bleiben unverändert.

## Family 04 · Build 048i · SW v79 · 15.12.2026

- Unter Mitglieder erscheinen die Profile direkt unter Einladen und Verwalten. Nur die ausgewählte Funktion klappt auf. Der Wechsel zur Verwaltung setzt die Rechteauswahl zurück.
- Auf schmalen Geräten bleiben die Schaltflächen innerhalb der Karte. Die mobile Prüfung umfasst 320, 360 und 430 Pixel Breite.

## Family 04 · Build 048h · SW v78 · 15.12.2026

- Beim Einladen zwischen „Nur Wünsche“, „Lesen“ und „Gemeinsam einkaufen“ wählen. Jede neue Einladung beginnt mit „Nur Wünsche“.
- Nach dem Beitritt können Admins zusätzliche Rechte am Mitglied bestätigen oder ablehnen. Der Hinweis „Rechte prüfen“ zeigt die Zahl offener Entscheidungen.
- Freigaben werden serverseitig geprüft. Manuelle Rechteänderungen und Rollenwechsel verwerfen alte Vorschläge. Der Test mit zwei Smartphones bleibt offen.

## Family 04 · Build 048g · SW v77 · 15.12.2026

- QR-Code zum Scannen direkt auf dem Gerät. Die lokale Bibliothek qrcode-generator von Kazuhiko Arase liegt mit MIT-Lizenz unter `assets/js/vendor/qrcode.js` und wird offline vorgehalten.
- Admins können offene Einladungen nach Kennung und Uhrzeit unterscheiden und einen Widerruf bestätigen oder abbrechen. „Fertig“ schließt die Ausgabe und lässt die Einladung gültig.
- Ein separater Leser (jsQR) hat beide Testlinks mit synthetischen Codes exakt zurückgelesen. Kameratest mit zwei Smartphones offen.

## Family 04 · Build 048f · SW v76 · 15.12.2026

- Admins können Einladungen über das Teilen-Menü weitergeben, Links kopieren und den Code bei Bedarf anzeigen. Der Link enthält keine Parameter des Vorschauzugangs.
- Link und Code führen nach der Anmeldung zur Namensprüfung. Erst die Bestätigung verbraucht eine gültige Einladung.
- Prüffälle umfassen die Rückkehr von Google, Abbruch, ungültige Einladungen und den manuellen Beitritt. Der Test mit zwei echten Smartphones steht aus.

## Family 04 · Build 048e · SW v75 · 14.12.2026

- Die Mitgliederübersicht zeigt die Anzahl, das eigene Profil zuerst und je Person ein Foto oder Initialen, einen Namen und die gespeicherte Rolle oder Rechtevorlage.
- „Mitglied einladen“ steht oberhalb der Personen. Die aktive Codeansicht ersetzt die Schaltfläche bis zum Widerruf oder Schließen.
- Die gewählte Person lässt sich direkt in der Liste bearbeiten. Rollenwechsel und Entfernen haben einen eigenen Abschnitt und eine Bestätigung mit Namen.
- Mobiler Test mit sechs Profilen bei 320 Pixel Breite, langem Namen, Rechtewechsel, Touch-Bedienung und Abbruch einer Entfernung.

## Family 04 · Build 048d · SW v74 · 14.12.2026

- Pro Familie lassen sich Anzeigename und Foto setzen. Ohne Foto zeigt die App Initialen. Bei der Google-Anmeldung kann ein Vorname als ungespeicherter Vorschlag erscheinen.
- In der Mitgliederübersicht und im Anfragezentrum ersetzen Namen die gekürzten Kontokennungen. Rollen bleiben separat sichtbar.
- Admins können Profile ergänzen. Selbst gesetzte Namen und Fotos sind unabhängig voneinander vor Überschreiben durch andere Mitglieder geschützt.
- PostgreSQL-Test für Rechte, Fremdzugriff und Bildformat. Mobiler Test für Fotoauswahl, Wiederladen, Entfernen, Initialen und Namensanzeige bei Anfragen.

## Family 04 · Build 048c · SW v73 · 14.12.2026

- Im Familienbereich stehen offene und verschobene Anfragen im Vordergrund. Mitglieder, Einladungen, Push, Listenverwaltung und Artikel lassen sich aufklappen.
- Genehmigungen und Ablehnungen werden erst beim Öffnen des Verlaufs geladen. Pro Seite erscheinen höchstens fünf Einträge, sortiert nach dem Datum der Anfrage. Ausblenden und Wiederherstellen ändern nur die persönliche Ansicht im jeweiligen Browserprofil.
- Mobiler Testfall mit 50 Entscheidungen bei 320 Pixel Breite. Geprüft werden das Blättern, das Ausblenden, das Wiederherstellen und der Erhalt des Einkaufsartikels.
- Google-Anmeldung und F5 mit bestehendem Admin-Konto in Edge InPrivate bestätigt. Zwei-Geräte-Test und vollständiger Browserneustart stehen aus.

## Family 04 · Build 048b · SW v72 · 14.12.2026

- Google-Anmeldung für die Familienvorschau mit PKCE und optionalem „Angemeldet bleiben“ vorbereitet. Der bisherige E-Mail-Code bleibt verfügbar.
- Mobiler Browsertest mit simuliertem Anbieter für Freischaltung, Abbruch, fehlenden Verifier, Codeaustausch und Neustart. Echter Google-Login mit zwei Konten bleibt offen.
- Private Listen, Haushaltseinladungen und Rechte bleiben unverändert.
- Teststand am 14.12.2026 · 75 Regressionstests und 26 mobile Chromium-Tests bestanden. Datenbank- und Push-Prüfungen erfolgreich. Der Google-Anbieter wurde im Browsertest simuliert.
- Google-Webclient und Supabase-Rückkehradresse laut Projektleiter eingerichtet. Vercel verlangt im privaten Fenster eine Anmeldung. Echte Google-Rückkehr und Zwei-Geräte-Test 049 stehen aus.

## Family 04 · Build 048a · SW v71 · 13.12.2026

- Die zuletzt im Listenkopf gewählte Familienliste nach Neuladen, erneutem Öffnen und App-Update wiederherstellen. Dafür werden pro Konto und Browserprofil nur die Kennungen von Haushalt und Liste gespeichert.
- Vor der Anzeige die Zugriffsrechte prüfen. Bei fehlendem Zugriff bleibt die private Liste sichtbar. Bei einem Offline-Start kann die Auswahl nach der Rückkehr ins Netz wiederhergestellt werden.
- Eine bewusste private Listenauswahl und das Abmelden entfernen die Vormerkung. Für einen Neustart ohne erneute Anmeldung ist eine gültige Sitzung im selben Browserprofil erforderlich.

Prüfstand vom 13.12.2026 · 75 Funktionstests, 25 mobile Chromium-Tests und die Datenbanktests bestanden. Der Praxistest mit zwei Smartphones und getrennten Konten ist noch offen. [Testablauf 049](README.md#praxistest-049)

## Family 04 · Build 048 · SW v70 · 13.12.2026

- Die Glocke im Kopfbereich zählt offene Anfragen in Haushalten mit Entscheidungsrecht. Der sichtbare Zähler entfällt bei null und bei unbekanntem Stand.
- Direkter Zugang zu offenen und verschobenen Anfragen über die Glocke oder über die allgemeine Push-Nachricht. Nach einer nötigen Anmeldung wird das Anfragezentrum geöffnet.
- Die Benachrichtigung enthält keine Zieladresse aus fremden Daten. Auf dem Vorschauhost werden nur das feste App-Ziel und ein festes Signal verwendet.

## Family 04 · Build 047b · SW v68 · 13.12.2026

- Beim Hinzufügen und Genehmigen gleicher Artikel die Mengen vergleichen und wahlweise zusammenführen. Abbrechen erhält die Eingabe oder die offene Anfrage.
- Andere Einheiten, Kategorien, erledigte und entfernte Artikel bleiben getrennt. Das Zusammenführen setzt Bearbeitungsrecht voraus.
- Versionsprüfung bei gleichzeitigen Änderungen und Schutz vor doppelter Addition beim erneuten Senden derselben Operation.

## Family 04 · Build 047a · SW v67 · 13.12.2026

- Gemeinsame Kategorien bleiben auch ohne Artikel erhalten. Nur Admins ändern Namen, Farbe, Symbol und Reihenfolge der ausgewählten Liste.
- Beim Löschen wechseln Artikel, frühere Käufe, Anfragen und Favoriten in die gewählte Zielkategorie. „Sonstiges“ ist vorausgewählt und bleibt erhalten.
- Beim Freigeben eines Wunsches bestimmt die Zielliste die verfügbaren Kategorien.

## Family 04 · Build 047 · SW v64 · 13.12.2026

- Familienfavoriten je Liste speichern, beim Hinzufügen und bei Anfragen auswählen. Eine eingegebene Menge wie „4 kg Rei“ hat Vorrang vor der Vorlage.
- „Erledigte löschen“ merkt sich Käufe ab diesem Stand. Rückgängig entfernt den Kauf wieder aus der Historie. Einzelne Löschungen zählen nicht.
- Keine Übernahme privater Artikel. Mitglieder mit reinem Wunschrecht erhalten keine Listenvorschläge.

## Family 04 · Build 046 · SW v63 · 12.12.2026

- Familienartikel über „⋯“ oder gesammelt unter „Erledigt“ löschen. Die letzte Aktion lässt sich 15 Sekunden lang rückgängig machen. Löschrecht unabhängig vom Abhaken und Bearbeiten.
- Mengen direkt über − und + ändern. Versionsprüfung bei gleichzeitigen Änderungen.
- Vor der gemeinsamen Kategorieverwaltung umgesetzt. Duplikaterkennung bleibt offen.

## Family 04 · Build 045a · SW v62 · 12.12.2026

- Rechte je Mitglied und Haushalt mit den Vorlagen Nur Wünsche, Lesen, Gemeinsam einkaufen und eigener Auswahl.
- Wünsche ohne Listenzugriff mit optionalem Hinweis. Zielliste und Kategorie werden bei der Genehmigung festgelegt.
- RLS und Schreibfunktionen prüfen die Freigaben. Ohne Leserecht entfallen auch alle von Listen abhängigen Rechte.

## Family 04 · Build 044 · SW v60 · 12.12.2026

- Gemeinsame und private Listen nutzen dieselben Artikelzeilen, Gruppenüberschriften, Fortschrittsbalken und Suchregeln. Innerhalb der Kategorien gilt die deutsche alphabetische Reihenfolge.
- Familienlisten zeigen Haushalt, Essen, Trinken, Drogerie, eigene Kategorien und zuletzt Sonstiges. Die Suche findet auch eingeklappte erledigte Artikel.
- Kräftigere Akzente für die bisherigen Standardfarben in Familienlisten. Eigene Farbwerte bleiben erhalten.
- Ein Symbol kennzeichnet die Familienliste. Hinweise zu Offlinebetrieb und Fehlern bleiben sichtbar. Die reguläre Synchronisierung läuft im Hintergrund.

## Family 04 · Build 043 · SW v57 · 12.12.2026

- Familienartikel und Wünsche mit Kategorie, Farbe, Menge und Einheit. Freigaben übernehmen diese Angaben.
- Admins können über „⋯“ vorhandene Artikel bearbeiten. Versionsprüfung schützt vor Überschreiben neuerer Änderungen.
- Für bisherige Artikel ohne Kategorie wird „Sonstiges“ angezeigt.

## Family 04 · Build 042 · SW v55 · 12.12.2026

- Gemeinsame Listen des gewählten Haushalts im Listenwähler. Die private Liste und ihre Sicherung bleiben getrennt.
- Direkte Admin-Einträge ohne Anfrage-Push, Wünsche für Mitglieder und gemeinsames Abhaken mit Offline-Abgleich.
- Gemeinsame Listen werden bei sichtbarer Ansicht alle 30 Sekunden aktualisiert. Pro Liste werden bis zu 100 Artikel angezeigt.

## Family 04 · Build 041 · SW v53 · 12.12.2026

- Version und manuelle Updateprüfung stehen unter Einstellungen → Über Pantilist. Nur bei einem bereitstehenden Update erscheint unter der Einkaufsliste ein direkter Link zur Installation mit Rückfrage.
- Die beiden Pantilist-Icons entsprechen den Manifestgrößen 192 und 512 Pixel. Zusammen belegen sie rund 405 kB.

## Family 04 · Build 040 · SW v52 · 12.12.2026

- „Darstellung“ zeigt eine Vorschau. Die Schriftgröße wirkt auch auf Mengen, Kategorien, Eingaben, Dialoge und Einstellungen.
- Bei großer Schrift bis 420 Pixel Breite steht die Menge unter dem Namen. Abhaken bleibt auf die eigene Schaltfläche beschränkt.
- Die Schrift auf den Kategorien wechselt je nach Farbe zwischen Schwarz und Weiß. Die dunklen Designs haben hellere Akzente für Text. „Familie“ ist in der Listenansicht neutral.

## Unreleased – Family 04 · Build 039 · SW v50 · 12.12.2026

- Der Listenname nutzt die Breite der Kopfzeile. „Neue Liste erstellen“ steht in der aufklappbaren Auswahl. Das Plus der Hauptnavigation fügt Artikel hinzu.
- „Aktive Liste verwalten“ ersetzt die bisherige Einstellungsseite. Löschen erfordert weiterhin eine Bestätigung. Die letzte Liste bleibt geschützt.
- Lange Listenübersichten scrollen separat. „Listen“ in der unteren Navigation führt zurück zum Listennamen.

## Unreleased – Family 04 · Build 038 · SW v49 · 12.12.2026

- Kategorien lassen sich über die Pfeile sortieren und per Tipp auf den Namen bearbeiten. Der Editor bietet sechs Farbvorschläge und eine freie Farbauswahl.
- Löschen verlangt eine Zielkategorie und Bestätigung. Bei gleichen Artikeln und Einheiten werden die Kaufhäufigkeiten in der Historie zusammengezählt.
- Änderungen an Kategorien werden bei Speicherfehlern zurückgenommen.

## Unreleased – Family 04 · Build 037 · SW v47 · 12.12.2026

- Die Favoriten-Unterseite entfällt. Alte Favoriten bleiben in den Vorschlägen und Sicherungen erhalten.
- Die Artikeleingabe zeigt die Kaufhäufigkeit und bündelt Einheiten je Artikel und Kategorie. Beim Antippen übernimmt sie die letzte Menge, sofern keine Menge eingegeben wurde.
- Unter „Frühere Einkäufe“ lassen sich ältere Einträge nachladen und einzelne Einträge nach Bestätigung entfernen.

## Unreleased – Family 04 · Build 036 · SW v46 · 12.12.2026

- Einstellungen mit sieben Unterseiten und fester Kopfzeile. Zurück stellt die vorherige Menüposition wieder her.
- „Über Pantilist“ übernimmt die vorhandene Updateprüfung. „Benachrichtigungen“ führt zum Familienbereich. Die Geräteanmeldung zeigt den Registrierungsstatus ohne veralteten Versandhinweis.
- Die Favoritenverwaltung bleibt erhalten. Der bekannte Fehler bei abweichender Kategorie bleibt für den nächsten Schritt offen.

## Unreleased – Family 04 · Build 024 bis 035 · Stand 12.12.2026

- Build 035 · Wegen des langen Daumenwegs ersetzt eine aufklappbare Auswahl direkt unter dem Listennamen den unteren Dialog. Der Inhalt rückt nach unten. Auswahl oder Escape schließen das Menü.
- Build 034 · Die App ersetzt die native Android-Listenauswahl durch einen Dialog am unteren Rand. Der Fokusrahmen bleibt im Feld.
- Build 033 · Die geöffnete Suche erhält eine eigene Zeile.
- Build 032 · Listenname, Fortschritt, Suche und Symbole folgen dem kompakten mobilen Entwurf.
- Build 031 · Nur die eigene Abhakfläche markiert einen privaten Artikel als erledigt. Text und Leerraum lösen das Abhaken nicht mehr aus.
- Build 030 · Mengen lassen sich direkt in privaten Artikelzeilen ändern.
- Build 029 · Erledigte Artikel lassen sich einklappen und bleiben über die Suche auffindbar.
- Build 028 · Eingabefeld und Kategorien haben getrennte Fokusrahmen.
- Build 027 · Die untere Navigation führt zu Listen, Artikeln, Familie und Einstellungen. Die Artikeleingabe öffnet sich unten.
- Build 026 · Die Einkaufsansicht wird kompakter und die Kopfzeile erhält optionale Bedienelemente.
- Build 025 · Das kompakte Pantilist-Original bleibt das Standardlogo. Die Tasche mit Häkchen ist wählbar.
- Build 024 · Die separate Favoritenleiste entfällt. Beim Tippen schlägt die App passende Favoriten, frühere Käufe und Artikel der Liste vor. Private Artikelzeilen zeigen die Kategoriefarbe.

Build 035 verwendet Service Worker v44. Die mobile Sichtprüfung der geöffneten Einstellungen und der Test der neuen Listenauswahl auf einem Android-Gerät stehen noch aus.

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
