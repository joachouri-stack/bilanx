import { buildIcsFeed, latestByVaccine, pickupsBetween, shiftDays, type IcsFeedEvent } from '@bilanx/domain';
import { ForbiddenError } from '@bilanx/profiles';
import { appointments, calendarFeed, carePlans, medications, profiles, vaccinations } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

const NOT_FOUND = () => new Response('Lien d’agenda inconnu ou révoqué.', { status: 404, headers: { 'Cache-Control': 'no-store' } });

/**
 * Abonnement agenda (lien privé, lu régulièrement par l'application d'agenda du téléphone).
 * Contenu : rendez-vous (un an en arrière, tous ceux à venir), échéances des suivis et dépistages
 * sans rendez-vous pris, prochains rappels de vaccin saisis, récupérations de médicaments à la pharmacie
 * (un mois en arrière, six mois à venir). Par défaut, titres neutres
 * (« Rendez-vous médical ») : les détails ne sont inclus que si la personne l'a choisi.
 * Lu au nom du compte qui a créé le lien : ses droits actuels s'appliquent.
 */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const feed = await calendarFeed().resolve(token.replace(/\.ics$/, ''));
  if (!feed) return NOT_FOUND();
  const actor = { accountId: feed.accountId, email: '' };
  const access = (await profiles().listProfiles(feed.accountId)).find((p) => p.profileId === feed.profileId);
  if (!access) return NOT_FOUND();
  const who = access.relationship === 'self' && access.role === 'owner' ? '' : ` (${access.displayName})`;
  const d = feed.details;
  try {
    const [{ upcoming, past }, plans, vacs, meds] = await Promise.all([
      appointments().list(actor, feed.profileId),
      carePlans().list(actor, feed.profileId),
      vaccinations().list(actor, feed.profileId),
      // Sans accès au module Médicaments, le reste du flux reste servi (pas de 404).
      medications()
        .list(actor, feed.profileId)
        .then((l) => l.current)
        .catch(() => []),
    ]);
    const since = Date.now() - 365 * 86_400_000;
    const events: IcsFeedEvent[] = [];
    for (const a of [...past.filter((p) => p.startsAt.getTime() >= since).reverse(), ...upcoming]) {
      const title = [a.specialty, a.practitioner].filter(Boolean).join(' — ') || 'Rendez-vous';
      events.push({
        uid: a.id,
        startsAt: a.startsAt,
        title: d ? `${title}${who}` : 'Rendez-vous médical',
        location: d ? a.location : null,
        description: d ? [a.reason && `Motif : ${a.reason}`, a.toPrepare && `À préparer : ${a.toPrepare}`].filter(Boolean).join('\n') || null : null,
        reminderMinutes: a.reminderMinutes,
      });
    }
    for (const p of plans) {
      if (!p.due || p.status === 'booked' || p.status === 'unknown') continue;
      const kind = p.category === 'depistage' ? 'Dépistage' : 'Suivi';
      events.push({ uid: `suivi-${p.id}-${p.due}`, day: p.due, title: d ? `${kind} à prévoir : ${p.label}${who}` : `${kind} médical à prévoir` });
    }
    for (const v of latestByVaccine(vacs)) {
      if (!v.nextDue) continue;
      events.push({ uid: `vaccin-${v.id}-${v.nextDue}`, day: v.nextDue, title: d ? `Rappel de vaccin : ${v.vaccine}${who}` : 'Rappel de vaccin' });
    }
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
    for (const { date, item } of pickupsBetween(meds, shiftDays(today, -31), shiftDays(today, 183))) {
      events.push({ uid: `pharmacie-${item.id}-${date}`, day: date, title: d ? `Pharmacie : ${item.name}${who}` : 'Récupération à la pharmacie' });
    }
    return new Response(buildIcsFeed(events, { name: d && who ? `BILANX${who}` : 'BILANX', stamp: new Date() }), {
      headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' },
    });
  } catch (e) {
    if (e instanceof ForbiddenError) return NOT_FOUND();
    throw e;
  }
}
