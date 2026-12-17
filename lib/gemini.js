
const coded = (code, message) => Object.assign(new Error(message), { code });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Google Gemini (free tier) with JSON-schema constrained output, a timeout and one retry on 429/5xx.
export async function gemini({ system, prompt, schema }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw coded('config', 'GEMINI_API_KEY is not set');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    let res;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, responseMimeType: 'application/json', responseSchema: schema },
        }),
      });
    } catch (e) {
      if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw coded('timeout', 'Gemini timed out');
      throw coded('upstream', `Gemini request failed: ${e?.message}`);
    }
    lastStatus = res.status;
    if (res.ok) {
      const json = await res.json();
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
      try { return JSON.parse(text); } catch { throw coded('malformed', 'AI returned malformed output'); }
    }
    if ((res.status === 429 || res.status >= 500) && attempt === 0) { await sleep(1500); continue; }
    break;
  }
  throw coded(lastStatus === 429 ? 'quota' : 'upstream', `Gemini responded ${lastStatus}`);
}

export const fmtHistory = (reviews) =>
  reviews
    .map((r) => `${r.month.slice(0, 7)} | quality ${r.output_quality}, attendance ${r.attendance}, teamwork ${r.teamwork} | "${r.comment}"`)
    .join('\n') || '(no previous reviews)';
