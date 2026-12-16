'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLinkStatus } from 'next/link';

/**
 * Retour visuel pendant le chargement d'une page : sans lui, un appui sur un lien ne change rien à l'écran
 * jusqu'à l'arrivée de la page suivante (plus ou moins long selon le réseau) et donne l'impression que le
 * bouton n'a pas réagi. Une barre fine apparaît en haut dès l'appui sur n'importe quel lien interne
 * (menu, onglets, cartes, boutons de page) et disparaît quand la nouvelle adresse est affichée.
 * Rien n'est affiché au repos.
 */
export function NavProgress() {
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const from = useRef('');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const here = () => location.pathname + location.search;
    const stop = () => {
      window.clearInterval(timer.current);
      timer.current = undefined;
      setPending(false);
    };
    const onClick = (e: MouseEvent) => {
      // Phase de capture : avant que le lien de Next.js n'annule le clic natif pour naviguer lui-même.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
      if (url.pathname + url.search === here()) return; // simple ancre sur la même page
      from.current = here();
      setPending(true);
      window.clearInterval(timer.current);
      const started = Date.now();
      // L'adresse change quand la page suivante est prête : c'est le signal de fin.
      timer.current = window.setInterval(() => {
        if (here() !== from.current || Date.now() - started > 20_000) stop();
      }, 100);
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.clearInterval(timer.current);
    };
  }, []);

  useEffect(() => {
    setPending(false);
    window.clearInterval(timer.current);
  }, [pathname]);

  if (!pending) return null;
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] overflow-hidden bg-petrol-2">
        <div className="nav-progress-bar h-full rounded-full bg-petrol" />
      </div>
      <p role="status" className="sr-only">
        Chargement de la page…
      </p>
    </>
  );
}

/** Petit indicateur dans un lien du menu pendant le chargement de sa page (à placer dans un <Link>). */
export function LinkPending({ className = '' }: { className?: string }) {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden className={`size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} /> : null;
}
