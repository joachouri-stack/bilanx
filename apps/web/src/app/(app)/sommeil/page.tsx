import type { Metadata } from 'next';
import { formatClock, formatDuration, sleepSummary, type SleepNight } from '@bilanx/domain';
import type { JournalRow } from '@bilanx/records';
import { appContext, moduleAllowed } from '@/lib/server/context';
import { journal } from '@/lib/server/auth';
import { Card, EmptyState, PageHeader, Segmented, buttonClass } from '@/components/ui';
import { Icon } from '@/components/icon';
import { AnalysesChart } from '@/components/analyses-chart';
import { Disclosure, OpenDisclosureLink } from '@/components/disclosure';
import { JournalForm } from '@/components/journal-form';
import { ModuleForbidden } from '@/components/module-forbidden';

export const metadata: Metadata = { title: 'Sommeil' };
export const dynamic = 'force-dynamic';

const TZ = 'Europe/Paris';
const DAY = 86_400_000;
const PERIODS: [number, string][] = [
  [7, '7 nuits'],
  [30, '30 nuits'],
  [90, '3 mois'],
];
const fmtNight = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ });
const hm = (d: Date) => new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d).replace(':', ' h ');
const toNight = (r: JournalRow): SleepNight => ({ start: r.at, end: r.endedAt, quality: r.score, awakenings: r.awakenings });

/**
 * Sommeil : à partir des nuits notées dans le journal (coucher, réveil, qualité, réveils). Aucune donnée copiée :
 * la page lit le journal. Phases du sommeil : seulement quand une source (montre) les fournira.
 */
