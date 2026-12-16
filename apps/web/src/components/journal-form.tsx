'use client';

import { useActionState, useState } from 'react';
import { BODY_LOCATIONS, JOURNAL_KINDS, KINDS_WITH_DURATION, KINDS_WITH_INTENSITY, MEAL_KINDS, SCORE_SCALES, type JournalKind } from '@bilanx/domain';
import { addJournalAction, type FormState } from '@/lib/server/actions';
import { Alert, SubmitButton } from './forms';
import { Icon, type IconName } from './icon';
import { Meta } from './ui';

/** Icône des types les plus courants (les autres n'en ont pas : pas d'émoji dans l'interface). */
const KIND_ICON: Partial<Record<JournalKind, IconName>> = { meal: 'meal', activity: 'steps', medication: 'pill', hydration: 'drop' };

const input = 'min-h-11 w-full rounded-xl border bg-surface px-3 text-base outline-none focus:border-petrol focus:ring-2 focus:ring-petrol-2';
const cls = (err?: string) => `${input} ${err ? 'border-red' : 'border-line'}`;
const Err = ({ msg }: { msg?: string }) =>
  msg ? (
    <p role="alert" className="text-sm text-red">
      {msg}
    </p>
  ) : null;

/** Repas suggéré selon l'heure, seulement comme valeur de départ du menu (modifiable). */
function mealFor(time: string): string {
  const h = Number(time.slice(0, 2));
  return h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 18 ? 'snack' : 'dinner';
}

