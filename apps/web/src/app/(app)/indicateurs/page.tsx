import type { Metadata } from 'next';
import Link from 'next/link';
import { addDays, bodyMassIndex, formatVital } from '@bilanx/domain';
import { demoToday } from '@/lib/demo-data';
import { appContext, moduleAllowed } from '@/lib/server/context';
import { vitals } from '@/lib/server/auth';
import { weightRange } from '@/lib/server/weight-data';
import { VITAL_META, VITAL_ORDER } from '@/lib/vital-meta';
import { TONES } from '@/lib/tones';
import { EmptyState, PageHeader, buttonClass } from '@/components/ui';
import { Icon } from '@/components/icon';
import { DocIcon } from '@/components/documents-icons';
import { Disclosure, OpenDisclosureLink } from '@/components/disclosure';
import { ModuleForbidden } from '@/components/module-forbidden';
import { VitalForm } from '@/components/vital-form';

export const metadata: Metadata = { title: 'Indicateurs de santé' };
export const dynamic = 'force-dynamic';

const fmtDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
const nowParis = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());

/**
 * Indicateurs de santé : une tuile par indicateur (dernière valeur et sa date), IMC calculé, liens vers les
 * rubriques qui ont leur propre page (glycémie, HbA1c, poids), et saisie d'une mesure.
 */
export default async function VitalsPage() {
  const ctx = await appContext();
  const name = ctx.active.kind === 'real' ? ctx.active.access.displayName : 'Claire';
  if (!moduleAllowed(ctx.active, 'vitals')) return <ModuleForbidden title="Indicateurs de santé" profileName={name} />;
  if (ctx.active.kind !== 'real')
    return (
      <div className="fade-in">
        <PageHeader title="Indicateurs de santé" />
        <EmptyState title="Pas d’indicateurs dans la démonstration" description="Choisissez votre profil pour noter votre tension, votre fréquence cardiaque ou votre température." />
      </div>
    );
  const pid = ctx.active.access.profileId;
  const canWrite = moduleAllowed(ctx.active, 'vitals', 'write');
  const today = demoToday(new Date());
  const [latest, weights] = await Promise.all([
    vitals().latest(ctx.user, pid),
    moduleAllowed(ctx.active, 'activity') ? weightRange(ctx, addDays(today, -3660), today, today) : Promise.resolve([]),
  ]);
  const lastWeight = weights.at(-1) ?? null;
  const height = latest.height ?? null;
  const bmi = lastWeight && height ? bodyMassIndex(lastWeight.kg, height.value) : null;
  const card = 'flex h-full min-h-28 flex-col rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-petrol';

  return (
    <div className="fade-in">
      <PageHeader
        title="Indicateurs de santé"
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
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-labelledby="mes-mesures">
            <h2 id="mes-mesures" className="mb-2.5 px-1 text-[15px] font-semibold">
              Mes mesures
            </h2>
            <ul className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
              {VITAL_ORDER.map((k) => {
                const m = VITAL_META[k];
                const last = latest[k];
                return (
                  <li key={k} className="min-w-0">
                    <Link href={`/indicateurs/${k}`} className={card}>
                      <span className="flex items-center gap-2">
                        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${TONES[m.tone].soft}`} aria-hidden>
                          <DocIcon name={m.icon} className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1 text-[14px] font-semibold leading-tight">{m.short}</span>
                      </span>
                      {last ? (
                        <>
                          <span className="tabular mt-auto pt-3 text-xl font-bold leading-tight">{formatVital(k, last.value, last.value2)}</span>
                          <span className="text-[13px] text-ink-3">{fmtDay.format(last.measuredAt).replace('.', '')}</span>
                        </>
                      ) : (
                        <span className="mt-auto pt-3 text-[13px] text-ink-3">Aucune mesure</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="autres-rubriques">
            <h2 id="autres-rubriques" className="mb-2.5 px-1 text-[15px] font-semibold">
              Dans leurs rubriques
            </h2>
            <ul className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
              {[
                { href: '/glycemie', label: 'Glycémie', icon: 'drop', tone: TONES.glucose.soft, value: null as string | null, sub: 'capteur et lecteur' },
                { href: '/hba1c', label: 'HbA1c', icon: 'flask', tone: TONES.petrol.soft, value: null, sub: 'prises de sang' },
                {
                  href: '/poids',
                  label: 'Poids',
                  icon: 'scale',
                  tone: TONES.indigo.soft,
                  value: lastWeight ? `${lastWeight.kg.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg` : null,
                  sub: lastWeight ? fmtDay.format(new Date(`${lastWeight.day}T12:00:00Z`)).replace('.', '') : 'aucune pesée',
                },
                {
                  href: height ? '/poids' : '/indicateurs/height',
                  label: 'IMC',
                  icon: 'chart',
                  tone: TONES.sage.soft,
                  value: bmi !== null ? bmi.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null,
                  sub: bmi !== null ? 'calculé (poids et taille)' : height ? 'ajoutez une pesée' : 'ajoutez votre taille',
                },
              ].map((t) => (
                <li key={t.label} className="min-w-0">
                  <Link href={t.href} className={card}>
                    <span className="flex items-center gap-2">
                      <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${t.tone}`} aria-hidden>
                        <DocIcon name={t.icon as 'drop'} className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1 text-[14px] font-semibold leading-tight">{t.label}</span>
                    </span>
                    {t.value && <span className="tabular mt-auto pt-3 text-xl font-bold leading-tight">{t.value}</span>}
                    <span className={`text-[13px] text-ink-3 ${t.value ? '' : 'mt-auto pt-3'}`}>{t.sub}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <p className="px-1 text-[13px] text-ink-3">
            Les valeurs sont celles que vous avez mesurées ou importées ; BILANX ne les interprète pas. L’IMC est un calcul (poids ÷ taille²), pas une mesure.
          </p>
        </div>

        {canWrite && (
          <Disclosure
            id="nouvelle-mesure"
            className="group scroll-mt-20 rounded-[var(--radius-card,18px)] border border-line bg-surface shadow-[var(--shadow-card)] lg:sticky lg:top-4"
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
              <VitalForm today={new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date())} nowTime={nowParis()} />
            </div>
          </Disclosure>
        )}
      </div>
    </div>
  );
}
