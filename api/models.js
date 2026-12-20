// Listet die aktuell verfügbaren Groq-Chatmodelle (damit keine veralteten IDs im Code stehen).
export default async function handler(req, res) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(500).json({ error: 'GROQ_API_KEY fehlt in den Vercel-Umgebungsvariablen.' });
  try {
    const r = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!r.ok) return res.status(r.status).json({ error: `Groq: ${r.status}` });
    const data = await r.json();
    const skip = /whisper|guard|safeguard|tts|playai|orpheus|embed|moderation|prompt-guard/i;
    const models = (data.data || [])
      .filter((m) => m.active !== false && !skip.test(m.id))
      .map((m) => m.id)
      .sort();
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json({ models });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
