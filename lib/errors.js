// Turn upstream failures into messages that are safe and useful to show. Details go to the server log only.
export function aiMessage(e) {
  console.error('[ai]', e?.code || '', e?.message);
  switch (e?.code) {
    case 'quota': return 'The AI is busy or the free quota is used up. Try again in a minute.';
    case 'timeout': return 'The AI took too long to answer. Try again.';
    case 'config': return 'The AI is not configured on this server.';
    case 'malformed': return 'The AI returned something unreadable. Try again.';
    default: return 'The AI service had a problem. Your work is unaffected.';
  }
}
export function dbMessage(e, action = 'complete that') {
  console.error('[db]', e?.message);
  return `Couldn't ${action}. Please try again.`;
}
