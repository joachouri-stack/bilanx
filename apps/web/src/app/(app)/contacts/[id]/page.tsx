import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { contactName, formatPhone, mapsLinks, telHref } from '@bilanx/domain';
import { appContext, moduleAllowed } from '@/lib/server/context';
import { contacts, documents } from '@/lib/server/auth';
import { documentTitle } from '@/lib/document-categories';
import { deleteContactAction } from '@/lib/server/actions';
import { buttonClass, Card, CardHeader, Meta } from '@/components/ui';
import type { IconName } from '@/components/icon';
import { Icon } from '@/components/icon';
import { ConfirmDelete } from '@/components/autres-confirmer';
import { ContactForm } from '@/components/contact-form';
import { ContactDetails } from '@/components/contact-actions';
import { ContactAvatar, contactGradient } from '@/components/contact-avatar';
import { ContactMail, type MailDoc } from '@/components/contact-mail';
import { Disclosure } from '@/components/disclosure';
import { ModuleForbidden } from '@/components/module-forbidden';

export const metadata: Metadata = { title: 'Contact' };

export default async function ContactPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cree?: string; modifie?: string }> }) {
  const ctx = await appContext();
  if (ctx.active.kind !== 'real') notFound();
  if (!moduleAllowed(ctx.active, 'appointments')) return <ModuleForbidden title="Contacts" profileName={ctx.active.access.displayName} />;
  const { id } = await params;
  const sp = await searchParams;
  const c = await contacts().get(ctx.user, ctx.active.access.profileId, id);
  if (!c) notFound();
  const canWrite = moduleAllowed(ctx.active, 'appointments', 'write');
  const name = contactName(c);
  const hasDetails = !!(c.phone || c.email || c.address);
  // Documents joignables à un e-mail (si le module Documents est lisible).
  const docs: MailDoc[] =
    c.email && moduleAllowed(ctx.active, 'documents')
      ? (await documents()
          .list(ctx.user, ctx.active.access.profileId)
          .catch(() => []))
          .slice(0, 40)
          .map((d) => ({ id: d.id, title: documentTitle(d), date: d.document_date ?? d.uploaded_at.toISOString().slice(0, 10), pageCount: d.page_count }))
      : [];
  const actions: { href: string; icon: IconName; label: string; external?: boolean }[] = [
    ...(c.phone ? [{ href: telHref(c.phone), icon: 'phone' as const, label: 'Appeler' }] : []),
    ...(c.email ? [{ href: '#ecrire', icon: 'mail' as const, label: 'E-mail' }] : canWrite ? [{ href: '#modifier', icon: 'mail' as const, label: 'Ajouter e-mail' }] : []),
    ...(c.address ? [{ href: mapsLinks(c.address).google, icon: 'navigate' as const, label: 'Itinéraire', external: true }] : []),
  ];

  return (
    <div className="fade-in">
      <Link href="/contacts" className={buttonClass({ variant: 'ghost', className: '-ml-3 mb-2' })}>
        <Icon name="chevronLeft" className="size-5" /> Contacts
      </Link>
      <section className="relative mb-5 overflow-hidden rounded-[22px] p-5 text-white shadow-[var(--shadow-card)] sm:p-6" style={{ background: contactGradient(c) }}>
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 size-44 rounded-full bg-white/10" />
        <span aria-hidden className="pointer-events-none absolute -bottom-16 right-16 size-32 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-4">
          <ContactAvatar c={c} size="lg" />
          <div className="min-w-0">
            <h1 className="font-display text-[26px] font-semibold leading-tight sm:text-[32px]">{name}</h1>
            {c.specialty && <p className="mt-1 inline-flex rounded-full bg-white/20 px-2.5 py-0.5 text-[13px] font-semibold backdrop-blur">{c.specialty}</p>}
            {(c.phone || c.email) && <p className="mt-1.5 truncate text-sm text-white/80">{[c.phone && formatPhone(c.phone), c.email].filter(Boolean).join(' · ')}</p>}
          </div>
        </div>
        {actions.length > 0 && (
          <div className="relative mt-5 grid gap-2" style={{ gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))` }}>
            {actions.map((a) => (
              <a
                key={a.label}
                href={a.href}
                {...(a.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 text-[13px] font-semibold backdrop-blur transition hover:bg-white/25 active:scale-95"
              >
                <Icon name={a.icon} className="size-5" />
                {a.label}
              </a>
            ))}
          </div>
        )}
      </section>
      {(sp.cree || sp.modifie) && (
        <p role="status" className="mb-4 rounded-xl bg-sage-2 px-4 py-3 text-sm">
          {sp.cree ? 'Contact ajouté.' : 'Modifications enregistrées.'}
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader title="Coordonnées" />
            {hasDetails ? (
              <ContactDetails c={c} />
            ) : (
              <p className="text-sm text-ink-2">Aucune coordonnée. {canWrite && 'Ajoutez un téléphone, un e-mail ou une adresse avec « Modifier ».'}</p>
            )}
            {c.notes && (
              <div className="mt-3 rounded-xl bg-amber-2 p-3.5">
                <p className="text-[13px] font-semibold text-amber">Notes</p>
                <p className="mt-1 whitespace-pre-line text-sm">{c.notes}</p>
              </div>
            )}
          </Card>
          {c.address && <Meta>L’itinéraire s’ouvre dans Google Maps ; « Plans » et « Waze » proposent les autres applications GPS.</Meta>}
          {c.email ? (
            <Card id="ecrire" className="scroll-mt-20">
              <CardHeader title="Écrire un e-mail" />
              <ContactMail email={c.email} name={name} docs={docs} />
            </Card>
          ) : (
            canWrite && (
              <a href="#modifier" className="flex items-center gap-3 rounded-[18px] border border-dashed border-line p-4 text-sm transition hover:bg-surface-2">
                <span className="grid size-10 place-items-center rounded-full bg-petrol-2 text-petrol" aria-hidden>
                  <Icon name="mail" className="size-5" />
                </span>
                <span className="flex-1">
                  <span className="block font-semibold">Ajouter une adresse e-mail</span>
                  <span className="text-ink-2">Pour écrire à ce contact et lui envoyer des documents.</span>
                </span>
              </a>
            )
          )}
          {canWrite && <ConfirmDelete action={deleteContactAction} fields={{ id: c.id }} label="Supprimer ce contact" className="-ml-3" />}
        </div>
        {canWrite && (
          <Disclosure
            id="modifier"
            className="group scroll-mt-20 rounded-[var(--radius-card,18px)] border border-line bg-surface shadow-[var(--shadow-card)]"
            initialOpen={!hasDetails}
            summary={
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 [&::-webkit-details-marker]:hidden">
                <span className="grid size-9 place-items-center rounded-full bg-surface-2 text-ink-2" aria-hidden>
                  <Icon name="settings" className="size-5" />
                </span>
                <h2 className="flex-1 font-semibold">Modifier le contact</h2>
                <Icon name="chevronDown" className="size-5 text-ink-3 transition-transform group-open:rotate-180" />
              </summary>
            }
          >
            <div className="border-t border-line px-4 pb-4 pt-4">
              <ContactForm
                initial={{
                  id: c.id,
                  firstName: c.firstName ?? '',
                  lastName: c.lastName ?? '',
                  specialty: c.specialty ?? '',
                  phone: c.phone ?? '',
                  email: c.email ?? '',
                  address: c.address ?? '',
                  notes: c.notes ?? '',
                }}
              />
            </div>
          </Disclosure>
        )}
      </div>
    </div>
  );
}
