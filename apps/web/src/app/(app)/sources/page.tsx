import type { Metadata } from 'next';
import Link from 'next/link';
import { activity, apiTokens, calendarFeed, glucose, libreLink } from '@/lib/server/auth';
import { appContext, moduleAllowed } from '@/lib/server/context';
import { Card, CardHeader, Chip, EmptyState, Meta, PageHeader } from '@/components/ui';
import { Icon } from '@/components/icon';

export const metadata: Metadata = { title: 'Sources et intégrations' };

const fmt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'medium', timeStyle: 'short' });
const when = (d: Date | null) => (d ? fmt.format(d).replace(/(\d{2}):(\d{2})/, '$1 h $2') : 'jamais');
const dayFr = (iso: string | null) => (iso ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', dateStyle: 'medium' }).format(new Date(`${iso}T12:00:00Z`)) : '');

type Tone = 'sage' | 'red' | 'neutral' | 'amber';
function Row({ title, chip, tone, lines, href, action }: { title: string; chip: string; tone: Tone; lines: (string | null | false)[]; href: string; action: string }) {
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 font-medium">{title}</span>
        <Chip tone={tone}>{chip}</Chip>
      </div>
      {lines.filter(Boolean).map((l, i) => (
        <Meta key={i}>{l}</Meta>
      ))}
      <Link href={href} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-petrol">
        {action} <Icon name="chevronRight" className="size-4" />
      </Link>
    </li>
  );
}

/**
 * Sources et intégrations : d'où viennent les données du profil, leur dernière mise à jour et leurs erreurs.
 * Page de consultation : chaque réglage reste sur la page de sa rubrique (pas de doublon).
 */
