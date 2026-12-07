# Pantilist Family 01 – Datenbankgrundlage

**Entwicklungsstand:** SQL und isolierte PostgreSQL-CI, kein verbundenes Supabase-Projekt, kein Login-UI und keine echten Familienkonten. Bestehende PWA und lokale Daten bleiben unverändert.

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

Supabase Free, Frankfurt als Entwicklungsoption. Konkretes Projekt erst nach Einrichtung/Autorisierung; keine kostenpflichtige Buchung. Vor realem Betrieb Datenschutz/AVV, Auth-E-Mail, Ratenlimits, Logging, Löschung und Kosten prüfen. Anschließend Login/Haushalts-UI, sichere Einladungsannahme, gemeinsame Listen und atomare Einkaufsanfragen, Offline-Outbox und Push. Einzelnutzung bleibt ohne Konto möglich.

## Family-Oberfläche, Build 011

Separate Familienansicht und isolierter API-Adapter. Konfiguration absichtlich leer. Für die spätere Aktivierung ausschließlich Projekt-URL und sb_publishable_...-Schlüssel in family-config.js hinterlegen; keine Secret-/Service-Role-Schlüssel. E-Mail-OTP mit create_user: true; Magic-Link/Registrierungs-E-Mail-Template auf {{ .Token }} (sechsstelliger Code) konfigurieren, keine Magic-Link-Token in URL. OTP/Ratenlimits und SMTP in realer Entwicklungsumgebung prüfen. Supabase-Standard-Mailversand ist eingeschränkt; vor allgemeinen Nutzerkonten eigener SMTP-Dienst nötig. Sitzung nur im Arbeitsspeicher, keine Refresh-/Persistenzfunktion; nach Reload oder Ablauf erneute Anmeldung. Bei fehlender Verbindung Familienfunktionen gesperrt, lokale Listen bleiben nutzbar. Mitglieder derzeit anhand kurzer UUID statt Anzeigenamen; kein dauerhaftes Einladungsverzeichnis, keine Cloud-Listen, kein produktiver Betrieb. API-Vertrag mit simulierten Antworten getestet, nicht gegen Supabase.

Quellen: https://supabase.com/docs/guides/auth/auth-email-passwordless ; https://supabase.com/docs/guides/getting-started/api-keys ; https://supabase.com/docs/guides/auth/auth-smtp .

## Cloud-Entwicklungsprojekt und Freigabeschranken

Pantilist-Dev (Frankfurt), Free-Projekt, angelegt am 07.12.2026. Cloud-Migrationsversionen 20261207175348 und 20261207180105 entsprechen den Repository-Dateinamen. Keine Änderungen an main oder an der App-Konfiguration.

Die öffentlich erreichbaren sechs RPCs sind SECURITY INVOKER. Privilegierte Implementierungen liegen in family_private mit expliziter Autorisierung, festem search_path und begrenzten EXECUTE-Rechten. Die Einladungstabelle hat zusätzlich eine explizit verweigernde RLS-Policy. Anonyme Supabase-Auth-Konten sind ausgeschlossen. family_private darf nicht als Data-API-Schema exponiert werden; Dashboard-Einstellung vor Freigabe prüfen. Security-Issues-Check nach Migration: vollständig, keine Befunde. Die SQL-Autorisierungstests wurden auch in der echten Cloud-Datenbank in einer zurückgerollten Transaktion mit synthetischen Auth-Zeilen und simulierten JWT-Claims ausgeführt; danach 0 Benutzer, Haushalte, Mitgliedschaften und Einladungen. Kein End-to-End-Auth-Test, kein Lasttest und kein vollständiges Sicherheitsaudit.

### Auth-Checkliste vor Aktivierung

1. Im Supabase-Dashboard Authentication > Sign In / Providers: E-Mail-Anmeldung und E-Mail-Bestätigung aktivieren/prüfen, anonyme Anmeldung deaktiviert lassen. OTP-Länge auf sechs Stellen prüfen; Ablaufziel 10 Minuten, Wiederholungsintervall mindestens 60 Sekunden. Keine Änderungen ohne tatsächliche Prüfung der verfügbaren Einstellungen.
2. Authentication > Emails: Vorlagen für Magic Link und Confirm signup auf einen einmaligen Code umstellen (z. B. <p>Dein Pantilist-Anmeldecode lautet: {{ .Token }}</p>). Keine Bestätigung über unkontrollierte Redirect-URLs. Site URL und zulässige Redirects auf tatsächliche Entwicklungsadressen begrenzen.
3. Standard-SMTP ist für autorisierte Teamadressen und Entwicklungszwecke beschränkt. Für öffentliche Registrierung separaten SMTP-Dienst mit verifizierter Absenderdomain und Datenschutzprüfung einrichten; kein kostenpflichtiger Dienst ohne Freigabe. Auth-Konfiguration ist über die vorhandenen Projekt- und Datenbank-Tools nicht änderbar.
4. Erst danach Entwicklungs-Frontend konfigurieren (ausschließlich Projekt-URL und Publishable Key), echten OTP-Versand, Anmeldung, Logout, zwei Konten, Einladung und direkte REST-Zugriffe testen. Keine private oder produktive Liste übertragen. Kein Secret/Service-Role-Key im Repository. Keine öffentliche Freigabe bis Rate-Limits, Datenschutz, Account-Löschung und Session-Konzept geklärt sind.

Offizielle Dokumentation: https://supabase.com/docs/guides/auth/auth-email-passwordless ; https://supabase.com/docs/guides/auth/auth-smtp ; https://supabase.com/docs/guides/database/postgres/row-level-security .
