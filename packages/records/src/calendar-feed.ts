import { createHash, randomBytes } from 'node:crypto';
import type { Sql } from '@bilanx/db';
import type { Actor, ProfilesService } from '@bilanx/profiles';

/**
 * Abonnement agenda : un lien privé (jeton aléatoire de 256 bits, seule son empreinte SHA-256 est
 * conservée) qu'une application d'agenda lit régulièrement. Un lien actif par compte et par profil ;
 * en créer un nouveau révoque l'ancien. Le contenu est ensuite lu au nom du compte (droits actuels).
 */
export interface CalendarFeedConfig {
  sql: Sql;
  profiles: ProfilesService;
  now?: () => Date;
}

export interface CalendarFeedInfo {
  id: string;
  details: boolean;
  createdAt: Date;
  lastUsedAt: Date | null;
}

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hash = (token: string) => createHash('sha256').update(token).digest();

export function createCalendarFeedService(cfg: CalendarFeedConfig) {
  const { sql, profiles: P } = cfg;
  const now = cfg.now ?? (() => new Date());

  /** Nouveau lien (l'ancien est révoqué). Le jeton n'est renvoyé qu'ici, une seule fois. */
  async function create(actor: Actor, profileId: string, details: boolean): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await P.withProfileData(actor, profileId, 'appointments', 'read', async (tx) => {
      await tx`UPDATE calendar_feed SET revoked_at = ${now()} WHERE account_id = ${actor.accountId} AND profile_id = ${profileId} AND revoked_at IS NULL`;
      await tx`INSERT INTO calendar_feed (account_id, profile_id, token_hash, details, created_at) VALUES (${actor.accountId}, ${profileId}, ${hash(token)}, ${details}, ${now()})`;
    });
    return token;
  }

  async function current(actor: Actor, profileId: string): Promise<CalendarFeedInfo | null> {
    const [r] = await P.withProfileData(actor, profileId, 'appointments', 'read', (tx) =>
      tx<{ id: string; details: boolean; created_at: Date; last_used_at: Date | null }[]>`
        SELECT id, details, created_at, last_used_at FROM calendar_feed
        WHERE account_id = ${actor.accountId} AND profile_id = ${profileId} AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1`,
    );
    return r ? { id: r.id, details: r.details, createdAt: r.created_at, lastUsedAt: r.last_used_at } : null;
  }

  /** Révocation : le lien cesse immédiatement de fonctionner. Possible même sans accès au profil. */
  async function revoke(actor: Pick<Actor, 'accountId'>, profileId: string): Promise<boolean> {
    const r = await sql.begin(async (tx) => {
      await tx`SELECT set_config('app.account_id', ${actor.accountId}, true)`;
      return tx`UPDATE calendar_feed SET revoked_at = ${now()} WHERE account_id = ${actor.accountId} AND profile_id = ${profileId} AND revoked_at IS NULL RETURNING id`;
    });
    return r.length > 0;
  }

  /**
   * Lien présenté par l'agenda → compte, profil et choix « détails ». null si le jeton est invalide,
   * révoqué ou si le compte n'a plus accès aux rendez-vous du profil.
   */
  async function resolve(token: string): Promise<{ accountId: string; profileId: string; details: boolean } | null> {
    if (!TOKEN.test(token)) return null;
    const h = hash(token);
    const [feed] = await sql.begin(async (tx) => {
      await tx`SELECT set_config('app.feed_token_hash', ${h.toString('hex')}, true)`;
      return tx<{ id: string; account_id: string; profile_id: string; details: boolean; last_used_at: Date | null }[]>`
        SELECT id, account_id, profile_id, details, last_used_at FROM calendar_feed WHERE token_hash = ${h} AND revoked_at IS NULL`;
    });
    if (!feed) return null;
    const access = (await P.listProfiles(feed.account_id)).find((a) => a.profileId === feed.profile_id);
    if (!access) return null;
    // Dernière lecture (au plus une écriture par heure), notée au nom du compte.
    if (!feed.last_used_at || now().getTime() - feed.last_used_at.getTime() > 3_600_000) {
      await sql.begin(async (tx) => {
        await tx`SELECT set_config('app.account_id', ${feed.account_id}, true)`;
        await tx`UPDATE calendar_feed SET last_used_at = ${now()} WHERE id = ${feed.id}`;
      });
    }
    return { accountId: feed.account_id, profileId: feed.profile_id, details: feed.details };
  }

  return { create, current, revoke, resolve };
}

export type CalendarFeedService = ReturnType<typeof createCalendarFeedService>;
