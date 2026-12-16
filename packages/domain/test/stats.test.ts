import { describe, expect, it } from 'vitest';
import { compareMeans, seriesStats } from '../src';

describe('statistiques d’une série', () => {
  it('moyenne, minimum, maximum, médiane (paire et impaire)', () => {
    expect(seriesStats([3, 1, 2])).toEqual({ count: 3, mean: 2, min: 1, max: 3, median: 2 });
    expect(seriesStats([4, 1, 3, 2]).median).toBe(2.5);
  });
  it('série vide : rien d’inventé (jamais zéro)', () => {
    expect(seriesStats([])).toEqual({ count: 0, mean: null, min: null, max: null, median: null });
    expect(seriesStats([Number.NaN]).count).toBe(0);
  });
  it('comparaison avec la période précédente', () => {
    expect(compareMeans(seriesStats([110]), seriesStats([100]))).toEqual({ delta: 10, percent: 10 });
    expect(compareMeans(seriesStats([110]), seriesStats([]))).toBeNull();
  });
});
