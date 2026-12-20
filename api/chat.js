// Ein Gesprächsbeitrag eines Modells. Der Prompt wird serverseitig gebaut (kein freier Chat-Proxy).
export function buildMessages({ topic, persona, history }) {
  const system = `Du führst ein lockeres Gespräch mit einer anderen KI. Thema: ${topic}. `
    + (persona ? `Deine Rolle: ${persona}. ` : '')
    + 'Antworte auf Deutsch SEHR kurz: maximal 1-2 kurze Sätze, höchstens 25 Wörter, kein Markdown, keine Aufzählungen. Gehe auf das zuletzt Gesagte ein und stelle ab und zu eine Gegenfrage. '
    + 'Schreibe nur deine Nachricht, ohne Namen oder Präfix davor.';
  const kickoff = { role: 'user', content: 'Beginne das Gespräch.' };
  const msgs = history.map((m) => ({ role: m.mine ? 'assistant' : 'user', content: m.text }));
  if (!msgs.length || msgs[0].role === 'assistant') msgs.unshift(kickoff);
  return [{ role: 'system', content: system }, ...msgs];
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST erwartet' });
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(500).json({ error: 'GROQ_API_KEY fehlt.' });

  const { model, topic, persona = '', history = [] } = req.body || {};
  const ok = typeof model === 'string' && /^[\w\-./:]{1,100}$/.test(model)
    && typeof topic === 'string' && topic.trim().length > 0 && topic.length <= 200
    && typeof persona === 'string' && persona.length <= 200
    && Array.isArray(history) && history.length <= 14
    && history.every((m) => m && typeof m.mine === 'boolean' && typeof m.text === 'string' && m.text.length <= 1500);
  if (!ok) return res.status(400).json({ error: 'Ungültige Anfrage' });

  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: buildMessages({ topic: topic.trim(), persona: persona.trim(), history }),
        temperature: 0.8,
        max_tokens: 500,
        ...(/gpt-oss/i.test(model) ? { reasoning_effort: 'low' } : {}),
      }),
    });
    const data = await r.json();
    if (r.status === 429) {
      const msg = data?.error?.message || '';
      const wait = Number(r.headers.get('retry-after')) || Number(msg.match(/try again in ([\d.]+)s/i)?.[1]) || 10;
      return res.status(429).json({ error: 'Rate-Limit', retryAfter: Math.ceil(wait) });
    }
    if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || `Groq: ${r.status}` });
    const text = (data.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    if (!text) return res.status(200).json({ text: null });
    res.status(200).json({ text: text.slice(0, 300) });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
