import { validateGlucoseEntry, type LibreViewReading, type GlucoseContext, type GlucoseEntryErrors, type GlucoseEntryInput } from '@bilanx/domain';
import type { Actor, ProfilesService } from '@bilanx/profiles';

export interface GlucoseConfig {
  profiles: ProfilesService;
  timeZone?: string;
  now?: () => Date;
}

export interface CapillaryReading {
  at: Date;
  mgdl: number;
  context: GlucoseContext | null;
}

export interface GlucoseSourceInfo {
  type: string;
  label: string;
  status: string;
  lastSyncAt: Date | null;
  lastError: string | null;
  readings: number;
  lastReadingAt: Date | null;
}

/** Glycémies capillaires saisies à la main (le capteur, lui, est importé). */
export function createGlucoseService(cfg: GlucoseConfig) {
  const tz = cfg.timeZone ?? 'Europe/Paris';
  const now = cfg.now ?? (() => new Date());
  const P = cfg.profiles;

  /** Ajoute une mesure ; une mesure à la même minute est remplacée (correction d'une faute de frappe). */
  async function addCapillary(actor: Actor, profileId: string, input: GlucoseEntryInput): Promise<{ ok: true; at: Date } | { ok: false; errors: GlucoseEntryErrors }> {
    const v = validateGlucoseEntry(input, now(), tz);
    if (!v.ok) return v;
    await P.withProfileData(actor, profileId, 'glucose', 'write', (tx) =>
      tx`INSERT INTO glucose_reading (profile_id, measured_at, value_mgdl, kind, context)
         VALUES (${profileId}, ${v.value.at}, ${v.value.mgdl}, 'capillary', ${v.value.context})
         ON CONFLICT (profile_id, kind, measured_at) DO UPDATE SET value_mgdl = EXCLUDED.value_mgdl, context = EXCLUDED.context`,
    );
    return { ok: true, at: v.value.at };
  }

  async function listCapillary(actor: Actor, profileId: string, start: Date, end: Date, limit = 200): Promise<CapillaryReading[]> {
    const rows = await P.withProfileData(actor, profileId, 'glucose', 'read', (tx) =>
      tx<{ measured_at: Date; value_mgdl: string; context: GlucoseContext | null }[]>`
        SELECT measured_at, value_mgdl, context FROM glucose_reading
        WHERE profile_id = ${profileId} AND kind = 'capillary' AND measured_at >= ${start} AND measured_at < ${end}
        ORDER BY measured_at DESC LIMIT ${limit}`,
    );
    return rows.map((r) => ({ at: r.measured_at, mgdl: Number(r.value_mgdl), context: r.context }));
  }

  /**
   * Toutes les mesures du lecteur d'une période, de la plus ancienne à la plus récente
   * (statistiques sur 7 à 90 jours, rapport). Plafonnées à 5 000 par sécurité.
   */
  async function listCapillaryRange(actor: Actor, profileId: string, start: Date, end: Date): Promise<CapillaryReading[]> {
    return (await listCapillary(actor, profileId, start, end, 5000)).reverse();
  }

  /** Dernières mesures capillaires, toutes dates confondues. */
  async function recentCapillary(actor: Actor, profileId: string, limit = 10): Promise<CapillaryReading[]> {
    return listCapillary(actor, profileId, new Date(0), new Date(now().getTime() + 3_600_000), limit);
  }

  async function removeCapillary(actor: Actor, profileId: string, at: Date): Promise<boolean> {
    if (Number.isNaN(at.getTime())) return false;
    const rows = await P.withProfileData(actor, profileId, 'glucose', 'write', (tx) =>
      tx`DELETE FROM glucose_reading WHERE profile_id = ${profileId} AND kind = 'capillary' AND measured_at = ${at} RETURNING measured_at`,
    );
    return rows.length > 0;
  }

  /**
   * Import d'un fichier LibreView déjà relu par la personne. Une mesure du capteur à moins de 5 minutes d'une mesure
   * déjà présente (LibreLinkUp, import précédent) est ignorée, comme une glycémie du lecteur à la même minute :
   * réimporter le même fichier n'ajoute rien. `dryRun` compte sans rien écrire (aperçu).
   */
  async function importLibreView(
    actor: Actor,
    profileId: string,
    readings: readonly LibreViewReading[],
    opts: { dryRun?: boolean; device?: string | null } = {},
  ): Promise<{ sensorNew: number; capillaryNew: number; duplicates: number; future: number }> {
    const limit = now();
    const ok = readings.filter((r) => r.at.getTime() <= limit.getTime() + 60_000);
    return P.withProfileData(actor, profileId, 'glucose', opts.dryRun ? 'read' : 'write', async (tx) => {
      await tx`CREATE TEMP TABLE libreview_in (at timestamptz NOT NULL, v numeric NOT NULL, kind glucose_kind NOT NULL) ON COMMIT DROP`;
      if (ok.length)
        await tx`INSERT INTO libreview_in SELECT * FROM unnest(${ok.map((r) => r.at.toISOString())}::timestamptz[], ${ok.map((r) => r.mgdl)}::numeric[], ${ok.map((r) => r.kind)}::glucose_kind[])`;
      // Doublons dans le fichier lui-même : une seule valeur par minute et par type.
      await tx`DELETE FROM libreview_in a USING libreview_in b WHERE a.kind = b.kind AND a.at = b.at AND a.ctid > b.ctid`;
      const fresh = await tx<{ kind: 'sensor' | 'capillary'; n: number }[]>`
        SELECT i.kind, count(*)::int AS n FROM libreview_in i
        WHERE NOT EXISTS (
          SELECT 1 FROM glucose_reading g WHERE g.profile_id = ${profileId} AND g.kind = i.kind
            AND g.measured_at BETWEEN i.at - (CASE WHEN i.kind = 'sensor' THEN interval '5 minutes' ELSE interval '59 seconds' END)
                                  AND i.at + (CASE WHEN i.kind = 'sensor' THEN interval '5 minutes' ELSE interval '59 seconds' END))
        GROUP BY i.kind`;
      const sensorNew = fresh.find((f) => f.kind === 'sensor')?.n ?? 0;
      const capillaryNew = fresh.find((f) => f.kind === 'capillary')?.n ?? 0;
      const result = { sensorNew, capillaryNew, duplicates: ok.length - sensorNew - capillaryNew, future: readings.length - ok.length };
      if (opts.dryRun || sensorNew + capillaryNew === 0) return result;
      const [src] = await tx<{ id: string }[]>`SELECT id FROM glucose_source WHERE profile_id = ${profileId} AND source_type = 'libreview_import' LIMIT 1`;
      const sourceId =
        src?.id ??
        (
          await tx<{ id: string }[]>`
            INSERT INTO glucose_source (profile_id, source_type, device_label, status, last_sync_at)
            VALUES (${profileId}, 'libreview_import', ${opts.device ? `${opts.device} (fichier LibreView)` : 'Fichier LibreView'}, 'active', ${limit}) RETURNING id`
        )[0]!.id;
      await tx`UPDATE glucose_source SET status = 'active', last_sync_at = ${limit}, last_error = NULL WHERE id = ${sourceId}`;
      const batch = crypto.randomUUID();
      await tx`
        INSERT INTO glucose_reading (profile_id, measured_at, value_mgdl, kind, source_id, import_batch)
        SELECT ${profileId}, i.at, i.v, i.kind, ${sourceId}, ${batch} FROM libreview_in i
        WHERE NOT EXISTS (
          SELECT 1 FROM glucose_reading g WHERE g.profile_id = ${profileId} AND g.kind = i.kind
            AND g.measured_at BETWEEN i.at - (CASE WHEN i.kind = 'sensor' THEN interval '5 minutes' ELSE interval '59 seconds' END)
                                  AND i.at + (CASE WHEN i.kind = 'sensor' THEN interval '5 minutes' ELSE interval '59 seconds' END))
        ON CONFLICT DO NOTHING`;
      return result;
    });
  }

  /** Sources de glycémie du profil (LibreLinkUp, fichiers LibreView…) avec leur dernière mise à jour et leur dernière mesure. */
  async function sources(actor: Actor, profileId: string): Promise<GlucoseSourceInfo[]> {
    const rows = await P.withProfileData(actor, profileId, 'glucose', 'read', (tx) =>
      tx<{ source_type: string; device_label: string; status: string; last_sync_at: Date | null; last_error: string | null; readings: string; last_reading: Date | null }[]>`
        SELECT s.source_type::text, s.device_label, s.status, s.last_sync_at, s.last_error,
          (SELECT count(*) FROM glucose_reading g WHERE g.profile_id = s.profile_id AND g.source_id = s.id) AS readings,
          (SELECT max(measured_at) FROM glucose_reading g WHERE g.profile_id = s.profile_id AND g.source_id = s.id) AS last_reading
        FROM glucose_source s WHERE s.profile_id = ${profileId} ORDER BY s.last_sync_at DESC NULLS LAST`,
    );
    const [manual] = await P.withProfileData(actor, profileId, 'glucose', 'read', (tx) =>
      tx<{ n: string; last: Date | null }[]>`SELECT count(*) AS n, max(measured_at) AS last FROM glucose_reading WHERE profile_id = ${profileId} AND kind = 'capillary' AND source_id IS NULL`,
    );
    const out: GlucoseSourceInfo[] = rows.map((r) => ({
      type: r.source_type,
      label: r.device_label,
      status: r.status,
      lastSyncAt: r.last_sync_at,
      lastError: r.last_error,
      readings: Number(r.readings),
      lastReadingAt: r.last_reading,
    }));
    if (manual && Number(manual.n) > 0)
      out.push({ type: 'manual', label: 'Saisie à la main (lecteur)', status: 'active', lastSyncAt: null, lastError: null, readings: Number(manual.n), lastReadingAt: manual.last });
    return out;
  }

  return { addCapillary, listCapillary, listCapillaryRange, recentCapillary, removeCapillary, importLibreView, sources };
}

export type GlucoseService = ReturnType<typeof createGlucoseService>;