export function JournalForm({ date, defaultTime, initialKind }: { date: string; defaultTime: string; initialKind?: JournalKind }) {
  const [state, action] = useActionState(addJournalAction, {} as FormState);
  const v: Record<string, string | undefined> = state.ok ? { kind: state.values?.kind } : (state.values ?? {});
  const fe = state.fieldErrors ?? {};
  const [kind, setKind] = useState<JournalKind>((v.kind as JournalKind) ?? initialKind ?? 'meal');
  const scale = SCORE_SCALES[kind];
  const [water, setWater] = useState(v.volumeMl ?? '');
  const time = v.time ?? defaultTime;

  return (
    <form action={action} className="flex flex-col gap-3.5" key={state.attempt ?? 'initial'}>
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      {state.errors?.form && !state.ok && <Alert tone="error">{state.errors.form}</Alert>}
      <input type="hidden" name="kind" value={kind} />
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Type</legend>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(JOURNAL_KINDS) as JournalKind[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm ${kind === k ? 'border-petrol bg-petrol-2 font-medium text-petrol' : 'border-line'}`}
            >
              {KIND_ICON[k] && <Icon name={KIND_ICON[k]} className="size-4 shrink-0" />}
              {JOURNAL_KINDS[k].label}
            </button>
          ))}
        </div>
      </fieldset>

      {kind === 'meal' && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          Repas
          <select name="mealKind" defaultValue={v.mealKind || mealFor(time)} className={cls(fe.mealKind)}>
            {Object.entries(MEAL_KINDS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <Err msg={fe.mealKind} />
        </label>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Date
          <input type="date" name="date" defaultValue={v.date ?? date} className={cls(fe.date)} />
          <Err msg={fe.date} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          {kind === 'sleep' ? 'Coucher' : `Heure${KINDS_WITH_DURATION.includes(kind) ? ' de début' : ''}`}
          <input type="time" name="time" defaultValue={time} className={cls(fe.time)} />
          <Err msg={fe.time} />
        </label>
      </div>
      {KINDS_WITH_DURATION.includes(kind) && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          {kind === 'sleep' ? 'Réveil' : 'Heure de fin'} <span className="font-normal text-ink-3">(facultatif)</span>
          <input type="time" name="endTime" defaultValue={v.endTime} className={cls(fe.endTime)} />
          <Err msg={fe.endTime} />
        </label>
      )}

      {scale && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium">
            {scale.label} {kind !== 'pain' && <span className="font-normal text-ink-3">(facultatif)</span>}
          </legend>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
            {Array.from({ length: 11 }, (_, n) => (
              <label key={n} className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-line text-[15px] has-[:checked]:border-petrol has-[:checked]:bg-petrol has-[:checked]:font-semibold has-[:checked]:text-on-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-petrol">
                <input type="radio" name="score" value={n} defaultChecked={v.score === String(n)} className="sr-only" />
                {n}
              </label>
            ))}
          </div>
          <p className="mt-1 flex justify-between text-[13px] text-ink-3">
            <span>{scale.low}</span>
            <span>{scale.high}</span>
          </p>
          <Err msg={fe.score} />
        </fieldset>
      )}

      {(kind === 'pain' || kind === 'symptom') && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          <span>
            Où ? <span className="font-normal text-ink-3">(facultatif)</span>
          </span>
          <input name="bodyLocation" list="zones-du-corps" maxLength={80} defaultValue={v.bodyLocation} placeholder="ex. bas du dos" className={cls(fe.bodyLocation)} />
          <datalist id="zones-du-corps">
            {BODY_LOCATIONS.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </label>
      )}

      {kind === 'sleep' && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          <span>
            Réveils pendant la nuit <span className="font-normal text-ink-3">(facultatif)</span>
          </span>
          <input name="awakenings" type="number" min={0} max={30} inputMode="numeric" defaultValue={v.awakenings} className={cls(fe.awakenings)} />
          <Err msg={fe.awakenings} />
        </label>
      )}

      {kind === 'hydration' && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Quantité d’eau</legend>
          <div className="flex flex-wrap gap-1.5">
            {[150, 250, 330, 500, 750].map((ml) => (
              <button
                key={ml}
                type="button"
                aria-pressed={water === String(ml)}
                onClick={() => setWater(String(ml))}
                className={`min-h-11 rounded-full border px-3.5 text-sm ${water === String(ml) ? 'border-petrol bg-petrol-2 font-semibold text-petrol' : 'border-line'}`}
              >
                {ml} mL
              </button>
            ))}
          </div>
          <label className="mt-2 flex flex-col gap-1 text-sm font-medium">
            Ou en mL
            <input name="volumeMl" inputMode="numeric" value={water} onChange={(e) => setWater(e.target.value)} className={cls(fe.volumeMl)} />
          </label>
          <Err msg={fe.volumeMl} />
        </fieldset>
      )}

      <label className="flex flex-col gap-1 text-sm font-medium">
        {kind === 'meal' ? 'Ce que vous avez mangé' : (
          <span>
            Description {kind !== 'other' && kind !== 'medication' && kind !== 'activity' && <span className="font-normal text-ink-3">(facultatif)</span>}
          </span>
        )}
        <input
          name="description"
          maxLength={300}
          defaultValue={v.description}
          placeholder={kind === 'meal' ? 'ex. pâtes, salade, yaourt' : kind === 'activity' ? 'ex. marche, vélo' : kind === 'medication' ? 'ex. paracétamol 1 g' : ''}
          className={cls(fe.description)}
        />
        <Err msg={fe.description} />
      </label>

      {kind === 'meal' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            Quantités <span className="font-normal text-ink-3">(facultatif)</span>
            <input name="quantities" maxLength={200} defaultValue={v.quantities} className={cls(fe.quantities)} />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            Glucides (g) <span className="font-normal text-ink-3">(si connus)</span>
            <input name="carbs" inputMode="decimal" defaultValue={v.carbs} className={cls(fe.carbs)} />
            <Err msg={fe.carbs} />
          </label>
        </div>
      )}

      {kind === 'meal' && (
        <details className="group rounded-xl border border-line" open={!!(v.kcal || v.protein || v.fat || v.fibre)}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            Calories et nutriments (facultatif)
            <Icon name="chevronDown" className="size-4 text-ink-3 transition-transform group-open:rotate-180" />
          </summary>
          <div className="grid grid-cols-2 gap-3 px-3 pb-3">
            {(
              [
                ['kcal', 'Calories (kcal)'],
                ['protein', 'Protéines (g)'],
                ['fat', 'Lipides (g)'],
                ['fibre', 'Fibres (g)'],
              ] as const
            ).map(([n, l]) => (
              <label key={n} className="flex min-w-0 flex-col gap-1 text-sm font-medium">
                {l}
                <input name={n} inputMode="decimal" defaultValue={v[n]} className={cls(fe[n])} />
                <Err msg={fe[n]} />
              </label>
            ))}
            <p className="col-span-2 text-[13px] text-ink-3">Valeurs que vous indiquez (étiquette, application, estimation) : BILANX ne les calcule pas.</p>
          </div>
        </details>
      )}

      {KINDS_WITH_INTENSITY.includes(kind) && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium">
            Intensité <span className="font-normal text-ink-3">(facultatif)</span>
          </legend>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-line text-sm has-[:checked]:border-petrol has-[:checked]:bg-petrol-2 has-[:checked]:font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-petrol">
                <input type="radio" name="intensity" value={n} defaultChecked={v.intensity === String(n)} className="sr-only" />
                {n}
              </label>
            ))}
          </div>
          <Err msg={fe.intensity} />
        </fieldset>
      )}

      <label className="flex flex-col gap-1 text-sm font-medium">
        Commentaire <span className="font-normal text-ink-3">(facultatif)</span>
        <textarea name="comment" rows={2} maxLength={500} defaultValue={v.comment} className={`${cls(fe.comment)} py-2`} />
      </label>
      <SubmitButton pendingLabel="Enregistrement…">Ajouter au journal</SubmitButton>
      <Meta>Les glucides ne sont jamais estimés par BILANX : seules les valeurs que vous indiquez sont enregistrées.</Meta>
    </form>
  );
}
