/**
 * Journal des repas et des événements de la journée (contexte de la glycémie).
 * Données déclaratives : rien n'est estimé à la place de l'utilisateur
 * (les glucides ne sont enregistrés que s'il les indique).
 */
import { parseLocalDate, zonedTimeToUtc } from './time';

export const JOURNAL_KINDS = {
  meal: { label: 'Repas', icon: '🍽' },
  activity: { label: 'Activité physique', icon: '🚶' },
  stress: { label: 'Stress', icon: '😮‍💨' },
  sleep: { label: 'Sommeil', icon: '😴' },
  illness: { label: 'Maladie', icon: '🤒' },
  symptom: { label: 'Symptôme', icon: '🩺' },
  medication: { label: 'Médicament pris', icon: '💊' },
  pain: { label: 'Douleur', icon: '🤕' },
  mood: { label: 'Humeur', icon: '🙂' },
  energy: { label: 'Énergie', icon: '⚡' },
  fatigue: { label: 'Fatigue', icon: '🥱' },
  hydration: { label: 'Eau bue', icon: '💧' },
  other: { label: 'Autre événement', icon: '📝' },
} as const;
export type JournalKind = keyof typeof JOURNAL_KINDS;

export const MEAL_KINDS = {
  breakfast: 'Petit-déjeuner',
  lunch: 'Déjeuner',
  dinner: 'Dîner',
  snack: 'Collation',
} as const;
export type MealKind = keyof typeof MEAL_KINDS;

/** Événements pour lesquels une intensité (1 à 5) a du sens (les entrées anciennes de stress/symptôme la gardent). */
export const KINDS_WITH_INTENSITY: readonly JournalKind[] = ['activity', 'illness'];
/** Échelle de 0 à 10 et le sens de ses bornes (affiché sous l'échelle). */
export const SCORE_SCALES: Partial<Record<JournalKind, { label: string; low: string; high: string }>> = {
  pain: { label: 'Intensité de la douleur', low: '0 = aucune', high: '10 = maximale' },
  symptom: { label: 'Intensité', low: '0 = très légère', high: '10 = maximale' },
  stress: { label: 'Niveau de stress', low: '0 = aucun', high: '10 = maximal' },
  fatigue: { label: 'Niveau de fatigue', low: '0 = aucune', high: '10 = extrême' },
  energy: { label: 'Niveau d’énergie', low: '0 = épuisé·e', high: '10 = en pleine forme' },
  mood: { label: 'Humeur', low: '0 = très mauvaise', high: '10 = excellente' },
  sleep: { label: 'Qualité du sommeil', low: '0 = très mauvaise', high: '10 = excellente' },
};
export const KINDS_WITH_SCORE = Object.keys(SCORE_SCALES) as JournalKind[];
/** Où se situe la douleur (suggestions ; texte libre accepté). */
export const BODY_LOCATIONS = ['Tête', 'Nuque', 'Épaules', 'Dos', 'Bas du dos', 'Poitrine', 'Ventre', 'Bras', 'Mains', 'Hanches', 'Jambes', 'Genoux', 'Pieds', 'Articulations'];
/** Événements qui ont une durée (heure de fin facultative). */
export const KINDS_WITH_DURATION: readonly JournalKind[] = ['activity', 'sleep'];

export interface JournalInput {
  kind: string;
  mealKind?: string;
  date: string; // AAAA-MM-JJ
  time: string; // HH:MM
  endTime?: string; // HH:MM, facultatif
  description?: string;
  quantities?: string;
  carbs?: string;
  intensity?: string;
  comment?: string;
  /** Échelle 0–10 (douleur, humeur, énergie, fatigue, stress, symptôme, qualité du sommeil). */
  score?: string;
  bodyLocation?: string;
  /** Réveils pendant la nuit (sommeil). */
  awakenings?: string;
  /** Eau bue, en mL. */
  volumeMl?: string;
  /** Repas : valeurs indiquées par l'utilisateur (estimations). */
  kcal?: string;
  protein?: string;
  fat?: string;
  fibre?: string;
}

export type JournalErrors = Partial<Record<keyof JournalInput, string>>;

export interface ValidJournalEntry {
  kind: JournalKind;
  mealKind: MealKind | null;
  at: Date;
  endedAt: Date | null;
  description: string | null;
  quantities: string | null;
  carbsG: number | null;
  intensity: number | null;
  comment: string | null;
  score: number | null;
  bodyLocation: string | null;
  awakenings: number | null;
  volumeMl: number | null;
  kcal: number | null;
  proteinG: number | null;
  fatG: number | null;
  fibreG: number | null;
}

