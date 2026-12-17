import { expect, it } from 'vitest';
import { localDateOf, localHourOf, zoneOffsetMs, zonedTimeToUtc } from '../src/time';
const F = new Map<string, Intl.DateTimeFormat>();
const ref = (d: Date, tz: string) => {
  const f = F.get(tz) ?? new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  F.set(tz, f);
  const p: Record<string, number> = {};
  for (const { type, value } of f.formatToParts(d)) if (type !== 'literal') p[type] = Number(value);
  return p;
};
it('identique à l’ancien calcul sur 3 ans, plusieurs fuseaux, changements d’heure compris', () => {
  for (const tz of ['Europe/Paris', 'America/New_York', 'Asia/Kolkata', 'Australia/Lord_Howe', 'Pacific/Chatham', 'UTC']) {
    for (let t = Date.UTC(2025, 0, 1); t < Date.UTC(2028, 0, 1); t += 53 * 60_000 + 17_000) {
      const d = new Date(t);
      const p = ref(d, tz);
      const l = localDateOf(d, tz);
      if (l.year !== p.year || l.month !== p.month || l.day !== p.day) throw new Error(`${tz} ${d.toISOString()}`);
      const h = localHourOf(d, tz);
      if (Math.abs(h - (p.hour! + p.minute! / 60 + p.second! / 3600)) > 1e-9) throw new Error(`heure ${tz} ${d.toISOString()}`);
    }
  }
  expect(zonedTimeToUtc({ year: 2026, month: 3, day: 29 }, 12, 0, 'Europe/Paris').toISOString()).toBe('2026-03-29T10:00:00.000Z');
  expect(zoneOffsetMs(new Date('2026-07-01T10:00:00Z'), 'Europe/Paris')).toBe(7_200_000);
}, 60_000);
