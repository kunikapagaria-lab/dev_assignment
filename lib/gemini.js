// Thin wrapper around Google Gemini (free tier) with JSON-schema constrained output.
export async function gemini({ system, prompt, schema }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json', responseSchema: schema },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
  try { return JSON.parse(text); } catch { throw new Error('AI returned malformed output'); }
}

export const fmtHistory = (reviews) =>
  reviews
    .map((r) => `${r.month.slice(0, 7)} | quality ${r.output_quality}, attendance ${r.attendance}, teamwork ${r.teamwork} | "${r.comment}"`)
    .join('\n') || '(no previous reviews)';
