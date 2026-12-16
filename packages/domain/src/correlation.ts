/**
 * Croisements de données, calculés localement : corrélation de rang (Spearman) entre deux séries
 * journalières, sur les seuls jours où les deux mesures existent (une absence n'est jamais un zéro).
 * Le résultat décrit une tendance commune, JAMAIS une cause.
 */

export const MIN_PAIRED_DAYS = 14;

export const CORRELATION_WARNING =
  'Une corrélation montre que deux mesures varient ensemble sur vos données ; elle ne prouve pas que l’une cause l’autre (un autre facteur ou le hasard peut l’expliquer). Parlez-en à votre médecin avant de changer quoi que ce soit.';

/** Rangs moyens (ex æquo partagés). */
function ranks(xs: number[]): number[] {
  const idx = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(xs.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1]![0] === idx[i]![0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k]![1]] = avg;
    i = j + 1;
  }
  return r;
}

function pearson(x: number[], y: number[]): number | null {
  const n = x.length;
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i]! - mx;
    const dy = y[i]! - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (sxx === 0 || syy === 0) return null; // une des séries ne varie pas : rien à dire
  return sxy / Math.sqrt(sxx * syy);
}

/** Coefficient de Spearman (−1 à 1), ou null si une série est constante. */
export function spearman(x: number[], y: number[]): number | null {
  if (x.length !== y.length || x.length < 3) return null;
  return pearson(ranks(x), ranks(y));
}

export type CorrelationStrength = 'none' | 'weak' | 'moderate' | 'strong';

export function correlationStrength(r: number): CorrelationStrength {
  const a = Math.abs(r);
  if (a < 0.2) return 'none';
  if (a < 0.4) return 'weak';
  if (a < 0.6) return 'moderate';
  return 'strong';
}

export const STRENGTH_FR: Record<CorrelationStrength, string> = {
  none: 'pas de lien visible',
  weak: 'lien faible',
  moderate: 'lien modéré',
  strong: 'lien marqué',
};

export interface CorrelationResult {
  /** Jours où les deux mesures existent. */
  n: number;
  r: number | null;
  strength: CorrelationStrength | null;
  /** « Pas assez de jours en commun » : rien n'est conclu. */
  enough: boolean;
}

/**
 * Croise deux séries « jour → valeur ». `lagB` décale la seconde (1 : valeur du LENDEMAIN), par
 * exemple pour comparer une nuit et la glycémie du jour qui suit.
 */
export function correlateDaily(a: Map<string, number>, b: Map<string, number>, lagB = 0): CorrelationResult {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [day, va] of a) {
    const target = lagB ? new Date(Date.parse(`${day}T12:00:00Z`) + lagB * 86_400_000).toISOString().slice(0, 10) : day;
    const vb = b.get(target);
    if (vb === undefined || !Number.isFinite(va) || !Number.isFinite(vb)) continue;
    xs.push(va);
    ys.push(vb);
  }
  const n = xs.length;
  if (n < MIN_PAIRED_DAYS) return { n, r: null, strength: null, enough: false };
  const r = spearman(xs, ys);
  return { n, r, strength: r === null ? null : correlationStrength(r), enough: r !== null };
}

/**
 * Phrase prudente : « Les jours où vous marchez davantage, votre glycémie moyenne tend à être plus
 * basse (lien modéré, 32 jours). » Jamais de « parce que ».
 */
export function describeCorrelation(res: CorrelationResult, more: string, then: { up: string; down: string }): string {
  if (!res.enough || res.r === null || !res.strength) return `Pas assez de jours avec les deux mesures (${res.n} sur ${MIN_PAIRED_DAYS} nécessaires).`;
  if (res.strength === 'none') return `Pas de lien visible entre les deux sur ${res.n} jours.`;
  return `${more}, ${res.r > 0 ? then.up : then.down} (${STRENGTH_FR[res.strength]}, ${res.n} jours).`;
}
