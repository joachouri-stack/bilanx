/**
 * Sommeil à partir des nuits notées (coucher, réveil, qualité, réveils) : durées, heures moyennes et régularité.
 * Les heures de coucher sont comptées depuis midi pour que 23 h 30 et 0 h 30 soient proches (pas 23 h d'écart).
 */
export interface SleepNight {
  /** Coucher. */
  start: Date;
  /** Réveil (null : non noté — la nuit n'entre pas dans les durées). */
  end: Date | null;
  quality: number | null;
  awakenings: number | null;
}

export interface SleepSummary {
  nights: number;
  /** Nuits avec heure de réveil (durée connue). */
  complete: number;
  meanDurationMin: number | null;
  /** Coucher moyen, en minutes depuis minuit (0–1439). */
  meanBedtimeMin: number | null;
  meanWakeMin: number | null;
  /** Écart type de l'heure de coucher (minutes) : plus il est petit, plus le coucher est régulier. */
  bedtimeSpreadMin: number | null;
  meanQuality: number | null;
  meanAwakenings: number | null;
}

const minutesOfDay = (d: Date, timeZone: string) => {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d).split(':').map(Number);
  return h! * 60 + m!;
};
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

export function sleepSummary(nights: SleepNight[], timeZone: string): SleepSummary {
  const complete = nights.filter((n) => n.end && n.end > n.start);
  const durations = complete.map((n) => (n.end!.getTime() - n.start.getTime()) / 60_000);
  // Coucher compté depuis midi : 22 h → 600, 1 h → 780.
  const fromNoon = nights.map((n) => (minutesOfDay(n.start, timeZone) - 720 + 1440) % 1440);
  const mBed = mean(fromNoon);
  const spread = mBed === null || fromNoon.length < 2 ? null : Math.sqrt(fromNoon.reduce((a, x) => a + (x - mBed) ** 2, 0) / fromNoon.length);
  const wakes = complete.map((n) => minutesOfDay(n.end!, timeZone));
  const q = nights.map((n) => n.quality).filter((x): x is number => x !== null);
  const aw = nights.map((n) => n.awakenings).filter((x): x is number => x !== null);
  return {
    nights: nights.length,
    complete: complete.length,
    meanDurationMin: mean(durations),
    meanBedtimeMin: mBed === null ? null : Math.round(mBed + 720) % 1440,
    meanWakeMin: wakes.length ? Math.round(mean(wakes)!) : null,
    bedtimeSpreadMin: spread === null ? null : Math.round(spread),
    meanQuality: mean(q),
    meanAwakenings: mean(aw),
  };
}

/** « 7 h 15 » à partir de minutes. */
export function formatDuration(min: number): string {
  const r = Math.round(min);
  return `${Math.floor(r / 60)} h ${String(r % 60).padStart(2, '0')}`;
}
/** « 23 h 30 » à partir de minutes depuis minuit. */
export function formatClock(min: number): string {
  const r = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(r / 60)).padStart(2, '0')} h ${String(r % 60).padStart(2, '0')}`;
}
