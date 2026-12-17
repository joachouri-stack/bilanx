import Link from 'next/link';
import { pickupsBetween, shiftDays, type PickupPlan } from '@bilanx/domain';

type Med = { id: string; name: string; pickup: PickupPlan | null; endDate: string | null };

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const monthName = (y: number, m: number) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m, 1)));
const dayLabel = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00Z`));
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** Un mois en grille (semaine commençant le lundi), jours de récupération marqués. */
function Month({ y, m, today, marks }: { y: number; m: number; today: string; marks: Map<string, string[]> }) {
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => iso(y, m, i + 1))];
  return (
    <div className="min-w-0">
      <p className="mb-2 text-sm font-semibold first-letter:uppercase">{monthName(y, m)}</p>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-ink-3">
        {WEEKDAYS.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const names = marks.get(d);
          const isToday = d === today;
          return (
            <span
              key={d}
              title={names ? `Pharmacie : ${names.join(', ')}` : undefined}
              data-recuperation={names ? d : undefined}
              className={`relative flex aspect-square items-center justify-center rounded-lg text-sm tabular-nums ${
                names ? (d < today ? 'bg-petrol-2 font-semibold text-petrol' : 'bg-petrol font-bold text-white') : d < today ? 'text-ink-3' : 'text-ink-2'
              } ${isToday ? 'ring-2 ring-amber' : ''}`}
            >
              {Number(d.slice(8))}
              {names && names.length > 1 && <span className="absolute right-0.5 top-0 text-[9px] font-bold">{names.length}</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Calendrier « Pharmacie » : mois en cours et suivant, puis la liste des prochaines récupérations. */
export function PharmacyCalendar({ meds, today }: { meds: Med[]; today: string }) {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  const from = iso(y, m, 1);
  const to = iso(y, m + 2, 0);
  const marks = new Map<string, string[]>();
  for (const p of pickupsBetween(meds, from, to)) marks.set(p.date, [...(marks.get(p.date) ?? []), p.item.name]);
  const upcoming = pickupsBetween(meds, today, shiftDays(today, 45)).slice(0, 8);
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Month y={y} m={m} today={today} marks={marks} />
        <Month y={y} m={m + 1} today={today} marks={marks} />
      </div>
      <ul className="mt-4 divide-y divide-line" data-testid="recuperations-a-venir">
        {upcoming.map((p) => (
          <li key={`${p.date}-${p.item.id}`} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className={`shrink-0 font-semibold first-letter:uppercase ${p.date === today ? 'text-amber' : ''}`}>{p.date === today ? 'Aujourd’hui' : dayLabel(p.date)}</span>
            <Link href={`/medicaments/${p.item.id}#pharmacie`} className="min-w-0 truncate text-right text-petrol">
              {p.item.name}
            </Link>
          </li>
        ))}
        {!upcoming.length && <li className="py-2 text-sm text-ink-2">Aucune récupération dans les 45 prochains jours.</li>}
      </ul>
    </>
  );
}
