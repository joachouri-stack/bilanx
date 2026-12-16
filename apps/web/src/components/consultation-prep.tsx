import Link from 'next/link';
import { formatDuration, formatLabResultFr, getAnalyte, LAB_QUALITATIVE_LABELS, SCORE_SCALES } from '@bilanx/domain';
import type { ConsultationPrep } from '@/lib/server/summary';
import { analyteHref } from '@/lib/navigation';
import { Card, CardHeader, Chip } from './ui';

const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
const fmtIso = (d: string) => fmt.format(new Date(`${d}T12:00:00Z`));
const FEELING: Record<ConsultationPrep['feelings'][number]['key'], string> = { pain: 'Douleur', mood: 'Humeur', energy: 'Énergie', fatigue: 'Fatigue', stress: 'Stress' };
const n1 = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Statut par rapport aux références imprimées par le laboratoire (jamais une interprétation). */
export function RefChip({ status }: { status: 'below' | 'within' | 'above' | 'unknown' }) {
  if (status === 'above') return <Chip tone="amber">au-dessus des réf. du labo</Chip>;
  if (status === 'below') return <Chip tone="amber">en dessous des réf. du labo</Chip>;
  if (status === 'within') return <Chip tone="sage">dans les réf. du labo</Chip>;
  return null;
}

/**
 * « Préparer ce rendez-vous » : ce qui a changé depuis le dernier rendez-vous de la même spécialité
 * (ou depuis 3 mois). Liste de faits, à relire et compléter ; aucune conclusion médicale.
 */
export function ConsultationPrepCard({ prep, sinceLabel, title = 'Préparer ce rendez-vous', intro }: { prep: ConsultationPrep; sinceLabel: string; title?: string; intro?: string }) {
  const empty = !prep.labs.length && !prep.started.length && !prep.stopped.length && !prep.effects.length && !prep.feelings.length && !prep.sleep;
  return (
    <Card>
      <CardHeader title={title} icon="sparkle" />
      <p className="-mt-1 mb-3 text-sm text-ink-2">
        {intro ?? `Ce qui a changé ${sinceLabel}, rassemblé à partir de vos données pour ne rien oublier. Simple aide-mémoire : c’est votre médecin qui interprète.`}
      </p>
      {empty && <p className="text-sm">Rien de nouveau noté sur cette période.</p>}
      {prep.labs.length > 0 && (
        <section aria-label="Nouveaux résultats" className="mb-3">
          <h3 className="mb-1 text-sm font-semibold">Nouveaux résultats d’analyses ({prep.labs.length})</h3>
          <ul className="divide-y divide-line">
            {prep.labs.slice(0, 12).map(({ row, status }) => (
              <li key={row.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
                <Link href={analyteHref(row.analyteCode)} className="min-w-0 flex-1 hover:text-petrol">
                  <span className="font-medium">{getAnalyte(row.analyteCode)?.nameFr ?? row.analyteCode}</span>{' '}
                  <span className="tabular">{row.value !== null ? formatLabResultFr({ value: row.value, unit: row.unit }) : row.qualitative ? LAB_QUALITATIVE_LABELS[row.qualitative] : ''}</span>
                  <span className="block text-[13px] text-ink-3">{fmt.format(row.sampledAt)}</span>
                </Link>
                <RefChip status={status} />
              </li>
            ))}
          </ul>
          {prep.labs.length > 12 && <p className="text-[13px] text-ink-3">et {prep.labs.length - 12} autre(s) dans Analyses.</p>}
        </section>
      )}
      {(prep.started.length > 0 || prep.stopped.length > 0) && (
        <section aria-label="Traitements modifiés" className="mb-3">
          <h3 className="mb-1 text-sm font-semibold">Traitements</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {prep.started.map((m) => (
              <li key={`s-${m.id}`}>
                Commencé : <Link href={`/medicaments/${m.id}`} className="font-medium hover:text-petrol">{[m.name, m.strength].filter(Boolean).join(' ')}</Link>
                {m.startDate ? ` (le ${fmtIso(m.startDate)})` : ''}
              </li>
            ))}
            {prep.stopped.map((m) => (
              <li key={`a-${m.id}`}>
                Arrêté : <span className="font-medium">{[m.name, m.strength].filter(Boolean).join(' ')}</span>
                {m.stoppedOn ? ` (le ${fmtIso(m.stoppedOn)})` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
      {prep.effects.length > 0 && (
        <section aria-label="Effets indésirables" className="mb-3">
          <h3 className="mb-1 text-sm font-semibold">Effets indésirables notés</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {prep.effects.map((e) => (
              <li key={e.id}>
                {fmtIso(e.occurredOn)} : {e.description}
                {e.medicationName ? ` (${e.medicationName})` : ''}
                {e.severity !== null ? ` · ${e.severity}/10` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(prep.feelings.length > 0 || prep.sleep) && (
        <section aria-label="Ressenti noté" className="mb-3">
          <h3 className="mb-1 text-sm font-semibold">Ressenti noté dans le journal (moyennes)</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {prep.sleep && (
              <li>
                Sommeil : {formatDuration(Math.round(prep.sleep.meanMin))} par nuit ({prep.sleep.nights} nuit{prep.sleep.nights > 1 ? 's' : ''} notée{prep.sleep.nights > 1 ? 's' : ''})
              </li>
            )}
            {prep.feelings.map((f) => (
              <li key={f.key}>
                {FEELING[f.key]} : {n1(f.mean)}/10 ({f.days} jour{f.days > 1 ? 's' : ''} noté{f.days > 1 ? 's' : ''}){SCORE_SCALES[f.key] ? ` · ${SCORE_SCALES[f.key]!.low}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
      {prep.unavailable.length > 0 && <p className="text-[13px] text-ink-3">Non inclus (accès non autorisé pour ce profil) : {prep.unavailable.join(', ')}.</p>}
    </Card>
  );
}