export default async function SourcesPage() {
  const ctx = await appContext();
  if (ctx.active.kind !== 'real')
    return (
      <div className="fade-in">
        <PageHeader title="Sources et intégrations" />
        <EmptyState title="Aucune source sur la démonstration" description="Les données de démonstration sont fictives. Choisissez votre profil pour voir ses sources." />
      </div>
    );
  const pid = ctx.active.access.profileId;
  const can = (m: Parameters<typeof moduleAllowed>[1], mode: 'read' | 'write' = 'read') => moduleAllowed(ctx.active, m, mode);
  const [libre, gluSources, act, tokens, feed] = await Promise.all([
    can('glucose', 'write') ? libreLink().status(ctx.user, pid) : null,
    can('glucose') ? glucose().sources(ctx.user, pid) : null,
    can('activity') ? activity().source(ctx.user, pid) : null,
    can('activity', 'write') ? apiTokens().list(ctx.user.accountId, pid, 'steps') : null,
    can('appointments') ? calendarFeed().current(ctx.user, pid) : null,
  ]);
  const lv = gluSources?.find((s) => s.type === 'libreview_import');
  const llu = gluSources?.find((s) => s.type === 'librelinkup');
  const manual = gluSources?.find((s) => s.type === 'manual');
  const lastToken = tokens?.reduce<Date | null>((m, t) => (t.lastUsedAt && (!m || t.lastUsedAt > m) ? t.lastUsedAt : m), null) ?? null;

  return (
    <div className="fade-in">
      <PageHeader title="Sources et intégrations" subtitle={ctx.active.access.displayName} />
      <p className="mb-4 rounded-xl bg-petrol-2 px-4 py-3 text-sm">
        D’où viennent vos données et quand elles ont été mises à jour. Les réglages de chaque source restent dans sa rubrique. Une source
        n’est indiquée comme reliée que si elle a réellement fonctionné.
      </p>
      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {gluSources && (
            <Card>
              <CardHeader title="Glycémie" icon="drop" />
              <ul className="divide-y divide-line" aria-label="Sources de glycémie">
                {libre !== null || llu ? (
                  <Row
                    title="FreeStyle Libre (LibreLinkUp)"
                    chip={libre ? (libre.status === 'active' && !libre.lastError ? 'reliée' : 'en erreur') : 'déconnectée'}
                    tone={libre ? (libre.status === 'active' && !libre.lastError ? 'sage' : 'red') : 'neutral'}
                    lines={[
                      `Dernière synchronisation : ${when(libre?.lastSyncAt ?? llu?.lastSyncAt ?? null)}`,
                      libre?.lastReadingAt ? `Dernière mesure reçue : ${when(libre.lastReadingAt)}` : null,
                      libre?.lastError ? `Erreur : ${libre.lastError}` : null,
                      llu ? `${llu.readings.toLocaleString('fr-FR')} mesures reçues au total` : null,
                      'Service non officiel d’Abbott (application de partage) : il peut cesser de fonctionner sans préavis.',
                    ]}
                    href="/glycemie#capteur-libre"
                    action="Gérer la liaison"
                  />
                ) : (
                  <Row title="FreeStyle Libre (LibreLinkUp)" chip="non reliée" tone="neutral" lines={['Synchronisation automatique toutes les 5 minutes, une fois reliée.']} href="/glycemie#capteur-libre" action="Relier le capteur" />
                )}
                <Row
                  title="Fichier LibreView (.csv)"
                  chip={lv ? 'importé' : 'aucun import'}
                  tone={lv ? 'sage' : 'neutral'}
                  lines={[lv ? `Dernier import : ${when(lv.lastSyncAt)} · ${lv.readings.toLocaleString('fr-FR')} mesures` : 'Pour l’historique ancien : aperçu avant enregistrement, doublons ignorés.', lv?.lastReadingAt ? `Mesure la plus récente importée : ${when(lv.lastReadingAt)}` : null]}
                  href="/glycemie#importer-libreview"
                  action="Importer un fichier"
                />
                <Row
                  title="Lecteur (saisie à la main)"
                  chip={manual ? `${manual.readings} mesure${manual.readings > 1 ? 's' : ''}` : 'aucune'}
                  tone="neutral"
                  lines={[manual ? `Dernière glycémie notée : ${when(manual.lastReadingAt)}` : null]}
                  href="/glycemie#ajouter-glycemie"
                  action="Noter une glycémie"
                />
              </ul>
            </Card>
          )}
          {act !== null || tokens ? (
            <Card>
              <CardHeader title="Activité (pas)" icon="steps" />
              <ul className="divide-y divide-line" aria-label="Sources d’activité">
                <Row
                  title="Raccourci iPhone (envoi automatique)"
                  chip={tokens?.length ? (lastToken ? 'actif' : 'clé créée, jamais utilisée') : 'non configuré'}
                  tone={tokens?.length ? (lastToken ? 'sage' : 'amber') : 'neutral'}
                  lines={[tokens?.length ? `${tokens.length} clé${tokens.length > 1 ? 's' : ''} · dernier envoi : ${when(lastToken)}` : 'Envoie les pas d’Apple Santé chaque jour avec une clé révocable.']}
                  href="/activite#envoi-automatique"
                  action="Gérer l’envoi automatique"
                />
                <Row
                  title="Export Apple Santé (fichier)"
                  chip={act?.kinds.includes('file_import') ? 'importé' : 'aucun import'}
                  tone={act?.kinds.includes('file_import') ? 'sage' : 'neutral'}
                  lines={[
                    act?.lastImportAt ? `Dernière mise à jour : ${when(act.lastImportAt)}` : null,
                    act?.dataFrom && act.dataTo ? `Données du ${dayFr(act.dataFrom)} au ${dayFr(act.dataTo)}` : null,
                    act?.sources.length ? `Appareils : ${act.sources.join(', ')}` : null,
                  ]}
                  href="/activite#reglages-activite"
                  action="Importer l’export"
                />
              </ul>
            </Card>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {can('appointments') && (
            <Card>
              <CardHeader title="Agenda" icon="calendar" />
              <ul className="divide-y divide-line">
                <Row
                  title="Abonnement agenda (Google, Apple, Outlook)"
                  chip={feed ? 'actif' : 'aucun lien'}
                  tone={feed ? 'sage' : 'neutral'}
                  lines={[feed ? `Créé le ${when(feed.createdAt)} · dernière lecture par l’agenda : ${when(feed.lastUsedAt)}` : null, feed ? (feed.details ? 'Titres détaillés' : 'Titres neutres') : null]}
                  href="/rendez-vous#abonnement-agenda"
                  action="Gérer le lien"
                />
              </ul>
            </Card>
          )}
          {can('documents') && (
            <Card>
              <CardHeader title="Documents" icon="folder" />
              <ul className="divide-y divide-line">
                <Row
                  title="Bilans, ordonnances et comptes rendus (PDF, photo)"
                  chip="sur votre serveur"
                  tone="neutral"
                  lines={['Lus sur le serveur BILANX (sans service extérieur) ; chaque valeur est vérifiée par vous avant enregistrement.']}
                  href="/documents"
                  action="Mes documents"
                />
              </ul>
            </Card>
          )}
          <Card>
            <CardHeader title="Non disponibles" icon="globe" />
            <ul className="space-y-3 text-sm" aria-label="Intégrations non disponibles">
              <li>
                <span className="font-medium">Apple Santé en direct (HealthKit)</span>
                <Meta>Réservé aux applications iPhone installées depuis l’App Store ; BILANX est une application web. En attendant : Raccourci ou export.</Meta>
              </li>
              <li>
                <span className="font-medium">Google Health Connect</span>
                <Meta>Réservé aux applications Android installées ; pas d’accès depuis le web.</Meta>
              </li>
              <li>
                <span className="font-medium">Balances et tensiomètres Withings</span>
                <Meta>API officielle existante (autorisation OAuth) : étudiée, non branchée. Elle demande un compte développeur Withings et votre accord sur l’échange de données.</Meta>
              </li>
              <li>
                <span className="font-medium">LibreView en direct</span>
                <Meta>Pas d’accès officiel pour les patients ; utilisez LibreLinkUp ou l’import du fichier.</Meta>
              </li>
            </ul>
          </Card>
          <Card>
            <CardHeader title="Sorties" icon="share" />
            <ul className="divide-y divide-line">
              <Row title="Rapport PDF ou CSV, lien pour un soignant" chip="à la demande" tone="neutral" lines={[]} href="/rapports" action="Partager avec un soignant" />
              <Row title="Export complet de vos données (RGPD)" chip="à la demande" tone="neutral" lines={[]} href="/parametres#mes-donnees" action="Exporter mes données" />
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
