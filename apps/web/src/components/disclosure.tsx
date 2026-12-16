'use client';

import { useEffect, useState } from 'react';

/**
 * <details> dont l'état ouvert/fermé appartient à l'utilisateur : un nouveau rendu serveur (après un enregistrement)
 * ne le referme pas. `initialOpen` ne sert qu'au premier affichage.
 */
export function Disclosure({
  id,
  className,
  initialOpen = false,
  summary,
  children,
}: {
  id?: string;
  className?: string;
  initialOpen?: boolean;
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen);
  // Lien vers l'ancre (#id), ex. « Ajouter une glycémie » depuis le bouton ＋ : on ouvre et on fait défiler.
  useEffect(() => {
    if (!id) return;
    const check = () => {
      if (window.location.hash === `#${id}`) {
        setOpen(true);
        window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 50);
      }
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [id]);
  return (
    <details id={id} className={className} open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      {summary}
      {children}
    </details>
  );
}

/**
 * Lien qui ouvre un <details> de la page et y amène (ex. « Nouvelle pesée » en haut de la page Poids).
 * Sans JavaScript, l'ancre suffit ; avec, le panneau s'ouvre même si l'adresse contient déjà l'ancre.
 */
export function OpenDisclosureLink({ target, className, children }: { target: string; className?: string; children: React.ReactNode }) {
  return (
    <a
      href={`#${target}`}
      className={className}
      onClick={(e) => {
        const d = document.getElementById(target);
        if (!(d instanceof HTMLDetailsElement)) return;
        e.preventDefault();
        d.open = true;
        d.scrollIntoView({ block: 'start', behavior: 'smooth' });
        window.setTimeout(() => d.querySelector<HTMLInputElement>('input:not([type=hidden])')?.focus({ preventScroll: true }), 350);
      }}
    >
      {children}
    </a>
  );
}
