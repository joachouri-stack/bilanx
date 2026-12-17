'use client';

import { useEffect, useState } from 'react';

/**
 * Morceau d'application ou action serveur introuvable : la page ouverte date d'une version précédente
 * (après un redéploiement, l'app restée ouverte sur le téléphone).
 */
const STALE =
  /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|Importing a module script failed|error loading dynamically|Failed to load chunk|UnrecognizedActionError|Server Action .* was not found|older or newer deployment/i;
const KEY = 'bilanx-recharge';

/** Recharge une seule fois par minute (jamais en boucle). Renvoie vrai si un rechargement est lancé. */
export function reloadIfStale(message: string): boolean {
  if (!STALE.test(message)) return false;
  try {
    const last = Number(window.sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* stockage indisponible : on recharge quand même une fois */
  }
  window.location.reload();
  return true;
}

/**
 * Filet de sécurité sur toutes les pages :
 * - version périmée (après un redéploiement, l'app restée ouverte sur le téléphone) : rechargement automatique ;
 * - autre erreur inattendue : bandeau visible (message technique court, sans donnée de santé) avec « Recharger »,
 *   pour ne jamais rester sur une page qui ne répond plus sans le savoir.
 */
export function ErrorWatch() {
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const show = (msg: string) => {
      if (reloadIfStale(msg)) return;
      setError(msg.slice(0, 180));
    };
    const onError = (e: ErrorEvent) => {
      // Erreurs de chargement de ressources (image, script) sans message : ignorées, sauf script de l'application.
      const target = e.target as HTMLElement | null;
      if (target && target !== (window as unknown as HTMLElement) && target.tagName === 'SCRIPT') return show('ChunkLoadError: script');
      if (e.message) show(e.message);
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as { name?: string; message?: string } | string | undefined;
      const msg = typeof r === 'string' ? r : `${r?.name ?? 'Error'}: ${r?.message ?? ''}`;
      // Navigation annulée ou requête interrompue : pas une panne.
      if (/AbortError|NEXT_REDIRECT|NEXT_NOT_FOUND/.test(msg)) return;
      show(msg);
    };
    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  if (!error) return null;
  return (
    <div role="alert" className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+8px)] z-[70] mx-auto max-w-xl rounded-2xl border border-red bg-surface p-3 shadow-2xl">
      <p className="font-semibold">Un problème est survenu sur cette page.</p>
      <p className="mt-0.5 break-words text-[13px] text-ink-2">{error}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => window.location.reload()} className="min-h-11 flex-1 rounded-xl bg-petrol px-4 font-semibold text-on-accent">
          Recharger
        </button>
        <button type="button" onClick={() => setError(null)} className="min-h-11 rounded-xl border border-line px-4 font-medium">
          Fermer
        </button>
      </div>
    </div>
  );
}
