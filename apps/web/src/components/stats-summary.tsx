import { compareMeans, type SeriesStats } from '@bilanx/domain';

/**
 * Statistiques d'une période (moyenne, minimum, maximum, médiane, nombre de mesures) et évolution de la moyenne
 * par rapport à la période précédente. Couleur neutre : une hausse ou une baisse n'est pas jugée ici.
 */
export function StatsSummary({
  stats,
  previous,
  format,
  unit,
  periodLabel,
}: {
  stats: SeriesStats;
  previous: SeriesStats | null;
  format: (n: number) => string;
  unit: string;
  periodLabel: string;
}) {
  if (!stats.count) return <p className="text-sm text-ink-2">Aucune mesure sur {periodLabel}.</p>;
  const cmp = previous ? compareMeans(stats, previous) : null;
  const cells: [string, number | null][] = [
    ['Moyenne', stats.mean],
    ['Médiane', stats.median],
    ['Minimum', stats.min],
    ['Maximum', stats.max],
  ];
  return (
    <div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cells.map(([l, n]) => (
          <div key={l} className="rounded-xl bg-surface-2 px-3 py-2">
            <dt className="text-[12px] text-ink-2">{l}</dt>
            <dd className="tabular text-lg font-bold">
              {n === null ? '—' : format(n)} <span className="text-[13px] font-medium text-ink-3">{unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-sm text-ink-2">
        {stats.count} mesure{stats.count > 1 ? 's' : ''} sur {periodLabel}
        {cmp
          ? ` · moyenne ${cmp.delta === 0 ? 'stable' : `${cmp.delta < 0 ? '↓' : '↑'} ${format(Math.abs(cmp.delta))} ${unit}`}${cmp.percent !== null && cmp.delta !== 0 ? ` (${cmp.percent > 0 ? '+' : ''}${cmp.percent.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %)` : ''} par rapport à la période précédente`
          : ''}
      </p>
    </div>
  );
}
