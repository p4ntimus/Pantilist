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
