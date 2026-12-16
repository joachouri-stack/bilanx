/**
 * Source unique des données affichées : profil de démonstration (fictif,
 * généré) ou profil réel (PostgreSQL, sous Row-Level Security, accès journalisé).
 */
import type { GlucoseContext, GlucoseReading, LocalDate } from '@bilanx/domain';
import { isLabQualitative, type LabQualitative } from '@bilanx/domain';
import { addDays, dayBounds } from '@bilanx/domain';
import { DEMO_LAB_RESULTS, DEMO_TIMEZONE, demoDay, demoSensorRange, type DemoEvent } from '@/lib/demo-data';
import { glucose as glucoseRecords, insulin, journal, profiles } from './auth';
import { JOURNAL_KINDS, MEAL_KINDS, SCORE_SCALES } from '@bilanx/domain';
import type { CapillaryReading, JournalRow } from '@bilanx/records';
import { canAccess } from '@bilanx/profiles';
import type { AppContext } from './context';

export interface LabRow {
  /** Identifiant en base (absent pour la démonstration). */
  id: string | null;
  analyteCode: string;
  comparator: string | null;
  note: string | null;
  /** Null pour un résultat seulement qualitatif (sérologie « Négatif » sans index). */
  value: number | null;
  /** Conclusion du laboratoire pour les sérologies. */
  qualitative: LabQualitative | null;
  /** Chaîne vide quand il n'y a pas de valeur chiffrée. */
  unit: string;
  sampledAt: Date;
  refLow: number | null;
  refHigh: number | null;
  laboratory: string | null;
  source: 'document' | 'manual' | 'demo';
  /** Document d'où vient le résultat (bilan lu puis validé), sinon null. */
  documentId?: string | null;
}

/** Résultat chiffré (exclut les sérologies rendues seulement « positif / négatif »). */
export type NumericLabRow = LabRow & { value: number };
export const isNumericLab = (r: LabRow): r is NumericLabRow => r.value !== null;

export interface GlucoseDay {
  sensor: GlucoseReading[];
  capillary: GlucoseReading[];
  events: DemoEvent[];
}

export const TIMEZONE = DEMO_TIMEZONE;

export async function labResults(ctx: AppContext, analyteCode?: string): Promise<LabRow[]> {
  if (ctx.active.kind === 'demo') {
    return DEMO_LAB_RESULTS.filter((r) => !analyteCode || r.analyteCode === analyteCode).map((r) => ({
      id: null,
      comparator: null,
      note: null,
      qualitative: null,
      analyteCode: r.analyteCode,
      value: r.value,
      unit: r.unit,
      sampledAt: r.sampledAt,
      refLow: r.refLow ?? null,
      refHigh: r.refHigh ?? null,
      laboratory: r.laboratory,
      source: 'demo',
    }));
  }
  const profileId = ctx.active.access.profileId;
  const rows = await profiles().withProfileData(ctx.user, profileId, 'lab', 'read', (tx) =>
    tx<{ id: string; analyte_code: string; value: string | null; unit: string; sampled_at: Date; ref_low: string | null; ref_high: string | null; laboratory: string | null; source_type: string; comparator: string | null; note: string | null; qualitative: string | null; document_id: string | null }[]>`
      SELECT id, analyte_code, value, unit, sampled_at, ref_low, ref_high, laboratory, source_type, comparator, note, qualitative, document_id
      FROM lab_result
      WHERE profile_id = ${profileId} AND deleted_at IS NULL ${analyteCode ? tx`AND analyte_code = ${analyteCode}` : tx``}
      ORDER BY sampled_at`,
  );
  return rows.map((r) => ({
    id: r.id,
    comparator: r.comparator,
    note: r.note,
    analyteCode: r.analyte_code,
    value: r.value === null ? null : Number(r.value),
    qualitative: isLabQualitative(r.qualitative) ? r.qualitative : null,
    unit: r.unit,
    sampledAt: r.sampled_at,
    documentId: r.document_id,
    refLow: r.ref_low === null ? null : Number(r.ref_low),
    refHigh: r.ref_high === null ? null : Number(r.ref_high),
    laboratory: r.laboratory,
    source: r.source_type === 'document_extraction' ? 'document' : 'manual',
  }));
}

