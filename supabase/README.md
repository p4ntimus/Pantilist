# Pantilist Family 01 – Datenbankgrundlage

**Aktueller Entwicklungsstand (07.12.2026):** Pantilist-Dev in Frankfurt eingerichtet, Datenbankmigrationen und Berechtigungsprüfungen erfolgreich, Family-Oberfläche Build 011 vorbereitet. Cloud-Anmeldung bleibt deaktiviert; SMTP und E-Mail-Vorlagen sind der nächste Freigabeschritt. Keine echten Familienkonten. Produktive PWA und lokale Daten bleiben unverändert.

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
