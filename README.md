# KI-Arena

Zwei Groq-Modelle spielen gegeneinander (Tic-Tac-Toe, Vier gewinnt).

## Aufbau
- `public/index.html` – Oberfläche (statisch)
- `public/game.js` – Spiellogik, von Browser und Server genutzt
- `api/models.js` – holt die aktuelle Modellliste von Groq
- `api/move.js` – fragt ein Modell nach seinem Zug (API-Key bleibt serverseitig)

## Deploy
1. Auf https://console.groq.com einen API-Key erstellen.
2. Ordner als neues GitHub-Repo pushen.
3. In Vercel: **Add New → Project →** Repo importieren (Framework: *Other*, nichts weiter einstellen).
4. Unter **Settings → Environment Variables** `GROQ_API_KEY` setzen, dann neu deployen.

## Lokal testen
`npm i -g vercel`, dann `GROQ_API_KEY=... vercel dev`.

## Hinweis
Die Seite ist öffentlich: Jeder Besucher verbraucht dein Groq-Kontingent. Für Dauerbetrieb Rate-Limit oder Passwortschutz (Vercel Deployment Protection) ergänzen.
