import { describe, expect, it } from 'vitest';
import { dailyUnits, stockForecast, unitsPerDose } from '../src';

describe('stock de médicaments (estimation)', () => {
  it('lit la quantité par prise', () => {
    expect(unitsPerDose('1 comprimé')).toBe(1);
    expect(unitsPerDose('1/2 cp')).toBe(0.5);
    expect(unitsPerDose('½')).toBe(0.5);
    expect(unitsPerDose('2 gélules')).toBe(2);
    expect(unitsPerDose('1,5')).toBe(1.5);
    expect(unitsPerDose('selon glycémie')).toBeNull();
  });
  it('consommation par jour ; illisible → inconnue', () => {
    expect(dailyUnits([{ time: '08:00', qty: '1 cp' }, { time: '20:00', qty: '1 cp' }])).toBe(2);
    expect(dailyUnits([{ time: '08:00', qty: '1 cp' }, { time: '20:00', qty: 'si besoin' }])).toBeNull();
    expect(dailyUnits([])).toBeNull();
  });
  const twice = [{ time: '08:00', qty: '1 cp' }, { time: '20:00', qty: '1 cp' }];
  it('stock restant, jours restants, date de fin, alerte', () => {
    expect(stockForecast({ stockUnits: 60, stockOn: '2026-12-01', schedule: twice, alertDays: 7 }, '2026-12-16')).toEqual({
      status: 'ok', remaining: 30, daily: 2, daysLeft: 15, runsOutOn: '2026-12-30',
    });
    expect(stockForecast({ stockUnits: 30, stockOn: '2026-12-01', schedule: twice, alertDays: 7 }, '2026-12-11')).toMatchObject({ status: 'low', remaining: 10, daysLeft: 5 });
    expect(stockForecast({ stockUnits: 10, stockOn: '2026-12-01', schedule: twice, alertDays: 7 }, '2026-12-16')).toMatchObject({ status: 'out', remaining: 0, runsOutOn: null });
  });
  it('sans comptage ou sans schéma lisible : inconnu (rien d’inventé)', () => {
    expect(stockForecast({ stockUnits: null, stockOn: null, schedule: twice, alertDays: 7 }, '2026-12-16').status).toBe('unknown');
    expect(stockForecast({ stockUnits: 30, stockOn: '2026-12-01', schedule: [{ time: '08:00', qty: 'selon besoin' }], alertDays: 7 }, '2026-12-16').status).toBe('unknown');
  });
});
