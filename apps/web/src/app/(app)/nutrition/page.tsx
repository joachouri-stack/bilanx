import type { Metadata } from 'next';
import Link from 'next/link';
import { addDays, dayBounds, formatGlucose, formatLocalDate, MEAL_KINDS, parseLocalDate } from '@bilanx/domain';
import type { JournalRow } from '@bilanx/records';
import { appContext, displayUnits, moduleAllowed } from '@/lib/server/context';
import { journal } from '@/lib/server/auth';
import { glucoseRangeAll } from '@/lib/server/data';
import { addWaterAction } from '@/lib/server/actions';
import { Card, EmptyState, PageHeader, buttonClass } from '@/components/ui';
import { Icon } from '@/components/icon';
import { Disclosure, OpenDisclosureLink } from '@/components/disclosure';
import { JournalForm } from '@/components/journal-form';
import { NutritionGoalsForm } from '@/components/nutrition-goals-form';
import { ModuleForbidden } from '@/components/module-forbidden';

export const metadata: Metadata = { title: 'Nutrition et hydratation' };
export const dynamic = 'force-dynamic';

const TZ = 'Europe/Paris';
const fmtDay = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const hm = (d: Date) => new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d).replace(':', ' h ');
const g1 = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Glycémie la plus proche d'un instant cible, dans une fenêtre [from, to] (minutes autour du repas). */
function readingNear(readings: { at: Date; mgdl: number }[], meal: Date, from: number, to: number, target: number) {
  const t0 = meal.getTime();
  return readings
    .filter((r) => r.at.getTime() >= t0 + from * 60_000 && r.at.getTime() <= t0 + to * 60_000)
    .sort((a, b) => Math.abs(a.at.getTime() - t0 - target * 60_000) - Math.abs(b.at.getTime() - t0 - target * 60_000))[0] ?? null;
}

/**
 * Nutrition et hydratation, jour par jour : totaux des repas (valeurs indiquées par la personne, jamais calculées),
 * eau bue et boutons rapides, objectifs facultatifs, et pour chaque repas la glycémie avant et 2 h après
 * (rapprochement dans le temps, pas une cause).
 */
