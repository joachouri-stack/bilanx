'use client';

import { useActionState, useState } from 'react';
import { VITAL_KINDS, type VitalKind } from '@bilanx/domain';
import { addVitalAction, type FormState } from '@/lib/server/actions';
import { VITAL_META, VITAL_ORDER } from '@/lib/vital-meta';
import { Alert, SubmitButton } from './forms';

const input = 'min-h-12 w-full min-w-0 rounded-xl border bg-surface px-3 text-base outline-none focus:border-petrol focus:ring-2 focus:ring-petrol-2';
const cls = (err?: string) => `${input} ${err ? 'border-red' : 'border-line'}`;
const Err = ({ msg }: { msg?: string }) =>
  msg ? (
    <p role="alert" className="text-sm text-red">
      {msg}
    </p>
  ) : null;

/** Saisie d'une mesure : l'indicateur (sauf s'il est imposé par la page), la ou les valeurs, la date et l'heure. */
export function VitalForm({ kind: fixed, today, nowTime }: { kind?: VitalKind; today: string; nowTime: string }) {
  const [state, action] = useActionState(addVitalAction, {} as FormState);
  const v = state.values ?? {};
  const fe = state.fieldErrors ?? {};
  const [kind, setKind] = useState<VitalKind>(fixed ?? ((v.kind as VitalKind) || 'blood_pressure'));
  const def = VITAL_KINDS[kind];
  const bp = kind === 'blood_pressure';
  return (
    <form action={action} className="flex flex-col gap-3" key={state.attempt ?? 'initial'}>
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      {state.errors?.form && !state.ok && <Alert tone="error">{state.errors.form}</Alert>}
      {fixed ? (
        <input type="hidden" name="kind" value={fixed} />
      ) : (
        <label className="flex flex-col gap-1 text-sm font-medium">
          Indicateur
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as VitalKind)} className={cls()}>
            {VITAL_ORDER.map((k) => (
              <option key={k} value={k}>
                {VITAL_KINDS[k].label} ({VITAL_KINDS[k].unit})
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={`grid gap-3 ${bp ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          {bp ? 'Systolique (mmHg)' : `${def.label} (${def.unit})`}
          <input name="value" inputMode="decimal" autoComplete="off" required defaultValue={state.ok ? '' : v.value} placeholder={bp ? '120' : ''} className={cls(fe.value)} />
          <Err msg={fe.value} />
        </label>
        {bp && (
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            Diastolique (mmHg)
            <input name="value2" inputMode="decimal" autoComplete="off" required defaultValue={state.ok ? '' : v.value2} placeholder="80" className={cls(fe.value2)} />
            <Err msg={fe.value2} />
          </label>
        )}
      </div>
      <p className="-mt-1 text-[13px] text-ink-3">{VITAL_META[kind].hint}</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Date
          <input type="date" name="date" max={today} required defaultValue={v.date ?? today} className={cls(fe.measuredAt)} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
          Heure
          <input type="time" name="time" required defaultValue={v.time ?? nowTime} className={cls(fe.measuredAt)} />
        </label>
      </div>
      <Err msg={fe.measuredAt} />
      <label className="flex flex-col gap-1 text-sm font-medium">
        <span>
          Note <span className="font-normal text-ink-3">(facultatif)</span>
        </span>
        <input name="note" maxLength={500} defaultValue={state.ok ? '' : v.note} placeholder="ex. après effort, bras gauche" className={cls()} />
      </label>
      <SubmitButton pendingLabel="Enregistrement…">Enregistrer la mesure</SubmitButton>
      <p className="text-[13px] text-ink-3">BILANX enregistre vos mesures sans les interpréter : parlez de vos valeurs à votre médecin.</p>
    </form>
  );
}
