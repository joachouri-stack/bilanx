import { validateVital, type VitalErrors, type VitalInput, type VitalKind } from '@bilanx/domain';
import type { Actor, ProfilesService } from '@bilanx/profiles';

/** Indicateurs de santé ponctuels d'un profil (module de droits « vitals »). */
export interface VitalsConfig {
  profiles: ProfilesService;
  now?: () => Date;
}

export type VitalSource = 'manual' | 'ios_shortcut' | 'healthkit' | 'health_connect';

export interface VitalRow {
  id: string;
  kind: VitalKind;
  value: number;
  value2: number | null;
  unit: string;
  measuredAt: Date;
  source: string;
  note: string | null;
}

const UUID = /^[0-9a-f-]{36}$/i;
type Row = { id: string; kind: VitalKind; value: string; value2: string | null; unit: string; measured_at: Date; source_type: string; note: string | null };
const toRow = (r: Row): VitalRow => ({
  id: r.id,
  kind: r.kind,
  value: Number(r.value),
  value2: r.value2 === null ? null : Number(r.value2),
  unit: r.unit,
  measuredAt: r.measured_at,
  source: r.source_type,
  note: r.note,
});

export function createVitalsService(cfg: VitalsConfig) {
  const now = cfg.now ?? (() => new Date());
  const P = cfg.profiles;

  /**
   * Enregistre une mesure. Même type, même instant, même source : la mesure est remplacée (pas de doublon
   * quand une synchronisation est rejouée).
   */
  async function add(
    actor: Actor,
    profileId: string,
    kind: string,
    input: VitalInput,
    source: VitalSource = 'manual',
    sourceRef: string | null = null,
  ): Promise<{ ok: true; id: string } | { ok: false; errors: VitalErrors }> {
    const v = validateVital(kind, input, now());
    if (!v.ok) return v;
    const m = v.value;
    return P.withProfileData(actor, profileId, 'vitals', 'write', async (tx) => {
      const [r] = await tx<{ id: string }[]>`
        INSERT INTO vital_measure (profile_id, kind, value, value2, unit, measured_at, source_type, source_ref, note, created_by, created_at)
        VALUES (${profileId}, ${m.kind}, ${m.value}, ${m.value2}, ${m.unit}, ${m.measuredAt}, ${source}, ${sourceRef}, ${m.note}, ${actor.accountId}, ${now()})
        ON CONFLICT (profile_id, kind, measured_at, source_type) WHERE deleted_at IS NULL
        DO UPDATE SET value = EXCLUDED.value, value2 = EXCLUDED.value2, note = COALESCE(EXCLUDED.note, vital_measure.note), source_ref = EXCLUDED.source_ref
        RETURNING id`;
      return { ok: true as const, id: r!.id };
    });
  }

  /** Mesures d'un type (ou de tous), de la plus récente à la plus ancienne. */
  async function list(actor: Actor, profileId: string, opts: { kind?: VitalKind; from?: Date; to?: Date; limit?: number } = {}): Promise<VitalRow[]> {
    const rows = await P.withProfileData(actor, profileId, 'vitals', 'read', (tx) =>
      tx<Row[]>`
        SELECT id, kind, value, value2, unit, measured_at, source_type, note FROM vital_measure
        WHERE profile_id = ${profileId} AND deleted_at IS NULL
          AND (${opts.kind ?? null}::text IS NULL OR kind = ${opts.kind ?? null})
          AND (${opts.from ?? null}::timestamptz IS NULL OR measured_at >= ${opts.from ?? null})
          AND (${opts.to ?? null}::timestamptz IS NULL OR measured_at <= ${opts.to ?? null})
        ORDER BY measured_at DESC LIMIT ${Math.min(opts.limit ?? 5000, 20000)}`,
    );
    return rows.map(toRow);
  }

  /** Dernière mesure de chaque type. */
  async function latest(actor: Actor, profileId: string): Promise<Partial<Record<VitalKind, VitalRow>>> {
    const rows = await P.withProfileData(actor, profileId, 'vitals', 'read', (tx) =>
      tx<Row[]>`
        SELECT DISTINCT ON (kind) id, kind, value, value2, unit, measured_at, source_type, note FROM vital_measure
        WHERE profile_id = ${profileId} AND deleted_at IS NULL ORDER BY kind, measured_at DESC`,
    );
    return Object.fromEntries(rows.map((r) => [r.kind, toRow(r)]));
  }

  async function remove(actor: Actor, profileId: string, id: string): Promise<boolean> {
    if (!UUID.test(id)) return false;
    const r = await P.withProfileData(actor, profileId, 'vitals', 'write', (tx) =>
      tx`UPDATE vital_measure SET deleted_at = ${now()} WHERE id = ${id} AND profile_id = ${profileId} AND deleted_at IS NULL RETURNING id`,
    );
    return r.length > 0;
  }

  return { add, list, latest, remove };
}

export type VitalsService = ReturnType<typeof createVitalsService>;
