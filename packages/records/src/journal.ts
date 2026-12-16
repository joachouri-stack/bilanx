import { validateJournalEntry, type JournalErrors, type JournalInput, type JournalKind, type MealKind } from '@bilanx/domain';
import type { Actor, ProfilesService } from '@bilanx/profiles';

export interface JournalServiceConfig {
  profiles: ProfilesService;
  timeZone?: string;
  now?: () => Date;
}

export interface JournalRow {
  id: string;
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

export function createJournalService(cfg: JournalServiceConfig) {
  const tz = cfg.timeZone ?? 'Europe/Paris';
  const now = cfg.now ?? (() => new Date());
  const P = cfg.profiles;

  async function add(actor: Actor, profileId: string, input: JournalInput): Promise<{ ok: true; id: string } | { ok: false; errors: JournalErrors }> {
    const v = validateJournalEntry(input, now(), tz);
    if (!v.ok) return v;
    const e = v.value;
    return P.withProfileData(actor, profileId, 'journal', 'write', async (tx) => {
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO journal_entry (profile_id, kind, meal_kind, occurred_at, ended_at, description, quantities, carbs_g, intensity, comment,
                                   score, body_location, awakenings, volume_ml, kcal, protein_g, fat_g, fibre_g, created_by, created_at)
        VALUES (${profileId}, ${e.kind}, ${e.mealKind}, ${e.at}, ${e.endedAt}, ${e.description}, ${e.quantities}, ${e.carbsG}, ${e.intensity}, ${e.comment},
                ${e.score}, ${e.bodyLocation}, ${e.awakenings}, ${e.volumeMl}, ${e.kcal}, ${e.proteinG}, ${e.fatG}, ${e.fibreG},
                ${actor.accountId}, ${now()})
        RETURNING id`;
      return { ok: true as const, id: row!.id };
    });
  }

  async function list(actor: Actor, profileId: string, from: Date, to: Date): Promise<JournalRow[]> {
    const rows = await P.withProfileData(actor, profileId, 'journal', 'read', (tx) =>
      tx<{
        id: string; kind: JournalKind; meal_kind: MealKind | null; occurred_at: Date; ended_at: Date | null; description: string | null; quantities: string | null;
        carbs_g: string | null; intensity: number | null; comment: string | null; score: number | null; body_location: string | null; awakenings: number | null;
        volume_ml: number | null; kcal: number | null; protein_g: string | null; fat_g: string | null; fibre_g: string | null;
      }[]>`
        SELECT id, kind, meal_kind, occurred_at, ended_at, description, quantities, carbs_g, intensity, comment,
               score, body_location, awakenings, volume_ml, kcal, protein_g, fat_g, fibre_g
        FROM journal_entry
        WHERE profile_id = ${profileId} AND deleted_at IS NULL AND occurred_at >= ${from} AND occurred_at < ${to}
        ORDER BY occurred_at`,
    );
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      mealKind: r.meal_kind,
      at: r.occurred_at,
      endedAt: r.ended_at,
      description: r.description,
      quantities: r.quantities,
      carbsG: r.carbs_g === null ? null : Number(r.carbs_g),
      intensity: r.intensity,
      comment: r.comment,
      score: r.score,
      bodyLocation: r.body_location,
      awakenings: r.awakenings,
      volumeMl: r.volume_ml,
      kcal: r.kcal,
      proteinG: r.protein_g === null ? null : Number(r.protein_g),
      fatG: r.fat_g === null ? null : Number(r.fat_g),
      fibreG: r.fibre_g === null ? null : Number(r.fibre_g),
    }));
  }

  async function remove(actor: Actor, profileId: string, id: string): Promise<boolean> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
    return P.withProfileData(actor, profileId, 'journal', 'write', async (tx) =>
      (await tx`UPDATE journal_entry SET deleted_at = ${now()} WHERE id = ${id} AND profile_id = ${profileId} AND deleted_at IS NULL RETURNING id`).length > 0,
    );
  }

  /** Objectifs nutritionnels et d'hydratation (tous facultatifs, fixés par la personne). */
  async function goals(actor: Actor, profileId: string): Promise<NutritionGoals> {
    const [r] = await P.withProfileData(actor, profileId, 'journal', 'read', (tx) =>
      tx<{ water_ml: number | null; kcal: number | null; carbs_g: number | null; protein_g: number | null; fat_g: number | null; fibre_g: number | null }[]>`
        SELECT water_ml, kcal, carbs_g, protein_g, fat_g, fibre_g FROM nutrition_goal WHERE profile_id = ${profileId}`,
    );
    return { waterMl: r?.water_ml ?? null, kcal: r?.kcal ?? null, carbsG: r?.carbs_g ?? null, proteinG: r?.protein_g ?? null, fatG: r?.fat_g ?? null, fibreG: r?.fibre_g ?? null };
  }

  async function setGoals(actor: Actor, profileId: string, raw: Record<keyof NutritionGoals, string>): Promise<{ ok: true } | { ok: false; errors: Partial<Record<keyof NutritionGoals, string>> }> {
    const limits: Record<keyof NutritionGoals, [number, number, string]> = {
      waterMl: [100, 10000, 'Eau : entre 100 et 10 000 mL.'],
      kcal: [500, 10000, 'Calories : entre 500 et 10 000.'],
      carbsG: [0, 1000, 'Glucides : entre 0 et 1 000 g.'],
      proteinG: [0, 500, 'Protéines : entre 0 et 500 g.'],
      fatG: [0, 500, 'Lipides : entre 0 et 500 g.'],
      fibreG: [0, 200, 'Fibres : entre 0 et 200 g.'],
    };
    const v = {} as NutritionGoals;
    const errors: Partial<Record<keyof NutritionGoals, string>> = {};
    for (const k of Object.keys(limits) as (keyof NutritionGoals)[]) {
      const t = (raw[k] ?? '').trim().replace(/\s/g, '');
      if (!t) {
        v[k] = null;
        continue;
      }
      const n = Number(t);
      const [min, max, msg] = limits[k];
      if (!Number.isInteger(n) || n < min || n > max) errors[k] = msg;
      else v[k] = n;
    }
    if (Object.keys(errors).length) return { ok: false, errors };
    await P.withProfileData(actor, profileId, 'journal', 'write', (tx) =>
      tx`INSERT INTO nutrition_goal (profile_id, water_ml, kcal, carbs_g, protein_g, fat_g, fibre_g, updated_by, updated_at)
         VALUES (${profileId}, ${v.waterMl}, ${v.kcal}, ${v.carbsG}, ${v.proteinG}, ${v.fatG}, ${v.fibreG}, ${actor.accountId}, ${now()})
         ON CONFLICT (profile_id) DO UPDATE SET water_ml = EXCLUDED.water_ml, kcal = EXCLUDED.kcal, carbs_g = EXCLUDED.carbs_g,
           protein_g = EXCLUDED.protein_g, fat_g = EXCLUDED.fat_g, fibre_g = EXCLUDED.fibre_g, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`,
    );
    return { ok: true };
  }

  return { add, list, remove, goals, setGoals };
}

export interface NutritionGoals {
  waterMl: number | null;
  kcal: number | null;
  carbsG: number | null;
  proteinG: number | null;
  fatG: number | null;
  fibreG: number | null;
}

export type JournalService = ReturnType<typeof createJournalService>;
