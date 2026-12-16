import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createProfilesService, ForbiddenError, type Actor } from '@bilanx/profiles';
import { setupAuth, TEST_DB, tokenFrom } from '../../auth/test/helpers';
import { createVitalsService } from '../src';

describe.skipIf(!TEST_DB)('indicateurs de santé (PostgreSQL réel)', () => {
  let ctx: Awaited<ReturnType<typeof setupAuth>>;
  let profiles: ReturnType<typeof createProfilesService>;
  let v: ReturnType<typeof createVitalsService>;
  let jo: Actor, marc: Actor;
  let pid = '';

  async function createUser(email: string, name: string): Promise<Actor> {
    await ctx.auth.signUp({ email, password: 'cheval-agrafe-batterie', displayName: name, acceptHealthProcessing: true, acceptAiExtraction: false });
    await ctx.auth.verifyEmail(tokenFrom(ctx.mailer.last(email)?.text));
    const [a] = await ctx.sql<{ id: string }[]>`SELECT id FROM account WHERE email = ${email}`;
    return { accountId: a!.id, email, displayName: name };
  }
  beforeAll(async () => {
    ctx = await setupAuth(); // 4 nov. 2026
    const now = () => new Date(ctx.clock.t);
    profiles = createProfilesService({ sql: ctx.sql, mailer: ctx.mailer, appUrl: 'https://bilanx.test', now });
    v = createVitalsService({ profiles, now });
    jo = await createUser('jo@exemple.fr', 'Jo');
    marc = await createUser('marc@exemple.fr', 'Marc');
    pid = (await profiles.listProfiles(jo.accountId))[0]!.profileId;
  });
  afterAll(async () => {
    await ctx?.sql.end();
  });

  it('enregistre, liste, dernière valeur par type ; erreurs de saisie refusées', async () => {
    const at = new Date('2026-11-04T07:30:00Z');
    expect(await v.add(jo, pid, 'blood_pressure', { value: '128', value2: '82', measuredAt: at })).toMatchObject({ ok: true });
    expect(await v.add(jo, pid, 'heart_rate', { value: '64', measuredAt: at })).toMatchObject({ ok: true });
    expect(await v.add(jo, pid, 'temperature', { value: '37,2', measuredAt: new Date('2026-11-03T20:00:00Z') })).toMatchObject({ ok: true });
    expect(await v.add(jo, pid, 'spo2', { value: '140', measuredAt: at })).toMatchObject({ ok: false });
    const latest = await v.latest(jo, pid);
    expect(latest.blood_pressure).toMatchObject({ value: 128, value2: 82, unit: 'mmHg', source: 'manual' });
    expect(latest.temperature?.value).toBe(37.2);
    expect((await v.list(jo, pid, { kind: 'heart_rate' })).length).toBe(1);
  });

  it('pas de doublon : même type, même instant, même source → remplacée', async () => {
    const at = new Date('2026-11-04T07:30:00Z');
    await v.add(jo, pid, 'heart_rate', { value: '66', measuredAt: at }, 'ios_shortcut', 'hk-1');
    await v.add(jo, pid, 'heart_rate', { value: '67', measuredAt: at }, 'ios_shortcut', 'hk-1');
    const hr = await v.list(jo, pid, { kind: 'heart_rate' });
    expect(hr.map((r) => [r.value, r.source]).sort()).toEqual([
      [64, 'manual'],
      [67, 'ios_shortcut'],
    ]);
  });

  it('suppression logique ; droits : sans accès refusé, lecture seule ne peut pas écrire', async () => {
    const [t] = await v.list(jo, pid, { kind: 'temperature' });
    expect(await v.remove(jo, pid, t!.id)).toBe(true);
    expect(await v.list(jo, pid, { kind: 'temperature' })).toEqual([]);
    // Conservée en base, seulement masquée (lecture au nom de Jo : la RLS s'applique aussi aux tests).
    const [row] = await ctx.sql.begin(async (tx) => {
      await tx`SELECT set_config('app.account_id', ${jo.accountId}, true)`;
      return tx<{ deleted_at: Date | null }[]>`SELECT deleted_at FROM vital_measure WHERE id = ${t!.id}`;
    });
    expect(row!.deleted_at).not.toBeNull();

    await expect(v.list(marc, pid)).rejects.toBeInstanceOf(ForbiddenError);
    // Accès « Activité » seulement : pas les indicateurs (module distinct).
    await profiles.invite(jo, pid, { email: 'marc@exemple.fr', role: 'caregiver', permissions: { activity: 'read', vitals: 'read' } });
    await profiles.respondToInvitation(marc, tokenFrom(ctx.mailer.last('marc@exemple.fr')?.text), true);
    expect((await v.list(marc, pid)).length).toBe(3);
    await expect(v.add(marc, pid, 'heart_rate', { value: '70', measuredAt: new Date('2026-11-04T08:00:00Z') })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