export default async function SleepPage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const ctx = await appContext();
  const name = ctx.active.kind === 'real' ? ctx.active.access.displayName : 'Claire';
  if (!moduleAllowed(ctx.active, 'journal')) return <ModuleForbidden title="Sommeil" profileName={name} />;
  if (ctx.active.kind !== 'real')
    return (
      <div className="fade-in">
        <PageHeader title="Sommeil" />
        <EmptyState title="Pas de sommeil dans la démonstration" description="Choisissez votre profil pour noter vos nuits." />
      </div>
    );
  const sp = await searchParams;
  const days = PERIODS.find(([d]) => String(d) === sp.periode)?.[0] ?? 30;
  const now = new Date();
  const rows = (await journal().list(ctx.user, ctx.active.access.profileId, new Date(now.getTime() - 2 * days * DAY - DAY), new Date(now.getTime() + 3_600_000))).filter((r) => r.kind === 'sleep');
  const cut = now.getTime() - days * DAY;
  const current = rows.filter((r) => r.at.getTime() >= cut);
  const previous = rows.filter((r) => r.at.getTime() < cut);
  const s = sleepSummary(current.map(toNight), TZ);
  const p = sleepSummary(previous.map(toNight), TZ);
  const last = current.at(-1) ?? null;
  const canWrite = moduleAllowed(ctx.active, 'journal', 'write');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(now.getTime() - DAY));
  const durationDelta = s.meanDurationMin !== null && p.meanDurationMin !== null ? Math.round(s.meanDurationMin - p.meanDurationMin) : null;
  const tiles: [string, string, string | null][] = [
    ['Durée moyenne', s.meanDurationMin !== null ? formatDuration(s.meanDurationMin) : '—', durationDelta !== null ? `${durationDelta === 0 ? '=' : durationDelta > 0 ? '↑' : '↓'} ${formatDuration(Math.abs(durationDelta))} vs période précédente` : null],
    ['Coucher moyen', s.meanBedtimeMin !== null ? formatClock(s.meanBedtimeMin) : '—', s.bedtimeSpreadMin !== null ? `régularité ± ${s.bedtimeSpreadMin} min` : null],
    ['Réveil moyen', s.meanWakeMin !== null ? formatClock(s.meanWakeMin) : '—', null],
    ['Qualité moyenne', s.meanQuality !== null ? `${s.meanQuality.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}/10` : '—', s.meanAwakenings !== null ? `${s.meanAwakenings.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} réveil(s) par nuit` : null],
  ];

  return (
    <div className="fade-in">
      <PageHeader
        title="Sommeil"
        subtitle={name}
        actions={
          canWrite ? (
            <OpenDisclosureLink target="noter-nuit" className={buttonClass({ variant: 'primary', className: 'w-full sm:w-auto' })}>
              <Icon name="plus" className="size-5" />
              Noter une nuit
            </OpenDisclosureLink>
          ) : undefined
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-label="Dernière nuit" className="relative overflow-hidden rounded-[var(--radius-card,18px)] border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
            <div aria-hidden className="pointer-events-none absolute -right-14 -top-16 size-48 rounded-full bg-violet/25 blur-2xl" />
            <p className="relative font-semibold">Dernière nuit notée</p>
            {last ? (
              <>
                <p className="relative mt-3 flex items-baseline gap-2">
                  <strong className="tabular text-[44px] font-bold leading-none tracking-tight">
                    {last.endedAt ? formatDuration((last.endedAt.getTime() - last.at.getTime()) / 60_000) : '—'}
                  </strong>
                  {last.score !== null && <span className="text-lg text-ink-2">qualité {last.score}/10</span>}
                </p>
                <p className="relative mt-2 text-sm text-ink-2">
                  {fmtNight.format(last.at)} · coucher {hm(last.at)}
                  {last.endedAt ? ` · réveil ${hm(last.endedAt)}` : ' · réveil non noté'}
                  {last.awakenings !== null ? ` · ${last.awakenings} réveil${last.awakenings > 1 ? 's' : ''}` : ''}
                </p>
              </>
            ) : (
              <p className="relative mt-3 text-ink-2">Aucune nuit notée sur cette période.</p>
            )}
          </section>

          {rows.length > 0 && (
            <Card>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">Tendances</h2>
                <div className="w-full sm:w-auto">
                  <Segmented label="Période" items={PERIODS.map(([d, l]) => ({ href: `/sommeil?periode=${d}`, label: l, current: d === days }))} />
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2">
                {tiles.map(([l, v, sub]) => (
                  <div key={l} className="rounded-xl bg-surface-2 px-3 py-2">
                    <dt className="text-[12px] text-ink-2">{l}</dt>
                    <dd className="tabular text-lg font-bold">{v}</dd>
                    {sub && <dd className="text-[12px] text-ink-3">{sub}</dd>}
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-sm text-ink-2">
                {s.nights} nuit{s.nights > 1 ? 's' : ''} notée{s.nights > 1 ? 's' : ''}
                {s.complete < s.nights ? `, dont ${s.nights - s.complete} sans heure de réveil (non comptées dans la durée)` : ''}.
              </p>
              <div className="mt-3">
                <AnalysesChart
                  points={current.filter((r) => r.endedAt).map((r) => ({ t: r.at.getTime(), v: Math.round(((r.endedAt!.getTime() - r.at.getTime()) / 3_600_000) * 10) / 10, label: formatDuration((r.endedAt!.getTime() - r.at.getTime()) / 60_000) }))}
                  refLow={null}
                  refHigh={null}
                  unit="h"
                  colors={['#c4b5fd', 'var(--violet)']}
                  labels={current.length <= 10 ? 'all' : 'last'}
                  emptyText="La courbe apparaît dès la deuxième nuit complète."
                />
              </div>
              <p className="mt-2 text-[13px] text-ink-3">Phases du sommeil (léger, profond, paradoxal) : affichées quand une montre les fournira.</p>
            </Card>
          )}

          {current.length > 0 && (
            <Card>
              <h2 className="mb-1 font-semibold">Nuits</h2>
              <ul className="divide-y divide-line">
                {[...current].reverse().map((r) => (
                  <li key={r.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium first-letter:uppercase">{fmtNight.format(r.at)}</span>
                      <span className="block text-[13px] text-ink-3">
                        {hm(r.at)} → {r.endedAt ? hm(r.endedAt) : '?'}
                        {r.awakenings !== null ? ` · ${r.awakenings} réveil${r.awakenings > 1 ? 's' : ''}` : ''}
                        {r.comment ? ` · ${r.comment}` : ''}
                      </span>
                    </span>
                    <span className="tabular shrink-0 text-right font-bold">
                      {r.endedAt ? formatDuration((r.endedAt.getTime() - r.at.getTime()) / 60_000) : '—'}
                      {r.score !== null && <span className="block text-[12px] font-medium text-ink-3">{r.score}/10</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[13px] text-ink-3">Pour corriger ou supprimer une nuit : Journal, au jour du coucher.</p>
            </Card>
          )}
        </div>

        {canWrite && (
          <Disclosure
            id="noter-nuit"
            initialOpen={!rows.length}
            className="group scroll-mt-20 rounded-[var(--radius-card,18px)] border border-line bg-surface shadow-[var(--shadow-card)] lg:sticky lg:top-4"
            summary={
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 [&::-webkit-details-marker]:hidden">
                <span className="grid size-9 place-items-center rounded-full bg-violet-2 text-violet" aria-hidden>
                  <Icon name="plus" className="size-5" />
                </span>
                <h2 className="flex-1 font-semibold">Noter une nuit</h2>
                <Icon name="chevronDown" className="size-5 text-ink-3 transition-transform group-open:rotate-180" />
              </summary>
            }
          >
            <div className="border-t border-line px-4 pb-4 pt-4">
              <JournalForm date={today} defaultTime="23:00" initialKind="sleep" />
            </div>
          </Disclosure>
        )}
      </div>
    </div>
  );
}
