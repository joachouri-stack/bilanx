import { addDays, localDateOf, type LocalDate } from '@bilanx/domain';
import type { JournalRow } from '@bilanx/records';
import { activity, journal } from './auth';
import { glucoseRangeAll } from './data';
import { moduleAllowed, type AppContext } from './context';

const TZ = 'Europe/Paris';
const DAY = 86_400_000;
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });

export type SeriesKey = 'glucose' | 'steps' | 'sleep' | 'pain' | 'mood' | 'energy' | 'fatigue' | 'stress';

/**
 * Séries journalières (« AAAA-MM-JJ » → valeur) du profil réel, calculées sur place à partir des
 * données déjà enregistrées. Un jour sans mesure est ABSENT de la série (jamais compté comme zéro).
 * Seules les rubriques autorisées pour ce profil sont lues.
 */
export async function dailySeries(ctx: AppContext, days: number): Promise<Partial<Record<SeriesKey, Map<string, number>>>> {
  if (ctx.active.kind !== 'real') return {};
  const pid = ctx.active.access.profileId;
  const now = new Date();
  const from = new Date(now.getTime() - days * DAY);
  const out: Partial<Record<SeriesKey, Map<string, number>>> = {};
  const mean = (m: Map<string, number[]>, min = 1) => new Map([...m].filter(([, v]) => v.length >= min).map(([k, v]) => [k, v.reduce((s, x) => s + x, 0) / v.length]));
  const push = (m: Map<string, number[]>, k: string, v: number) => m.set(k, [...(m.get(k) ?? []), v]);

  const jobs: Promise<void>[] = [];
  if (moduleAllowed(ctx.active, 'glucose')) {
    jobs.push(
      (async () => {
        const toLd = (d: Date): LocalDate => localDateOf(d, TZ);
        const readings = await glucoseRangeAll(ctx, toLd(from), addDays(toLd(now), 0), now);
        const byDay = new Map<string, number[]>();
        for (const r of readings) push(byDay, dayKey.format(r.at), r.mgdl);
        // Au moins 3 mesures dans la journée pour qu'une moyenne ait un sens.
        out.glucose = mean(byDay, 3);
      })(),
    );
  }
  if (moduleAllowed(ctx.active, 'activity')) {
    jobs.push(
      (async () => {
        const steps = await activity().daily(ctx.user, pid, dayKey.format(from), dayKey.format(now));
        out.steps = new Map([...steps].filter(([, v]) => v > 0));
      })(),
    );
  }
  if (moduleAllowed(ctx.active, 'journal')) {
    jobs.push(
      (async () => {
        const rows: JournalRow[] = await journal().list(ctx.user, pid, new Date(from.getTime() - DAY), now);
        const sleep = new Map<string, number[]>();
        const scores: Record<'pain' | 'mood' | 'energy' | 'fatigue' | 'stress', Map<string, number[]>> = {
          pain: new Map(),
          mood: new Map(),
          energy: new Map(),
          fatigue: new Map(),
          stress: new Map(),
        };
        for (const r of rows) {
          if (r.kind === 'sleep' && r.endedAt) {
            const min = (r.endedAt.getTime() - r.at.getTime()) / 60_000;
            // Nuit rattachée au jour du réveil ; durées invraisemblables ignorées.
            if (min >= 60 && min <= 16 * 60) push(sleep, dayKey.format(r.endedAt), min);
          } else if (r.kind in scores && r.score !== null) {
            push(scores[r.kind as keyof typeof scores], dayKey.format(r.at), r.score);
          }
        }
        out.sleep = new Map([...sleep].map(([k, v]) => [k, v.reduce((s, x) => s + x, 0)]));
        for (const k of Object.keys(scores) as (keyof typeof scores)[]) out[k] = mean(scores[k]);
      })(),
    );
  }
  await Promise.all(jobs);
  return out;
}
