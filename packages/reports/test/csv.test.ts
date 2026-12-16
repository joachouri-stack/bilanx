import { describe, expect, it } from 'vitest';
import { buildReportCsv, csvText, type ReportData } from '../src';

const base: ReportData = {
  profile: { name: 'Jo', birthDate: null, relationship: null },
  period: { from: '2026-11-17', to: '2026-12-16', days: 30 },
  generatedAt: new Date('2026-12-16T10:00:00Z'),
  generatedBy: 'Jo',
  timeZone: 'Europe/Paris',
  isDemo: false,
  notAuthorized: ['insulin'],
};

describe('rapport CSV', () => {
  it('échappe, met une virgule décimale et laisse vide une donnée absente', () => {
    const t = csvText(['a', 'b', 'c'], [['x;y', 7.25, null], ['"q"', 3, new Date('2026-12-16T08:05:00Z')]]);
    expect(t.startsWith('﻿a;b;c\r\n')).toBe(true);
    expect(t).toContain('"x;y";7,25;\r\n');
    expect(t).toContain('"""q""";3;2026-12-16 09:05\r\n');
  });

  it('ne produit que les rubriques présentes ; jours sans pas vides, jamais 0', () => {
    const f = buildReportCsv({
      ...base,
      activity: { days: [{ date: '2026-12-15', steps: null }, { date: '2026-12-16', steps: 0 }], goal: 8000, stats: {} as never, source: 'import', devices: [] },
      lab: [{ analyte: 'Ferritine', value: 12, comparator: null, unit: 'µg/L', refLow: 30, refHigh: 300, sampledAt: new Date('2026-12-01T08:00:00Z'), laboratory: null, source: 'manual' }],
    });
    expect(Object.keys(f).sort()).toEqual(['LISEZ-MOI.txt', 'analyses.csv', 'pas.csv']);
    expect(f['pas.csv']).toContain('2026-12-15;\r\n');
    expect(f['pas.csv']).toContain('2026-12-16;0\r\n');
    expect(f['analyses.csv']).toContain('Ferritine;;12;;µg/L;30;300;;saisie');
    expect(f['LISEZ-MOI.txt']).toContain('Non autorisé pour l’auteur du rapport : Insuline');
  });
});