async function glucoseBetween(ctx: AppContext, start: Date, end: Date): Promise<GlucoseReading[]> {
  if (ctx.active.kind !== 'real') return [];
  const profileId = ctx.active.access.profileId;
  const rows = await profiles().withProfileData(ctx.user, profileId, 'glucose', 'read', (tx) =>
    tx<{ measured_at: Date; value_mgdl: string; kind: 'sensor' | 'capillary' | 'lab' }[]>`
      SELECT measured_at, value_mgdl, kind FROM glucose_reading
      WHERE profile_id = ${profileId} AND measured_at >= ${start} AND measured_at < ${end} AND kind IN ('sensor', 'capillary')
      ORDER BY measured_at`,
  );
  return rows.map((r) => ({ at: r.measured_at, mgdl: Number(r.value_mgdl), kind: r.kind }));
}

export async function glucoseDay(ctx: AppContext, day: LocalDate, now: Date): Promise<GlucoseDay> {
  if (ctx.active.kind === 'demo') return demoDay(day, now);
  const { start, end } = dayBounds(day, TIMEZONE);
  const all = await glucoseBetween(ctx, start, end);
  // Injections notées ce jour-là (si l'accès au module Insuline est accordé), sur leur propre piste.
  const access = ctx.active.access;
  const events: DemoEvent[] = canAccess(access.role, access.permissions, 'insulin', 'read')
    ? (await insulin().listDoses(ctx.user, access.profileId, start, end))
        .filter((d) => d.status === 'taken')
        .map((d) => ({
          at: d.at,
          kind: 'injection' as const,
          label: d.productName,
          detail: `${String(d.units).replace('.', ',')} U — effectuée (saisie manuelle)`,
          units: d.units,
        }))
    : [];
  if (canAccess(access.role, access.permissions, 'journal', 'read'))
    events.push(...(await journal().list(ctx.user, access.profileId, start, end)).map(journalToEvent));
  events.sort((a, b) => a.at.getTime() - b.at.getTime());
  return { sensor: all.filter((r) => r.kind === 'sensor'), capillary: all.filter((r) => r.kind === 'capillary'), events };
}

export async function sensorRange(ctx: AppContext, from: LocalDate, to: LocalDate, now: Date): Promise<GlucoseReading[]> {
  if (ctx.active.kind === 'demo') return demoSensorRange(from, to, now);
  const all = await glucoseBetween(ctx, dayBounds(from, TIMEZONE).start, dayBounds(addDays(to, 1), TIMEZONE).start);
  return all.filter((r) => r.kind === 'sensor');
}

/** Détails du journal de santé en mots : « 6/10 », « bas du dos », « 2 réveils », « 250 mL », « 550 kcal (indiquées) »… */
export function journalDetails(r: JournalRow): string[] {
  const g = (n: number) => String(n).replace('.', ',');
  return [
    r.score !== null ? `${SCORE_SCALES[r.kind]?.label ?? 'Niveau'} ${r.score}/10` : null,
    r.bodyLocation,
    r.awakenings !== null ? `${r.awakenings} réveil${r.awakenings > 1 ? 's' : ''}` : null,
    r.volumeMl !== null ? `${r.volumeMl.toLocaleString('fr-FR')} mL` : null,
    r.kcal !== null ? `${r.kcal} kcal` : null,
    r.proteinG !== null ? `${g(r.proteinG)} g de protéines` : null,
    r.fatG !== null ? `${g(r.fatG)} g de lipides` : null,
    r.fibreG !== null ? `${g(r.fibreG)} g de fibres` : null,
  ].filter((x): x is string => !!x);
}

