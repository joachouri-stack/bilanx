import type { Metadata } from 'next';
import Link from 'next/link';
import { boosterStatus, latestByVaccine } from '@bilanx/domain';
import type { VaccinationRow } from '@bilanx/records';
import { DEMO_TIMEZONE } from '@/lib/demo-data';
import { appContext, moduleAllowed } from '@/lib/server/context';
import { carePlans, documents, vaccinations } from '@/lib/server/auth';
import { deleteVaccinationAction } from '@/lib/server/actions';
import { CarePlanForm } from '@/components/care-plan-form';
import { dayFr, PlansList } from '@/components/care-plans-list';
import { VaccinationForm } from '@/components/vaccination-form';
import { Disclosure } from '@/components/disclosure';
import { Card, CardHeader, Chip, EmptyState, PageHeader, buttonClass } from '@/components/ui';
import { Icon } from '@/components/icon';
import { ModuleForbidden } from '@/components/module-forbidden';

export const metadata: Metadata = { title: 'Prévention' };

const longDay = (iso: string) => dayFr(iso, { day: 'numeric', month: 'long', year: 'numeric' });

function BoosterChip({ v, today }: { v: VaccinationRow; today: string }) {
  const st = boosterStatus(v.nextDue, v.remindDays, today);
  if (st.status === 'none') return null;
  if (st.status === 'overdue') return <Chip tone="red">rappel prévu le {longDay(v.nextDue!)}, date passée</Chip>;
  if (st.status === 'soon') return <Chip tone="amber">rappel le {longDay(v.nextDue!)}</Chip>;
  return <Chip tone="neutral">rappel en {dayFr(v.nextDue!, { month: 'long', year: 'numeric' })}</Chip>;
}

/**
 * Espace Prévention : carnet de vaccination, dépistages et bilans de prévention choisis par la
 * personne, et rappel des suivis réguliers (gérés avec les rendez-vous). Aucune recommandation :
 * dates et fréquences sont celles que la personne indique.
 */
