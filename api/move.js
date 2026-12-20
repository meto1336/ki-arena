import { Chess } from 'chess.js';

const strip = (s) => s.replace(/[+#!?]+$/g, '');

// Wandelt die Modellantwort in einen legalen Zug (SAN) um oder gibt null zurück.
export function parseMove(text, chess) {
  const clean = String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '');
  const m = [...clean.matchAll(/MOVE:\s*[`*"']*([A-Za-z0-9=\-+#]+)/gi)].pop();
  if (!m) return null;
  let tok = strip(m[1]).replace(/^0-0-0$/, 'O-O-O').replace(/^0-0$/, 'O-O');
  const verbose = chess.moves({ verbose: true });
  for (const v of verbose) {
    if (strip(v.san) === tok) return v.san;
    if (`${v.from}${v.to}${v.promotion || ''}` === tok.toLowerCase()) return v.san; // UCI wird auch akzeptiert
  }
  return null;
}

function compactBoard(chess) {
  return chess.board().map((row, i) => `${8 - i} ` + row.map((p) => (p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.')).join(' ')).join('\n') + '\n  a b c d e f g h';
}

const ORDER = ['k', 'q', 'r', 'b', 'n', 'p'];
const VAL = { q: 9, r: 5, b: 3, n: 3, p: 1, k: 0 };

// Figurenliste je Farbe ("Weiß: Kg1 Dd1 ...") + Materialbilanz
function pieceList(chess) {
  const by = { w: [], b: [] };
  const mat = { w: 0, b: 0 };
  for (const row of chess.board()) for (const p of row) if (p) { by[p.color].push(p); mat[p.color] += VAL[p.type]; }
  const fmt = (arr) => arr.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))
    .map((p) => (p.type === 'p' ? '' : p.type.toUpperCase()) + p.square).join(' ');
  const diff = mat.w - mat.b;
  const bal = diff === 0 ? 'Material ausgeglichen' : `${diff > 0 ? 'Weiß' : 'Schwarz'} liegt ${Math.abs(diff)} Bauerneinheiten vorn`;
  return `Weiß: ${fmt(by.w)}\nSchwarz: ${fmt(by.b)}\n${bal}`;
}

export function buildPrompt(chess, history, tried) {
  const side = chess.turn() === 'w' ? 'Weiß' : 'Schwarz';
  const legal = chess.moves();
  const pairs = [];
  for (let i = 0; i < history.length; i += 2) {
    pairs.push(`${i / 2 + 1}. ${history[i]}${history[i + 1] ? ' ' + history[i + 1] : ''}`);
  }
  const system = 'Du bist ein starker Schachspieler und spielst gegen eine andere KI. Wähle immer einen Zug aus der Liste der erlaubten Züge. Prüfe vor dem Ziehen, ob eine deiner Figuren angegriffen ist und ob ein Zug Material gewinnt oder verliert; Matt in einem Zug (#) hat Vorrang. Beziehe dich nur auf Figuren, die in der Figurenliste stehen. '
    + 'Antworte mit höchstens einem kurzen Satz Begründung (Deutsch). Schreibe in die letzte Zeile exakt: MOVE: <Zug in SAN-Notation, z. B. Nf3 oder O-O>';
  let user = `Du spielst ${side}.\n\nStellung (FEN): ${chess.fen()}\n\nFiguren (K=König, Q=Dame, R=Turm, B=Läufer, N=Springer, Bauern nur mit Feld):\n${pieceList(chess)}\n\nBrett (Großbuchstaben = Weiß, Kleinbuchstaben = Schwarz):\n${compactBoard(chess)}\n\n`
    + (history.length ? `Letzter Zug des Gegners: ${history[history.length - 1]}\n` : '')
    + `Bisherige Züge: ${pairs.length ? pairs.join(' ') : '(Partiebeginn)'}\n\n`
    + `Erlaubte Züge (x = schlägt, + = Schach, # = Matt): ${legal.join(', ')}\n`;
  if (chess.inCheck()) user += '\nAchtung: Dein König steht im Schach.\n';
  if (tried.length) user += `\nDiese Züge hast du schon versucht und sie wurden abgelehnt: ${tried.join(', ')}. Wähle einen aus der Liste der erlaubten Züge.\n`;
  user += '\nDein Zug?';
  return { system, user };
}

// Fragt ein Groq-Modell nach seinem Zug. Der Prompt wird serverseitig gebaut,
// damit die Route nicht als freier Chat-Proxy missbraucht werden kann.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST erwartet' });
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(500).json({ error: 'GROQ_API_KEY fehlt.' });

  const { model, fen, history = [], tried = [] } = req.body || {};
  const okList = (a, n) => Array.isArray(a) && a.length <= n && a.every((s) => typeof s === 'string' && /^[\w=+#\-]{1,12}$/.test(s));
  let chess;
  try {
    if (typeof model !== 'string' || !/^[\w\-./:]{1,100}$/.test(model) || typeof fen !== 'string' || fen.length > 100
        || !okList(history, 400) || !okList(tried, 10)) throw new Error('bad');
    chess = new Chess(fen);
  } catch {
    return res.status(400).json({ error: 'Ungültige Anfrage' });
  }
  if (chess.isGameOver()) return res.status(400).json({ error: 'Partie ist beendet' });

  const { system, user } = buildPrompt(chess, history, tried);
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.3,
        max_tokens: 1200,
        ...(/gpt-oss/i.test(model) ? { reasoning_effort: 'low' } : {}),
      }),
    });
    const data = await r.json();
    if (r.status === 429) {
      // Rate-Limit: Wartezeit aus Header oder Fehlertext lesen, damit der Client gezielt wartet
      const msg = data?.error?.message || '';
      const wait = Number(r.headers.get('retry-after')) || Number(msg.match(/try again in ([\d.]+)s/i)?.[1]) || 10;
      return res.status(429).json({ error: 'Rate-Limit', retryAfter: Math.ceil(wait) });
    }
    if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || `Groq: ${r.status}` });
    const text = data.choices?.[0]?.message?.content || '';
    const comment = text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/MOVE:[\s\S]*$/i, '').trim();
    res.status(200).json({ move: parseMove(text, chess), comment: comment.slice(0, 300) });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
