import { carePlanFrequency } from '@bilanx/domain';
import type { CarePlanRow } from '@bilanx/records';
import { DEMO_TIMEZONE } from '@/lib/demo-data';
import { deleteCarePlanAction, setCarePlanLastDoneAction } from '@/lib/server/actions';
import type { DocCategoryIcon } from '@/lib/document-categories';
import { CarePlanForm } from './care-plan-form';
import { DocIcon } from './documents-icons';
import { buttonClass } from './ui';

/** Liste des suivis réguliers ou des dépistages (rendez-vous et espace Prévention). */

export const dayFr = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat('fr-FR', { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)).replace('.', '');

const PLAN_TONE: Record<string, string> = {
  drop: 'bg-glucose-2 text-glucose',
  flask: 'bg-glucose-2 text-glucose',
  foot: 'bg-sage-2 text-sage',
  vessel: 'bg-red-2 text-red',
  tooth: 'bg-indigo-2 text-indigo',
  eye: 'bg-indigo-2 text-indigo',
  heart: 'bg-rose-2 text-rose',
  brain: 'bg-violet-2 text-violet',
  ear: 'bg-amber-2 text-amber',
  kidney: 'bg-petrol-2 text-petrol',
};
const planTone = (icon: string) => PLAN_TONE[icon] ?? 'bg-violet-2 text-violet';

export function PlanIcon({ p, size = 'size-11' }: { p: { icon: string }; size?: string }) {
  return (
    <span className={`grid ${size} shrink-0 place-items-center rounded-2xl ${planTone(p.icon)}`} aria-hidden>
      <DocIcon name={p.icon as DocCategoryIcon} className="size-[22px]" />
    </span>
  );
}

/** État en mots : « En retard de 5 jours », « À prendre avant le 5 déc. », « RDV pris le 2 févr. »… */
export function planStatus(p: CarePlanRow): { text: string; short: string; sub: string; tone: string; bar: string } {
  const d = p.daysToDue ?? 0;
  if (p.status === 'booked' && p.nextAppointment) {
    const on = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: DEMO_TIMEZONE }).format(p.nextAppointment.startsAt).replace('.', '');
    return { text: `RDV pris le ${on}`, short: on, sub: 'RDV pris', tone: 'text-go', bar: 'bg-go' };
  }
  if (p.status === 'late') return { text: `En retard de ${-d} jour${-d > 1 ? 's' : ''}`, short: `+${-d} j`, sub: 'en retard', tone: 'text-red', bar: 'bg-red' };
  if (p.status === 'soon') return { text: `À prendre avant le ${dayFr(p.due!)}`, short: `${d} j`, sub: `avant le ${dayFr(p.due!)}`, tone: 'text-amber', bar: 'bg-amber' };
  if (p.status === 'unknown') return { text: 'Dernier passage à indiquer', short: '?', sub: 'à compléter', tone: 'text-ink-2', bar: 'bg-ink-3' };
  const months = Math.round(d / 30);
  return {
    text: `Prochain vers ${dayFr(p.due!, { month: 'long', year: 'numeric' })}`,
    short: dayFr(p.due!, { month: 'short' }).replace(/^./, (c) => c.toUpperCase()),
    sub: months >= 1 ? `dans ~${months} mois` : `dans ${d} jours`,
    tone: 'text-ink',
    bar: 'bg-ink-3',
  };
}


export function PlansList({ plans, today, canWrite, category }: { plans: CarePlanRow[]; today: string; canWrite: boolean; category?: 'depistage' }) {
  const back = category === 'depistage' ? <input type="hidden" name="retour" value="prevention" /> : null;
  return (
    <ul className="divide-y divide-line">
      {plans.map((p) => {
        const st = planStatus(p);
        return (
          <li key={p.id} className="py-3 first:pt-0 last:pb-0">
            <details className="group">
              <summary className="flex cursor-pointer list-none flex-col gap-2 [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-3">
                  <PlanIcon p={p} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-tight">{p.label}</span>
                    <span className="block text-[13px] text-ink-3">{carePlanFrequency(p)}</span>
                  </span>
                  <span className={`shrink-0 text-right font-bold tabular ${st.tone}`}>
                    {st.short}
                    <span className="block text-[12px] font-medium text-ink-3">{st.sub}</span>
                  </span>
                </span>
                {p.progress !== null && (
                  <span className="relative ml-14 block h-2 rounded-full bg-surface-2" aria-hidden>
                    <span className={`absolute inset-y-0 left-0 rounded-full ${st.bar}`} style={{ width: `${Math.max(4, p.progress * 100)}%` }} />
                    {p.remindAt !== null && <span className="absolute -top-1 h-4 w-0.5 rounded bg-ink-3" style={{ left: `${p.remindAt * 100}%` }} />}
                  </span>
                )}
              </summary>
              <div className="mt-3 rounded-2xl border border-line p-3">
                {p.status === 'unknown' && canWrite && (
                  <form action={setCarePlanLastDoneAction} className="mb-3 flex items-end gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    {back}
                    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium">
                      Date du dernier passage
                      <input type="date" name="lastDone" max={today} required className="min-h-11 w-full rounded-xl border border-line bg-surface px-3" />
                    </label>
                    <button type="submit" className={buttonClass({ variant: 'primary' })}>
                      OK
                    </button>
                  </form>
                )}
                <p className="mb-3 text-sm text-ink-2">
                  {p.lastDone
                    ? `Dernier passage : ${dayFr(p.lastDone, { day: 'numeric', month: 'long', year: 'numeric' })}${p.lastDoneSource === 'lab' ? ' (dernière analyse)' : p.lastDoneSource === 'appointment' ? ' (rendez-vous)' : ''}.`
                    : 'Dernier passage inconnu.'}
                  {p.due ? ` Échéance : ${dayFr(p.due, { day: 'numeric', month: 'long', year: 'numeric' })}, rappel le ${dayFr(p.remindOn!, { day: 'numeric', month: 'long' })}.` : ''}
                </p>
                {canWrite && (
                  <>
                    <CarePlanForm
                      today={today}
                      category={category}
                      initial={{
                        id: p.id,
                        label: p.label,
                        icon: p.icon,
                        specialty: p.specialty ?? '',
                        everyMonths: p.everyMonths,
                        fixedMonth: p.fixedMonth,
                        remindDays: p.remindDays,
                        lastDone: p.lastDoneManual,
                        labAnalyte: p.labAnalyte,
                      }}
                    />
                    <form action={deleteCarePlanAction} className="mt-2">
                      <input type="hidden" name="id" value={p.id} />
                      {back}
                      <button type="submit" className={buttonClass({ variant: 'ghost', className: 'w-full text-red' })}>
                        {category === 'depistage' ? 'Supprimer ce dépistage' : 'Supprimer ce suivi'}
                      </button>
                    </form>
                  </>
                )}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

