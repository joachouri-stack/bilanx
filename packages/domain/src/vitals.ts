/**
 * Indicateurs de santé ponctuels (hors glycémie, poids et analyses, qui ont leurs propres tables).
 * Une seule unité par type (normalisée) ; les bornes refusent les erreurs de saisie évidentes,
 * sans jamais interpréter la valeur (aucun avis médical).
 */
export const VITAL_KINDS = {
  blood_pressure: { label: 'Tension artérielle', unit: 'mmHg', min: 50, max: 260, min2: 30, max2: 160, decimals: 0, parts: ['Systolique', 'Diastolique'] },
  heart_rate: { label: 'Fréquence cardiaque', unit: 'bpm', min: 25, max: 250, decimals: 0 },
  resting_heart_rate: { label: 'Fréquence cardiaque au repos', unit: 'bpm', min: 25, max: 200, decimals: 0 },
  spo2: { label: 'Saturation en oxygène', unit: '%', min: 50, max: 100, decimals: 0 },
  temperature: { label: 'Température', unit: '°C', min: 30, max: 45, decimals: 1 },
  respiratory_rate: { label: 'Fréquence respiratoire', unit: '/min', min: 4, max: 80, decimals: 0 },
  waist: { label: 'Tour de taille', unit: 'cm', min: 30, max: 250, decimals: 1 },
  height: { label: 'Taille', unit: 'cm', min: 40, max: 250, decimals: 0 },
  body_fat: { label: 'Masse grasse', unit: '%', min: 2, max: 75, decimals: 1 },
  muscle_mass: { label: 'Masse musculaire', unit: 'kg', min: 5, max: 150, decimals: 1 },
} as const satisfies Record<string, { label: string; unit: string; min: number; max: number; decimals: number; min2?: number; max2?: number; parts?: readonly string[] }>;

export type VitalKind = keyof typeof VITAL_KINDS;
export const VITAL_KIND_KEYS = Object.keys(VITAL_KINDS) as VitalKind[];
export const isVitalKind = (k: string): k is VitalKind => k in VITAL_KINDS;

export interface VitalInput {
  value: string | number;
  /** Diastolique (tension uniquement). */
  value2?: string | number | null;
  /** Instant de la mesure. */
  measuredAt: Date;
  note?: string | null;
}

export interface VitalValue {
  kind: VitalKind;
  value: number;
  value2: number | null;
  unit: string;
  measuredAt: Date;
  note: string | null;
}

export type VitalErrors = Partial<Record<'value' | 'value2' | 'measuredAt' | 'kind', string>>;

/** « 37,5 » → 37.5 ; vide ou illisible → null. */
export function parseDecimalFr(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = v.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

const fr = (n: number) => String(n).replace('.', ',');

export function validateVital(kind: string, input: VitalInput, now: Date): { ok: true; value: VitalValue } | { ok: false; errors: VitalErrors } {
  if (!isVitalKind(kind)) return { ok: false, errors: { kind: 'Indicateur inconnu.' } };
  const def = VITAL_KINDS[kind];
  const errors: VitalErrors = {};
  const v = parseDecimalFr(input.value);
  if (v === null) errors.value = 'Indiquez une valeur (ex. 12,5).';
  else if (v < def.min || v > def.max) errors.value = `Valeur hors des limites possibles (${fr(def.min)} à ${fr(def.max)} ${def.unit}) : vérifiez la saisie.`;
  let v2: number | null = null;
  if (kind === 'blood_pressure') {
    const bp = VITAL_KINDS.blood_pressure;
    v2 = parseDecimalFr(input.value2 ?? null);
    if (v2 === null) errors.value2 = 'Indiquez la diastolique (le second chiffre).';
    else if (v2 < bp.min2 || v2 > bp.max2) errors.value2 = `Diastolique hors des limites possibles (${bp.min2} à ${bp.max2} mmHg).`;
    else if (v !== null && v2 >= v) errors.value2 = 'La diastolique doit être plus petite que la systolique.';
  }
  const t = input.measuredAt;
  if (!(t instanceof Date) || Number.isNaN(t.getTime())) errors.measuredAt = 'Date et heure invalides.';
  else if (t.getTime() > now.getTime() + 5 * 60_000) errors.measuredAt = 'La mesure ne peut pas être dans le futur.';
  if (Object.keys(errors).length) return { ok: false, errors };
  const round = (x: number) => Math.round(x * 10 ** def.decimals) / 10 ** def.decimals;
  return {
    ok: true,
    value: { kind, value: round(v!), value2: v2 === null ? null : Math.round(v2), unit: def.unit, measuredAt: t, note: input.note?.trim().slice(0, 500) || null },
  };
}

/** IMC = poids (kg) / taille (m)². Calculé à l'affichage, jamais enregistré (pas de doublon). */
export function bodyMassIndex(weightKg: number, heightCm: number): number | null {
  if (!(weightKg > 0) || !(heightCm >= 40)) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

/** Affichage : « 128/82 mmHg », « 37,5 °C », « 64 bpm ». */
export function formatVital(kind: VitalKind, value: number, value2: number | null): string {
  const def = VITAL_KINDS[kind];
  const n = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: def.decimals, minimumFractionDigits: def.decimals });
  return kind === 'blood_pressure' && value2 !== null ? `${n(value)}/${n(value2)} ${def.unit}` : `${n(value)} ${def.unit}`;
}