/** Entrée du journal → événement affiché sur la courbe (libellé et détail lisibles). */
export function journalToEvent(r: JournalRow): DemoEvent {
  const label = r.kind === 'meal' && r.mealKind ? MEAL_KINDS[r.mealKind] : JOURNAL_KINDS[r.kind].label;
  const parts = [r.description, r.carbsG !== null ? `${String(r.carbsG).replace('.', ',')} g de glucides (indiqués)` : null, r.intensity ? `intensité ${r.intensity}/5` : null, ...journalDetails(r), r.comment];
  // Les nouveaux types du journal de santé (douleur, humeur…) s'affichent sur la courbe comme « autre événement ».
  const kind: DemoEvent['kind'] = ['pain', 'mood', 'energy', 'fatigue', 'hydration'].includes(r.kind) ? 'other' : (r.kind as DemoEvent['kind']);
  return { at: r.at, kind, label, detail: parts.filter(Boolean).join(' · ') };
}

/** Toutes les mesures (capteur et capillaires) d'une période, pour le rapport. */
export async function glucoseRangeAll(ctx: AppContext, from: LocalDate, to: LocalDate, now: Date): Promise<GlucoseReading[]> {
  if (ctx.active.kind === 'demo') {
    const out: GlucoseReading[] = [];
    for (let d = from; d.year * 10000 + d.month * 100 + d.day <= to.year * 10000 + to.month * 100 + to.day; d = addDays(d, 1)) {
      const day = demoDay(d, now);
      out.push(...day.sensor, ...day.capillary);
    }
    return out;
  }
  return glucoseBetween(ctx, dayBounds(from, TIMEZONE).start, dayBounds(addDays(to, 1), TIMEZONE).start);
}

/** Moment (fictif) attribué aux glycémies du lecteur de la démonstration, selon l'heure. */
const DEMO_HOUR = new Intl.DateTimeFormat('fr-FR', { timeZone: DEMO_TIMEZONE, hour: '2-digit', hourCycle: 'h23' });
const demoMeterContext = (at: Date): GlucoseContext => (Number(DEMO_HOUR.format(at)) < 10 ? 'fasting' : 'before_meal');

/**
 * Glycémies du LECTEUR (au bout du doigt, saisies à la main) du jour `from` au jour `to` inclus,
 * de la plus ancienne à la plus récente, avec leur moment (à jeun, après un repas…).
 */
export async function meterRange(ctx: AppContext, from: LocalDate, to: LocalDate, now: Date): Promise<CapillaryReading[]> {
  if (ctx.active.kind === 'demo') {
    const out: CapillaryReading[] = [];
    for (let d = from; d.year * 10000 + d.month * 100 + d.day <= to.year * 10000 + to.month * 100 + to.day; d = addDays(d, 1))
      out.push(...demoDay(d, now).capillary.map((r) => ({ at: r.at, mgdl: r.mgdl, context: demoMeterContext(r.at) })));
    return out;
  }
  return glucoseRecords().listCapillaryRange(ctx.user, ctx.active.access.profileId, dayBounds(from, TIMEZONE).start, dayBounds(addDays(to, 1), TIMEZONE).start);
}

/** Vrai si le profil a au moins une mesure du capteur depuis `since` (requête légère, sans les valeurs). */
export async function hasSensorSince(ctx: AppContext, since: Date): Promise<boolean> {
  if (ctx.active.kind === 'demo') return true;
  const profileId = ctx.active.access.profileId;
  const rows = await profiles().withProfileData(ctx.user, profileId, 'glucose', 'read', (tx) =>
    tx`SELECT 1 FROM glucose_reading WHERE profile_id = ${profileId} AND kind = 'sensor' AND measured_at >= ${since} LIMIT 1`,
  );
  return rows.length > 0;
}