export default async function PreventionPage({ searchParams }: { searchParams: Promise<{ vaccin?: string; suivi_ok?: string }> }) {
  const ctx = await appContext();
  const name = ctx.active.kind === 'real' ? ctx.active.access.displayName : 'Claire';
  if (!moduleAllowed(ctx.active, 'appointments')) return <ModuleForbidden title="Prévention" profileName={name} />;
  if (ctx.active.kind !== 'real')
    return (
      <div className="fade-in">
        <PageHeader title="Prévention" />
        <EmptyState title="Pas de prévention dans la démonstration" description="Choisissez votre profil pour tenir votre carnet de vaccination et vos dépistages." />
      </div>
    );
  const sp = await searchParams;
  const pid = ctx.active.access.profileId;
  const canWrite = moduleAllowed(ctx.active, 'appointments', 'write');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: DEMO_TIMEZONE }).format(new Date());
  const [vacs, plans, docs] = await Promise.all([
    vaccinations().list(ctx.user, pid),
    carePlans().list(ctx.user, pid),
    moduleAllowed(ctx.active, 'documents')
      ? documents()
          .list(ctx.user, pid)
          .catch(() => [])
      : Promise.resolve([]),
  ]);
  const vaccineDocs = docs.filter((d) => d.kind === 'vaccination' || d.folder === 'attestation').map((d) => ({ id: d.id, title: d.title }));
  const docTitle = new Map(docs.map((d) => [d.id, d.title]));
  const screenings = plans.filter((p) => p.category === 'depistage');
  const suivis = plans.filter((p) => p.category !== 'depistage');
  const latest = latestByVaccine(vacs);
  const boosters = latest
    .map((v) => ({ v, st: boosterStatus(v.nextDue, v.remindDays, today) }))
    .filter((x) => x.st.status !== 'none')
    .sort((a, b) => (a.v.nextDue! < b.v.nextDue! ? -1 : 1));
  const vacTodo = boosters.filter((x) => x.st.status === 'soon' || x.st.status === 'overdue').length;
  const screenTodo = screenings.filter((p) => p.status === 'soon' || p.status === 'late').length;
  const suiviTodo = suivis.filter((p) => p.status === 'soon' || p.status === 'late').length;

  return (
    <div className="fade-in">
      <PageHeader title="Prévention" />
      <p className="mb-4 px-1 text-sm text-ink-2">
        Vos vaccinations, dépistages et bilans de prévention. BILANX n’établit aucun calendrier médical : les dates et fréquences sont celles que vous indiquez (carnet,
        médecin, pharmacien).
      </p>
      {sp.vaccin && (
        <p role="status" className="mb-4 rounded-xl bg-sage-2 px-4 py-3 text-sm">
          {sp.vaccin === 'supprime' ? 'Vaccination supprimée.' : sp.vaccin === 'modifie' ? 'Vaccination enregistrée.' : 'Vaccination ajoutée.'}
        </p>
      )}
      {sp.suivi_ok && (
        <p role="status" className="mb-4 rounded-xl bg-sage-2 px-4 py-3 text-sm">
          {sp.suivi_ok === 'supprime' ? 'Dépistage supprimé.' : sp.suivi_ok === 'modifie' ? 'Dépistage enregistré.' : 'Dépistage ajouté.'}
        </p>
      )}

      <section aria-label="Résumé" className="mb-4 grid grid-cols-3 gap-2">
        {[
          { href: '#vaccinations', label: 'Rappels de vaccin', n: vacTodo },
          { href: '#depistages', label: 'Dépistages à prendre', n: screenTodo },
          { href: '/rendez-vous#a-faire', label: 'Suivis à prendre', n: suiviTodo },
        ].map((x) => (
          <a key={x.label} href={x.href} className="flex min-h-20 flex-col justify-between rounded-2xl border border-line bg-surface p-3 shadow-[var(--shadow-card)]">
            <span className={`tabular text-2xl font-bold ${x.n ? 'text-amber' : 'text-ink'}`}>{x.n}</span>
            <span className="text-[13px] leading-tight text-ink-2">{x.label}</span>
          </a>
        ))}
      </section>

      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        <section id="vaccinations" aria-label="Carnet de vaccination" className="scroll-mt-20">
          <Card>
            <CardHeader title="Carnet de vaccination" icon="syringe" />
            {boosters.length > 0 && (
              <div className="mb-3">
                <h3 className="mb-1.5 text-sm font-semibold text-ink-2">Prochains rappels</h3>
                <ul className="flex flex-col gap-1.5" aria-label="Prochains rappels">
                  {boosters.map(({ v }) => (
                    <li key={v.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{v.vaccine}</span>
                      <BoosterChip v={v} today={today} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {vacs.length ? (
              <ul className="divide-y divide-line" aria-label="Vaccinations">
                {vacs.map((v) => (
                  <li key={v.id} className="py-2.5">
                    <details className="group">
                      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{v.vaccine}</span>
                          <span className="block text-[13px] text-ink-3">
                            {[longDay(v.givenOn), v.dose, v.lot && `lot ${v.lot}`].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <Icon name="chevronDown" className="size-5 shrink-0 text-ink-3 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="mt-2 rounded-2xl border border-line p-3">
                        {v.note && <p className="mb-2 text-sm text-ink-2">{v.note}</p>}
                        {v.documentId && docTitle.has(v.documentId) && (
                          <Link href={`/documents/${v.documentId}`} className="mb-2 flex min-h-11 items-center gap-2 text-sm font-medium text-petrol">
                            <Icon name="document" className="size-4" />
                            Justificatif : {docTitle.get(v.documentId)}
                          </Link>
                        )}
                        {canWrite && (
                          <>
                            <VaccinationForm
                              today={today}
                              documents={vaccineDocs}
                              initial={{ id: v.id, vaccine: v.vaccine, givenOn: v.givenOn, dose: v.dose, lot: v.lot, note: v.note, nextDue: v.nextDue, remindDays: v.remindDays, documentId: v.documentId }}
                            />
                            <form action={deleteVaccinationAction} className="mt-2">
                              <input type="hidden" name="id" value={v.id} />
                              <button type="submit" className={buttonClass({ variant: 'ghost', className: 'w-full text-red' })}>
                                Supprimer cette vaccination
                              </button>
                            </form>
                          </>
                        )}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-2">Aucune vaccination notée. Recopiez votre carnet au fil de l’eau : vaccin, date et, s’il est indiqué, le prochain rappel.</p>
            )}
            {canWrite && (
              <Disclosure
                id="ajouter-vaccin"
                className="group mt-3"
                initialOpen={!vacs.length}
                summary={
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-line font-semibold text-petrol [&::-webkit-details-marker]:hidden">
                    <Icon name="plus" className="size-5" />
                    Ajouter une vaccination
                  </summary>
                }
              >
                <div className="mt-3">
                  <VaccinationForm today={today} documents={vaccineDocs} />
                </div>
              </Disclosure>
            )}
            <Link href="/documents?cat=vaccinations" className="mt-3 flex min-h-11 items-center gap-2 text-sm font-medium text-petrol">
              <Icon name="folder" className="size-4" />
              Documents de vaccination
              <Icon name="chevronRight" className="size-4" />
            </Link>
          </Card>
        </section>

        <div className="flex flex-col gap-4">
          <section id="depistages" aria-label="Dépistages et bilans" className="scroll-mt-20">
            <Card>
              <CardHeader title="Dépistages et bilans" icon="shield" />
              {screenings.length ? (
                <PlansList plans={screenings} today={today} canWrite={canWrite} category="depistage" />
              ) : (
                <p className="text-sm text-ink-2">
                  Aucun dépistage suivi. Ajoutez ceux que votre médecin vous a conseillés, avec la fréquence qu’il vous a indiquée : BILANX vous préviendra quand reprendre
                  rendez-vous.
                </p>
              )}
              {canWrite && (
                <details className="group mt-3" open={!screenings.length}>
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-line font-semibold text-petrol [&::-webkit-details-marker]:hidden">
                    <Icon name="plus" className="size-5" />
                    Ajouter un dépistage ou un bilan
                  </summary>
                  <div className="mt-3">
                    <CarePlanForm today={today} category="depistage" initial={{ everyMonths: 12, icon: 'user' }} />
                  </div>
                </details>
              )}
            </Card>
          </section>

          <Card>
            <CardHeader title="Suivis réguliers" icon="clock" />
            <p className="text-sm text-ink-2">
              {suivis.length
                ? `${suivis.length} suivi${suivis.length > 1 ? 's' : ''} régulier${suivis.length > 1 ? 's' : ''}${suiviTodo ? `, dont ${suiviTodo} à prendre` : ', tous à jour'}.`
                : 'Aucun suivi régulier (diabétologue, dentiste, podologue…).'}
            </p>
            <Link href="/rendez-vous#mes-suivis" className={buttonClass({ variant: 'secondary', className: 'mt-3 w-full' })}>
              Gérer mes suivis réguliers
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