export default async function NutritionPage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  const ctx = await appContext();
  const name = ctx.active.kind === 'real' ? ctx.active.access.displayName : 'Claire';
  if (!moduleAllowed(ctx.active, 'journal')) return <ModuleForbidden title="Nutrition et hydratation" profileName={name} />;
  if (ctx.active.kind !== 'real')
    return (
      <div className="fade-in">
        <PageHeader title="Nutrition et hydratation" />
        <EmptyState title="Pas de nutrition dans la démonstration" description="Choisissez votre profil pour noter vos repas et l’eau bue." />
      </div>
    );
  const sp = await searchParams;
  const now = new Date();
  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
  const day = parseLocalDate(sp.jour ?? '') ?? parseLocalDate(todayIso)!;
  const dayIso = formatLocalDate(day);
  const isToday = dayIso === todayIso;
  const { start, end } = dayBounds(day, TZ);
  const pid = ctx.active.access.profileId;
  const canWrite = moduleAllowed(ctx.active, 'journal', 'write');
  const showGlucose = moduleAllowed(ctx.active, 'glucose');
  const [rows, goals, week, readings] = await Promise.all([
    journal().list(ctx.user, pid, start, end),
    journal().goals(ctx.user, pid),
    journal().list(ctx.user, pid, dayBounds(addDays(day, -6), TZ).start, end),
    showGlucose ? glucoseRangeAll(ctx, day, addDays(day, 1), now) : Promise.resolve([]),
  ]);
  const unit = displayUnits(ctx.active).glucose;
  const meals = rows.filter((r) => r.kind === 'meal');
  const water = rows.filter((r) => r.kind === 'hydration').reduce((a, r) => a + (r.volumeMl ?? 0), 0);
  const sum = (k: keyof Pick<JournalRow, 'kcal' | 'carbsG' | 'proteinG' | 'fatG' | 'fibreG'>) => {
    const vals = meals.map((m) => m[k]).filter((x): x is number => x !== null);
    return vals.length ? { total: vals.reduce((a, b) => a + b, 0), count: vals.length } : null;
  };
  const totals: { key: string; label: string; unit: string; s: ReturnType<typeof sum>; goal: number | null }[] = [
    { key: 'kcal', label: 'Calories', unit: 'kcal', s: sum('kcal'), goal: goals.kcal },
    { key: 'carbs', label: 'Glucides', unit: 'g', s: sum('carbsG'), goal: goals.carbsG },
    { key: 'protein', label: 'Protéines', unit: 'g', s: sum('proteinG'), goal: goals.proteinG },
    { key: 'fat', label: 'Lipides', unit: 'g', s: sum('fatG'), goal: goals.fatG },
    { key: 'fibre', label: 'Fibres', unit: 'g', s: sum('fibreG'), goal: goals.fibreG },
  ];
  // Moyennes sur 7 jours, seulement sur les jours où une valeur existe (jamais d'absence comptée comme zéro).
  const byDay = new Map<string, { water: number; kcal: number | null }>();
  for (const r of week) {
    const k = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(r.at);
    const d = byDay.get(k) ?? { water: 0, kcal: null };
    if (r.kind === 'hydration') d.water += r.volumeMl ?? 0;
    if (r.kind === 'meal' && r.kcal !== null) d.kcal = (d.kcal ?? 0) + r.kcal;
    byDay.set(k, d);
  }
  const waterDays = [...byDay.values()].filter((d) => d.water > 0);
  const kcalDays = [...byDay.values()].filter((d) => d.kcal !== null);
  const avgWater = waterDays.length ? Math.round(waterDays.reduce((a, d) => a + d.water, 0) / waterDays.length) : null;
  const avgKcal = kcalDays.length ? Math.round(kcalDays.reduce((a, d) => a + d.kcal!, 0) / kcalDays.length) : null;
  const waterPct = goals.waterMl ? Math.min(100, Math.round((water / goals.waterMl) * 100)) : null;
  const nowTime = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  const g = (v: number) => formatGlucose(v, unit);

  return (
    <div className="fade-in">
      <PageHeader
        title="Nutrition et hydratation"
        subtitle={name}
        actions={
          canWrite ? (
            <OpenDisclosureLink target="noter-repas" className={buttonClass({ variant: 'primary', className: 'w-full sm:w-auto' })}>
              <Icon name="plus" className="size-5" />
              Noter un repas
            </OpenDisclosureLink>
          ) : undefined
        }
      />
      <nav aria-label="Jour affiché" className="mb-4 flex items-center justify-between gap-2">
        <Link href={`/nutrition?jour=${formatLocalDate(addDays(day, -1))}`} className="grid size-11 place-items-center rounded-full border border-line" aria-label="Jour précédent">
          <Icon name="chevronLeft" className="size-5" />
        </Link>
        <p className="font-semibold first-letter:uppercase">{isToday ? 'Aujourd’hui' : fmtDay.format(new Date(`${dayIso}T12:00:00Z`))}</p>
        {isToday ? (
          <span className="size-11" />
        ) : (
          <Link href={`/nutrition?jour=${formatLocalDate(addDays(day, 1))}`} className="grid size-11 place-items-center rounded-full border border-line" aria-label="Jour suivant">
            <Icon name="chevronRight" className="size-5" />
          </Link>
        )}
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {/* Eau */}
          <section aria-labelledby="eau" className="relative overflow-hidden rounded-[var(--radius-card,18px)] border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
            <div aria-hidden className="pointer-events-none absolute -right-14 -top-16 size-48 rounded-full bg-glucose/25 blur-2xl" />
            <div className="relative flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-glucose-2 text-glucose" aria-hidden>
                <Icon name="drop" className="size-5" />
              </span>
              <h2 id="eau" className="flex-1 font-semibold">
                Eau bue
              </h2>
              {avgWater !== null && <span className="text-sm text-ink-3">moy. 7 j : {(avgWater / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} L</span>}
            </div>
            <p className="relative mt-3 flex items-baseline gap-1.5">
              <strong className="tabular text-[44px] font-bold leading-none tracking-tight">{(water / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}</strong>
              <span className="text-xl text-ink-3">L{goals.waterMl ? ` / ${(goals.waterMl / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} L` : ''}</span>
            </p>
            {waterPct !== null && (
              <div className="relative mt-3 h-2.5 rounded-full bg-surface-2" role="img" aria-label={`${waterPct} % de l’objectif d’eau`}>
                <span className="absolute inset-y-0 left-0 rounded-full bg-glucose" style={{ width: `${Math.max(3, waterPct)}%` }} />
              </div>
            )}
            {canWrite && isToday && (
              <div className="relative mt-4 flex flex-wrap gap-2">
                {[150, 250, 500].map((ml) => (
                  <form key={ml} action={addWaterAction}>
                    <input type="hidden" name="ml" value={ml} />
                    <button type="submit" className={buttonClass({ variant: 'secondary' })}>
                      + {ml} mL
                    </button>
                  </form>
                ))}
              </div>
            )}
          </section>

          {/* Totaux */}
          <Card>
            <h2 className="mb-3 font-semibold">Repas du jour</h2>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {totals.map((t) => (
                <div key={t.key} className="rounded-xl bg-surface-2 px-3 py-2">
                  <dt className="text-[12px] text-ink-2">{t.label}</dt>
                  <dd className="tabular text-lg font-bold">
                    {t.s ? g1(t.s.total) : '—'} <span className="text-[13px] font-medium text-ink-3">{t.unit}</span>
                  </dd>
                  {t.goal !== null && <dd className="text-[12px] text-ink-3">objectif {g1(t.goal)} {t.unit}</dd>}
                  {t.s && t.s.count < meals.length && <dd className="text-[12px] text-ink-3">sur {t.s.count} repas renseigné{t.s.count > 1 ? 's' : ''}</dd>}
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[13px] text-ink-3">
              Valeurs que vous avez indiquées (estimations) : BILANX ne les calcule pas.{avgKcal !== null ? ` Moyenne sur 7 jours : ${avgKcal} kcal par jour renseigné.` : ''}
            </p>
          </Card>

          {/* Repas et glycémie */}
          <Card>
            <h2 className="mb-1 font-semibold">Repas et glycémie</h2>
            {meals.length ? (
              <ul className="divide-y divide-line">
                {meals.map((m) => {
                  const before = showGlucose ? readingNear(readings, m.at, -60, 0, -10) : null;
                  const after = showGlucose ? readingNear(readings, m.at, 90, 150, 120) : null;
                  return (
                    <li key={m.id} className="py-3">
                      <p className="font-medium">
                        {m.mealKind ? MEAL_KINDS[m.mealKind] : 'Repas'} · {hm(m.at)}
                      </p>
                      <p className="text-sm text-ink-2">
                        {m.description}
                        {[m.kcal !== null ? `${m.kcal} kcal` : null, m.carbsG !== null ? `${g1(m.carbsG)} g de glucides` : null].filter(Boolean).map((x) => ` · ${x}`)}
                      </p>
                      {showGlucose && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
                          <span className="text-ink-3">Glycémie</span>
                          <span className="tabular">avant : <strong>{before ? g(before.mgdl) : '—'}</strong></span>
                          <span aria-hidden className="text-ink-3">→</span>
                          <span className="tabular">2 h après : <strong>{after ? g(after.mgdl) : '—'}</strong></span>
                          {before && after && (
                            <span className="tabular text-ink-3">
                              ({after.mgdl - before.mgdl >= 0 ? '+' : '−'}
                              {g(Math.abs(after.mgdl - before.mgdl))} {unit})
                            </span>
                          )}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-ink-2">Aucun repas noté ce jour-là.</p>
            )}
            {showGlucose && <p className="mt-2 text-[13px] text-ink-3">Mesures les plus proches d’une heure avant et de 2 h après chaque repas : un rapprochement dans le temps, pas une explication.</p>}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
          {canWrite && (
            <Disclosure
              id="noter-repas"
              initialOpen={false}
              className="group scroll-mt-20 rounded-[var(--radius-card,18px)] border border-line bg-surface shadow-[var(--shadow-card)]"
              summary={
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 [&::-webkit-details-marker]:hidden">
                  <span className="grid size-9 place-items-center rounded-full bg-sage-2 text-go" aria-hidden>
                    <Icon name="plus" className="size-5" />
                  </span>
                  <h2 className="flex-1 font-semibold">Noter un repas</h2>
                  <Icon name="chevronDown" className="size-5 text-ink-3 transition-transform group-open:rotate-180" />
                </summary>
              }
            >
              <div className="border-t border-line px-4 pb-4 pt-4">
                <JournalForm date={dayIso} defaultTime={isToday ? nowTime : '12:30'} initialKind="meal" />
              </div>
            </Disclosure>
          )}
          {canWrite && (
            <Disclosure
              id="objectifs"
              className="group scroll-mt-20 rounded-[var(--radius-card,18px)] border border-line bg-surface shadow-[var(--shadow-card)]"
              summary={
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 [&::-webkit-details-marker]:hidden">
                  <span className="grid size-9 place-items-center rounded-full bg-petrol-2 text-petrol" aria-hidden>
                    <Icon name="star" className="size-5" />
                  </span>
                  <h2 className="flex-1 font-semibold">Mes objectifs</h2>
                  <Icon name="chevronDown" className="size-5 text-ink-3 transition-transform group-open:rotate-180" />
                </summary>
              }
            >
              <div className="border-t border-line px-4 pb-4 pt-4">
                <NutritionGoalsForm initial={goals as unknown as Record<string, number | null>} />
              </div>
            </Disclosure>
          )}
        </div>
      </div>
    </div>
  );
}
