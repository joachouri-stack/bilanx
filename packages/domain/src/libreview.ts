import { zonedTimeToUtc } from './time';
import { GLUCOSE_MGDL_PER_MMOLL } from './units';

/**
 * Lecture du fichier « Télécharger les données de glucose » de LibreView (Abbott), anglais ou français.
 * Le format n'est pas documenté publiquement : la lecture est tolérante (séparateur, ordre jour/mois, unité)
 * et le résultat est toujours montré à la personne avant tout enregistrement.
 *
 * Retenu : « historique » (type 0, une valeur toutes les 15 min) → capteur ; « bandelette » (type 2) → lecteur.
 * Ignoré (compté) : scans (type 1, doublons de l'historique), insuline, repas, notes, cétones.
 */
export interface LibreViewReading {
  at: Date;
  mgdl: number;
  kind: 'sensor' | 'capillary';
}

export type LibreViewParse =
  | {
      ok: true;
      readings: LibreViewReading[];
      unit: 'mg/dL' | 'mmol/L';
      dateOrder: 'JMA' | 'MJA';
      /** Vrai si l'ordre jour/mois n'a pas pu être déduit des dates elles-mêmes (à vérifier dans l'aperçu). */
      dateOrderGuessed: boolean;
      device: string | null;
      ignored: { scans: number; other: number; invalid: number };
      first: Date | null;
      last: Date | null;
    }
  | { ok: false; error: string };

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

const TS = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{2,4})[ T]+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?$/;

export function parseLibreViewCsv(text: string, timeZone = 'Europe/Paris', maxRows = 200_000): LibreViewParse {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  // La ligne d'en-tête est celle qui contient l'horodatage et le type d'enregistrement.
  const hi = lines.findIndex((l) => /(timestamp|horodatage)/i.test(l) && /(record type|type d.enregistrement)/i.test(norm(l)));
  if (hi < 0) return { ok: false, error: 'Ce fichier ne ressemble pas à un export de glycémie LibreView (colonnes « Horodatage » et « Type d’enregistrement » introuvables).' };
  const headerLine = lines[hi]!;
  const sep = [',', ';', '\t'].map((s) => [s, headerLine.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const header = splitLine(headerLine, sep).map(norm);
  const col = (re: RegExp) => header.findIndex((h) => re.test(h));
  const iTs = col(/timestamp|horodatage/);
  const iType = col(/record type|type d.enregistrement/);
  const iHist = col(/^(historic glucose|historique de la glycemie|glucose historique)/);
  const iStrip = col(/^(strip glucose|glycemie par bandelette|glucose (par|sur) bandelette|bandelette)/);
  const iDevice = col(/^(device|appareil)$/);
  if (iTs < 0 || iType < 0 || iHist < 0) return { ok: false, error: 'Colonne de glycémie historique introuvable dans ce fichier.' };
  const unit: 'mg/dL' | 'mmol/L' = /mmol/.test(header[iHist]!) ? 'mmol/L' : 'mg/dL';
  const toMgdl = (v: number) => (unit === 'mmol/L' ? Math.round(v * GLUCOSE_MGDL_PER_MMOLL * 10) / 10 : v);

  type Raw = { a: number; b: number; c: number; h: number; m: number; ampm: string | undefined; value: number; kind: 'sensor' | 'capillary' };
  const raws: Raw[] = [];
  const ignored = { scans: 0, other: 0, invalid: 0 };
  let device: string | null = null;
  const body = lines.slice(hi + 1);
  if (body.length > maxRows) return { ok: false, error: `Fichier trop long (${body.length} lignes, ${maxRows} au plus) : exportez une période plus courte.` };
  for (const line of body) {
    const c = splitLine(line, sep);
    const type = c[iType];
    const kind = type === '0' ? 'sensor' : type === '2' ? 'capillary' : null;
    if (!kind) {
      if (type === '1') ignored.scans++;
      else ignored.other++;
      continue;
    }
    const rawV = (kind === 'sensor' ? c[iHist] : iStrip >= 0 ? c[iStrip] : '')?.replace(',', '.') ?? '';
    const v = Number(rawV);
    const t = TS.exec(c[iTs] ?? '');
    if (!rawV || !Number.isFinite(v) || !t) {
      ignored.invalid++;
      continue;
    }
    if (iDevice >= 0 && !device && c[iDevice]) device = c[iDevice]!;
    raws.push({ a: +t[1]!, b: +t[2]!, c: +t[3]!, h: +t[4]!, m: +t[5]!, ampm: t[6]?.toUpperCase(), value: toMgdl(v), kind });
  }
  if (!raws.length) return { ok: false, error: 'Aucune glycémie lisible dans ce fichier.' };

  // Ordre des dates : AAAA-MM-JJ si l'année est en tête ; sinon déduit (un nombre > 12, AM/PM) ; à défaut jour/mois (France).
  const yearFirst = raws[0]!.a > 31;
  let order: 'JMA' | 'MJA' = 'JMA';
  let guessed = false;
  if (!yearFirst) {
    if (raws.some((r) => r.ampm) || raws.some((r) => r.b > 12)) order = 'MJA';
    else if (raws.some((r) => r.a > 12)) order = 'JMA';
    else guessed = true;
  }
  const readings: LibreViewReading[] = [];
  for (const r of raws) {
    const [year, month, day] = yearFirst ? [r.a, r.b, r.c] : order === 'MJA' ? [r.c, r.a, r.b] : [r.c, r.b, r.a];
    const y = year < 100 ? 2000 + year : year;
    let hour = r.h;
    if (r.ampm === 'PM' && hour < 12) hour += 12;
    if (r.ampm === 'AM' && hour === 12) hour = 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || r.m > 59 || r.value < 10 || r.value > 700) {
      ignored.invalid++;
      continue;
    }
    readings.push({ at: zonedTimeToUtc({ year: y, month, day }, hour, r.m, timeZone), mgdl: r.value, kind: r.kind });
  }
  readings.sort((x, y) => x.at.getTime() - y.at.getTime());
  return {
    ok: true,
    readings,
    unit,
    dateOrder: yearFirst ? 'JMA' : order,
    dateOrderGuessed: guessed,
    device,
    ignored,
    first: readings[0]?.at ?? null,
    last: readings.at(-1)?.at ?? null,
  };
}
