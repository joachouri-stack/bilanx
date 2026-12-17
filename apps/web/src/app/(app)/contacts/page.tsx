import type { Metadata } from 'next';
import { appContext, moduleAllowed } from '@/lib/server/context';
import { contacts } from '@/lib/server/auth';
import { EmptyState, Meta, PageHeader } from '@/components/ui';
import { Icon } from '@/components/icon';
import { Disclosure } from '@/components/disclosure';
import { ContactForm } from '@/components/contact-form';
import { ContactList } from '@/components/contact-list';
import { ModuleForbidden } from '@/components/module-forbidden';

export const metadata: Metadata = { title: 'Contacts' };

const card = 'relative overflow-hidden rounded-[var(--radius-card,18px)] border border-line bg-surface shadow-[var(--shadow-card)]';
const panelSummary = 'flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 [&::-webkit-details-marker]:hidden';

export default async function ContactsPage({ searchParams }: { searchParams: Promise<{ supprime?: string }> }) {
  const ctx = await appContext();
  const name = ctx.active.kind === 'real' ? ctx.active.access.displayName : 'Claire';
  if (!moduleAllowed(ctx.active, 'appointments')) return <ModuleForbidden title="Contacts" profileName={name} />;
  const sp = await searchParams;
  if (ctx.active.kind === 'demo') {
    return (
      <div className="fade-in">
        <PageHeader title="Contacts" subtitle="Vos professionnels de santé, à portée d’un appel" />
        <div className="max-w-2xl">
          <EmptyState title="Aucun contact" description="Le profil de démonstration est en lecture seule : choisissez votre profil pour ajouter vos soignants." />
        </div>
      </div>
    );
  }
  const canWrite = moduleAllowed(ctx.active, 'appointments', 'write');
  const list = await contacts().list(ctx.user, ctx.active.access.profileId);

  return (
    <div className="fade-in">
      <PageHeader title="Contacts" subtitle="Vos professionnels de santé, à portée d’un appel" />
      {sp.supprime && (
        <p role="status" className="mb-4 rounded-xl bg-sage-2 px-4 py-3 text-sm">
          Contact supprimé.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="relative overflow-hidden rounded-[22px] p-5 text-white shadow-[var(--shadow-card)]" style={{ background: 'linear-gradient(135deg,#0c4a56,#13697a 55%,#1f5fa6)' }}>
            <span aria-hidden className="pointer-events-none absolute -right-8 -top-10 size-40 rounded-full bg-white/10" />
            <div className="relative flex items-center gap-4">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 backdrop-blur" aria-hidden>
                <Icon name="contact" className="size-7" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[28px] font-bold leading-none tabular-nums">{list.length}</p>
                <p className="mt-1 text-sm text-white/85">{list.length > 1 ? 'professionnels de santé' : 'professionnel de santé'}</p>
              </div>
              {canWrite && (
                <a href="#nouveau-contact" className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-[#0c4a56] transition active:scale-95">
                  <Icon name="plus" className="size-4" /> Ajouter
                </a>
              )}
            </div>
          </section>
          {list.length === 0 ? (
            <section className={`${card} p-6 text-center`}>
              <p className="font-semibold">Aucun contact pour l’instant</p>
              {canWrite && <p className="mt-1 text-sm text-ink-2">Ajoutez votre médecin, votre kiné, votre laboratoire… puis appelez, écrivez ou lancez le GPS en un toucher.</p>}
            </section>
          ) : (
            <ContactList list={list} />
          )}
          {list.length > 0 && <Meta>Touchez un bouton pour appeler, écrire un e-mail ou lancer l’itinéraire. Ouvrez un contact pour lui envoyer des documents.</Meta>}
        </div>

        {canWrite && (
          <Disclosure
            id="nouveau-contact"
            className={`group scroll-mt-20 ${card}`}
            initialOpen={list.length === 0}
            summary={
              <summary className={panelSummary}>
                <span className="grid size-9 place-items-center rounded-full bg-sage-2 text-sage" aria-hidden>
                  <Icon name="plus" className="size-5" />
                </span>
                <h2 className="flex-1 font-semibold">Nouveau contact</h2>
                <Icon name="chevronDown" className="size-5 text-ink-3 transition-transform group-open:rotate-180" />
              </summary>
            }
          >
            <div className="border-t border-line px-4 pb-4 pt-4">
              <ContactForm />
            </div>
          </Disclosure>
        )}
      </div>
    </div>
  );
}
