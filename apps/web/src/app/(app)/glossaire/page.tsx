import type { Metadata } from 'next';
import Link from 'next/link';
import { ANALYTES, GLOSSARY_DISCLAIMER, glossaryEntries, searchGlossary } from '@bilanx/domain';
import { analyteHref } from '@/lib/navigation';
import { PageHeader, buttonClass } from '@/components/ui';
import { Icon } from '@/components/icon';

export const metadata: Metadata = { title: 'Glossaire' };

/**
 * Glossaire local : ce que mesurent les analyses et ce que veulent dire les termes de BILANX.
 * Contenu fixe, intégré à l'application : rien n'est envoyé à un service externe.
 */
export default async function GlossairePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? '').slice(0, 60);
  const all = glossaryEntries(ANALYTES);
  const list = searchGlossary(all, q);
  return (
    <div className="fade-in">
      <PageHeader title="Glossaire" subtitle="Comprendre les analyses et les termes médicaux" />
      <p className="mb-4 rounded-xl bg-petrol-2 px-4 py-3 text-sm">{GLOSSARY_DISCLAIMER}</p>
      <form role="search" className="mb-4 flex gap-2">
        <label htmlFor="glossaire-q" className="sr-only">
          Chercher un terme
        </label>
        <input
          id="glossaire-q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="ex. ferritine, TSH, corrélation…"
          className="min-h-11 w-full min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-base"
        />
        <button type="submit" className={buttonClass({ variant: 'secondary', className: '!px-4' })} aria-label="Chercher">
          <Icon name="chevronRight" className="size-5" />
        </button>
      </form>
      {q && (
        <p role="status" className="mb-3 px-1 text-sm text-ink-2">
          {list.length ? `${list.length} résultat${list.length > 1 ? 's' : ''} pour « ${q} »` : `Aucun terme trouvé pour « ${q} ».`}
        </p>
      )}
      <dl className="divide-y divide-line rounded-[var(--radius-card,18px)] border border-line bg-surface px-4 shadow-[var(--shadow-card)]">
        {list.map((e) => (
          <div key={e.key} id={e.key} className="scroll-mt-20 py-3">
            <dt className="font-semibold">{e.term}</dt>
            <dd className="mt-1 text-[15px] text-ink-2">{e.definition}</dd>
            {e.analyteCode && (
              <dd className="mt-1">
                <Link href={analyteHref(e.analyteCode)} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-petrol">
                  Mes résultats
                  <Icon name="chevronRight" className="size-4" />
                </Link>
              </dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}
