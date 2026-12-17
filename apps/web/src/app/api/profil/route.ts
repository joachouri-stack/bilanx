import { cookies } from 'next/headers';
import { COOKIE_SECURE, currentSession, profiles } from '@/lib/server/auth';
import { DEMO_PROFILE_ID, PROFILE_COOKIE } from '@/lib/server/context';

export const dynamic = 'force-dynamic';

/**
 * Requête venue de l'application elle-même. Avec la politique « no-referrer », le navigateur envoie
 * `Origin: null` pour un formulaire : on se fie d'abord à `Sec-Fetch-Site`, puis à l'origine si elle est lisible.
 */
function sameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = request.headers.get('origin');
  if (!origin || origin === 'null') return false;
  try {
    return new URL(origin).host === new URL(request.url).host || origin === process.env.BILANX_APP_URL?.replace(/\/$/, '');
  } catch {
    return false;
  }
}

const go = (path: string) => new Response(null, { status: 303, headers: { Location: path } });

/**
 * Changement du profil affiché (formulaire classique, sans action serveur) : l'adresse ne change pas d'une
 * version à l'autre, donc le changement fonctionne même si la page a été ouverte avant un redéploiement.
 */
export async function POST(request: Request) {
  const s = await currentSession();
  if (!s) return go('/connexion');
  if (!s.mfaPassed) return go(s.mfaEnrolled ? '/mfa' : '/mfa/configuration');
  if (!sameOrigin(request)) return new Response('Origine refusée.', { status: 403 });
  const fd = await request.formData().catch(() => null);
  const raw = fd?.get('profileId');
  const id = typeof raw === 'string' ? raw.trim() : '';
  // Seulement un profil auquel ce compte a accès (ou la démonstration) ; sinon retour à la famille.
  if (!id || (id !== DEMO_PROFILE_ID && !(await profiles().getAccess(s.accountId, id).catch(() => null)))) return go('/famille');
  (await cookies()).set(PROFILE_COOKIE, id, { httpOnly: true, secure: COOKIE_SECURE, sameSite: 'lax', path: '/', maxAge: 30 * 86400 });
  return go('/tableau-de-bord');
}
