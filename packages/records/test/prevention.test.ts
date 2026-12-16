import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createProfilesService, ForbiddenError, type Actor } from '@bilanx/profiles';
import { setupAuth, TEST_DB, tokenFrom } from '../../auth/test/helpers';
import { createCalendarFeedService, createCarePlansService, createVaccinationsService } from '../src';

describe.skipIf(!TEST_DB)('prévention et abonnement agenda (PostgreSQL réel)', () => {
  let ctx: Awaited<ReturnType<typeof setupAuth>>;
  let profiles: ReturnType<typeof createProfilesService>;
  let vac: ReturnType<typeof createVaccinationsService>;
  let plans: ReturnType<typeof createCarePlansService>;
  let feed: ReturnType<typeof createCalendarFeedService>;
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
    vac = createVaccinationsService({ profiles, now });
    plans = createCarePlansService({ profiles, now });
    feed = createCalendarFeedService({ sql: ctx.sql, profiles, now });
    jo = await createUser('jo@exemple.fr', 'Jo');
    marc = await createUser('marc@exemple.fr', 'Marc');
    pid = (await profiles.listProfiles(jo.accountId))[0]!.profileId;
  });
  afterAll(async () => {
    await ctx?.sql.end();
  });

  it('carnet de vaccination : ajout, correction, suppression, droits', async () => {
    const a = await vac.save(jo, pid, { vaccine: 'Grippe', givenOn: '2026-10-20', nextDue: '2027-10-15', lot: 'AB12' });
    expect(a.ok).toBe(true);
    expect(await vac.save(jo, pid, { vaccine: 'Grippe', givenOn: '2026-12-01' })).toMatchObject({ ok: false });
    // Document d'un autre profil ou inexistant : ignoré.
    const b = await vac.save(jo, pid, { vaccine: 'DTP', givenOn: '2016-03-01', documentId: '00000000-0000-0000-0000-000000000000' });
    expect(b.ok).toBe(true);
    let list = await vac.list(jo, pid);
    expect(list.map((v) => v.vaccine)).toEqual(['Grippe', 'DTP']);
    expect(list[1]!.documentId).toBeNull();
    if (b.ok) expect(await vac.save(jo, pid, { vaccine: 'DTP', givenOn: '2016-03-01', nextDue: '2036-03-01', dose: 'Rappel' }, b.id)).toMatchObject({ ok: true });
    list = await vac.list(jo, pid);
    expect(list[1]).toMatchObject({ dose: 'Rappel', nextDue: '2036-03-01' });
    await expect(vac.list(marc, pid)).rejects.toBeInstanceOf(ForbiddenError);
    if (a.ok) expect(await vac.remove(jo, pid, a.id)).toBe(true);
    expect((await vac.list(jo, pid)).map((v) => v.vaccine)).toEqual(['DTP']);
  });

  it('dépistage : suivi de catégorie « depistage », les suivis existants restent « suivi »', async () => {
    expect(await plans.save(jo, pid, { label: 'Détartrage', everyMonths: 12 })).toMatchObject({ ok: true });
    const d = await plans.save(jo, pid, { label: 'Examen de la peau', everyMonths: 12, category: 'depistage' });
    expect(d.ok).toBe(true);
    // Modifier un dépistage ne le fait pas changer de catégorie.
    if (d.ok) await plans.save(jo, pid, { label: 'Examen de la peau', everyMonths: 24 }, d.id);
    const all = await plans.list(jo, pid);
    expect(all.map((p) => [p.label, p.category])).toEqual([
      ['Détartrage', 'suivi'],
      ['Examen de la peau', 'depistage'],
    ]);
  });

  it('abonnement agenda : jeton à usage de lecture, un seul lien actif, révocable, cloisonné', async () => {
    expect(await feed.current(jo, pid)).toBeNull();
    const t1 = await feed.create(jo, pid, false);
    expect(t1).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await feed.resolve(t1)).toEqual({ accountId: jo.accountId, profileId: pid, details: false });
    expect((await feed.current(jo, pid))?.lastUsedAt).toBeInstanceOf(Date);
    expect(await feed.resolve('x'.repeat(43))).toBeNull();
    expect(await feed.resolve('pas-un-jeton')).toBeNull();
    // Nouveau lien : l'ancien ne marche plus.
    const t2 = await feed.create(jo, pid, true);
    expect(await feed.resolve(t1)).toBeNull();
    expect(await feed.resolve(t2)).toMatchObject({ details: true });
    // Seule l'empreinte est conservée.
    const [raw] = await ctx.sql.begin(async (tx) => {
      await tx`SELECT set_config('app.account_id', ${jo.accountId}, true)`;
      return tx<{ n: number }[]>`SELECT count(*)::int AS n FROM calendar_feed WHERE token_hash::text LIKE ${'%' + t2 + '%'}`;
    });
    expect(raw!.n).toBe(0);
    // Marc : pas d'accès au profil de Jo, ne voit pas ses liens.
    await expect(feed.create(marc, pid, false)).rejects.toBeInstanceOf(ForbiddenError);
    const seen = await ctx.sql.begin(async (tx) => {
      await tx`SELECT set_config('app.account_id', ${marc.accountId}, true)`;
      return tx`SELECT id FROM calendar_feed`;
    });
    expect(seen.length).toBe(0);
    expect(await feed.revoke(jo, pid)).toBe(true);
    expect(await feed.resolve(t2)).toBeNull();
    expect(await feed.current(jo, pid)).toBeNull();
  });
});
