import { describe, expect, it } from 'vitest';
import { nextPickup, parsePickupPlan, pickupDates, pickupFrequency } from '../src/pharmacy-pickup';

describe('récupération à la pharmacie', () => {
  it('chaque semaine : dates dans une période, première date comprise', () => {
    const p = { first: '2026-12-03', every: 1, unit: 'week' as const };
    expect(pickupDates(p, '2026-12-01', '2026-12-31')).toEqual(['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31']);
    expect(pickupDates(p, '2026-12-11', '2026-12-20')).toEqual(['2026-12-17']);
    expect(pickupDates(p, '2026-11-01', '2026-12-02')).toEqual([]);
  });
  it('chaque mois : même jour, fin de mois respectée sans dérive', () => {
    const p = { first: '2026-01-31', every: 1, unit: 'month' as const };
    expect(pickupDates(p, '2026-01-01', '2026-04-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(pickupDates(p, '2027-02-01', '2027-03-31')).toEqual(['2027-02-28', '2027-03-31']);
  });
  it('tous les 28 jours et prochaine date (aujourd’hui compris)', () => {
    const p = { first: '2026-11-20', every: 28, unit: 'day' as const };
    expect(nextPickup(p, '2026-12-17')).toBe('2026-12-18');
    expect(nextPickup(p, '2026-12-18')).toBe('2026-12-18');
    expect(nextPickup(p, '2026-10-01')).toBe('2026-11-20');
    expect(nextPickup({ first: '2020-01-15', every: 3, unit: 'month' }, '2026-12-17')).toBe('2027-01-15');
  });
  it('saisie : vide = plus de suivi ; date ou fréquence invalide refusée ; libellés', () => {
    expect(parsePickupPlan('', '1-week')).toEqual({ ok: true, plan: null });
    expect(parsePickupPlan('2026-12-03', '1-month')).toEqual({ ok: true, plan: { first: '2026-12-03', every: 1, unit: 'month' } });
    expect(parsePickupPlan('03/12/2026', '1-month').ok).toBe(false);
    expect(parsePickupPlan('2026-12-03', '5-year').ok).toBe(false);
    expect(pickupFrequency({ every: 1, unit: 'week' })).toBe('chaque semaine');
    expect(pickupFrequency({ every: 1, unit: 'month' })).toBe('chaque mois');
    expect(pickupFrequency({ every: 28, unit: 'day' })).toBe('tous les 28 jours');
    expect(pickupFrequency({ every: 5, unit: 'week' })).toBe('tous les 5 semaines');
  });
});

describe('pickupsBetween', () => {
  it('fusionne et trie, sans dépasser la fin du traitement', async () => {
    const { pickupsBetween } = await import('../src/pharmacy-pickup');
    const items = [
      { name: 'A', pickup: { first: '2027-01-05', every: 1, unit: 'month' as const }, endDate: null },
      { name: 'B', pickup: { first: '2027-01-01', every: 1, unit: 'week' as const }, endDate: '2027-01-16' },
      { name: 'C', pickup: null },
    ];
    expect(pickupsBetween(items, '2027-01-01', '2027-02-10').map((x) => `${x.date} ${x.item.name}`)).toEqual([
      '2027-01-01 B',
      '2027-01-05 A',
      '2027-01-08 B',
      '2027-01-15 B',
      '2027-02-05 A',
    ]);
  });
});
