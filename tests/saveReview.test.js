import { describe, it, expect } from 'vitest';
import { saveReview } from '@/lib/saveReview';

// A tiny stand-in for the Supabase client that records calls and returns canned results.
function fakeDb({ rpcError = null } = {}) {
  const log = [];
  const chain = (name) => {
    const q = {
      upsert() { log.push(`${name}.upsert`); return q; }, update() { log.push(`${name}.update`); return q; },
      delete() { log.push(`${name}.delete`); return q; }, insert() { log.push(`${name}.insert`); return q; },
      select() { return q; }, single() { return q; }, eq() { return q; },
      then(resolve) { resolve({ data: { id: 'r1' }, error: null }); },
    };
    return q;
  };
  return { log, rpc: async () => ({ data: rpcError ? null : { id: 'from-rpc' }, error: rpcError }), from: chain };
}
const args = { employeeId: 'priya', managerId: 'manager', month: '2026-12', scores: { output_quality: 4, attendance: 4, teamwork: 4 }, comment: 'c', goalUpdates: [{ id: 'g', status: 'met', evidence: '' }], newGoals: [{ title: 't', measure: 'm', dimension: 'teamwork' }] };

describe('saveReview', () => {
  it('uses the transactional function when it exists', async () => {
    const db = fakeDb();
    expect(await saveReview(db, args)).toEqual({ id: 'from-rpc' });
    expect(db.log).toEqual([]); // no separate writes
  });
  it('falls back to sequential writes if the function is not installed', async () => {
    const db = fakeDb({ rpcError: { code: 'PGRST202', message: 'Could not find the function public.save_review' } });
    await saveReview(db, args);
    expect(db.log).toEqual(['reviews.upsert', 'goals.update', 'goals.delete', 'goals.insert']);
  });
  it('surfaces any other database error instead of falling back', async () => {
    const db = fakeDb({ rpcError: { code: '23514', message: 'check constraint violated' } });
    await expect(saveReview(db, args)).rejects.toThrow(/check constraint/);
    expect(db.log).toEqual([]);
  });
});
