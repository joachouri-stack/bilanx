/**
 * Statistiques descriptives d'une série de mesures (indicateurs, poids…), sans interprétation.
 * Une absence de mesure n'est jamais comptée comme zéro : une série vide donne des valeurs nulles.
 */
export interface SeriesStats {
  count: number;
  mean: number | null;
  min: number | null;
  max: number | null;
  median: number | null;
}

export function seriesStats(values: number[]): SeriesStats {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return { count: 0, mean: null, min: null, max: null, median: null };
  const mid = Math.floor(v.length / 2);
  return {
    count: v.length,
    mean: v.reduce((a, b) => a + b, 0) / v.length,
    min: v[0]!,
    max: v.at(-1)!,
    median: v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2,
  };
}

/** Évolution de la moyenne par rapport à la période précédente (même durée). Null si l'une des deux est vide. */
export function compareMeans(current: SeriesStats, previous: SeriesStats): { delta: number; percent: number | null } | null {
  if (current.mean === null || previous.mean === null) return null;
  const delta = current.mean - previous.mean;
  return { delta, percent: previous.mean !== 0 ? (delta / Math.abs(previous.mean)) * 100 : null };
}

/** Périodes proposées (jours ; 0 = tout l'historique). */
export const STAT_PERIODS: [number, string][] = [
  [7, '7 j'],
  [30, '30 j'],
  [90, '3 mois'],
  [180, '6 mois'],
  [365, '1 an'],
  [0, 'Tout'],
];
