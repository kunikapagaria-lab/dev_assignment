import { describe, it, expect } from 'vitest';
import { nextMonth, shiftMonth, monthsBetween, currentMonth, today } from '@/lib/dates';

describe('dates', () => {
  it('rolls over the year', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(nextMonth('2026-03')).toBe('2026-04');
  });
  it('shifts months in both directions across years', () => {
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-05', -17)).toBe('2024-12');
  });
  it('counts months between', () => {
    expect(monthsBetween('2026-08', '2026-12')).toBe(4);
    expect(monthsBetween('2025-11', '2026-02')).toBe(3);
  });
  it('uses Asia/Kolkata for "today" and "this month"', () => {
    // 19:00 UTC on 31 Dec is already 00:30 on 1 Jan in India
    const d = new Date('2026-12-31T19:00:00Z');
    expect(today(d)).toBe('2027-01-01');
    expect(currentMonth(d)).toBe('2027-01');
    expect(currentMonth(new Date('2026-12-31T17:00:00Z'))).toBe('2026-12');
  });
});
