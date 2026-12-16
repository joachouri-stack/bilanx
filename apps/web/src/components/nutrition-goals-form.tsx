'use client';

import { useActionState } from 'react';
import { saveNutritionGoalsAction, type FormState } from '@/lib/server/actions';
import { Alert, SubmitButton } from './forms';

const input = 'min-h-11 w-full min-w-0 rounded-xl border bg-surface px-3 text-base outline-none focus:border-petrol focus:ring-2 focus:ring-petrol-2';

/** Objectifs du jour, tous facultatifs (fixés avec un professionnel de santé ; BILANX n'en propose aucun). */
export function NutritionGoalsForm({ initial }: { initial: Record<string, number | null> }) {
  const [state, action] = useActionState(saveNutritionGoalsAction, {} as FormState);
  const fe = state.fieldErrors ?? {};
  const v = (k: string) => state.values?.[k] ?? (initial[k] === null || initial[k] === undefined ? '' : String(initial[k]));
  const fields: [string, string][] = [
    ['waterMl', 'Eau (mL)'],
    ['kcal', 'Calories (kcal)'],
    ['carbsG', 'Glucides (g)'],
    ['proteinG', 'Protéines (g)'],
    ['fatG', 'Lipides (g)'],
    ['fibreG', 'Fibres (g)'],
  ];
  return (
    <form action={action} className="flex flex-col gap-3" key={state.attempt ?? 'initial'}>
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      {state.errors?.form && !state.ok && <Alert tone="error">{state.errors.form}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([k, l]) => (
          <label key={k} className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            {l}
            <input name={k} inputMode="numeric" defaultValue={v(k)} className={`${input} ${fe[k] ? 'border-red' : 'border-line'}`} />
            {fe[k] && (
              <span role="alert" className="text-sm text-red">
                {fe[k]}
              </span>
            )}
          </label>
        ))}
      </div>
      <SubmitButton pendingLabel="Enregistrement…">Enregistrer les objectifs</SubmitButton>
      <p className="text-[13px] text-ink-3">Facultatifs : fixez-les avec votre médecin ou votre diététicien. Laissez vide ce que vous ne suivez pas.</p>
    </form>
  );
}
