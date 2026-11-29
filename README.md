# Zielform – Trainingsplan-Prototyp

Web-App für iPhone und Mac: Ziel wählen (Marathon, Halbmarathon, 10 km, Hyrox), Plan erzeugen, Lauf- und Krafteinheiten abhaken und eintragen, Termine in den Apple Kalender übernehmen, Strava-Aktivitäten importieren.

## Aufbau

| Teil | Zweck |
|---|---|
| `app.html` | Die ganze Oberfläche (HTML, CSS, JS). Läuft mit Konto (Supabase), ohne Konto (lokal im Browser) oder als claude.ai-Vorschau. |
| `build-pwa.sh` | Baut `pwa/index.html` aus `app.html`. Läuft automatisch im Deploy. |
| `pwa/config.js` | Öffentliche Einstellungen: Supabase-URL, anon key, Strava Client ID. Leer = Modus ohne Konto. |
| `pwa/vendor/supabase.js` | supabase-js 2.45.4 (UMD), selbst gehostet, damit die App auch offline startet. |
| `supabase/migrations/` | Tabellen `plans`, `sessions`, `strava_activities`, `strava_connections` mit Row Level Security. |
| `supabase/functions/strava` | Strava-OAuth, Status, Abruf und Zuordnung, Trennen. Tokens bleiben auf dem Server. |
| `supabase/functions/delete-account` | Konto mit allen Daten löschen. |
| `.github/workflows/pages.yml` | Veröffentlicht `pwa/` bei jedem Push auf `main` unter https://k3llon.github.io/Fitti/. |

## Konten (Supabase)

- Registrierung mit E-Mail und Passwort, Bestätigungsmail, Passwort zurücksetzen, Abmelden, Konto löschen.
- Jeder Nutzer sieht nur seine eigenen Daten (RLS auf `user_id = auth.uid()`).
- In Supabase unter Authentication › URL Configuration: **Site URL** `https://k3llon.github.io/Fitti/` und dieselbe Adresse bei **Redirect URLs** eintragen, sonst führen Bestätigungs- und Passwort-Links ins Leere.
- Für echte Nutzer: eigenen SMTP-Versand einrichten (Authentication › SMTP). Der eingebaute Versand von Supabase ist auf wenige Mails pro Stunde begrenzt.

## Strava

1. Auf https://www.strava.com/settings/api eine API-Anwendung erstellen, **Authorization Callback Domain** `k3llon.github.io`.
2. Client ID in `pwa/config.js` eintragen (öffentlich).
3. In Supabase unter Edge Functions › Secrets `STRAVA_CLIENT_ID` und `STRAVA_CLIENT_SECRET` setzen.
4. Neue Strava-Apps erlauben nur **einen** verbundenen Sportler. Damit alle Nutzer Strava verbinden können, bei Strava eine Erhöhung der Athleten-Kapazität beantragen (Formular auf der API-Seite). Bis dahin funktioniert für alle der Import der `activities.csv`.

## Installation auf dem Gerät

iPhone: Adresse in Safari öffnen › Teilen › „Zum Home-Bildschirm“. Mac: Safari › Ablage › „Zum Dock hinzufügen“.

## Annahmen (bitte prüfen)

- Trainingslogik: Umfang +10 %/Woche max., jede 4. Woche −20 %, Phasen Grundlage → Aufbau → Spitze → Tapering (Marathon 3 Wo., HM 2, sonst 1). Plan max. 24 Wochen; ab Freitag startet er am nächsten Montag.
- Tempi über die Riegel-Formel aus Zielzeit (bzw. 10-km-Zeit bei Hyrox).
- Spitzenumfang: Marathon 45–85 km, HM 30–60, 10 km 25–50, Hyrox 20–40 (aus aktuellem Umfang × Faktor).
- Lauftage fest verteilt (z. B. 4 Tage: Di Intervalle, Do Tempo, Sa locker, So lang), Kraft Mi/Fr.
- Strava-CSV: Spaltennamen Deutsch oder Englisch; Distanz > 500 wird als Meter gewertet. Zuordnung: gleicher Tag, gleiche Art (Lauf ↔ Laufeinheit, Krafttraining/Workout ↔ Kraft/Hyrox).
- Kalender: Termine ohne Zeitzone (Gerätezeit), Standard 07:00, Wettkampf 09:00. Erneuter Import kann Duplikate erzeugen, deshalb eigenen Kalender „Training“ nutzen.
- Strava-Tokens liegen nur in `strava_connections` (ohne Zugriff aus dem Browser).
- Pro Nutzer ist genau ein Plan aktiv; ein neues Ziel berechnet ihn neu, erledigte und eigene Einheiten bleiben.
- Kalendereinstellungen (Uhrzeit, Erinnerung) werden pro Gerät gespeichert.
