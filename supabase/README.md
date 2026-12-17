# Pantilist Family – Datenbank und Cloud-Entwicklung

## Rechtevorlagen · Build 048h

Die Migration `20261215214500_invitation_presets.sql` entspricht `20261215202345_invitation_presets` in der Entwicklungsdatenbank. `family_invite_with_access` erlaubt wish, read und check. Bestehende Einladungen behalten wish. Der Beitritt hat weiter nur wish als Anfangsrecht. Beim Verbrauch der Einladung wird ein zusätzlicher Vorschlag am Mitglied mit einer eigenen Vorgangs-ID hinterlegt. Der Link bleibt unverändert.

`family_review_access` prüft die Adminrolle, den Haushalt, das Mitglied und die offene Vorgangs-ID. Nur die gespeicherte Vorlage kann bestätigt werden. Ablehnen belässt wish. Die Änderung der Rechte oder Rolle löscht den Vorschlag. Die Autorisierungstests decken ungültige Vorlagen, Selbstfreigabe, Ablehnung, Bestätigung und wiederholte Entscheidungen ab.

## Offene Einladungen · Build 048g

Die Datei `20261215200000_family_open_invitations.sql` entspricht der Dev-Migration `20261215185328_family_open_invitations`. Die RPC `family_open_invitations` prüft die Adminrolle im gewählten Haushalt. Sie liefert nur die ID sowie Erstellungs- und Ablaufzeit offener Einladungen. Der Widerruf nutzt die bestehende Funktion mit der vollständigen ID. Die gekürzte Kennung dient allein der Anzeige.

Der SQL-Test prüft den Ausschluss von Gästen, Außenstehenden und einfachen Mitgliedern sowie den Wegfall abgelaufener und widerrufener Einladungen. Zum Gerätetest eine Einladung erstellen, QR-Code scannen, ohne Beitritt schließen und als Admin widerrufen. Beim erneuten Öffnen darf kein Beitritt mehr möglich sein.

## Einladungsvorschau · Build 048f

Die Datei `20261215191500_family_invitation_preview.sql` entspricht der Dev-Migration `20261215184702_family_invitation_preview`. Die authentifizierte RPC `family_invitation_preview` liefert zu einem gültigen Einmalcode den Familiennamen und die eigene Mitgliedschaft. Sie schreibt keine Daten. Erst `family_accept_invitation` prüft den Code beim Beitritt erneut und verbraucht ihn. Anfangsrechte bleiben unverändert.

Der Client entfernt das Einladungsfragment beim Einlesen aus der Adresszeile. Für die Google-Weiterleitung liegt der Code im temporären PKCE-Eintrag des Tabs. Beim Rücksprung wird der Eintrag entfernt und nur bis zu zehn Minuten nach Beginn ausgewertet. Keine echten Links, Codes oder Vercel-Freigaben in Testprotokolle kopieren.

Datenbanktest in `tests/family/authorization.sql` prüft den Ausschluss der Rolle anon, eine gültige Vorschau mit anschließendem Beitritt und leere Ergebnisse bei widerrufenen, abgelaufenen oder verbrauchten Codes.

## Familienprofile · Build 048d

Die Migration `20261214223000_family_member_profiles.sql` entspricht der Dev-Migration `20261214213012_family_member_profiles`. Sie erweitert `household_members` um Name und Bild sowie je ein Kennzeichen für eigene Angaben. Die bestehende Leseregel beschränkt den Zugriff auf Mitglieder derselben Familie. Beim Löschen der Mitgliedschaft verschwindet auch das Profil.

Die Funktion `family_save_profile` prüft Mitgliedschaft und gegebenenfalls Adminrolle. Null lässt einen Wert unverändert, ein leerer String entfernt ihn. Eigene Angaben sind pro Feld geschützt. Die Datenbank erlaubt angemeldeten Clients keine direkten Tabellenänderungen. Die Tests in `tests/family/authorization.sql` prüfen die Grenzen mit getrennten Konten.

Der Browser schneidet die Bildmitte quadratisch zu und sendet ausschließlich 96 × 96 RGB-Pixel als Base64 mit 36.864 Zeichen. Die App speichert weder Originaldatei noch EXIF-Daten. Bilder und Namen werden mit den Mitgliedern geladen. Die regelmäßige Rechteprüfung lädt keine Bilder.

## Google-Anmeldung in der Vorschau

Build 048b · 14.12.2026 · Keine Datenbankmigration. Die folgenden Einstellungen hat der Projektleiter im Chat bestätigt. Google-Anmeldung und Neuladen wurden mit dem vorhandenen Admin-Konto in Edge InPrivate bestätigt.

| Einstellung | Wert |
| --- | --- |
| Google-Projekt und Webclient | `pantilist` · Pantilist Web |
| JavaScript-Ursprung | `https://pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app` |
| Google-Weiterleitung an Supabase | `https://qnmehyuqbiaeyayyplcp.supabase.co/auth/v1/callback` |
| Supabase Auth | Google als Anbieter gespeichert |
| Erlaubte Rückkehr zur App | `https://pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app/` |

[Anleitung von Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google). Den geheimen Clientschlüssel ausschließlich im Anbieter-Dashboard verwalten.

### Stand und weitere Prüfung

