import { referenceStatus, type ReferenceStatus } from '@bilanx/domain';
import type { AdverseEffectRow, MedicationRow } from '@bilanx/records';
import { medications } from './auth';
import { labResults, type LabRow } from './data';
import { dailySeries } from './insights';
import { moduleAllowed, type AppContext } from './context';

/**
 * Synthèse et préparation de consultation : faits tirés des données enregistrées, rassemblés et
 * triés. Aucune interprétation médicale : la seule comparaison est celle aux valeurs de référence
 * imprimées par le laboratoire (quand il les donne). Rien n'est envoyé à un service externe.
 */

export interface LabFact {
  row: LabRow;
  status: ReferenceStatus;
}

const statusOf = (r: LabRow): ReferenceStatus => (r.value === null ? 'unknown' : referenceStatus(r.value, { low: r.refLow, high: r.refHigh }));

/** Dernier résultat de chaque analyse, avec sa position par rapport aux références du laboratoire. */
export function latestPerAnalyte(rows: LabRow[]): LabFact[] {
  const best = new Map<string, LabRow>();
  for (const r of rows) {
    const cur = best.get(r.analyteCode);
    if (!cur || r.sampledAt > cur.sampledAt) best.set(r.analyteCode, r);
  }
  return [...best.values()].sort((a, b) => b.sampledAt.getTime() - a.sampledAt.getTime()).map((row) => ({ row, status: statusOf(row) }));
}

export interface ConsultationPrep {
  since: Date;
  /** Résultats d'analyses reçus depuis `since`, du plus récent au plus ancien. */
  labs: LabFact[];
  started: MedicationRow[];
  stopped: MedicationRow[];
  effects: (AdverseEffectRow & { medicationName: string | null })[];
  /** Moyennes du ressenti noté (0–10) depuis `since`, avec le nombre de jours notés. */
  feelings: { key: 'pain' | 'mood' | 'energy' | 'fatigue' | 'stress'; mean: number; days: number }[];
  sleep: { meanMin: number; nights: number } | null;
  /** Rubriques non lues faute de droits (dites comme telles, jamais présentées comme vides). */
  unavailable: string[];
}

const dayIso = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(d);

/** Ce qui a changé depuis `since` (dernier rendez-vous de la même spécialité, ou 3 mois). */
export async function consultationPrep(ctx: AppContext, since: Date): Promise<ConsultationPrep> {
  const out: ConsultationPrep = { since, labs: [], started: [], stopped: [], effects: [], feelings: [], sleep: null, unavailable: [] };
  if (ctx.active.kind !== 'real') return out;
  const pid = ctx.active.access.profileId;
  const sinceDay = dayIso(since);
  const days = Math.min(365, Math.max(1, Math.ceil((Date.now() - since.getTime()) / 86_400_000)));
  const jobs: Promise<void>[] = [];
  if (moduleAllowed(ctx.active, 'lab')) {
    jobs.push(
      labResults(ctx).then((rows) => {
        out.labs = rows
          .filter((r) => r.sampledAt >= since)
          .sort((a, b) => b.sampledAt.getTime() - a.sampledAt.getTime())
          .map((row) => ({ row, status: statusOf(row) }));
      }),
    );
  } else out.unavailable.push('analyses');
  if (moduleAllowed(ctx.active, 'medications')) {
    jobs.push(
      (async () => {
        const [{ current, past }, effects] = await Promise.all([medications().list(ctx.user, pid), medications().effects(ctx.user, pid)]);
        const all = [...current, ...past];
        out.started = all.filter((m) => m.startDate && m.startDate >= sinceDay);
        out.stopped = past.filter((m) => m.stoppedOn && m.stoppedOn >= sinceDay);
        const names = new Map(all.map((m) => [m.id, m.name]));
        out.effects = effects.filter((e) => e.occurredOn >= sinceDay).map((e) => ({ ...e, medicationName: e.medicationId ? (names.get(e.medicationId) ?? null) : null }));
      })(),
    );
  } else out.unavailable.push('médicaments');
  if (moduleAllowed(ctx.active, 'journal')) {
    jobs.push(
      (async () => {
        const s = await dailySeries(ctx, days);
        const keep = (m?: Map<string, number>) => [...(m ?? new Map<string, number>())].filter(([d]) => d >= sinceDay).map(([, v]) => v);
        for (const key of ['pain', 'mood', 'energy', 'fatigue', 'stress'] as const) {
          const v = keep(s[key]);
          if (v.length) out.feelings.push({ key, mean: v.reduce((a, b) => a + b, 0) / v.length, days: v.length });
        }
        const sl = keep(s.sleep);
        if (sl.length) out.sleep = { meanMin: sl.reduce((a, b) => a + b, 0) / sl.length, nights: sl.length };
      })(),
    );
  } else out.unavailable.push('journal');
  await Promise.all(jobs);
  return out;
}
