import { validateVaccination, type VaccinationErrors, type VaccinationInput } from '@bilanx/domain';
import type { TransactionSql } from '@bilanx/db';
import type { Actor, ProfilesService } from '@bilanx/profiles';

/** Carnet de vaccination d'un profil (mêmes droits que les rendez-vous et les suivis). */
export interface VaccinationsConfig {
  profiles: ProfilesService;
  timeZone?: string;
  now?: () => Date;
}

export interface VaccinationRow {
  id: string;
  vaccine: string;
  givenOn: string;
  dose: string | null;
  lot: string | null;
  note: string | null;
  /** Prochain rappel saisi par la personne (jamais calculé). */
  nextDue: string | null;
  remindDays: number;
  documentId: string | null;
}

const UUID = /^[0-9a-f-]{36}$/i;

/** Doses du profil, de la plus récente à la plus ancienne (transaction déjà ouverte au nom d'un compte). */
export async function loadVaccinations(tx: TransactionSql, profileId: string): Promise<VaccinationRow[]> {
  const rows = await tx<
    { id: string; vaccine: string; given_on: string; dose: string | null; lot: string | null; note: string | null; next_due: string | null; remind_days: number; document_id: string | null }[]
  >`SELECT id, vaccine, to_char(given_on, 'YYYY-MM-DD') AS given_on, dose, lot, note, to_char(next_due, 'YYYY-MM-DD') AS next_due, remind_days, document_id
    FROM vaccination WHERE profile_id = ${profileId} AND deleted_at IS NULL ORDER BY given_on DESC, created_at DESC`;
  return rows.map((r) => ({
    id: r.id,
    vaccine: r.vaccine,
    givenOn: r.given_on,
    dose: r.dose,
    lot: r.lot,
    note: r.note,
    nextDue: r.next_due,
    remindDays: r.remind_days,
    documentId: r.document_id,
  }));
}

export function createVaccinationsService(cfg: VaccinationsConfig) {
  const tz = cfg.timeZone ?? 'Europe/Paris';
  const now = cfg.now ?? (() => new Date());
  const P = cfg.profiles;
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now());

  async function list(actor: Actor, profileId: string): Promise<VaccinationRow[]> {
    return P.withProfileData(actor, profileId, 'appointments', 'read', (tx) => loadVaccinations(tx, profileId));
  }

  async function save(
    actor: Actor,
    profileId: string,
    input: VaccinationInput,
    id?: string,
  ): Promise<{ ok: true; id: string } | { ok: false; errors: VaccinationErrors }> {
    const v = validateVaccination(input, today());
    if (!v.ok) return v;
    const c = v.value;
    return P.withProfileData(actor, profileId, 'appointments', 'write', async (tx) => {
      // Document lié : seulement un document de ce profil (sinon ignoré, sans erreur ni fuite).
      let documentId = c.documentId;
      if (documentId) {
        const [d] = await tx<{ id: string }[]>`SELECT id FROM document WHERE id = ${documentId} AND profile_id = ${profileId} AND deleted_at IS NULL`.catch(() => []);
        if (!d) documentId = null;
      }
      if (id) {
        if (!UUID.test(id)) return { ok: false as const, errors: { vaccine: 'Vaccination introuvable.' } };
        const r = await tx<{ id: string }[]>`
          UPDATE vaccination SET vaccine = ${c.vaccine}, given_on = ${c.givenOn}, dose = ${c.dose}, lot = ${c.lot}, note = ${c.note},
                 next_due = ${c.nextDue}, remind_days = ${c.remindDays}, document_id = ${documentId}, updated_at = ${now()}
          WHERE id = ${id} AND profile_id = ${profileId} AND deleted_at IS NULL RETURNING id`;
        return r.length ? { ok: true as const, id } : { ok: false as const, errors: { vaccine: 'Vaccination introuvable.' } };
      }
      const [r] = await tx<{ id: string }[]>`
        INSERT INTO vaccination (profile_id, vaccine, given_on, dose, lot, note, next_due, remind_days, document_id, created_by, created_at)
        VALUES (${profileId}, ${c.vaccine}, ${c.givenOn}, ${c.dose}, ${c.lot}, ${c.note}, ${c.nextDue}, ${c.remindDays}, ${documentId}, ${actor.accountId}, ${now()})
        RETURNING id`;
      return { ok: true as const, id: r!.id };
    });
  }

  async function remove(actor: Actor, profileId: string, id: string): Promise<boolean> {
    if (!UUID.test(id)) return false;
    const r = await P.withProfileData(actor, profileId, 'appointments', 'write', (tx) =>
      tx`UPDATE vaccination SET deleted_at = ${now()} WHERE id = ${id} AND profile_id = ${profileId} AND deleted_at IS NULL RETURNING id`,
    );
    return r.length > 0;
  }

  return { list, save, remove };
}

export type VaccinationsService = ReturnType<typeof createVaccinationsService>;
