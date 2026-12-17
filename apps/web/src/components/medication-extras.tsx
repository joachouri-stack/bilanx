'use client';

import { useActionState } from 'react';
import { PICKUP_CHOICES, type PickupPlan } from '@bilanx/domain';
import { addEffectAction, setPickupAction, setStockAction, type FormState } from '@/lib/server/actions';
import { Alert, SubmitButton } from './forms';

const input = 'min-h-11 w-full min-w-0 rounded-xl border bg-surface px-3 text-base outline-none focus:border-petrol focus:ring-2 focus:ring-petrol-2';
const cls = (err?: string) => `${input} ${err ? 'border-red' : 'border-line'}`;

/** Comptage du stock (unités restantes aujourd'hui) et délai d'alerte de renouvellement. */
export function StockForm({ id, units, alertDays }: { id: string; units: number | null; alertDays: number }) {
  const [state, action] = useActionState(setStockAction, {} as FormState);
  return (
    <form action={action} className="flex flex-col gap-3" key={state.attempt ?? 'initial'}>
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      {state.errors?.form && !state.ok && <Alert tone="error">{state.errors.form}</Alert>}
      <input type="hidden" name="id" value={id} />
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Il me reste (unités)
          <input name="units" inputMode="decimal" defaultValue={state.values?.units ?? (units === null ? '' : String(units).replace('.', ','))} placeholder="ex. 28" className={cls()} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Me prévenir
          <select name="alertDays" defaultValue={state.values?.alertDays ?? String(alertDays)} className={cls()}>
            {[3, 5, 7, 10, 14, 21, 30].map((d) => (
              <option key={d} value={d}>
                {d} jours avant
              </option>
            ))}
          </select>
        </label>
      </div>
      <SubmitButton pendingLabel="Enregistrement…">Enregistrer le comptage</SubmitButton>
      <p className="text-[13px] text-ink-3">Comptez les comprimés (ou gélules, sachets…) qui restent aujourd’hui. Laissez vide pour ne plus suivre le stock.</p>
    </form>
  );
}

/** Récupération à la pharmacie : date de la première récupération et fréquence (date vide = ne plus suivre). */
export function PickupForm({ id, plan, today }: { id: string; plan: PickupPlan | null; today: string }) {
  const [state, action] = useActionState(setPickupAction, {} as FormState);
  const current = plan ? (PICKUP_CHOICES.find((c) => c.every === plan.every && c.unit === plan.unit)?.value ?? '1-month') : '1-month';
  return (
    <form action={action} className="flex flex-col gap-3" key={state.attempt ?? 'initial'}>
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      {state.errors?.form && !state.ok && <Alert tone="error">{state.errors.form}</Alert>}
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Première récupération
          <input type="date" name="first" defaultValue={state.values?.first ?? plan?.first ?? today} className={cls()} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Ensuite
          <select name="every" defaultValue={state.values?.every ?? current} className={cls()}>
            {PICKUP_CHOICES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <SubmitButton pendingLabel="Enregistrement…">Enregistrer les récupérations</SubmitButton>
      <p className="text-[13px] text-ink-3">Date de votre première récupération à la pharmacie ; les suivantes sont calculées et affichées dans l’agenda. Videz la date pour ne plus suivre.</p>
    </form>
  );
}

/** Déclarer un effet indésirable ressenti (date, description, intensité 0–10). */
export function EffectForm({ medicationId, today }: { medicationId: string; today: string }) {
  const [state, action] = useActionState(addEffectAction, {} as FormState);
  const fe = state.fieldErrors ?? {};
  const v = state.ok ? {} : (state.values ?? {});
  return (
    <form action={action} className="flex flex-col gap-3" key={state.attempt ?? 'initial'}>
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      {state.errors?.form && !state.ok && <Alert tone="error">{state.errors.form}</Alert>}
      <input type="hidden" name="medicationId" value={medicationId} />
      <label className="flex flex-col gap-1 text-sm font-medium">
        Ce que vous avez ressenti
        <input name="description" maxLength={500} defaultValue={v.description} placeholder="ex. nausées le matin" className={cls(fe.description)} />
        {fe.description && <span role="alert" className="text-sm text-red">{fe.description}</span>}
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Date
          <input type="date" name="occurredOn" max={today} defaultValue={v.occurredOn ?? today} className={cls(fe.occurredOn)} />
          {fe.occurredOn && <span role="alert" className="text-sm text-red">{fe.occurredOn}</span>}
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          <span>
            Intensité <span className="font-normal text-ink-3">(0 à 10)</span>
          </span>
          <input name="severity" type="number" min={0} max={10} inputMode="numeric" defaultValue={v.severity} className={cls(fe.severity)} />
          {fe.severity && <span role="alert" className="text-sm text-red">{fe.severity}</span>}
        </label>
      </div>
      <SubmitButton pendingLabel="Enregistrement…">Noter cet effet</SubmitButton>
    </form>
  );
}
