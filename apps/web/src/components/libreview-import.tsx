'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatGlucose, type GlucoseUnit } from '@bilanx/domain';
import { Alert } from './forms';
import { buttonClass } from './ui';

interface Preview {
  ok: true;
  imported: boolean;
  sensorNew: number;
  capillaryNew: number;
  duplicates: number;
  future: number;
  sensor: number;
  capillary: number;
  unit: string;
  dateOrderGuessed: boolean;
  device: string | null;
  ignored: { scans: number; other: number; invalid: number };
  first: string | null;
  last: string | null;
  sample: { at: string; mgdl: number; kind: 'sensor' | 'capillary' }[];
}

const fmt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' });
const when = (iso: string) => fmt.format(new Date(iso)).replace(/(\d{2}):(\d{2})/, '$1 h $2');
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

/**
 * Import du fichier « glycémies » de LibreView : le fichier est d'abord lu et résumé (rien n'est enregistré),
 * puis importé seulement après confirmation. Rien n'est conservé sur le serveur entre les deux étapes.
 */
export function LibreViewImport({ unit }: { unit: GlucoseUnit }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const send = async (f: File, etape: 'apercu' | 'importer') => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/glycemie/libreview?etape=${etape}`, { method: 'POST', body: f, headers: { 'Content-Type': 'text/csv' } });
      const j = (await r.json()) as Preview | { ok: false; error: string };
      if (!j.ok) {
        setError(j.error);
        setPreview(null);
      } else if (etape === 'apercu') setPreview(j);
      else {
        setPreview(null);
        setFile(null);
        setDone(
          j.sensorNew + j.capillaryNew
            ? `Import terminé : ${plural(j.sensorNew, 'mesure du capteur ajoutée', 'mesures du capteur ajoutées')}${j.capillaryNew ? `, ${plural(j.capillaryNew, 'glycémie du lecteur', 'glycémies du lecteur')}` : ''}.`
            : 'Rien à ajouter : toutes ces mesures étaient déjà là.',
        );
        router.refresh();
      }
    } catch {
      setError('L’envoi a échoué. Vérifiez votre connexion et réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const total = preview ? preview.sensorNew + preview.capillaryNew : 0;
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-ink-2">
        Pour ajouter l’historique de votre capteur (avant la liaison LibreLinkUp, ou sans elle) : sur libreview.com, « Télécharger les données de
        glucose », puis choisissez le fichier .csv ici. Vous verrez un résumé avant tout enregistrement.
      </p>
      {error && <Alert tone="error">{error}</Alert>}
      {done && <Alert tone="success">{done}</Alert>}
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv,text/plain"
        hidden
        aria-label="Fichier LibreView (.csv)"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setFile(f);
          setDone(null);
          void send(f, 'apercu');
        }}
      />
      {!preview && (
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={buttonClass({ variant: 'secondary', className: 'w-full' })}>
          {busy ? 'Lecture du fichier…' : 'Choisir le fichier LibreView (.csv)'}
        </button>
      )}
      {preview && (
        <section aria-label="Aperçu de l’import" className="rounded-xl border border-line p-3">
          <p className="font-semibold">{file?.name ?? 'Fichier LibreView'}</p>
          <ul className="mt-2 space-y-1 text-ink-2">
            {preview.device && <li>Appareil : {preview.device}</li>}
            {preview.first && preview.last && (
              <li>
                Du {when(preview.first)} au {when(preview.last)}
              </li>
            )}
            <li>
              {plural(preview.sensor, 'mesure du capteur', 'mesures du capteur')}
              {preview.capillary ? `, ${plural(preview.capillary, 'glycémie du lecteur (bandelette)', 'glycémies du lecteur (bandelette)')}` : ''} · unité du fichier : {preview.unit}
            </li>
            <li className="font-medium text-ink">
              À ajouter : {plural(total, 'mesure', 'mesures')}
              {preview.duplicates ? ` (${plural(preview.duplicates, 'déjà présente ignorée', 'déjà présentes ignorées')})` : ''}
              {preview.future ? ` · ${plural(preview.future, 'date future écartée', 'dates futures écartées')}` : ''}
            </li>
            {preview.ignored.scans + preview.ignored.other + preview.ignored.invalid > 0 && (
              <li className="text-[13px] text-ink-3">
                Non repris : {preview.ignored.scans ? `${plural(preview.ignored.scans, 'scan', 'scans')} (doublons de l’historique) · ` : ''}
                {preview.ignored.other ? `${plural(preview.ignored.other, 'ligne', 'lignes')} insuline, repas ou notes · ` : ''}
                {preview.ignored.invalid ? `${plural(preview.ignored.invalid, 'ligne illisible', 'lignes illisibles')}` : ''}
              </li>
            )}
          </ul>
          {preview.sample.length > 0 && (
            <>
              <p className="mt-3 font-medium">Premières valeurs lues — vérifiez qu’elles correspondent à LibreView :</p>
              <ul className="mt-1 space-y-0.5 tabular">
                {preview.sample.map((x) => (
                  <li key={x.at + x.kind}>
                    {when(x.at)} · {formatGlucose(x.mgdl, unit)} {unit}
                    {x.kind === 'capillary' ? ' (lecteur)' : ''}
                  </li>
                ))}
              </ul>
            </>
          )}
          {preview.dateOrderGuessed && (
            <p className="mt-3 rounded-lg bg-amber-2 px-3 py-2">
              Les dates du fichier pourraient se lire jour/mois ou mois/jour : BILANX a supposé jour/mois (format français). Vérifiez les dates
              ci-dessus avant d’importer.
            </p>
          )}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled={busy || !total || !file} onClick={() => file && send(file, 'importer')} className={buttonClass({ variant: 'primary' })}>
              {busy ? 'Import en cours…' : total ? `Importer ${plural(total, 'mesure', 'mesures')}` : 'Rien à importer'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPreview(null);
                setFile(null);
              }}
              className={buttonClass({ variant: 'secondary' })}
            >
              Annuler
            </button>
          </div>
        </section>
      )}
      <p className="text-[13px] text-ink-3">
        Le fichier n’est pas conservé. Une mesure à moins de 5 minutes d’une mesure déjà enregistrée (LibreLinkUp, import précédent) est ignorée :
        réimporter le même fichier n’ajoute rien. Le format de LibreView n’étant pas documenté publiquement, signalez-nous un fichier non reconnu.
      </p>
    </div>
  );
}
