'use client';

import { useActionState, useState } from 'react';
import { createCalendarFeedAction, revokeCalendarFeedAction, type FormState } from '@/lib/server/actions';
import { Alert, SubmitButton } from './forms';
import { buttonClass } from './ui';

const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });

/**
 * Abonnement agenda : lien privé que l'agenda du téléphone (Calendrier d'Apple, Google Agenda…) lit
 * régulièrement. Le lien n'est montré qu'une fois ; en créer un nouveau désactive l'ancien.
 */
export function CalendarFeedCard({ current, canUse }: { current: { details: boolean; createdAt: string; lastUsedAt: string | null } | null; canUse: boolean }) {
  const [state, action] = useActionState(createCalendarFeedAction, {} as FormState);
  const [copied, setCopied] = useState(false);
  const url = state.ok ? state.message : null;
  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-2">
        Vos rendez-vous, échéances de suivis, rappels de vaccin et récupérations à la pharmacie apparaissent dans l’agenda de votre téléphone et se mettent à jour tout seuls (toutes les quelques
        heures, selon l’agenda). Par défaut, les titres restent neutres (« Rendez-vous médical ») : votre agenda est souvent synchronisé chez un tiers.
      </p>
      {state.errors?.form && <Alert tone="error">{state.errors.form}</Alert>}
      {url ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-petrol bg-petrol-2 p-3">
          <p className="text-sm font-semibold">Votre lien privé (affiché une seule fois)</p>
          <label className="sr-only" htmlFor="lien-agenda">
            Lien d’abonnement
          </label>
          <input id="lien-agenda" readOnly value={url} className="min-h-11 w-full min-w-0 rounded-xl border border-line bg-surface px-3 font-mono text-[13px]" onFocus={(e) => e.currentTarget.select()} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <a href={url.replace(/^https?:/, 'webcal:')} className={buttonClass({ variant: 'primary', className: 'flex-1' })}>
              Ajouter à l’agenda du téléphone
            </a>
            <button type="button" onClick={copy} className={buttonClass({ variant: 'secondary', className: 'flex-1' })}>
              {copied ? 'Lien copié' : 'Copier le lien'}
            </button>
          </div>
          <p className="text-[13px] text-ink-2">
            Google Agenda : « Autres agendas » › « À partir de l’URL », puis collez le lien. Ne le partagez pas : quiconque l’a peut lire ces dates.
          </p>
        </div>
      ) : current ? (
        <p className="text-sm">
          Un lien est actif depuis le {fmt.format(new Date(current.createdAt))}
          {current.details ? ' (avec détails)' : ' (titres neutres)'}
          {current.lastUsedAt ? `, lu par votre agenda le ${fmt.format(new Date(current.lastUsedAt))}` : ', pas encore lu par un agenda'}.
        </p>
      ) : null}
      {canUse && (
        <form action={action} className="flex flex-col gap-2">
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" name="details" className="size-5 accent-[var(--petrol)]" />
            Afficher les détails (spécialité, lieu, nom du suivi, du vaccin ou du médicament)
          </label>
          <SubmitButton pendingLabel="Création…">{current || url ? 'Créer un nouveau lien (l’ancien ne marchera plus)' : 'Créer mon lien d’abonnement'}</SubmitButton>
        </form>
      )}
      {(current || url) && (
        <form action={revokeCalendarFeedAction}>
          <button type="submit" className={buttonClass({ variant: 'ghost', className: 'w-full text-red' })}>
            Désactiver le lien
          </button>
        </form>
      )}
    </div>
  );
}