export function validateJournalEntry(input: JournalInput, now: Date, timeZone: string): { ok: true; value: ValidJournalEntry } | { ok: false; errors: JournalErrors } {
  const errors: JournalErrors = {};
  const kind = input.kind as JournalKind;
  if (!(input.kind in JOURNAL_KINDS)) errors.kind = 'Choisissez le type d’événement.';
  const mealKind = kind === 'meal' ? ((input.mealKind ?? '') as MealKind) : null;
  if (kind === 'meal' && !(mealKind! in MEAL_KINDS)) errors.mealKind = 'Choisissez le repas.';

  const d = parseLocalDate(input.date);
  const t = /^(\d{2}):(\d{2})$/.exec(input.time);
  let at: Date | null = null;
  if (!d) errors.date = 'Indiquez la date.';
  if (!t || Number(t[1]) > 23 || Number(t[2]) > 59) errors.time = 'Indiquez l’heure (HH:MM).';
  if (d && t) {
    at = zonedTimeToUtc(d, Number(t[1]), Number(t[2]), timeZone);
    if (at.getTime() - now.getTime() > 10 * 60_000) errors.time = 'Le journal décrit ce qui s’est passé : l’heure ne peut pas être dans le futur.';
    if (now.getTime() - at.getTime() > 2 * 365 * 86_400_000) errors.date = 'Date trop ancienne (plus de 2 ans).';
  }

  let endedAt: Date | null = null;
  if (input.endTime) {
    const e = /^(\d{2}):(\d{2})$/.exec(input.endTime);
    if (!e || Number(e[1]) > 23 || Number(e[2]) > 59) errors.endTime = 'Heure de fin invalide.';
    else if (d && at && KINDS_WITH_DURATION.includes(kind)) {
      endedAt = zonedTimeToUtc(d, Number(e[1]), Number(e[2]), timeZone);
      // Fin avant le début : l'événement se termine le lendemain (ex. sommeil 23:00 → 07:00).
      if (endedAt <= at) endedAt = new Date(endedAt.getTime() + 86_400_000);
      if (endedAt.getTime() - at.getTime() > 16 * 3_600_000) errors.endTime = 'Durée supérieure à 16 heures : vérifiez les heures.';
    }
  }

  const text = (v: string | undefined, max: number, k: keyof JournalInput) => {
    const s = v?.trim() || null;
    if (s && s.length > max) errors[k] = `${max} caractères maximum.`;
    return s;
  };
  const description = text(input.description, 300, 'description');
  const quantities = text(input.quantities, 200, 'quantities');
  const comment = text(input.comment, 500, 'comment');
  // Échelle 0–10, localisation, réveils, eau, valeurs nutritionnelles : chacune seulement pour son type d'entrée.
  const int = (raw: string | undefined, min: number, max: number, k: keyof JournalInput, msg: string, allowed: boolean): number | null => {
    if (!raw?.trim()) return null;
    const n = Number(raw.trim());
    if (!allowed) return null;
    if (!Number.isInteger(n) || n < min || n > max) {
      errors[k] = msg;
      return null;
    }
    return n;
  };
  const dec = (raw: string | undefined, max: number, k: keyof JournalInput, label: string): number | null => {
    if (!raw?.trim() || kind !== 'meal') return null;
    const t = raw.trim().replace(',', '.');
    const n = Number(t);
    if (!/^\d{1,4}(\.\d)?$/.test(t) || n > max) {
      errors[k] = `${label} : entre 0 et ${max}.`;
      return null;
    }
    return n;
  };
  const score = int(input.score, 0, 10, 'score', 'Choisissez une valeur de 0 à 10.', KINDS_WITH_SCORE.includes(kind));
  const bodyLocation = kind === 'pain' || kind === 'symptom' ? text(input.bodyLocation, 80, 'bodyLocation') : null;
  const awakenings = int(input.awakenings, 0, 30, 'awakenings', 'Nombre de réveils entre 0 et 30.', kind === 'sleep');
  const volumeMl = int(input.volumeMl, 1, 5000, 'volumeMl', 'Quantité d’eau entre 1 et 5 000 mL.', kind === 'hydration');
  const kcal = int(input.kcal, 0, 5000, 'kcal', 'Calories : entre 0 et 5 000.', kind === 'meal');
  const proteinG = dec(input.protein, 400, 'protein', 'Protéines (g)');
  const fatG = dec(input.fat, 400, 'fat', 'Lipides (g)');
  const fibreG = dec(input.fibre, 400, 'fibre', 'Fibres (g)');
  if (kind === 'hydration' && volumeMl === null && !errors.volumeMl) errors.volumeMl = 'Indiquez la quantité d’eau (mL).';
  if (kind === 'pain' && score === null && !errors.score) errors.score = 'Indiquez l’intensité de la douleur (0 à 10).';

  if (kind === 'meal' && !description) errors.description = 'Décrivez le repas en quelques mots.';
  // Une échelle, une quantité d'eau ou une nuit complète suffisent ; sinon une description ou un commentaire.
  const selfDescribing = score !== null || volumeMl !== null || (kind === 'sleep' && endedAt !== null);
  if (kind !== 'meal' && !description && !comment && !selfDescribing) errors.description = 'Ajoutez une description ou un commentaire.';

  let carbsG: number | null = null;
  if (input.carbs?.trim()) {
    const raw = input.carbs.trim().replace(',', '.');
    carbsG = Number(raw);
    if (kind !== 'meal') errors.carbs = 'Les glucides ne concernent que les repas.';
    else if (!/^\d{1,3}(\.\d)?$/.test(raw) || carbsG > 400) errors.carbs = 'Indiquez une quantité de glucides entre 0 et 400 g.';
  }

  let intensity: number | null = null;
  if (input.intensity?.trim()) {
    intensity = Number(input.intensity);
    if (!KINDS_WITH_INTENSITY.includes(kind)) intensity = null;
    else if (!Number.isInteger(intensity) || intensity < 1 || intensity > 5) errors.intensity = 'Intensité de 1 à 5.';
  }

  if (Object.keys(errors).length || !at) return { ok: false, errors };
  return {
    ok: true,
    value: { kind, mealKind, at, endedAt, description, quantities, carbsG, intensity, comment, score, bodyLocation, awakenings, volumeMl, kcal, proteinG, fatG, fibreG },
  };
}