Der befristete Vercel-Freigabelink öffnete die Vorschau nach Einfügen der vollständigen Adresse in Edge InPrivate. Die Rückkehr von Google und das Neuladen mit F5 haben funktioniert. Das Konto blieb mit E-Mail und Google verknüpft. Haushalt, Admin-Rolle und Familienliste blieben erhalten. Den Freigabelink vertraulich behandeln. Offen sind der Neustart im normalen Browserprofil mit „Angemeldet bleiben“ und der [Praxistest 049](../README.md#praxistest-049).

### Verlauf ab Build 048c

Keine Schemaänderung. Die Richtlinie `family_requests_read` verlangt Leserecht und begrenzt die Sicht auf eigene Anfragen oder Mitglieder mit Entscheidungsrecht. Der Verlauf lädt nur genehmigte und abgelehnte Anfragen des gewählten Haushalts. Fünf Zeilen werden angezeigt, die sechste dient als Hinweis auf die nächste Seite. Beim Ausblenden speichert der Browser pro Konto und Haushalt lediglich die Anfragen-IDs. Keine Änderung an Anfragen oder Artikeln auf dem Server.

## Build 048a · 13.12.2026

Für die Wiederöffnung der Familienliste ist keine neue Datenbankmigration nötig. Die App speichert die Kennungen von Haushalt und Liste pro Konto und Browserprofil. Sie prüft Mitgliedschaft, Leserecht und Verfügbarkeit vor dem Öffnen. Die letzte Änderung am Datenbankschema für diese Vorschau ist family_inbox_counts aus Build 048.

Die Rechteprüfung und die Browserabläufe wurden automatisiert getestet. Für den [Praxistest 049](../README.md#praxistest-049) sind zwei getrennte Testkonten nötig. Vorab den Empfang der Anmeldecodes für beide Adressen prüfen. Der manuelle Empfang unter Windows belegt noch keine automatische Zustellung auf einem Smartphone.

## Build 048 · 13.12.2026

20261213210000_family_inbox_counts.sql entspricht Dev 20261213192222. Vor der App ausrollen. family_inbox_counts liefert je berechtigtem Haushalt ID, Name und Anzahl offener Anfragen. Die App aktualisiert die Glocke bei sichtbarer Seite regelmäßig sowie nach Aktionen. Beim Abmelden wird sie geleert. Der Worker verwendet auf dem Vorschauhost OPEN_FAMILY_INBOX für laufende App-Fenster und #anfragen für den Start. Das Fragment wird vor der Anmeldung entfernt. Der allgemeine Push enthält keine Haushalts-ID. Bei mehreren Haushalten wird bevorzugt der aktuelle mit offenen Anfragen angezeigt, sonst der mit den meisten offenen Anfragen.

## Build 047b · 13.12.2026

20261213200000_family_place_article.sql entspricht Dev 20261213191643. Vor dem Frontend anwenden. family_place_article prüft die Liste unter einer Sperre und nutzt die bestehenden Schreibfunktionen. Bei einem Treffer wird die vorläufige Änderung zurückgerollt. Die Bestätigung prüft Artikel, Version und Rechte erneut. Beim Zusammenführen bleibt die zur Anfrage gehörende Zeile für Wiederholungen intern erhalten. Sie ist von Liste, Historie und Wiederherstellung ausgeschlossen. Tests in tests/family/completion.sql.

## Build 047a · 13.12.2026

20261213192000_family_categories.sql und 20261213193000_family_category_destination.sql entsprechen Dev 20261213190503 und 20261213190650. Beide vor dem Frontend anwenden. family_lists liefert category_config und category_revision mit der vorhandenen Leseberechtigung. family_change_category prüft Adminrolle und Revision. Die Aktion transfer verwendet p_name als Zielkategorie. delete behält „Sonstiges“ als Ziel. Konflikte brechen die gesamte Änderung ab. Der nächste Listenabgleich übernimmt die Konfiguration. Tests in tests/family/completion.sql.

## Build 047 · 13.12.2026

20261212214500_family_suggestions.sql entspricht Dev 20261212211945. Vor dem Frontend ausrollen. family_article_sources liefert Favoriten und die letzten 200 unterschiedlichen Einkäufe je Liste mit Leserecht. family_set_favorite benötigt Bearbeitungsrecht, family_forget_purchase Löschrecht. Nur neue Sammellöschungen abgeschlossener Artikel markieren Einkäufe. Keine nachträgliche Auswertung älterer Löschungen. Tests in tests/family/completion.sql.

## Build 046 · 12.12.2026

Die Migration 20261212213000_family_item_actions.sql entspricht Dev 20261212211006. Die Funktionen family_step_quantity, family_remove_items und family_restore_items prüfen Haushalt, Liste und Berechtigungen. Das zusätzliche Recht delete setzt read voraus. Geänderte Versionen verhindern die gesamte Löschung. Bis zu 100 angezeigte Einträge können gemeinsam entfernt werden. Die App bietet 15 Sekunden lang Rückgängig an. Der Server akzeptiert für die ausführende Person bis zu 30 Sekunden, einschließlich Netzlaufzeit. Gelöschte Zeilen bleiben für die Zuordnung zur genehmigten Anfrage intern gespeichert und sind über die Leseregeln ausgeblendet.

## Build 045a · 12.12.2026

Die Migration 20261212210000_family_member_rights.sql entspricht Pantilist-Dev 20261212205700. Die Freigaben gelten pro Mitglied und Haushalt. Neue Mitglieder erhalten nur wish. Vorhandene Mitglieder behalten wish, read und check. Admins verwalten Berechtigungen. Die Funktionen zum Schreiben prüfen sie nach dem Sperren des Haushalts. Die Leseregeln für Listen, Artikel und Anfragen setzen read voraus. Für die abhängigen Rechte check, add, edit, decide und create muss read gewährt werden.

family_send_wish benötigt keine Liste. family_route_wish prüft die Liste und genehmigt mit der gewählten Kategorie in einer Transaktion. Beim Entzug bleiben bereits offline angezeigte Daten bis zum nächsten erfolgreichen Abgleich sichtbar. Der Server prüft jede ausstehende Änderung erneut.

## Build 043 · 12.12.2026

Die Migration 20261212201500_family_article_details.sql entspricht Dev 20261212201056. family_save_article speichert Kategorie und Farbe am Wunsch und am Artikel. Ein Trigger übernimmt die Angaben bei Freigabe. Die Bearbeitung durch Admins aktualisiert nur den Artikel und prüft dessen Version. Die ursprüngliche Anfrage bleibt erhalten. Die bisherigen Schnittstellen bleiben für ältere Clients verfügbar.

## Build 042 · 12.12.2026

Die Migration 20261212200500_family_add_item.sql entspricht der Dev-Migration 20261212195814. Der Aufruf family_add_item prüft die Adminrolle und erzeugt einen bereits genehmigten Datensatz und den Artikel in einer Transaktion. Eine unveränderte Wiederholung mit derselben Kennung liefert die Artikel-ID zurück. Der Push-Trigger verarbeitet nur offene Anfragen. Die SQL-Tests in tests/family/requests.sql prüfen unter anderem Mitgliederrechte und Haushaltsgrenzen.

## Pantilist-Dev · Dokumentationsstand 12.12.2026 · Build 036

Am 09.12. erreichte eine manuelle Push-Nachricht über Edge das Windows-Benachrichtigungscenter. Am 10.12. wurde in Pantilist-Dev der Dispatch-Token in Vault hinterlegt. Der Probeaufruf lieferte HTTP 200. Datenbankversand und Minutenjob wurden aktiviert. Der erste Lauf um 19:28 Uhr war erfolgreich und fand keine offenen Aufträge. Dieser Lauf belegt noch keine automatische Zustellung an ein zweites Konto.

Offen bleiben eine echte Einkaufsanfrage mit zwei Konten und die Zustellung am Smartphone. Seit Build 036 meldet die App den Registrierungsstatus ohne pauschale Aussage zum Versand. Der dokumentierte Status bezieht sich auf den letzten bestätigten Test in der Entwicklungsumgebung.

Das Installationsskript `supabase/ops/install-dev-push.sql` legt den Job zunächst pausiert an. Die Angaben zu gesperrtem Versand und fehlendem Vault-Eintrag weiter unten beschreiben den Stand vor der Aktivierung.

**Aktueller Entwicklungsstand (08.12.2026):** Pantilist-Dev in Frankfurt, Family Build 017 / SW v23. Sechs Migrationen in GitHub und Cloud abgeglichen. Echte OTP-Anmeldung, Haushaltsanlage und Wiederanmeldung mit einem Konto bestätigt. Aktueller Datenbestand: 1 bestätigter Benutzer, 1 Haushalt, 1 Mitgliedschaft, 0 gemeinsame Listen/Anfragen/Artikel, 0 Push-Abonnements/-Aufträge, Versand deaktiviert. Keine Edge Functions eingerichtet. Letzter geprüfter Quellstand 9abc82d576312d0763acad67c1a3fd7fbf3e06bd: 69/69 App-Tests, PostgreSQL-CI und anonymer Cloud-API-Smoke erfolgreich. Keine kritischen Befunde im Security-Check; bekannte Passwortschutz-Warnung sowie drei beabsichtigte RLS-ohne-Policy-Hinweise. Keine umfassende Sicherheitsprüfung. Reale Zwei-Konten-/Mobiltests, verifizierte Absenderdomain, Push-Versanddienst/Schlüssel/Opt-in, Datenschutz, Kontolöschung und Release-Gates offen. Main bleibt Shopping Build 010; kein produktiver Family-Betrieb.

Die nachfolgenden Entwicklungsabschnitte dokumentieren historische Zwischenstände; die jeweils neueren Einträge und diese Statusübersicht sind maßgeblich.

## Modell und Zugriff

- households: UUID, Name, Erstellungsdatum.
- household_members: Haushalt/User-ID, Rolle admin oder member. Auth-Identitäten stammen aus Supabase Auth.
- household_invitations: UUID, Haushalt, SHA-256-Hash eines zufälligen 256-Bit-Tokens, Ablauf nach 48 Stunden, Verbrauch/Widerruf. Keine Client-Leserechte.
- Nur Mitglieder lesen ihren Haushalt und Mitgliedschaften (RLS). Schreibzugriffe laufen über explizit berechtigte RPCs; Anonyme erhalten keinen Zugriff. Alle Mitgliedschaftsänderungen serialisieren über die Haushaltszeile. Der letzte Admin kann nicht austreten oder degradiert werden.
- Einladungen sind einmalige Bearer-Tokens, nicht an eine E-Mail gebunden. Den Klartext nur dem Empfänger übermitteln, niemals in Logs, Analytics oder URLs mit Referrer-Risiko. Einladungen vergeben ausschließlich die Mitgliedsrolle.
- Die Account-Löschung benötigt zuerst eine kontrollierte Mitgliedschaftsauflösung (FK restrict). Haushaltslöschung, Einladungsübersicht, Rate-Limits, Kontolöschungsablauf und echte Auth-Integration sind noch offen.

## Lokale Tests

CI startet PostgreSQL 16, installiert eine minimale Auth-Testumgebung, spielt die Migration ein und führt SQL-Assertions unter den echten Rollen anon/authenticated aus. Keine echten Konten oder Cloud-Zugangsdaten. Die Auth-Testumgebung ist **kein** Test von Supabase Auth, PostgREST, JWT-Validierung oder Realtime. Vor Deployment ist ein vollständiger Supabase-Integrationstest nötig; keine Service-Role-Schlüssel im Browser.

## Folgeschritte

Supabase Free, Frankfurt als eingerichtete Entwicklungsumgebung. Keine kostenpflichtige Buchung. Vor realem Betrieb Datenschutz/AVV, Auth-E-Mail, Ratenlimits, Logging, Löschung und Kosten prüfen. Anschließend Login/Haushalts-UI, sichere Einladungsannahme, gemeinsame Listen und atomare Einkaufsanfragen, Offline-Outbox und Push. Einzelnutzung bleibt ohne Konto möglich.

## Family-Oberfläche, Build 011

Separate Familienansicht und isolierter API-Adapter. Konfiguration absichtlich leer. Für die spätere Aktivierung ausschließlich Projekt-URL und sb_publishable_...-Schlüssel in family-config.js hinterlegen; keine Secret-/Service-Role-Schlüssel. E-Mail-OTP mit create_user: true; Magic-Link/Registrierungs-E-Mail-Template auf {{ .Token }} (sechsstelliger Code) konfigurieren, keine Magic-Link-Token in URL. OTP/Ratenlimits und SMTP in realer Entwicklungsumgebung prüfen. Supabase-Standard-Mailversand ist eingeschränkt; vor allgemeinen Nutzerkonten eigener SMTP-Dienst nötig. Sitzung nur im Arbeitsspeicher, keine Refresh-/Persistenzfunktion; nach Reload oder Ablauf erneute Anmeldung. Bei fehlender Verbindung Familienfunktionen gesperrt, lokale Listen bleiben nutzbar. Mitglieder derzeit anhand kurzer UUID statt Anzeigenamen; kein dauerhaftes Einladungsverzeichnis, keine Cloud-Listen, kein produktiver Betrieb. API-Vertrag mit simulierten Antworten getestet, nicht gegen Supabase.

Quellen: https://supabase.com/docs/guides/auth/auth-email-passwordless ; https://supabase.com/docs/guides/getting-started/api-keys ; https://supabase.com/docs/guides/auth/auth-smtp .

## Cloud-Entwicklungsprojekt und Freigabeschranken

Pantilist-Dev (Frankfurt), Free-Projekt, angelegt am 07.12.2026. Cloud-Migrationsversionen 20261207175348 und 20261207180105 entsprechen den Repository-Dateinamen. Keine Änderungen an main oder an der App-Konfiguration.

Die öffentlich erreichbaren sechs RPCs sind SECURITY INVOKER. Privilegierte Implementierungen liegen in family_private mit expliziter Autorisierung, festem search_path und begrenzten EXECUTE-Rechten. Die Einladungstabelle hat zusätzlich eine explizit verweigernde RLS-Policy. Anonyme Supabase-Auth-Konten sind ausgeschlossen. family_private darf nicht als Data-API-Schema exponiert werden; Dashboard-Einstellung vor Freigabe prüfen. Security-Issues-Check nach Migration: vollständig, keine Befunde. Die SQL-Autorisierungstests wurden auch in der echten Cloud-Datenbank in einer zurückgerollten Transaktion mit synthetischen Auth-Zeilen und simulierten JWT-Claims ausgeführt; danach 0 Benutzer, Haushalte, Mitgliedschaften und Einladungen. Kein End-to-End-Auth-Test, kein Lasttest und kein vollständiges Sicherheitsaudit.

### Auth-Checkliste vor Aktivierung

1. Im Supabase-Dashboard Authentication > Sign In / Providers: E-Mail-Anmeldung und E-Mail-Bestätigung aktivieren/prüfen, anonyme Anmeldung deaktiviert lassen. OTP-Länge auf sechs Stellen prüfen; Ablaufziel 10 Minuten, Wiederholungsintervall mindestens 60 Sekunden. Keine Änderungen ohne tatsächliche Prüfung der verfügbaren Einstellungen.
2. Zuerst eigenen SMTP-Dienst einrichten (siehe aktueller Blocker unten). Danach Authentication > Emails: Vorlagen für Magic Link und Confirm signup auf einen einmaligen Code umstellen (z. B. <p>Dein Pantilist-Anmeldecode lautet: {{ .Token }}</p>). Keine Bestätigung über unkontrollierte Redirect-URLs. Site URL und zulässige Redirects auf tatsächliche Entwicklungsadressen begrenzen.
3. Standard-SMTP ist für autorisierte Teamadressen und Entwicklungszwecke beschränkt. Für öffentliche Registrierung separaten SMTP-Dienst mit verifizierter Absenderdomain und Datenschutzprüfung einrichten; kein kostenpflichtiger Dienst ohne Freigabe. Auth-Konfiguration ist über die vorhandenen Projekt- und Datenbank-Tools nicht änderbar.
4. Erst danach Entwicklungs-Frontend konfigurieren (ausschließlich Projekt-URL und Publishable Key), echten OTP-Versand, Anmeldung, Logout, zwei Konten, Einladung und direkte REST-Zugriffe testen. Keine private oder produktive Liste übertragen. Kein Secret/Service-Role-Key im Repository. Keine öffentliche Freigabe bis Rate-Limits, Datenschutz, Account-Löschung und Session-Konzept geklärt sind.

Offizielle Dokumentation: https://supabase.com/docs/guides/auth/auth-email-passwordless ; https://supabase.com/docs/guides/auth/auth-smtp ; https://supabase.com/docs/guides/database/postgres/row-level-security .

## Auth-Stand und SMTP-Blocker (07.12.2026)

- Der Projektleiter hat die besprochenen E-Mail-Provider-Einstellungen laut eigener Rückmeldung gespeichert: Email provider, Secure email change, Secure password change und Magic Links/Email OTP aktiviert; Mindestpasswortlänge 12, OTP-Länge 6, OTP-Ablauf 600 Sekunden. Require current password when updating und Prevent use of leaked passwords bleiben aus. Password requirements unverändert. Die gespeicherten Werte wurden nicht unabhängig ausgelesen. Globale Registrierung, E-Mail-Bestätigung, anonyme Anmeldung, Rate-Limits, Redirects und Data-API-Schemas noch gesondert prüfen.
- Confirm signup: Betreff und HTML-Vorlage für deutsche Code-Mail besprochen, aber Änderungen im Dashboard nicht möglich. Kein Template gespeichert; Magic Link ebenfalls noch nicht umgestellt. Ursache laut offiziellem Changelog: seit 03.06.2026 können neue Free-Projekte mit Standard-SMTP Auth-E-Mail-Vorlagen nicht bearbeiten. Mit eigenem SMTP bleibt die Anpassung möglich. Quelle: https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier .
- Nächste Priorität: Brevo und Resend anhand aktueller Gratis-Kontingente, Absender-/Domain-Anforderungen, SMTP-Kompatibilität, Datenschutz/AVV, Missbrauchsschutz, Zustellbarkeit und eventueller Domainkosten vergleichen. Kein Anbieter entschieden, keine Registrierung oder Buchung, keine SMTP-Zugangsdaten hinterlegt. Kostenpflichtige Leistungen nur mit ausdrücklicher Freigabe.
- Danach: geeignete Absenderidentität verifizieren, SMTP ausschließlich in Supabase-Dashboard konfigurieren (Zugangsdaten niemals ins Repo), Confirm signup/Magic Link mit {{ .Token }} und 10-Minuten-Hinweis speichern, Versand und Code-Verifikation prüfen. Erst nach geprüften Auth-/Data-API-Einstellungen Family-Frontend im Entwicklungsbranch mit Publishable Key aktivieren und echte Zwei-Konten-/REST-Tests durchführen. Hauptversion unverändert; Family 02 Einkaufsanfragen folgt nach Freigabe von Family 01.
- Letzter abgeschlossener Funktionsstand: 44/44 JS, 18/18 Chromium, 62/62 insgesamt und separate Datenbanktests bestanden (Runs 47885868344 und 47885868616). Kein neuer Anwendungscode in diesem Dokumentationsschritt. Kein End-to-End-Mailtest; keine dauerhaften Testkonten. Supabase Free und lokale Nutzung bleiben bestehen.

## Build 012 – Resend und Entwicklungsanmeldung

Projektleiter bestätigt: Resend-Testmail erhalten; Custom SMTP gespeichert (smtp.resend.com, Port 465, Benutzer resend, Absender onboarding@resend.dev, Name Pantilist); beide deutschen Auth-Vorlagen mit Token gespeichert. SMTP-Passwort bleibt ausschließlich im Dashboard. Der direkte Resend-Test war erfolgreich, Versand über Supabase noch nicht geprüft. Test-Absender erlaubt nur Versand an registrierte Resend-Kontoadresse; weitere Empfänger benötigen eine verifizierte Domain. Brevo nicht weiterverfolgt wegen ungeklärter Sichtbarkeit der Privatanschrift.

Build 012 konfiguriert die Entwicklungs-API ausschließlich für pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app. Andere Hosts, insbesondere die Hauptversion, bleiben ohne Cloud-Anmeldung. Dies ist nur eine UI-/Konfigurationsgrenze, keine Zugriffskontrolle: die Publishable Key ist absichtlich öffentlich, die Datenbank erzwingt Rechte. Keine realen persönlichen Daten im Repository. Read-only CI prüft die öffentlich erreichbare Auth-Konfiguration und anonyme Tabellenzugriffe ohne OTP-Versand oder Konten. Kein echter Login/SMTP-Test bis zur persönlichen Eingabe des E-Mail-Codes durch den Projektleiter. Globale Auth-Einstellungen, Data-API-Schemas, dauerhafte Sitzung, öffentliche Registrierung, zweites Testkonto und Datenschutz bleiben Freigabeschranken. Kein Merge.

## Family 02 – Datenbankkandidat (08.12.2026)

Neue gemeinsame Listen, Einkaufsanfragen und genehmigte Listenartikel als isolierter SQL-Kandidat in `supabase/drafts/family_purchase_requests.sql`. Nur Admins erstellen Listen und entscheiden; Mitglieder (auch Admins) reichen Anfragen ein, sehen eigene Anfragen und gemeinsame genehmigte Artikel. Admins sehen alle Anfragen im Haushalt. Offen → verschoben → genehmigt/abgelehnt; endgültige Entscheidungen sind unveränderlich. Gleiche Anfrage-UUID mit identischem Inhalt ist wiederholbar; Freigabe erzeugt atomar exakt einen Artikel, Wiederholung liefert dieselbe Artikel-ID. Haushalts-Sperre koordiniert Rechteänderungen. RLS und explizite Grants, keine direkten Client-Schreibrechte. Keine lokalen Einkaufslisten migriert. Neuer CI-Test mit drei synthetischen Konten, Cross-Household-Isolation, Mitglieds-/Admin-Rechten, Replay, falscher Listen-ID, Entzug der Mitgliedschaft und anonymer Auth. Noch nicht in Pantilist-Dev angewendet; UI, Push, Realtime und geräteübergreifende Tests folgen separat.

### Family 02 – Build 013 (08.12.2026)
PostgreSQL-CI 48011827349 erfolgreich; SQL-Kandidat anschließend als Migration 20261208073717_family_purchase_requests in Pantilist-Dev angewendet und in supabase/migrations übernommen. Derselbe Test mit drei künstlichen Auth-Benutzern und JWT-Claims lief im Cloud-Postgres in einer Transaktion mit Rollback. Nachkontrolle: 1 realer Benutzer, 1 Haushalt, 1 Mitgliedschaft, 0 gemeinsame Listen/Anfragen/Artikel. Keine Testkonten verblieben. Security-Check vollständig, einziger Befund deaktivierter Schutz vor geleakten Passwörtern (bereits bekannte Free-/Auth-Einschränkung; OTP statt Passwort im Frontend). Keine produktive Freigabe.
Build 013 (SW v19): separate gemeinsame Listen im Familienbereich; Admin erstellt Liste, Mitglieder einschließlich Admin reichen Einkaufswunsch ein, Admin verschiebt/genehmigt/lehnt ab, alle Mitglieder sehen genehmigte Artikel. Anfragen für Mitglieder auf eigene beschränkt. Keine Übertragung lokaler Einkaufslisten. Manuelles Aktualisieren; kein Push/Realtime, keine Offline-Outbox, kein Abhaken gemeinsamer Artikel, noch kein echter Zwei-Konten-Test. Anfrage-Wiederholung mit identischem Inhalt und UUID innerhalb der laufenden Sitzung; kein persistenter Retry nach Neuladen. Erste 100 Listen/Anfragen/Artikel je Ansicht, Hinweis bei Überschreitung; Pagination folgt. Browser-Mock um Listen, Anfrage, verlorene Bestätigung mit Retry, Verschieben/Freigabe und Trennung ergänzt; neuer Testlauf zu prüfen. Live-Smoke auf sechs Tabellen erweitert.

## Family 03a – Build 014 (08.12.2026)
Versionierte Artikelstatusänderung (Migration 20261208075529_family_item_completion), für alle aktuell berechtigten Mitglieder. Server sperrt Haushalt/Artikel, prüft Listenbezug, erwartete Version und Zielzustand; gleicher Zielzustand ist idempotent, widersprüchliche veraltete Version erhält PT409. Keine direkten Client-Schreibrechte. CI 48014686438 und Cloud-SQL mit synthetischen Konten/Claims und Rollback erfolgreich; bestehender echter Benutzer/Haushalt unverändert, keine Testdaten. Security-Check nur bekannte Warnung kompromittierte Passwörter.
Build 014 / SW v20: gemeinsame Checkliste mit Abhaken/Wiederöffnen, Konfliktmeldung und Neuladen, Erledigte ans Ende. Automatischer lesender Abgleich alle 30 Sekunden bei geöffnetem sichtbarem Familienbereich, zusätzlich Fokus, Rückkehr zur Seite und Online-Ereignis (kein echtes Realtime/WebSocket). Rechte werden erneut geprüft, unveränderte Listen/Zeilen nicht neu gerendert, Eingabeentwürfe beim gewöhnlichen Hintergrundabgleich erhalten. Fehlerzustand sichtbar; keine persistente Offline-Outbox, kein Schreiben ohne Netzwerk, noch keine automatische Session-Erneuerung. Browser-Mock simuliert Remote-Konflikt und Wiederverbindung, keine zwei echten Benutzer. Lokale Listen bleiben unberührt. Keine öffentliche Freigabe. Testabschluss gesondert dokumentieren.

## Family 03b – Build 015 (08.12.2026)
Persistente, pro Nutzer/Haushalt/Liste/Artikel getrennte Outbox für Abhaken/Wiederöffnen bereits geladener Familienartikel. Nur IDs, Zielzustand und erwartete Version; keine Namen, Tokens oder Listeninhalte im Offline-Speicher. Operation wird vor Netzversuch gespeichert, erscheint als ausstehend und sperrt denselben Artikel bis zur Bestätigung. Erfolgreicher Replay löscht nur passende Operation; Konflikt/fehlende Berechtigung verwerfen abgelehnte Operation mit Hinweis, übrige Netzwerk-/Serverfehler bleiben zur späteren Übertragung gespeichert. Abgleich bei Online-Ereignis, Vordergrundabgleich bzw. Öffnen der betreffenden Liste nach erneuter Online-Anmeldung. Keine vollständige Offline-Anmeldung oder Listen-Cache nach Neustart; keine offlinefähigen Neuanfragen/Admin-Entscheidungen, kein Hintergrunddienst bei geschlossener App. Browser-Speicher unverschlüsselt; Entzug von Mitgliedschaft verhindert Serverwrites, lokale vorgemerkte IDs können verbleiben. Gleiche Artikel in mehreren Tabs können konkurrieren; serverseitiger Versionsschutz bleibt maßgeblich. Keine neue Migration. Build 015 / SW v21. Tests: Persistenz über Instanzwechsel, Scope-Isolation, Quota/defekte Daten, Offline-Checkbox und Reconnect im Browser-Mock. Kein echter Mehrgeräte-/Mobiltest, keine öffentliche Freigabe.

## Family 04a – Build 016 (08.12.2026)
Haushaltsweites Anfragezentrum für Admins, getrennte Ansichten Offen/Verschoben, Anzahl noch zu bearbeitender Aufgaben statt ungelesener Meldungen. Pro Status werden die ältesten 100 Anfragen angezeigt (101. als Überlaufhinweis); Listenname über vorhandene Fremdschlüsselbeziehung. Direkte Genehmigung, Verschiebung, Ablehnung über bestehende autorisierte RPCs, keine neue Migration. Aktualisierung beim Öffnen, nach Aktionen sowie über den bestehenden 30-Sekunden-Vordergrundabgleich. Kein echter Hintergrund-Push, keine Benachrichtigung bei geschlossener App. Bestehende RLS begrenzt Zugriff auf eigenen Haushalt/eigene Anfragen; Admin-UI nur bei bestätigter Rolle, beim Haushalts-/Rollenwechsel und Logout zurückgesetzt. Offline-/Fehlerzustand sperrt Inbox-Entscheidungen bis erfolgreichem Abgleich. Eigene Anfragen weiterhin in der jeweiligen Liste sichtbar. Keine Änderung privater Listen. Browser-Mock erweitert um Statusfilter, Genehmigung im Zentrum, andere Liste im selben Haushalt, Ablehnung, Rollenwechsel. Unit-Test für API-Scope und Statusfilter. SW v22. Echte Zwei-Konten-Prüfung weiterhin offen, keine öffentliche Freigabe.

## Family 04b – Build 017: deaktivierte Push-Grundlage (08.12.2026)
Build 016 abschließend 49/49 JS + 18/18 Chromium = 67/67, DB und Live-Smoke erfolgreich. Migration 20261208082852_family_push_foundation in Pantilist-Dev nach erfolgreichem DB-CI 48019773115. Private Tabellen push_settings (enabled=false), push_subscriptions, push_pending: keine Client-Lese-/Schreibrechte, RLS ohne Policies absichtlich deny-by-default. Registrierung ausschließlich aktueller Admin nach serverseitiger Aktivierung, höchstens fünf Endpoints pro Nutzer/Haushalt, exakte HTTPS-FCM-Allowlist (Chromium zuerst; Firefox/Apple noch nicht freigegeben), formale Base64url-Schlüsselprüfung, kein endpoint takeover. Ein Endpoint ist einem Konto/Haushalt zugeordnet. Eigene Abmeldung jederzeit möglich, Entzug der Mitgliedschaft/Demotion löscht Subscriptions und Queue. Neuer Einkaufswunsch erzeugt für andere abonnierte Admins einen generischen coalesced Queue-Eintrag, Retry derselben Anfrage erzeugt keinen weiteren. Kein Netzwerkversand im Trigger. Cloud-SQL mit synthetischen Konten/Claims und Rollback erfolgreich; danach 1 echter Benutzer/Haushalt, 0 Subscriptions/Queue, enabled=false. Security-Check: bekannte Warnung kompromittierte Passwörter und drei Info-Befunde RLS ohne Policy (private Tabellen beabsichtigt nicht für Clientzugriff).
Build 017 / SW v23: vorbereiteter Service-Worker-Empfang ausschließlich am HTTPS-Dev-Host, fixes Ereignis family-request und generischer Benachrichtigungstext, Payload-Text/URLs ignoriert, Klick öffnet/fokussiert nur feste App-Route. VM-Unit-Tests für Handler, ungültige Payload, Produktion, Klickziel. Keine Permission-Anfrage, Geräteanmeldung oder echter Versand aktiviert. Noch erforderlich: private VAPID-Schlüssel sicher als Edge-Function-Secret (kein Secret im Chat/Repo), öffentliche Schlüsselkonfiguration, explizite Opt-in/Opt-out-Geräte-UI, sichere Senderimplementierung mit Endpoint-Allowlist, keine Redirects, überprüfte Schlüssel, bounded retries/TTL/Rate-Limit, rollen-/mitgliedschaftsgeprüfter Claim und Ack mit Event-ID, sichere Aufrufberechtigung, Umgang mit 404/410, Abmeldung und Consent-Entzug, reale Gerätetests. Kein Cron eingerichtet und keine Edge Function deployed. Keine produktive Freigabe. Quellen: https://developer.mozilla.org/en-US/docs/Web/API/Push_API und https://supabase.com/docs/guides/functions/secrets .

## Family 04b – Dispatch-Abgleich (08.12.2026)
Vorhandener Commit 6a173163aeefc33a46a83a3d7e977ee2767354a3: CI 48023469845 und 48023469887 erfolgreich. Cloud-Migration 20261208085203_family_push_dispatch bereits vorhanden; Dateiname abgeglichen, keine erneute Anwendung. Service-role-only Claim/Validate/Ack, maximal zehn Events, 90s Lease, 60s Geräte-Cooldown, maximal drei Versuche je Event, TTL 1h, Schutz neuer Events vor altem Ack. Kein Versandworker oder Schlüssel durch diesen Abgleich eingerichtet.

**Testabschluss Dispatch-Abgleich:** CI 48024236904 (51/51 JS, 18/18 Chromium, Live-Smoke) und 48024237041 (alle fünf SQL-Szenarien) erfolgreich. Kein Versand aktiviert.

## Family 04b – Versandworker-Kandidat (08.12.2026)
Server-only Edge-Function-Quellcode in supabase/functions/family-push-dispatch. Keine neue App-Version oder Migration. POST und zusätzlicher mindestens 43 Zeichen langer Dispatch-Secret erforderlich; ENV-Schalter standardmäßig aus, VAPID-P-256-Schlüsselpaar vor Claim kryptografisch geprüft. Feste Dev-API-URL, erlaubte Service-Role-RPCs, Batch max. 3, genaue FCM-Allowlist, erneute Lease-/Rollenprüfung unmittelbar vor Providerkontakt, keine Redirects, feste Zeitlimits, ausschließlich generischer verschlüsselter Event (Provider-TTL 300s). 404/410 entfernt Abo via Ack, vorübergehende/unklare Fehler Retry, 400/413 invalid. Ack kann fehlschlagen: Lease läuft ab, begrenzte Wiederholung möglich; keine Exactly-once-Zustellgarantie. Keine Endpoints, Inhalte, Secrets oder Fehlerdetails geloggt. Dependency exakt @pushforge/builder@2.0.5 (laut Paketdokumentation keine Abhängigkeiten), CI-Unit-Tests und echter Verschlüsselungsbuilder mit synthetischen Schlüsseln ohne Netzwerkversand. Noch kein Deployment, keine Secrets, kein Cron. Env: PANTILIST_DISPATCH_TOKEN, PANTILIST_PUSH_DISPATCH_ENABLED, PANTILIST_VAPID_PRIVATE_JWK, PANTILIST_VAPID_CONTACT; SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY vom Server. Gateway JWT-Prüfung beim Deployment beibehalten, zusätzlich Dispatch-Token; nie im Browser. Deployment/Edge-Runtime, Schlüsselverwaltung, Geräte-Opt-in/Opt-out, echte Zustellung, sichere Cron-Authentifizierung und Freigabe offen. Quellen: https://github.com/draphy/pushforge/tree/master/packages/builder und https://supabase.com/docs/guides/functions/auth .

**Crypto-Testkorrektur:** Erster echter Builder-Test 48027360584 zeigte bei @pushforge/builder@2.0.5 das ältere aesgcm-Format statt RFC8291 aes128gcm. Wechsel auf exakt @block65/webcrypto-web-push@2.0.0, Adapter von JWK zu VAPID-Rohschlüsseln; Sender prüft Content-Encoding und VAPID-Schema vor Netzversuch. Erneuter Crypto-Test mit unveränderten Protokollassertionen. Abhängigkeits-Lock und Edge-Runtime-Test vor Deployment erforderlich. Kein Versand aktiviert.

## Family 04b – Deno-Lock und deaktiviertes Edge-Deployment (08.12.2026)
Deno 2.5.6 generiert deno.lock mit @block65/webcrypto-web-push@2.0.0 und uint8array-extras@1.6.0 inklusive Integritätswerten. Frozen-Konfiguration und CI verhindern Änderungen beim Auflösen der Server-Abhängigkeiten. Erster zusätzlicher Deno-Kryptotest mit node:test verlangte unerwartet Node-Typabhängigkeiten; durch nativen Deno-Test ohne Node-Imports ersetzt. CI 48031843621: frozen cache/typecheck, nativer Verschlüsselungstest und echter lokaler Deno-HTTP-Smoke 405/403/503 (synthetischer Dispatch-Token; keine ausgehende Netzwerkberechtigung) erfolgreich. Kein Test mit echten Schlüsseln oder Geräten. Stand 8e761fcd7577e800a90ebabf8f27f79878558a2f in Pantilist-Dev als family-push-dispatch Version 1 installiert (ACTIVE, verify_jwt=true), inklusive deno.json und deno.lock. DB-Schalter false, 0 Abos, 0 Aufträge; keine VAPID-/Dispatch-Secrets oder Cron durch diese Arbeit eingerichtet. Zusätzlicher direkter Gateway-Test ohne Zugangsdaten prüft GET/POST auf 401/403. Kein aktivierter Versand. Nächste Schritte: sichere lokale Schlüsselerzeugung und direkte Hinterlegung im Dashboard, Geräte-Opt-in/Opt-out, authentifizierter Edge-Test, abgesicherter Scheduler und reale Zustellung vor Aktivierung. Keine öffentliche Freigabe.

## Family 04b – Build 018: Geräteanmeldung getrennt vom Versand (08.12.2026)
Nutzer meldet vier Secrets gespeichert und erneuerten privaten VAPID-Key ersetzt; tatsächliche Secret-Werte nicht einsehbar oder unabhängig geprüft. Nur öffentlicher Key im Preview-Client. Migration 20261208183415_family_push_enrollment: enrollment_enabled unabhängig von enabled, Admin-Status-RPC liefert nur eigene Registrierung/Schalter, eigene Abmeldung per Endpoint, bestehende RLS. CI 48131622638 und Cloud-Rollback-Test bestanden; vorher/nachher 1 Benutzer, 1 Haushalt, 0 Abos/Aufträge, beide Schalter aus. Build 018/SW v24: freiwillige Browser-Berechtigung nur nach Klick, Registrierung für ausgewählten Admin-Haushalt, FCM-Allowlist, keine App-Speicherung der Abonnementdaten, explizite Abmeldung und Logout-Versuch, kein Transfer fremder Browser-Abos, Fehlerhinweis; keine automatische Registrierung. Browser-Abo kann Reload überleben; bei unbestätigter Abmeldung Browser-Berechtigung entfernen; verwaiste serverseitige Datensätze ggf. später bereinigen. Ein Haushalt pro Browser-Abo, Chromium zuerst. Kein Push-Versand oder Scheduler, keine reale Registrierung/Zustellung geprüft. Enrollment separat erst nach CI freigeben. Kein Merge.

## Build 019 – Push-Diagnose (08.12.2026)
Edge-Geräteversuch ohne sichtbare Reaktion gemeldet; DB bestätigt 0 Abos, enrollment=true, enabled=false. Build 019/SW v25 zeigt direkt am Button vier Registrierungsphasen, verständliche Fehler und den Konflikt mit automatischem Abgleich. Nur feste Texte und erlaubte DOMException-Namen, keine Endpoints/Keys. FCM-Allowlist unverändert; tatsächliche Edge-Ursache nicht bestätigt, keine Freigabe des Versands. Unit- und Browserregression ergänzt. Keine Änderung der Secrets.

## Build 020 – Microsoft WNS (08.12.2026)
Build 019: Edge meldet Ablehnung der Provider-/Abo-Validierung nach Browser-Abo-Erzeugung; genaue Endpoint-Form im Benutzerbrowser unbekannt. Microsoft dokumentiert Web Push mit VAPID und WNS-Domain, reproduzierte Edge-Beispiele verwenden wns2-*.notify.windows.com/w/?token=... . Eng beschränkte FCM/WNS-Allowlist auf Client, DB und Edge-Dispatcher; keine generischen URLs/Ports/Redirects/zusätzliche Query-Parameter. WNS-Raw-Header, Content-Type octet-stream, keine Topic-/Urgency-Header für WNS, TTL 300, HTTP 400 bei WNS retry statt Abo-Löschung. Tests für bösartige URLs und beide Provider. Versand bleibt deaktiviert; reale Zustellung und tatsächliche Edge-Registrierung nicht bestätigt. Keine Secret-Änderung. Quellen: https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/push ; https://learn.microsoft.com/en-us/windows/apps/develop/notifications/push-notifications/firewall-allowlist-config ; https://xndr.io/blog/web-push-cloudflare-workers .

WNS-Migration nach Korrektur der Regex-Ersetzung in CI 48136145334 bestanden und als 20261208185700 installiert; Cloud-Rollback-Test erfolgreich, 1 Nutzer/1 Haushalt, 0 Abos/Aufträge, enrollment=true, enabled=false. Edge-Dispatcher Version 7 ACTIVE, JWT-Prüfung an, Deno-CI 48136145396 erfolgreich. Erneuter realer Edge-Registrierungsversuch erforderlich; WNS-Zustellung und privates Schlüsselpaar weiterhin nicht real verifiziert. Kein Merge.

## Historischer Stand vor der Aktivierung · Build 023 · 10.12.2026

Der manuelle WNS-Test am 09.12. erreichte das Windows-Benachrichtigungscenter über Edge (ein Auftrag, einmal angenommen, Empfang bestätigt). Am 10.12. öffnete sich der Haushalt nach Neustart von Edge mit aktivierter Speicheroption ohne erneute Codeeingabe. Ein realer Ablauf mit Token-Erneuerung und ein Smartphone-Test stehen aus.

Pantilist-Dev: Migration 20261209184508 installiert, Job `pantilist-dev-push` pausiert, Datenbankversand gesperrt, ein Abo und keine offenen Aufträge. Der Vault-Eintrag `PANTILIST_DISPATCH_TOKEN` fehlt. Als Nächstes den Eintrag einrichten, den zeitgesteuerten Aufruf kontrolliert testen und anschließend die Zustellung einer Einkaufsanfrage mit zwei realen Konten prüfen.
