import { describe, expect, it } from 'vitest';
import { ANALYTES, ANALYTE_GLOSSARY, correlateDaily, describeCorrelation, glossaryEntries, MIN_PAIRED_DAYS, searchGlossary, spearman } from '../src';

describe('glossaire local', () => {
  it('chaque analyse du catalogue a une explication', () => {
    const missing = ANALYTES.filter((a) => !ANALYTE_GLOSSARY[a.code]).map((a) => a.code);
    expect(missing).toEqual([]);
  });
  it('aucune explication ne donne de seuil chiffré ni de conseil de traitement', () => {
    for (const e of glossaryEntries(ANALYTES)) {
      expect(e.definition).not.toMatch(/\d+[,.]?\d*\s*(g\/L|mmol|mg|%|µg|ng|pmol|UI)/);
      expect(e.definition).not.toMatch(/\b(prenez|arrêtez|augmentez|diminuez la dose)\b/i);
    }
  });
  it('recherche sans accents, par synonyme puis dans la définition', () => {
    const all = glossaryEntries(ANALYTES);
    expect(searchGlossary(all, 'hemoglobine glyquee')[0]!.analyteCode).toBe('hba1c');
    expect(searchGlossary(all, 'NFS')[0]!.term).toBe('NFS');
    expect(searchGlossary(all, 'thyroide').map((e) => e.analyteCode)).toContain('tsh');
    expect(searchGlossary(all, '').length).toBe(all.length);
  });
});

describe('croisements (corrélation, jamais cause)', () => {
  const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10));
  it('Spearman : monotone = 1, inverse = −1, constante = null, ex æquo gérés', () => {
    expect(spearman([1, 2, 3, 4], [10, 20, 30, 1000])).toBeCloseTo(1);
    expect(spearman([1, 2, 3, 4], [4, 3, 2, 1])).toBeCloseTo(-1);
    expect(spearman([1, 2, 3], [5, 5, 5])).toBeNull();
    expect(spearman([1, 1, 2, 2], [1, 1, 2, 2])).toBeCloseTo(1);
  });
  it('seuls les jours communs comptent ; trop peu de jours → rien de conclu', () => {
    const d = days(20);
    const a = new Map(d.map((x, i) => [x, i]));
    const b = new Map(d.slice(0, 10).map((x, i) => [x, 100 - i]));
    const r = correlateDaily(a, b);
    expect(r).toMatchObject({ n: 10, enough: false, r: null });
    expect(describeCorrelation(r, 'x', { up: 'u', down: 'd' })).toContain(`10 sur ${MIN_PAIRED_DAYS}`);
  });
  it('décalage d’un jour (nuit → lendemain) et phrase prudente', () => {
    const d = days(30);
    const sleep = new Map(d.map((x, i) => [x, 6 + (i % 5)]));
    const glucose = new Map(d.map((x, i) => [x, i === 0 ? 1.2 : 2 - (6 + ((i - 1) % 5)) / 10]));
    const r = correlateDaily(sleep, glucose, 1);
    expect(r.n).toBe(29);
    expect(r.r).toBeCloseTo(-1);
    const txt = describeCorrelation(r, 'Après les nuits plus longues', { up: 'la glycémie tend à être plus haute', down: 'la glycémie tend à être plus basse' });
    expect(txt).toBe('Après les nuits plus longues, la glycémie tend à être plus basse (lien marqué, 29 jours).');
    expect(txt).not.toMatch(/parce que|cause|grâce/);
  });
});
