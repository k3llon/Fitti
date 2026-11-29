# Zielform – Trainingsplan-Prototyp

Web-App für iPhone und Mac: Ziel wählen (Marathon, Halbmarathon, 10 km, Hyrox), Plan erzeugen, Lauf- und Krafteinheiten abhaken und eintragen, Termine in den Apple Kalender übernehmen, Strava-Aktivitäten importieren.

## Dateien

| Datei | Zweck |
|---|---|
| `app.html` | Die ganze App (HTML, CSS, JS in einer Datei). Läuft als Vorschau-Artifact und als Grundlage der installierbaren Version. |
| `build-pwa.sh` | Baut `pwa/index.html` aus `app.html` (mit Manifest und Offline-Cache). Nach jeder Änderung an `app.html` ausführen: `sh build-pwa.sh`. |
| `pwa/` | Installierbare Web-App (PWA). `pwa/index.html` wird beim Deploy gebaut und nicht eingecheckt. |
| `.github/workflows/pages.yml` | Baut und veröffentlicht `pwa/` bei jedem Push auf `main` nach GitHub Pages. |
| `server/strava-worker.js` | Kleiner Token-Server für den Strava-Login (Cloudflare Worker). Hält das Client Secret geheim. |
| `server/wrangler.toml` | Konfiguration für den Worker. |

## Was wo funktioniert

| Funktion | Vorschau (claude.ai) | Selbst gehostete PWA |
|---|---|---|
| Ziel, Plan, Woche, Abhaken, Eintragen | ja | ja |
| Daten auf iPhone und Mac gleich | ja, über dein Claude-Konto | nein, pro Gerät (Sync wäre der nächste Schritt) |
| Kalenderexport | als ZIP mit .ics darin (Viewer erlaubt keine .ics-Downloads) | direkt als .ics, iOS fragt „Alle hinzufügen“ |
| Strava CSV-Import | ja | ja |
| Strava-Login (OAuth) und Abruf | nein (Rückleitung nicht möglich) | ja, mit Token-Server |
| Offline, Homescreen-Icon | nein | ja |

## Hosting (GitHub Pages)

1. Einmalig: Repository › Settings › Pages › „Build and deployment“ › Source: **GitHub Actions**.
2. Jeder Push auf `main` veröffentlicht die App unter **https://k3llon.github.io/Fitti/**.
3. iPhone: Adresse in Safari öffnen › Teilen › „Zum Home-Bildschirm“. Mac: Safari › Ablage › „Zum Dock hinzufügen“.

## Strava: was du selbst anlegen musst

1. Auf https://www.strava.com/settings/api eine API-Anwendung erstellen (Name z. B. „Zielform“).
2. **Authorization Callback Domain** auf die Domain setzen, unter der die PWA läuft, also `k3llon.github.io` (zum Testen `localhost`).
3. **Client ID** und **Client Secret** notieren. Die Client ID kommt in die App, das Secret nur in den Worker.
4. Worker deployen (Cloudflare-Konto, kostenlos):
   ```sh
   cd server
   npx wrangler login
   npx wrangler secret put STRAVA_CLIENT_ID
   npx wrangler secret put STRAVA_CLIENT_SECRET
   # ALLOWED_ORIGIN in wrangler.toml auf deine PWA-Adresse setzen
   npx wrangler deploy
   ```
5. In der App unter „Strava“ Client ID und Worker-URL eintragen, „Mit Strava verbinden“.

Neue Strava-Apps sind auf einen Sportler beschränkt (den Ersteller). Für eine private App reicht das. Scope: `read,activity:read_all`.

**Ohne Server:** Strava › Einstellungen › Mein Konto › „Konto herunterladen“ anfordern, aus der ZIP `activities.csv` in der App importieren.

## Annahmen (bitte prüfen)

- Trainingslogik: Umfang +10 %/Woche max., jede 4. Woche −20 %, Phasen Grundlage → Aufbau → Spitze → Tapering (Marathon 3 Wo., HM 2, sonst 1). Plan max. 24 Wochen; ab Freitag startet er am nächsten Montag.
- Tempi über die Riegel-Formel aus Zielzeit (bzw. 10-km-Zeit bei Hyrox).
- Spitzenumfang: Marathon 45–85 km, HM 30–60, 10 km 25–50, Hyrox 20–40 (aus aktuellem Umfang × Faktor).
- Lauftage fest verteilt (z. B. 4 Tage: Di Intervalle, Do Tempo, Sa locker, So lang), Kraft Mi/Fr.
- Strava-CSV: Spaltennamen Deutsch oder Englisch; Distanz > 500 wird als Meter gewertet. Zuordnung: gleicher Tag, gleiche Art (Lauf ↔ Laufeinheit, Krafttraining/Workout ↔ Kraft/Hyrox).
- Kalender: Termine ohne Zeitzone (Gerätezeit), Standard 07:00, Wettkampf 09:00. Erneuter Import kann Duplikate erzeugen, deshalb eigenen Kalender „Training“ nutzen.
- Strava-Tokens liegen nur im Browser (localStorage), nicht im Konto-Sync.
