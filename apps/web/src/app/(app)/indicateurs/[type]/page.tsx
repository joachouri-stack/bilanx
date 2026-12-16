import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isVitalKind, seriesStats, STAT_PERIODS, VITAL_KINDS, type VitalKind } from '@bilanx/domain';
import type { VitalRow } from '@bilanx/records';
import { appContext, moduleAllowed } from '@/lib/server/context';
import { vitals } from '@/lib/server/auth';
import { removeVitalAction } from '@/lib/server/actions';
import { VITAL_META } from '@/lib/vital-meta';
import { TONES } from '@/lib/tones';
import { Card, PageHeader, Segmented, buttonClass } from '@/components/ui';
import { Icon } from '@/components/icon';
import { DocIcon } from '@/components/documents-icons';
import { AnalysesChart } from '@/components/analyses-chart';
import { ConfirmDelete } from '@/components/autres-confirmer';
import { Disclosure, OpenDisclosureLink } from '@/components/disclosure';
import { ModuleForbidden } from '@/components/module-forbidden';
import { StatsSummary } from '@/components/stats-summary';
import { VitalForm } from '@/components/vital-form';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ type: string }> }): Promise<Metadata> {
  const { type } = await params;
  return { title: isVitalKind(type) ? VITAL_KINDS[type].label : 'Indicateur' };
}

const DAY = 86_400_000;
const SOURCES: Record<string, string> = { manual: 'saisie', ios_shortcut: 'iPhone', healthkit: 'Apple Santé', health_connect: 'Health Connect' };
const fmtWhen = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const fmtShort = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });

