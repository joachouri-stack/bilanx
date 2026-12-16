/**
 * Carnet de vaccination : doses saisies par la personne (vaccin, date, dose, lot) et prochain rappel
 * **indiqué par elle** (carnet, médecin, pharmacien). BILANX ne calcule ni ne recommande aucun
 * calendrier vaccinal.
 *
 * Toutes les dates sont des jours locaux « AAAA-MM-JJ ».
 */

export interface VaccinationInput {
  vaccine: string;
  givenOn: string;
  dose?: string | null;
  lot?: string | null;
  note?: string | null;
  nextDue?: string | null;
  remindDays?: number | null;
  documentId?: string | null;
}

export interface VaccinationValue {
  vaccine: string;
  givenOn: string;
  dose: string | null;
  lot: string | null;
  note: string | null;
  nextDue: string | null;
  remindDays: number;
  documentId: string | null;
}

export type VaccinationErrors = Partial<Record<'vaccine' | 'givenOn' | 'dose' | 'lot' | 'note' | 'nextDue' | 'remindDays', string>>;

/** Noms proposés à la saisie (simple aide à l'écriture, aucune recommandation). */
export const VACCINE_SUGGESTIONS = [
  'Grippe',
  'Covid-19',
  'Diphtérie, tétanos, poliomyélite (DTP)',
  'Coqueluche',
  'Pneumocoque',
  'Hépatite B',
  'Hépatite A',
  'Zona',
  'Rougeole, oreillons, rubéole (ROR)',
  'Méningocoque',
  'Papillomavirus (HPV)',
  'Fièvre jaune',
  'Typhoïde',
  'Rage',
  'Encéphalite à tiques',
  'VRS (virus respiratoire syncytial)',
] as const;

/** Dépistages et bilans souvent suivis (noms seulement : la fréquence est toujours choisie par la personne). */
export const SCREENING_SUGGESTIONS = [
  'Dépistage du cancer colorectal',
  'Mammographie',
  'Frottis ou test HPV',
  'Examen de la peau (grains de beauté)',
  'Fond d’œil',
  'Bilan dentaire',
  'Bilan auditif',
  'Bilan sanguin de prévention',
  'Densitométrie osseuse',
  'Bilan cardiologique',
] as const;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validIso = (s: string) => ISO.test(s) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;
const UUID = /^[0-9a-f-]{36}$/i;
const clean = (s: string | null | undefined, max: number) => {
  const v = (s ?? '').trim().replace(/\s+/g, ' ');
  return v ? v.slice(0, max + 1) : null;
};

export function validateVaccination(input: VaccinationInput, today: string): { ok: true; value: VaccinationValue } | { ok: false; errors: VaccinationErrors } {
  const errors: VaccinationErrors = {};
  const vaccine = clean(input.vaccine, 80);
  if (!vaccine) errors.vaccine = 'Indiquez le vaccin (ex. « Grippe »).';
  else if (vaccine.length > 80) errors.vaccine = 'Nom trop long (80 caractères au plus).';
  const givenOn = (input.givenOn ?? '').trim();
  if (!givenOn || !validIso(givenOn)) errors.givenOn = 'Indiquez la date de la vaccination.';
  else if (givenOn > today) errors.givenOn = 'La date de vaccination ne peut pas être dans le futur.';
  const dose = clean(input.dose, 40);
  if (dose && dose.length > 40) errors.dose = 'Dose : 40 caractères au plus.';
  const lot = clean(input.lot, 40);
  if (lot && lot.length > 40) errors.lot = 'Lot : 40 caractères au plus.';
  const note = (input.note ?? '').trim() || null;
  if (note && note.length > 300) errors.note = 'Note : 300 caractères au plus.';
  const nextDue = (input.nextDue ?? '').trim() || null;
  if (nextDue && !validIso(nextDue)) errors.nextDue = 'Date du prochain rappel invalide.';
  else if (nextDue && givenOn && validIso(givenOn) && nextDue <= givenOn) errors.nextDue = 'Le prochain rappel doit être après la vaccination.';
  const remind = input.remindDays ?? 30;
  if (!Number.isInteger(remind) || remind < 0 || remind > 180) errors.remindDays = 'Rappel entre 0 et 180 jours avant.';
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      vaccine: vaccine!,
      givenOn,
      dose,
      lot,
      note,
      nextDue,
      remindDays: remind,
      documentId: input.documentId && UUID.test(input.documentId) ? input.documentId : null,
    },
  };
}

export type BoosterStatus = 'none' | 'later' | 'soon' | 'overdue';

/**
 * État du prochain rappel : « bientôt » dans la fenêtre de rappel choisie, « en retard » une fois la
 * date passée. Sans date saisie : « none » (jamais deviné).
 */
export function boosterStatus(nextDue: string | null, remindDays: number, today: string): { status: BoosterStatus; days: number | null } {
  if (!nextDue) return { status: 'none', days: null };
  const days = Math.round((Date.parse(`${nextDue}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  if (days < 0) return { status: 'overdue', days };
  if (days <= remindDays) return { status: 'soon', days };
  return { status: 'later', days };
}

/**
 * Dernière dose de chaque vaccin (comparaison sans accents ni majuscules) : seul son prochain rappel
 * compte, une dose plus récente remplaçant le rappel prévu par la précédente.
 */
export function latestByVaccine<T extends { vaccine: string; givenOn: string }>(rows: T[]): T[] {
  const key = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const best = new Map<string, T>();
  for (const r of rows) {
    const k = key(r.vaccine);
    const cur = best.get(k);
    if (!cur || r.givenOn > cur.givenOn) best.set(k, r);
  }
  return [...best.values()];
}
