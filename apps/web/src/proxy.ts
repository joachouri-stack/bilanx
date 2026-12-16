import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Fichiers publics de l'application installable, sans aucune donnée : le navigateur les télécharge
 * SANS identifiants (manifeste, icônes, service worker) ; protégés, l'installation échouerait.
 */
const PUBLIC_FILES = new Set(['/api/sante', '/manifest.webmanifest', '/sw.js', '/hors-ligne.html', '/icon.svg']);
/** Réception des envois automatiques (Raccourci iPhone) : protégée par sa propre clé personnelle, pas par le mot de passe du site. */
const OWN_AUTH = new Set(['/api/v1/pas']);

/**
 * Protection optionnelle de tout le site par mot de passe (authentification HTTP « Basic »),
 * utile pour un site de démonstration : définir BILANX_BASIC_AUTH="utilisateur:motdepasse".
 * Sans cette variable, rien n'est bloqué. Le contrôle de santé reste accessible à l'hébergeur, ainsi que les
 * fichiers publics de l'application installable (`PUBLIC_FILES`).
 *
 * Une fois le mot de passe accepté, un cookie de passage (un an) évite de le redemander à chaque ouverture
 * (Safari et l'application installée l'oublient sinon). Il est dérivé du mot de passe et de BILANX_SECRET_KEY :
 * changer le mot de passe de démonstration invalide tous les cookies existants.
 */
const SECURE = process.env.NODE_ENV === 'production' && !(process.env.BILANX_APP_URL ?? '').startsWith('http://');
const PASS_COOKIE = SECURE ? '__Host-bilanx_demo' : 'bilanx_demo';
const PASS_MAX_AGE = 365 * 86400;

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function demoPass(expected: string, secret = process.env.BILANX_SECRET_KEY ?? ''): string {
  return createHmac('sha256', `bilanx-demo:${secret}`).update(expected).digest('base64url');
}

/**
 * Content-Security-Policy (protection supplémentaire contre l'injection de script) :
 * - scripts : seulement ceux de l'application, signés par un jeton à usage unique (nonce) que Next.js
 *   applique à ses propres scripts ; aucun script en ligne ni venu d'un autre site ;
 * - images, polices, connexions, cadres : uniquement le site lui-même (les documents s'ouvrent dans un cadre du site) ;
 * - formulaires : envoyés seulement au site ; la page ne peut être affichée dans le cadre d'un autre site.
 * Les fichiers servis tels quels (documents, rapports PDF, API) gardent leurs propres en-têtes.
 */
function contentSecurityPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV !== 'production';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** Suite normale de la requête, avec la politique de sécurité sur les pages (pas sur les fichiers et l'API). */
function pass(request: NextRequest): NextResponse {
  const path = request.nextUrl.pathname;
  if (path.startsWith('/api/') || /^\/partage\/[^/]+\/rapport$/.test(path) || PUBLIC_FILES.has(path) || path.startsWith('/icons/')) return NextResponse.next();
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = contentSecurityPolicy(nonce);
  // Next.js lit le nonce dans l'en-tête de la requête et l'applique à ses scripts.
  const headers = new Headers(request.headers);
  headers.set('content-security-policy', policy);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy', policy);
  return res;
}

export function proxy(request: NextRequest) {
  const expected = process.env.BILANX_BASIC_AUTH;
  const path = request.nextUrl.pathname;
  // Les routes à authentification propre (jeton) passent : une application d'agenda ne sait pas saisir le mot de passe de démonstration.
  if (!expected || PUBLIC_FILES.has(path) || OWN_AUTH.has(path) || path.startsWith('/api/agenda/') || path.startsWith('/icons/')) return pass(request);
  const passCookie = demoPass(expected);
  const cookie = request.cookies.get(PASS_COOKIE)?.value ?? '';
  if (cookie && same(cookie, passCookie)) return pass(request);
  const header = request.headers.get('authorization') ?? '';
  const given = header.startsWith('Basic ') ? Buffer.from(header.slice(6), 'base64').toString('utf8') : '';
  if (same(given, expected)) {
    const res = pass(request);
    res.cookies.set(PASS_COOKIE, passCookie, { httpOnly: true, secure: SECURE, sameSite: 'lax', path: '/', maxAge: PASS_MAX_AGE });
    return res;
  }
  return new NextResponse('Accès réservé.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="BILANX (démonstration)", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
