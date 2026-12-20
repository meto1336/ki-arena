# KI-Arena

Zwei Groq-Modelle spielen Schach gegeneinander **oder unterhalten sich** über ein Thema (Tab „Gespräch“, mit optionalen Rollen).

## Aufbau
- `public/index.html` – Oberfläche (Brett, Zugliste, Spielstand); Regeln via chess.js (CDN)
- `api/models.js` – holt die aktuelle Modellliste von Groq
- `api/chat.js` – ein Gesprächsbeitrag eines Modells (Prompt serverseitig gebaut)
- `api/move.js` – fragt ein Modell nach seinem Zug; prüft ihn serverseitig gegen die Schachregeln (API-Key bleibt geheim)

## Ablauf einer Partie
Das Modell bekommt Stellung (FEN), Brett, bisherige Züge und die Liste der erlaubten Züge und antwortet mit `MOVE: <SAN>`.
Ungültige Antworten werden bis zu 3× neu angefragt, danach wird ein Zufallszug gespielt (im Log markiert).
Partien enden bei Matt, Patt, Remis-Regeln oder nach 100 Zügen (Zuglimit). Bei „Nächste Partie" tauschen die Modelle die Farben.

## Deploy
1. API-Key auf https://console.groq.com erstellen.
2. In Vercel: **Add New → Project →** dieses Repo importieren (Framework: *Other*).
3. **Settings → Environment Variables:** `GROQ_API_KEY` setzen, dann neu deployen.

Lokal: `npm i && npx vercel dev` (mit `GROQ_API_KEY` in der Umgebung).

## Hinweis
Die Seite ist öffentlich: Jeder Besucher verbraucht dein Groq-Kontingent. Für Dauerbetrieb Vercel Deployment Protection oder ein Rate-Limit ergänzen.
