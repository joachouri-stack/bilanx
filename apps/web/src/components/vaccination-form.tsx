'use client';

import { useActionState } from 'react';
import { VACCINE_SUGGESTIONS } from '@bilanx/domain';
import { saveVaccinationAction, type FormState } from '@/lib/server/actions';
import { Alert, SubmitButton } from './forms';

const input = 'min-h-11 w-full min-w-0 rounded-xl border bg-surface px-3 text-base outline-none focus:border-petrol focus:ring-2 focus:ring-petrol-2';
const cls = (err?: string) => `${input} ${err ? 'border-red' : 'border-line'}`;
const Err = ({ msg }: { msg?: string }) =>
  msg ? (
    <p role="alert" className="text-sm text-red">
      {msg}
    </p>
  ) : null;

export interface VaccinationDefaults {
  id?: string;
  vaccine?: string;
  givenOn?: string;
  dose?: string | null;
  lot?: string | null;
  note?: string | null;
  nextDue?: string | null;
  remindDays?: number;
  documentId?: string | null;
}

/**
 * Ajouter ou corriger une vaccination. Le prochain rappel est celui indiqué sur le carnet ou par le
 * soignant : BILANX ne le calcule pas.
 */
export function VaccinationForm({ initial = {}, today, documents }: { initial?: VaccinationDefaults; today: string; documents: { id: string; title: string }[] }) {
  const [state, action] = useActionState(saveVaccinationAction, {} as FormState);
  const v = state.values;
  const fe = state.fieldErrors ?? {};
  const listId = `vaccins-proposes-${initial.id ?? 'nouveau'}`;
  return (
    <form action={action} className="flex flex-col gap-3.5" key={state.attempt ?? 'initial'}>
      {state.errors?.form && <Alert tone="error">{state.errors.form}</Alert>}
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <label className="flex flex-col gap-1 text-sm font-medium">
        Vaccin
        <input name="vaccine" maxLength={80} required list={listId} defaultValue={v?.vaccine ?? initial.vaccine} placeholder="ex. Grippe" className={cls(fe.vaccine)} />
        <datalist id={listId}>
          {VACCINE_SUGGESTIONS.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <Err msg={fe.vaccine} />
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Date de la vaccination
          <input type="date" name="givenOn" required max={today} defaultValue={v?.givenOn ?? initial.givenOn ?? today} className={cls(fe.givenOn)} />
          <Err msg={fe.givenOn} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          <span>
            Dose <span className="font-normal text-ink-3">(facultatif)</span>
          </span>
          <input name="dose" maxLength={40} defaultValue={v?.dose ?? initial.dose ?? ''} placeholder="ex. 2e dose, rappel" className={cls(fe.dose)} />
          <Err msg={fe.dose} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          <span>
            N° de lot <span className="font-normal text-ink-3">(facultatif)</span>
          </span>
          <input name="lot" maxLength={40} defaultValue={v?.lot ?? initial.lot ?? ''} className={cls(fe.lot)} />
          <Err msg={fe.lot} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          <span>
            Prochain rappel <span className="font-normal text-ink-3">(si indiqué)</span>
          </span>
          <input type="date" name="nextDue" defaultValue={v?.nextDue ?? initial.nextDue ?? ''} className={cls(fe.nextDue)} />
          <Err msg={fe.nextDue} />
        </label>
      </div>
      <p className="-mt-1 text-[13px] text-ink-3">Le prochain rappel est celui noté sur votre carnet ou donné par votre médecin ou pharmacien : BILANX ne le calcule pas.</p>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Me prévenir avant le rappel
        <select name="remindDays" defaultValue={v?.remindDays ?? String(initial.remindDays ?? 30)} className={cls(fe.remindDays)}>
          {[
            [7, '1 semaine avant'],
            [14, '2 semaines avant'],
            [30, '1 mois avant'],
            [60, '2 mois avant'],
          ].map(([d, l]) => (
            <option key={d} value={d}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {documents.length > 0 && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          <span>
            Justificatif <span className="font-normal text-ink-3">(document déjà importé)</span>
          </span>
          <select name="documentId" defaultValue={v?.documentId ?? initial.documentId ?? ''} className={cls()}>
            <option value="">Aucun</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm font-medium">
        <span>
          Note <span className="font-normal text-ink-3">(facultatif)</span>
        </span>
        <textarea name="note" maxLength={300} rows={2} defaultValue={v?.note ?? initial.note ?? ''} className={`${cls(fe.note)} py-2`} />
        <Err msg={fe.note} />
      </label>
      <SubmitButton pendingLabel="Enregistrement…">{initial.id ? 'Enregistrer la vaccination' : 'Ajouter cette vaccination'}</SubmitButton>
    </form>
  );
}