/** Détail d'un indicateur : dernière valeur, statistiques de la période et comparaison, courbe, historique, saisie. */
export default async function VitalPage({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: Promise<{ periode?: string; supprime?: string }> }) {
  const { type } = await params;
  if (!isVitalKind(type)) notFound();
  const kind: VitalKind = type;
  const def = VITAL_KINDS[kind];
  const meta = VITAL_META[kind];
  const ctx = await appContext();
  const name = ctx.active.kind === 'real' ? ctx.active.access.displayName : 'Claire';
  if (!moduleAllowed(ctx.active, 'vitals')) return <ModuleForbidden title={def.label} profileName={name} />;
  if (ctx.active.kind !== 'real') notFound();
  const sp = await searchParams;
  const days = STAT_PERIODS.find(([d]) => String(d) === sp.periode)?.[0] ?? 90;
  const periodLabel = STAT_PERIODS.find(([d]) => d === days)![1].replace('Tout', 'tout l’historique');
  const canWrite = moduleAllowed(ctx.active, 'vitals', 'write');
  const rows = await vitals().list(ctx.user, ctx.active.access.profileId, { kind }); // du plus récent au plus ancien
  const now = Date.now();
  const inPeriod = days ? rows.filter((r) => r.measuredAt.getTime() >= now - days * DAY) : rows;
  const inPrev = days ? rows.filter((r) => r.measuredAt.getTime() < now - days * DAY && r.measuredAt.getTime() >= now - 2 * days * DAY) : null;
  const last = rows[0] ?? null;
  const n = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: def.decimals, minimumFractionDigits: def.decimals });
  const bp = kind === 'blood_pressure';
  const points = (sel: (r: VitalRow) => number | null) =>
    [...inPeriod]
      .reverse()
      .map((r) => ({ v: sel(r), t: r.measuredAt.getTime() }))
      .filter((p): p is { v: number; t: number } => p.v !== null)
      .map((p) => ({ t: p.t, v: p.v, label: n(p.v) }));
  const series: { title: string; sel: (r: VitalRow) => number | null; colors: [string, string] }[] = bp
    ? [
        { title: 'Systolique', sel: (r) => r.value, colors: ['#fca5a5', 'var(--red)'] },
        { title: 'Diastolique', sel: (r) => r.value2, colors: ['#c4b5fd', 'var(--violet)'] },
      ]
    : [{ title: def.label, sel: (r) => r.value, colors: ['#a5b4fc', 'var(--indigo)'] }];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const nowTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  const value = (r: VitalRow) => (bp && r.value2 !== null ? `${n(r.value)}/${n(r.value2)}` : n(r.value));

  return (
    <div className="fade-in">
      <nav aria-label="Fil d’Ariane" className="-mb-3 mt-1">
        <Link href="/indicateurs" className="inline-flex min-h-11 items-center gap-1 text-[15px] font-medium text-petrol">
          <Icon name="chevronLeft" className="size-4" />
          Indicateurs de santé
        </Link>
      </nav>
      <PageHeader
        title={def.label}
        subtitle={name}
        actions={
          canWrite ? (
            <OpenDisclosureLink target="nouvelle-mesure" className={buttonClass({ variant: 'primary', className: 'w-full sm:w-auto' })}>
              <Icon name="plus" className="size-5" />
              Nouvelle mesure
            </OpenDisclosureLink>
          ) : undefined
        }
      />
      {sp.supprime && (
        <p role="status" className="mb-4 rounded-xl bg-sage-2 px-4 py-3 text-sm">
          Mesure supprimée.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-label="Dernière mesure" className="relative overflow-hidden rounded-[var(--radius-card,18px)] border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
            <div aria-hidden className={`pointer-events-none absolute -right-14 -top-16 size-48 rounded-full blur-2xl ${TONES[meta.tone].glow}`} />
            <div className="relative flex items-center gap-3">
              <span className={`grid size-10 place-items-center rounded-xl ${TONES[meta.tone].soft}`} aria-hidden>
                <DocIcon name={meta.icon} className="size-5" />
              </span>
              <p className="flex-1 font-semibold">Dernière mesure</p>
              {last && <p className="text-sm text-ink-3">{fmtShort.format(last.measuredAt).replace('.', '')}</p>}
            </div>
            {last ? (
              <p className="relative mt-4 flex items-baseline gap-1.5">
                <strong className="tabular text-[48px] font-bold leading-none tracking-tight">{value(last)}</strong>
                <span className="text-xl text-ink-3">{def.unit}</span>
              </p>
            ) : (
              <p className="relative mt-4 text-ink-2">Aucune mesure pour l’instant.</p>
            )}
            {last && (
              <p className="relative mt-2 text-sm text-ink-3">
                {fmtWhen.format(last.measuredAt)} · {SOURCES[last.source] ?? last.source}
                {last.note ? ` · ${last.note}` : ''}
              </p>
            )}
          </section>
          {canWrite && (
            <Disclosure
              id="nouvelle-mesure"
              initialOpen={!last}
              className="group scroll-mt-20 rounded-[var(--radius-card,18px)] border border-line bg-surface shadow-[var(--shadow-card)]"
              summary={
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 [&::-webkit-details-marker]:hidden">
                  <span className="grid size-9 place-items-center rounded-full bg-sage-2 text-go" aria-hidden>
                    <Icon name="plus" className="size-5" />
                  </span>
                  <h2 className="flex-1 font-semibold">Nouvelle mesure</h2>
                  <Icon name="chevronDown" className="size-5 text-ink-3 transition-transform group-open:rotate-180" />
                </summary>
              }
            >
              <div className="border-t border-line px-4 pb-4 pt-4">
                <VitalForm kind={kind} today={today} nowTime={nowTime} />
              </div>
            </Disclosure>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {rows.length > 0 && (
            <Card>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">Évolution</h2>
                <div className="w-full sm:w-auto">
                  <Segmented label="Période" items={STAT_PERIODS.map(([d, l]) => ({ href: `/indicateurs/${kind}?periode=${d}`, label: l, current: d === days }))} />
                </div>
              </div>
              <div className="flex flex-col gap-5">
                {series.map((s) => (
                  <div key={s.title}>
                    {bp && <h3 className="mb-2 text-sm font-semibold text-ink-2">{s.title}</h3>}
                    <StatsSummary
                      stats={seriesStats(inPeriod.map(s.sel).filter((x): x is number => x !== null))}
                      previous={inPrev ? seriesStats(inPrev.map(s.sel).filter((x): x is number => x !== null)) : null}
                      format={n}
                      unit={def.unit}
                      periodLabel={periodLabel}
                    />
                    <div className="mt-3">
                      <AnalysesChart points={points(s.sel)} refLow={null} refHigh={null} unit={def.unit} colors={s.colors} labels={inPeriod.length <= 8 ? 'all' : 'last'} emptyText="La courbe apparaît dès la deuxième mesure sur cette période." />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {rows.length > 0 && (
            <Card>
              <h2 className="mb-1 font-semibold">Historique</h2>
              <ul className="divide-y divide-line">
                {rows.slice(0, 50).map((r) => (
                  <li key={r.id} className="flex items-center gap-x-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium first-letter:uppercase">{fmtWhen.format(r.measuredAt)}</span>
                      <span className="block truncate text-[13px] text-ink-3">
                        {SOURCES[r.source] ?? r.source}
                        {r.note ? ` · ${r.note}` : ''}
                      </span>
                    </span>
                    <strong className="tabular shrink-0 text-lg">
                      {value(r)} <span className="text-base font-normal text-ink-3">{def.unit}</span>
                    </strong>
                    {canWrite && (
                      <ConfirmDelete action={removeVitalAction} fields={{ id: r.id, kind }} label="×" summaryAriaLabel={`Supprimer la mesure du ${fmtWhen.format(r.measuredAt)}`} />
                    )}
                  </li>
                ))}
              </ul>
              {rows.length > 50 && <p className="mt-2 text-sm text-ink-3">Les 50 mesures les plus récentes sont affichées (toutes sont dans l’export).</p>}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
