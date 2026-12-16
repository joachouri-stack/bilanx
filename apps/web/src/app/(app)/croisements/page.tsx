import type { Metadata } from 'next';
import Link from 'next/link';
import { CORRELATION_WARNING, correlateDaily, describeCorrelation, MIN_PAIRED_DAYS, STRENGTH_FR, type CorrelationResult } from '@bilanx/domain';
import { appContext } from '@/lib/server/context';
import { dailySeries, type SeriesKey } from '@/lib/server/insights';
import { Chip, EmptyState, PageHeader, Segmented } from '@/components/ui';

export const metadata: Metadata = { title: 'Croisements' };

const LABEL: Record<SeriesKey, string> = {
  glucose: 'Glycémie moyenne',
  steps: 'Pas',
  sleep: 'Durée de sommeil',
  pain: 'Douleur',
  mood: 'Humeur',
  energy: 'Énergie',
  fatigue: 'Fatigue',
  stress: 'Stress',
};

/** Croisements proposés : formulations prudentes (« tend à »), le lien de cause n'est jamais affirmé. */
const PAIRS: { a: SeriesKey; b: SeriesKey; more: string; up: string; down: string; where: string }[] = [
  { a: 'sleep', b: 'glucose', more: 'Les jours qui suivent une nuit plus longue', up: 'votre glycémie moyenne tend à être plus haute', down: 'votre glycémie moyenne tend à être plus basse', where: '/sommeil' },
  { a: 'steps', b: 'glucose', more: 'Les jours où vous marchez davantage', up: 'votre glycémie moyenne tend à être plus haute', down: 'votre glycémie moyenne tend à être plus basse', where: '/activite' },
  { a: 'stress', b: 'glucose', more: 'Les jours où vous notez plus de stress', up: 'votre glycémie moyenne tend à être plus haute', down: 'votre glycémie moyenne tend à être plus basse', where: '/journal' },
  { a: 'sleep', b: 'energy', more: 'Les jours qui suivent une nuit plus longue', up: 'votre énergie notée tend à être plus haute', down: 'votre énergie notée tend à être plus basse', where: '/sommeil' },
  { a: 'sleep', b: 'fatigue', more: 'Les jours qui suivent une nuit plus longue', up: 'votre fatigue notée tend à être plus forte', down: 'votre fatigue notée tend à être plus faible', where: '/sommeil' },
  { a: 'sleep', b: 'pain', more: 'Les jours qui suivent une nuit plus longue', up: 'votre douleur notée tend à être plus forte', down: 'votre douleur notée tend à être plus faible', where: '/sommeil' },
  { a: 'steps', b: 'mood', more: 'Les jours où vous marchez davantage', up: 'votre humeur notée tend à être meilleure', down: 'votre humeur notée tend à être moins bonne', where: '/activite' },
  { a: 'steps', b: 'pain', more: 'Les jours où vous marchez davantage', up: 'votre douleur notée tend à être plus forte', down: 'votre douleur notée tend à être plus faible', where: '/activite' },
];

const PERIODS: [number, string][] = [
  [30, '30 j'],
  [90, '90 j'],
  [180, '6 mois'],
];

function Bar({ r }: { r: number }) {
  const w = Math.round(Math.abs(r) * 50);
  return (
    <span className="relative block h-2 rounded-full bg-surface-2" aria-hidden>
      <span className="absolute inset-y-0 left-1/2 w-px bg-ink-3" />
      <span className={`absolute inset-y-0 rounded-full ${r >= 0 ? 'left-1/2 bg-petrol' : 'right-1/2 bg-violet'}`} style={{ width: `${w}%` }} />
    </span>
  );
}

/**
 * Croisements de données calculés localement (aucun service externe) : corrélations de rang entre
 * deux séries journalières, sur les jours où les deux existent. Jamais présentées comme des causes.
 */
export default async function CroisementsPage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const ctx = await appContext();
  if (ctx.active.kind !== 'real')
    return (
      <div className="fade-in">
        <PageHeader title="Croisements" />
        <EmptyState title="Pas de croisements sur la démonstration" description="Choisissez votre profil : les croisements se calculent sur vos propres données." />
      </div>
    );
  const sp = await searchParams;
  const days = PERIODS.find(([d]) => String(d) === sp.periode)?.[0] ?? 90;
  const series = await dailySeries(ctx, days);
  const rows = PAIRS.filter((p) => series[p.a]?.size && series[p.b]?.size).map((p) => {
    const res: CorrelationResult = correlateDaily(series[p.a]!, series[p.b]!);
    return { p, res, text: describeCorrelation(res, p.more, { up: p.up, down: p.down }) };
  });
  const found = rows.filter((x) => x.res.enough && x.res.strength && x.res.strength !== 'none');
  const others = rows.filter((x) => !found.includes(x));

  return (
    <div className="fade-in">
      <PageHeader
        title="Croisements"
        subtitle="Ce qui varie ensemble dans vos données"
        actions={<Segmented label="Période" items={PERIODS.map(([d, l]) => ({ href: `/croisements?periode=${d}`, label: l, current: d === days }))} />}
      />
      <p role="note" className="mb-4 rounded-xl bg-amber-2 px-4 py-3 text-sm">
        <strong>Corrélation ne veut pas dire cause.</strong> {CORRELATION_WARNING}
      </p>
      <p className="mb-4 px-1 text-sm text-ink-2">
        Calculé par BILANX à partir de vos seules données : rien n’est envoyé à un service d’intelligence artificielle extérieur. Seuls les jours où
        les deux mesures existent comptent (au moins {MIN_PAIRED_DAYS}) ; un jour sans mesure n’est jamais compté comme zéro.
      </p>

      {rows.length === 0 ? (
        <EmptyState title="Rien à croiser pour l’instant" description="Notez vos nuits, vos pas, votre glycémie ou votre ressenti (journal) pendant quelques semaines." />
      ) : (
        <>
          <section aria-label="Liens observés" className="mb-4 flex flex-col gap-3">
            {found.length === 0 && <p className="px-1 text-ink-2">Aucun lien net sur cette période.</p>}
            {found.map(({ p, res, text }) => (
              <article key={`${p.a}-${p.b}`} className="rounded-[var(--radius-card,18px)] border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h2 className="flex-1 font-semibold">
                    {LABEL[p.a]} × {LABEL[p.b]}
                  </h2>
                  <Chip tone={res.strength === 'strong' ? 'petrol' : 'neutral'}>{STRENGTH_FR[res.strength!]}</Chip>
                </div>
                <p>{text}</p>
                <div className="mt-3">
                  <Bar r={res.r!} />
                  <p className="mt-1 text-[12px] text-ink-3">
                    coefficient de Spearman {res.r!.toLocaleString('fr-FR', { maximumFractionDigits: 2, minimumFractionDigits: 2 })} · {res.n} jours en commun
                  </p>
                </div>
                <Link href={p.where} className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-petrol">
                  Voir les données
                </Link>
              </article>
            ))}
          </section>
          {others.length > 0 && (
            <section aria-label="Autres croisements">
              <h2 className="mb-2 px-1 text-[15px] font-semibold">Autres croisements</h2>
              <ul className="divide-y divide-line rounded-[var(--radius-card,18px)] border border-line bg-surface px-4 shadow-[var(--shadow-card)]">
                {others.map(({ p, text }) => (
                  <li key={`${p.a}-${p.b}`} className="py-3">
                    <p className="font-medium">
                      {LABEL[p.a]} × {LABEL[p.b]}
                    </p>
                    <p className="text-sm text-ink-2">{text}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
