import { GAMES, buildPrompt, parseMove } from '../public/game.js';

// Fragt ein Groq-Modell nach seinem Zug. Der Prompt wird serverseitig aus dem Brett gebaut,
// damit die Route nicht als freier Chat-Proxy missbraucht werden kann.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST erwartet' });
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(500).json({ error: 'GROQ_API_KEY fehlt.' });

  const { model, game, board, player } = req.body || {};
  const g = GAMES[game];
  if (!g || !Array.isArray(board) || board.length !== g.cols * g.rows
      || !board.every((v) => v === 0 || v === 1 || v === 2)
      || (player !== 1 && player !== 2)
      || typeof model !== 'string' || !/^[\w\-./:]{1,100}$/.test(model)) {
    return res.status(400).json({ error: 'Ungültige Anfrage' });
  }

  const { system, user, legal } = buildPrompt(game, board, player);
  const legal0 = legal.map((m) => m - 1);

  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.3,
        max_tokens: 1500,
      }),
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || `Groq: ${r.status}` });
    const text = data.choices?.[0]?.message?.content || '';
    const clean = text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/MOVE:\s*\**\s*\d+.*$/is, '').trim();
    res.status(200).json({ move: parseMove(text, legal0), comment: clean.slice(0, 300) });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
