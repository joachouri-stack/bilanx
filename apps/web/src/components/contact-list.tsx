'use client';

import Link from 'next/link';
import { useState } from 'react';
import { contactName } from '@bilanx/domain';
import type { ContactRow } from '@bilanx/records';
import { ContactAvatar } from './contact-avatar';
import { ContactQuickActions } from './contact-actions';
import { Icon } from './icon';

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Liste des contacts : recherche instantanée (nom, spécialité, ville…), avatar coloré, actions en un toucher. */
export function ContactList({ list }: { list: ContactRow[] }) {
  const [q, setQ] = useState('');
  const words = norm(q).split(/\s+/).filter(Boolean);
  const shown = list.filter((c) => {
    const hay = norm([c.firstName, c.lastName, c.specialty, c.address, c.email].filter(Boolean).join(' '));
    return words.every((w) => hay.includes(w));
  });
  return (
    <div className="flex flex-col gap-3">
      {list.length > 4 && (
        <label className="relative block">
          <span className="sr-only">Rechercher un contact</span>
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher (nom, spécialité, ville…)"
            className="min-h-12 w-full rounded-2xl border border-line bg-surface pl-11 pr-3 text-base shadow-[var(--shadow-card)] outline-none focus:border-petrol focus:ring-2 focus:ring-petrol-2"
          />
        </label>
      )}
      <ul className="flex flex-col gap-2.5" aria-label="Liste des contacts">
        {shown.map((c) => {
          const n = contactName(c);
          return (
            <li key={c.id} className="flex items-center gap-2 rounded-[18px] border border-line bg-surface p-2.5 pr-3 shadow-[var(--shadow-card)] transition hover:border-petrol/40">
              <Link href={`/contacts/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-1 active:scale-[0.99]">
                <ContactAvatar c={c} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{n}</span>
                  {c.specialty ? (
                    <span className="mt-0.5 inline-block max-w-full truncate rounded-full bg-surface-2 px-2 py-px text-[12px] font-medium text-ink-2">{c.specialty}</span>
                  ) : (
                    <span className="block text-[13px] text-ink-3">Sans spécialité</span>
                  )}
                </span>
              </Link>
              <ContactQuickActions c={c} name={n} />
            </li>
          );
        })}
      </ul>
      {!shown.length && <p className="px-1 text-sm text-ink-2">Aucun contact ne correspond à « {q} ».</p>}
    </div>
  );
}
