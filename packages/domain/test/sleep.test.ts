import { describe, expect, it } from 'vitest';
import { formatClock, formatDuration, sleepSummary } from '../src';

const TZ = 'Europe/Paris';
// 3 nuits (heure de Paris = UTC+1 en novembre) : couchers 23 h 00, 0 h 30, 23 h 30 ; une sans réveil noté.
const nights = [
  { start: new Date('2026-11-01T22:00:00Z'), end: new Date('2026-11-02T06:00:00Z'), quality: 6, awakenings: 2 },
  { start: new Date('2026-11-02T23:30:00Z'), end: new Date('2026-11-03T06:30:00Z'), quality: 8, awakenings: 0 },
  { start: new Date('2026-11-03T22:30:00Z'), end: null, quality: null, awakenings: null },
];

describe('sommeil', () => {
  it('durées : seulement les nuits complètes', () => {
    const s = sleepSummary(nights, TZ);
    expect(s).toMatchObject({ nights: 3, complete: 2, meanDurationMin: 450, meanQuality: 7, meanAwakenings: 1 });
  });
  it('coucher moyen autour de minuit (pas midi), régularité', () => {
    const s = sleepSummary(nights, TZ);
    expect(formatClock(s.meanBedtimeMin!)).toBe('23 h 40'); // (23:00 + 0:30 + 23:30) / 3
    expect(s.bedtimeSpreadMin).toBe(37); // écarts −40, +50, −10 min
    expect(formatClock(s.meanWakeMin!)).toBe('07 h 15');
  });
  it('rien d’inventé sans données', () => {
    expect(sleepSummary([], TZ)).toMatchObject({ nights: 0, meanDurationMin: null, meanBedtimeMin: null, bedtimeSpreadMin: null });
    expect(formatDuration(450)).toBe('7 h 30');
  });
});
