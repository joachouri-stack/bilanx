import type { Metadata } from 'next';
import Link from 'next/link';
import { boosterStatus, formatLabResultFr, formatVital, getAnalyte, LAB_QUALITATIVE_LABELS, latestByVaccine, VITAL_KINDS, type VitalKind } from '@bilanx/domain';
import { DEMO_TIMEZONE } from '@/lib/demo-data';
import { appContext, moduleAllowed } from '@/lib/server/context';
import { appointments, carePlans, medications, vaccinations, vitals } from '@/lib/server/auth';
import { labResults } from '@/lib/server/data';
import { consultationPrep, latestPerAnalyte } from '@/lib/server/summary';
import { analyteHref } from '@/lib/navigation';
import { ConsultationPrepCard, RefChip } from '@/components/consultation-prep';
import { Card, CardHeader, EmptyState, PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Synthèse' };

const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: DEMO_TIMEZONE });
const fmtWhen = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: DEMO_TIMEZONE });

/**
 * Synthèse structurée du dossier : faits rassemblés à partir des données enregistrées (derniers
 * résultats, mesures, traitements en cours, échéances, changements du mois). Calculée par BILANX,
 * sans service d'IA externe et sans interprétation médicale.
 */
export default async function SynthesePage() {
  const ctx = await appContext();
  if (ctx.active.kind !== 'real')
    return (
      <div className="fade-in">
        <PageHeader title="Synthèse" />
        <EmptyState title="Pas de synthèse sur la démonstration" description="Choisissez votre profil : la synthèse se construit à partir de vos propres données." />
      </div>
    );
  const pid = ctx.active.access.profileId;
  const can = (m: Parameters<typeof moduleAllowed>[1]) => moduleAllowed(ctx.active, m);
  const now = new Date();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: DEMO_TIMEZONE }).format(now);
  const [labs, vit, meds, appts, plans, vacs, month] = await Promise.all([
    can('lab') ? labResults(ctx) : Promise.resolve(null),
    can('vitals') ? vitals().latest(ctx.user, pid) : Promise.resolve(null),
    can('medications') ? medications().list(ctx.user, pid) : Promise.resolve(null),
    can('appointments') ? appointments().list(ctx.user, pid) : Promise.resolve(null),
    can('appointments') ? carePlans().list(ctx.user, pid) : Promise.resolve(null),
    can('appointments') ? vaccinations().list(ctx.user, pid) : Promise.resolve(null),
    consultationPrep(ctx, new Date(now.getTime() - 30 * 86_400_000)),
  ]);
  const latest = labs ? latestPerAnalyte(labs) : [];
  const outside = latest.filter((l) => l.status === 'above' || l.status === 'below');
  const lastLab = latest[0]?.row.sampledAt ?? null;
  const vitList = vit ? (Object.keys(VITAL_KINDS) as VitalKind[]).filter((k) => vit[k]).map((k) => ({ k, row: vit[k]! })) : [];
  const todoPlans = plans?.filter((p) => p.status === 'soon' || p.status === 'late') ?? [];
  const todoVacs = vacs ? latestByVaccine(vacs).filter((v) => ['soon', 'overdue'].includes(boosterStatus(v.nextDue, v.remindDays, today).status)) : [];

  return (
    <div className="fade-in">
      <PageHeader title="Synthèse" subtitle={ctx.active.access.displayName} />
      <p className="mb-4 rounded-xl bg-petrol-2 px-4 py-3 text-sm">
        Vos données, rassemblées et triées par BILANX (sans service d’intelligence artificielle extérieur). Aucune interprétation médicale : seules les valeurs de
        référence imprimées par le laboratoire servent de repère. Pour un document à remettre à un soignant, utilisez « Partager avec un soignant ».
      </p>
      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {labs && (
            <Card>
              <CardHeader title="Analyses" icon="flask" />
              {latest.length === 0 ? (
                <p className="text-sm text-ink-2">Aucun résultat d’analyse enregistré.</p>
              ) : (
                <>
                  <p className="mb-2 text-sm text-ink-2">
                    {latest.length} analyse{latest.length > 1 ? 's' : ''} suivie{latest.length > 1 ? 's' : ''}
                    {lastLab ? `, dernier résultat le ${fmt.format(lastLab)}` : ''}.{' '}
                    {outside.length
                      ? `${outside.length} dernier${outside.length > 1 ? 's' : ''} résultat${outside.length > 1 ? 's' : ''} hors des références du laboratoire :`
                      : 'Aucun dernier résultat hors des références du laboratoire (quand elles sont indiquées).'}
                  </p>
                  {outside.length > 0 && (
                    <ul className="divide-y divide-line" aria-label="Hors des références du laboratoire">
                      {outside.map(({ row, status }) => (
                        <li key={row.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
                          <Link href={analyteHref(row.analyteCode)} className="min-w-0 flex-1 hover:text-petrol">
                            <span className="font-medium">{getAnalyte(row.analyteCode)?.nameFr ?? row.analyteCode}</span>{' '}
                            <span className="tabular">
                              {row.value !== null ? formatLabResultFr({ value: row.value, unit: row.unit }) : row.qualitative ? LAB_QUALITATIVE_LABELS[row.qualitative] : ''}
                            </span>
                            <span className="block text-[13px] text-ink-3">{fmt.format(row.sampledAt)}</span>
                          </Link>
                          <RefChip status={status} />
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link href="/analyses" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-petrol">
                    Toutes les analyses
                  </Link>
                </>
              )}
            </Card>
          )}
          {vit && (
            <Card>
              <CardHeader title="Dernières mesures" icon="chart" />
              {vitList.length ? (
                <ul className="divide-y divide-line">
                  {vitList.map(({ k, row }) => (
                    <li key={k} className="flex items-center justify-between gap-3 py-2">
                      <Link href={`/indicateurs/${k}`} className="hover:text-petrol">
                        {VITAL_KINDS[k].label}
                        <span className="block text-[13px] text-ink-3">{fmt.format(row.measuredAt)}</span>
                      </Link>
                      <span className="tabular font-semibold">{formatVital(k, row.value, row.value2)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-2">Aucune mesure (tension, pouls, température…) enregistrée.</p>
              )}
            </Card>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {meds && (
            <Card>
              <CardHeader title="Traitements en cours" icon="pill" />
              {meds.current.length ? (
                <ul className="flex flex-col gap-1.5">
                  {meds.current.map((m) => (
                    <li key={m.id}>
                      <Link href={`/medicaments/${m.id}`} className="font-medium hover:text-petrol">
                        {[m.name, m.strength].filter(Boolean).join(' ')}
                      </Link>
                      {m.posology && <span className="block text-[13px] text-ink-3">{m.posology}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-2">Aucun traitement en cours enregistré.</p>
              )}
            </Card>
          )}
          {appts && (
            <Card>
              <CardHeader title="À venir" icon="calendar" />
              <ul className="flex flex-col gap-1.5 text-sm">
                <li>
                  {appts.upcoming[0] ? (
                    <Link href={`/rendez-vous/${appts.upcoming[0].id}`} className="hover:text-petrol">
                      Prochain rendez-vous : <span className="font-medium first-letter:uppercase">{[appts.upcoming[0].specialty, appts.upcoming[0].practitioner].filter(Boolean).join(' — ') || 'Rendez-vous'}</span>,{' '}
                      {fmtWhen.format(appts.upcoming[0].startsAt)}
                    </Link>
                  ) : (
                    'Aucun rendez-vous à venir.'
                  )}
                </li>
                <li>
                  <Link href="/rendez-vous#a-faire" className="hover:text-petrol">
                    {todoPlans.length ? `Rendez-vous à prendre : ${todoPlans.map((p) => p.label).join(', ')}` : 'Aucun suivi ni dépistage à prendre.'}
                  </Link>
                </li>
                <li>
                  <Link href="/prevention#vaccinations" className="hover:text-petrol">
                    {todoVacs.length ? `Rappels de vaccin proches : ${todoVacs.map((v) => v.vaccine).join(', ')}` : 'Aucun rappel de vaccin proche (parmi ceux notés).'}
                  </Link>
                </li>
              </ul>
            </Card>
          )}
          <ConsultationPrepCard
            prep={month}
            sinceLabel="ces 30 derniers jours"
            title="Ces 30 derniers jours"
            intro="Nouveaux résultats, traitements commencés ou arrêtés, effets indésirables et ressenti noté depuis 30 jours."
          />
        </div>
      </div>
    </div>
  );
}
