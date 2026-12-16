/**
 * Stock d'un médicament et date de renouvellement ESTIMÉS à partir du dernier comptage et du schéma de prise.
 * Estimation seulement : BILANX ne propose jamais de modifier un traitement ni une dose.
 */
import type { ScheduleSlot } from './medication';

/** Unités par prise lues dans « 1 comprimé », « 1/2 cp », « ½ », « 2 gélules », « 1,5 ». Illisible → null. */
export function unitsPerDose(qty: string): number | null {
  const t = qty.trim().toLowerCase().replace(',', '.');
  if (/^½/.test(t)) return 0.5;
  if (/^¼/.test(t)) return 0.25;
  const frac = /^(\d+)\s*\/\s*(\d+)/.exec(t);
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : null;
  const n = /^(\d+(?:\.\d+)?)/.exec(t);
  if (!n) return null;
  const v = Number(n[1]);
  return v > 0 && v <= 50 ? v : null;
}

/** Unités consommées par jour selon le schéma (null si une quantité est illisible ou s'il n'y a pas d'horaire). */
export function dailyUnits(schedule: readonly ScheduleSlot[]): number | null {
  if (!schedule.length) return null;
  let total = 0;
  for (const s of schedule) {
    const u = unitsPerDose(s.qty);
    if (u === null) return null;
    total += u;
  }
  return total;
}

export type StockStatus = 'ok' | 'low' | 'out' | 'unknown';

export interface StockForecast {
  status: StockStatus;
  /** Unités restantes estimées aujourd'hui. */
  remaining: number | null;
  daily: number | null;
  /** Jours de traitement restants (entiers). */
  daysLeft: number | null;
  /** Dernier jour couvert par le stock (AAAA-MM-JJ). */
  runsOutOn: string | null;
}

const toUtc = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * Le comptage est fait le jour `stockOn` (prises de ce jour non encore retirées) ; chaque jour écoulé depuis
 * retire la consommation quotidienne. Statut « bas » quand il reste `alertDays` jours ou moins.
 */
export function stockForecast(
  m: { stockUnits: number | null; stockOn: string | null; schedule: readonly ScheduleSlot[]; alertDays: number },
  today: string,
): StockForecast {
  const daily = dailyUnits(m.schedule);
  if (m.stockUnits === null || !m.stockOn || daily === null || daily <= 0) return { status: 'unknown', remaining: null, daily, daysLeft: null, runsOutOn: null };
  const elapsed = Math.max(0, Math.round((toUtc(today) - toUtc(m.stockOn)) / 86_400_000));
  const remaining = Math.max(0, m.stockUnits - elapsed * daily);
  const daysLeft = Math.floor(remaining / daily + 1e-9);
  const runsOutOn = iso(toUtc(today) + Math.max(0, daysLeft - 1) * 86_400_000);
  const status: StockStatus = daysLeft <= 0 ? 'out' : daysLeft <= m.alertDays ? 'low' : 'ok';
  return { status, remaining: Math.round(remaining * 10) / 10, daily, daysLeft, runsOutOn: daysLeft > 0 ? runsOutOn : null };
}
