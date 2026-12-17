'use client';

import { useRef, useState } from 'react';
import { mailtoHref } from '@bilanx/domain';
import { Icon } from './icon';
import { buttonClass } from './ui';

export interface MailDoc {
  id: string;
  title: string;
  date: string | null;
  pageCount: number;
}

const input = 'min-h-11 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-base outline-none focus:border-petrol focus:ring-2 focus:ring-petrol-2';
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_BYTES = 20 * 1024 * 1024;
const fmtDate = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T12:00:00Z`));
const fmtSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`);
const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Document';

/** Récupère l'original d'un document BILANX (session de l'utilisateur), en fichiers prêts à joindre. */
async function docFiles(d: MailDoc): Promise<File[]> {
  const list = await Promise.all(
    Array.from({ length: d.pageCount }, async (_, i) => {
      const r = await fetch(`/api/documents/${d.id}/pages/${i + 1}`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      const mime = (r.headers.get('content-type') ?? blob.type).split(';')[0]!.trim();
      return new File([blob], `${safe(d.title)}${d.pageCount > 1 ? ` - p${i + 1}` : ''}.${EXT[mime] ?? 'bin'}`, { type: mime });
    }),
  );
  return list[0]?.type === 'application/pdf' ? list.slice(0, 1) : list;
}

/**
 * « Écrire un e-mail » à un contact, avec pièces jointes (fichiers du téléphone ou documents BILANX).
 * L'e-mail part de l'application Mail de l'utilisateur, jamais du serveur BILANX : rien de médical
 * ne transite par le prestataire d'e-mails de BILANX.
 * Sans pièce jointe : mailto (destinataire, objet et message pré-remplis).
 * Avec pièces jointes : feuille de partage du téléphone (Mail), l'adresse étant copiée pour la coller dans « À ».
 * Les fichiers sont préparés à l'avance : iOS n'ouvre la feuille de partage que tout de suite après l'appui.
 */
export function ContactMail({ email, name, docs }: { email: string; name: string; docs: MailDoc[] }) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('Bonjour,\n\n\n\nCordialement,');
  const [local, setLocal] = useState<File[]>([]);
  const [picked, setPicked] = useState<Record<string, 'loading' | 'ok' | 'error'>>({});
  const ready = useRef<Record<string, File[]>>({});
  const [showDocs, setShowDocs] = useState(false);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const toggleDoc = (d: MailDoc) => {
    setStatus(null);
    if (picked[d.id]) {
      setPicked(({ [d.id]: _, ...rest }) => rest);
      return;
    }
    setPicked((p) => ({ ...p, [d.id]: 'loading' }));
    docFiles(d)
      .then((f) => {
        ready.current[d.id] = f;
        setPicked((p) => (p[d.id] ? { ...p, [d.id]: 'ok' } : p));
      })
      .catch(() => setPicked((p) => (p[d.id] ? { ...p, [d.id]: 'error' } : p)));
  };

  const addLocal = (list: FileList | null) => {
    setStatus(null);
    if (!list) return;
    const next = [...local, ...Array.from(list)].filter((f, i, a) => a.findIndex((x) => x.name === f.name && x.size === f.size) === i);
    setLocal(next);
    if (fileInput.current) fileInput.current.value = '';
  };

  const attachments = [...local, ...Object.keys(picked).flatMap((id) => (picked[id] === 'ok' ? (ready.current[id] ?? []) : []))];
  const loading = Object.values(picked).includes('loading');
  const failed = Object.values(picked).includes('error');
  const total = attachments.reduce((n, f) => n + f.size, 0);
  const tooBig = total > MAX_BYTES;
  const mailto = mailtoHref(email, { subject, body });

  const download = (list: File[]) => {
    for (const f of list) {
      const url = URL.createObjectURL(f);
      const a = document.createElement('a');
      a.href = url;
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
  };

  const send = async () => {
    setStatus(null);
    // Copie de l'adresse (sans attendre : la feuille de partage doit s'ouvrir tout de suite après l'appui).
    navigator.clipboard?.writeText(email).catch(() => {});
    const text = [subject.trim() && `Objet : ${subject.trim()}`, body.trim()].filter(Boolean).join('\n\n');
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: attachments })) {
      try {
        await navigator.share({ files: attachments, title: subject.trim() || undefined, text });
        setStatus({ tone: 'ok', text: `Dans Mail, collez l’adresse ${email} (déjà copiée) dans « À », puis envoyez.` });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setStatus({ tone: 'error', text: 'Le partage n’a pas pu s’ouvrir. Réessayez.' });
      }
      return;
    }
    // Ordinateur sans feuille de partage : fichiers téléchargés + e-mail pré-rempli.
    download(attachments);
    window.location.href = mailto;
    setStatus({ tone: 'ok', text: `Fichiers téléchargés : joignez-les à l’e-mail qui vient de s’ouvrir.` });
  };

  const chip = 'flex min-h-11 items-center gap-2.5 rounded-xl bg-surface-2 px-3 text-sm';
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
        <span className="text-ink-3">À</span>
        <span className="min-w-0 flex-1 truncate font-semibold">{email}</span>
      </div>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Objet
        <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} placeholder="ex. Résultats de ma prise de sang" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Message
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} maxLength={5000} className={`${input} py-2`} />
      </label>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Pièces jointes</p>
        {attachments.length > 0 || loading || failed ? (
          <ul className="flex flex-col gap-1.5" aria-label="Pièces jointes">
            {local.map((f, i) => (
              <li key={`l-${f.name}-${i}`} className={chip}>
                <Icon name="document" className="size-[18px] shrink-0 text-petrol" />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="shrink-0 text-[12px] text-ink-3">{fmtSize(f.size)}</span>
                <button type="button" onClick={() => setLocal(local.filter((_, j) => j !== i))} aria-label={`Retirer ${f.name}`} className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-surface">
                  <Icon name="close" className="size-4" />
                </button>
              </li>
            ))}
            {docs
              .filter((d) => picked[d.id])
              .map((d) => (
                <li key={`d-${d.id}`} className={chip}>
                  <Icon name="folder" className="size-[18px] shrink-0 text-violet" />
                  <span className="min-w-0 flex-1 truncate">{d.title}</span>
                  <span className={`shrink-0 text-[12px] ${picked[d.id] === 'error' ? 'text-red' : 'text-ink-3'}`}>
                    {picked[d.id] === 'loading' ? 'préparation…' : picked[d.id] === 'error' ? 'indisponible' : fmtSize((ready.current[d.id] ?? []).reduce((n, f) => n + f.size, 0))}
                  </span>
                  <button type="button" onClick={() => toggleDoc(d)} aria-label={`Retirer ${d.title}`} className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-surface">
                    <Icon name="close" className="size-4" />
                  </button>
                </li>
              ))}
          </ul>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => fileInput.current?.click()} className={buttonClass({ variant: 'secondary', className: 'w-full !px-2' })}>
            <Icon name="plus" className="size-5" /> Fichier
          </button>
          <button type="button" onClick={() => setShowDocs((v) => !v)} aria-expanded={showDocs} disabled={!docs.length} className={buttonClass({ variant: 'secondary', className: 'w-full !px-2' })}>
            <Icon name="folder" className="size-5" /> Mes documents
          </button>
        </div>
        <input ref={fileInput} type="file" multiple className="sr-only" tabIndex={-1} aria-label="Joindre un fichier du téléphone" onChange={(e) => addLocal(e.target.files)} />
        {showDocs && (
          <ul className="max-h-72 overflow-y-auto rounded-xl border border-line" aria-label="Documents BILANX">
            {docs.map((d) => (
              <li key={d.id} className="border-b border-line last:border-0">
                <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                  <input type="checkbox" checked={!!picked[d.id]} onChange={() => toggleDoc(d)} className="size-5 accent-[var(--petrol)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{d.title}</span>
                    {d.date && <span className="block text-[12px] text-ink-3">{fmtDate(d.date)}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {tooBig && <p className="text-sm text-amber">Plus de 20 Mo de pièces jointes : l’e-mail risque d’être refusé. Retirez un fichier.</p>}
      </div>

      {attachments.length || loading ? (
        <button type="button" onClick={send} disabled={loading} className={buttonClass({ variant: 'primary', className: 'w-full' })}>
          <Icon name="mail" className="size-5" />
          {loading ? 'Préparation des pièces jointes…' : `Envoyer avec ${attachments.length} pièce${attachments.length > 1 ? 's' : ''} jointe${attachments.length > 1 ? 's' : ''}`}
        </button>
      ) : (
        <a href={mailto} className={buttonClass({ variant: 'primary', className: 'w-full' })}>
          <Icon name="mail" className="size-5" />
          Écrire à {name}
        </a>
      )}
      {status && (
        <p role="status" className={`rounded-xl px-3 py-2.5 text-sm ${status.tone === 'ok' ? 'bg-sage-2' : 'bg-red-2 text-red'}`}>
          {status.text}
        </p>
      )}
      <p className="text-[13px] text-ink-3">
        L’e-mail part de votre application Mail, pas de BILANX.{' '}
        {attachments.length > 0 && 'Avec des pièces jointes, choisissez « Mail » dans le partage : l’adresse du contact est copiée, collez-la dans « À ».'} L’e-mail
        classique n’est pas une messagerie de santé sécurisée : n’envoyez que ce que vous acceptez de transmettre ainsi.
      </p>
    </div>
  );
}
