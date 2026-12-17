import { addMonthsIso, daysBetween, shiftDays } from './care-plan';

/**
 * Récupération des médicaments à la pharmacie : une première date, puis une fréquence
 * (tous les N jours, N semaines ou N mois). Les dates suivantes sont calculées, jamais inventées :
 * sans première date, aucune récupération n'est prévue.
 */
export type PickupUnit = 'day' | 'week' | 'month';
export interface PickupPlan {
  first: string;
  every: number;
  unit: PickupUnit;
}

/** Choix proposés dans le formulaire (valeur `N-unité`). */
export const PICKUP_CHOICES: { value: string; label: string; every: number; unit: PickupUnit }[] = [
  { value: '1-week', label: 'Chaque semaine', every: 1, unit: 'week' },
  { value: '2-week', label: 'Toutes les 2 semaines', every: 2, unit: 'week' },
  { value: '28-day', label: 'Tous les 28 jours', every: 28, unit: 'day' },
  { value: '1-month', label: 'Chaque mois (même jour)', every: 1, unit: 'month' },
  { value: '2-month', label: 'Tous les 2 mois', every: 2, unit: 'month' },
  { value: '3-month', label: 'Tous les 3 mois', every: 3, unit: 'month' },
];

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Vérifie une saisie (« » = ne plus suivre). */
export function parsePickupPlan(first: string, choice: string): { ok: true; plan: PickupPlan | null } | { ok: false; error: string } {
  const f = first.trim();
  if (!f) return { ok: true, plan: null };
  if (!ISO.test(f) || Number.isNaN(Date.parse(`${f}T12:00:00Z`))) return { ok: false, error: 'Date de la première récupération illisible.' };
  const c = PICKUP_CHOICES.find((x) => x.value === choice);
  if (!c) return { ok: false, error: 'Choisissez la fréquence de récupération.' };
  return { ok: true, plan: { first: f, every: c.every, unit: c.unit } };
}

/** Libellé de la fréquence (« chaque semaine », « tous les 28 jours »…). */
export function pickupFrequency(p: Pick<PickupPlan, 'every' | 'unit'>): string {
  const c = PICKUP_CHOICES.find((x) => x.every === p.every && x.unit === p.unit);
  if (c) return c.label.replace(' (même jour)', '').replace(/^./, (s) => s.toLowerCase());
  const u = p.unit === 'day' ? 'jours' : p.unit === 'week' ? 'semaines' : 'mois';
  return p.every === 1 ? `chaque ${p.unit === 'day' ? 'jour' : p.unit === 'week' ? 'semaine' : 'mois'}` : `tous les ${p.every} ${u}`;
}

/** k-ième récupération (k = 0 : la première). Les mois sont comptés depuis la première date (31 janv. → 28 févr. → 31 mars). */
function nth(p: PickupPlan, k: number): string {
  if (p.unit === 'month') return addMonthsIso(p.first, k * p.every);
  return shiftDays(p.first, k * p.every * (p.unit === 'week' ? 7 : 1));
}

/** Toutes les récupérations entre `from` et `to` inclus (AAAA-MM-JJ), au plus `max`. */
export function pickupDates(p: PickupPlan, from: string, to: string, max = 400): string[] {
  if (to < p.first || to < from) return [];
  let k = 0;
  if (from > p.first) {
    // Saut direct près de `from` (puis on avance), pour ne pas parcourir des années de dates.
    if (p.unit === 'month') {
      const months = (Number(from.slice(0, 4)) - Number(p.first.slice(0, 4))) * 12 + Number(from.slice(5, 7)) - Number(p.first.slice(5, 7));
      k = Math.max(0, Math.floor(months / p.every) - 1);
    } else k = Math.max(0, Math.floor(daysBetween(p.first, from) / (p.every * (p.unit === 'week' ? 7 : 1))) - 1);
    while (nth(p, k) < from) k++;
  }
  const out: string[] = [];
  for (let d = nth(p, k); d <= to && out.length < max; d = nth(p, ++k)) out.push(d);
  return out;
}

/** Prochaine récupération à partir de `today` (aujourd'hui compris). */
export function nextPickup(p: PickupPlan, today: string): string {
  return pickupDates(p, today, addMonthsIso(today, 12 * Math.max(1, Math.ceil(p.every / 12)) + 1), 1)[0]!;
}

/** Récupérations de plusieurs traitements entre deux dates, triées (une ligne par traitement et par date). */
export function pickupsBetween<T extends { pickup: PickupPlan | null; endDate?: string | null }>(items: T[], from: string, to: string): { date: string; item: T }[] {
  const out: { date: string; item: T }[] = [];
  for (const item of items) {
    if (!item.pickup) continue;
    // Pas de récupération après la fin prévue du traitement.
    const end = item.endDate && item.endDate < to ? item.endDate : to;
    for (const date of pickupDates(item.pickup, from, end)) out.push({ date, item });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
