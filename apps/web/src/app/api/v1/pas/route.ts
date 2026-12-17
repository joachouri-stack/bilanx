import { ForbiddenError } from '@bilanx/profiles';
import { activity, apiTokens } from '@/lib/server/auth';
import { parseDay, parseSteps } from '@/lib/steps-sync';

export const dynamic = 'force-dynamic';

/**
 * Réception du nombre de pas envoyé par le Raccourci iPhone.
 *   POST /api/v1/pas
 *   Authorization: Bearer bx_…   (clé personnelle créée dans Activité & Pas)
 *   Corps JSON : { "pas": 8450, "date": "2026-11-06" }   (date facultative : aujourd'hui, heure de Paris)
 * Le total d'un jour remplace le précédent (renvoyer le même jour ne crée pas de doublon).
 */
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request) {
  const auth = request.headers.get('authorization') ?? '';
  // Tolérant aux erreurs de copier-coller sur iPhone : « Bearer » en double ou absent, espaces, retours à la ligne, guillemets.
  const token = auth.replace(/["'\s\u00a0\u200b]/g, '').replace(/^(Bearer:?)+/i, '');
  const who = token ? await apiTokens().verify(token, 'steps') : null;
  if (!who) {
    const error = !auth
      ? 'En-tête « Authorization » absent : vérifiez les En-têtes du raccourci (nom exact : Authorization).'
      : !/^bx_[A-Za-z0-9_-]{43}$/.test(token)
        ? `Clé incomplète ou mal copiée : elle doit commencer par « Bearer bx_ » suivi de 43 caractères. Reçu : « ${token.slice(0, 3)}… », ${Math.max(0, token.length - 3)} caractères après le début.`
        : 'Clé inconnue ou révoquée : créez-en une nouvelle dans Activité & Pas.';
    return json({ ok: false, error }, 401);
  }

  if (Number(request.headers.get('content-length') ?? 0) > 10_000) return json({ ok: false, error: 'Requête trop volumineuse.' }, 413);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: 'Corps JSON attendu : { "pas": 8450 }.' }, 400);
  }
  const rawSteps = body?.pas ?? body?.steps;
  // Ce qui a été reçu (tronqué) : aide à corriger le raccourci, renvoyé uniquement à l'expéditeur.
  const seen = `Reçu : « ${String(rawSteps ?? '(rien)').replace(/\s+/g, ' ').slice(0, 80)} ».`;
  const day = parseDay(body?.date);
  if (!day) return json({ ok: false, error: 'Date illisible (format AAAA-MM-JJ).' }, 400);
  // Champ présent mais vide : Santé n'a rien renvoyé (iPhone verrouillé, filtre « Source » sans résultat, accès retiré…).
  // Une donnée absente n'est pas un zéro : rien n'est enregistré, et la réponse explique pourquoi.
  if (typeof rawSteps === 'string' && rawSteps.trim() === '')
    return json({
      ok: true,
      date: day,
      pas: null,
      info: 'Aucun pas reçu (valeur vide) : rien n’est enregistré. Lancez le raccourci iPhone déverrouillé et vérifiez le filtre « Source » et l’accès à Santé.',
    });
  const steps = parseSteps(rawSteps);
  if (steps === null)
    return json({ ok: false, error: `Champ « pas » manquant, illisible ou avec plusieurs valeurs (vérifiez « Grouper par : Jour »). ${seen}` }, 400);
  try {
    const r = await activity().syncDay({ accountId: who.accountId, email: '' }, who.profileId, day, steps);
    if (!r.ok) return json({ ok: false, error: `${r.error} ${seen}` }, 400);
    // Valeur conservée : celle déjà enregistrée si elle était plus haute.
    return json({ ok: true, date: day, pas: r.steps, ...(r.kept ? { info: `Valeur déjà enregistrée plus haute (${r.steps} pas) : conservée.` } : {}) });
  } catch (e) {
    if (e instanceof ForbiddenError) return json({ ok: false, error: 'Ce compte n’a plus le droit de modifier l’activité de ce profil.' }, 403);
    throw e;
  }
}
