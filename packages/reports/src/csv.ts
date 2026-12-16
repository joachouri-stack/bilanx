import { mgdlToMmoll } from '@bilanx/domain';
import { SECTION_LABELS, type ReportData, type ReportLab, type Source } from './types';

/**
 * Le même rapport que le PDF, en fichiers CSV (un par tableau) : mêmes période, rubriques et droits.
 * Séparateur point-virgule, virgule décimale et BOM UTF-8 pour un tableur réglé en français.
 * Une donnée absente reste une cellule vide, jamais 0.
 */
type Cell = string | number | boolean | Date | null | undefined;

const SOURCE: Record<Source, string> = { manual: 'saisie', document: 'document', import: 'import', demo: 'démonstration (fictif)' };

export function csvText(header: string[], rows: Cell[][], timeZone = 'Europe/Paris'): string {
  const dt = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const esc = (v: Cell) => {
    if (v === null || v === undefined) return '';
    const s =
      v instanceof Date ? dt.format(v) : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100).replace('.', ',')) : typeof v === 'boolean' ? (v ? 'oui' : 'non') : v;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `﻿${[header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n')}\r\n`;
}

const labRows = (rows: ReportLab[]) =>
  rows.map((r) => [r.sampledAt, r.analyte, r.comparator, r.value, r.qualitative ?? null, r.unit, r.refLow, r.refHigh, r.laboratory, SOURCE[r.source]]);
const LAB_HEADER = ['date', 'analyse', 'comparateur', 'valeur', 'résultat qualitatif', 'unité', 'référence basse (labo)', 'référence haute (labo)', 'laboratoire', 'source'];

/** Fichiers du rapport : nom → contenu texte. */
export function buildReportCsv(d: ReportData): Record<string, string> {
  const tz = d.timeZone;
  const c = (h: string[], r: Cell[][]) => csvText(h, r, tz);
  const files: Record<string, string> = {};
  const lines = [
    `Rapport BILANX — ${d.profile.name}${d.isDemo ? ' (DONNÉES FICTIVES DE DÉMONSTRATION)' : ''}`,
    `Période : du ${d.period.from} au ${d.period.to} (${d.period.days} jours)`,
    `Produit le ${new Intl.DateTimeFormat('fr-FR', { timeZone: tz, dateStyle: 'long', timeStyle: 'short' }).format(d.generatedAt)} par ${d.generatedBy}`,
    '',
    'Fichiers CSV : séparateur point-virgule, virgule décimale, dates au format AAAA-MM-JJ HH:MM (heure de Paris).',
    'Une cellule vide signifie « aucune donnée » (jamais zéro). Les références sont celles imprimées par le laboratoire.',
    'Ce document ne remplace pas un avis médical.',
  ];
  if (d.notAuthorized.length) lines.push('', `Non autorisé pour l’auteur du rapport : ${d.notAuthorized.map((k) => SECTION_LABELS[k as keyof typeof SECTION_LABELS] ?? k).join(', ')}.`);
  files['LISEZ-MOI.txt'] = `${lines.join('\r\n')}\r\n`;

  if (d.glucose) {
    const g = d.glucose;
    const s = g.stats;
    files['glycemie-resume.csv'] = c(
      ['indicateur', 'valeur', 'unité'],
      [
        ['mesures du capteur', s.count, ''],
        ['temps couvert', s.count ? s.coveragePct : null, '%'],
        ['moyenne', s.mean, 'mg/dL'],
        ['écart-type', s.sd, 'mg/dL'],
        ['coefficient de variation', s.cv, '%'],
        ['minimum', s.min, 'mg/dL'],
        ['maximum', s.max, 'mg/dL'],
        [`temps dans la cible (${g.targets.low}–${g.targets.high} mg/dL)`, s.count ? s.pctInRange : null, '%'],
        ['temps très bas', s.count ? s.pctVeryLow : null, '%'],
        ['temps bas', s.count ? s.pctLow : null, '%'],
        ['temps haut', s.count ? s.pctHigh : null, '%'],
        ['temps très haut', s.count ? s.pctVeryHigh : null, '%'],
        ['GMI (estimation du capteur)', s.gmiReliable ? s.gmiPercent : null, '%'],
        ['source', s.count ? SOURCE[g.source] : null, ''],
      ],
    );
    files['glycemie-profil-24h.csv'] = c(
      ['heure', 'mesures', 'p5 (mg/dL)', 'p25', 'médiane', 'p75', 'p95'],
      g.agp.map((h) => [`${String(h.hour).padStart(2, '0')} h`, h.n, h.p5, h.p25, h.p50, h.p75, h.p95]),
    );
    if (g.meter?.readings.length)
      files['glycemie-lecteur.csv'] = c(
        ['date', 'mg/dL', 'mmol/L', 'moment', 'source'],
        g.meter.readings.map((r) => [r.at, r.mgdl, Math.round(mgdlToMmoll(r.mgdl) * 10) / 10, r.context, SOURCE[g.meter!.source]]),
      );
  }
  if (d.hba1c) files['hba1c.csv'] = c(LAB_HEADER, labRows(d.hba1c));
  if (d.lab) files['analyses.csv'] = c(LAB_HEADER, labRows(d.lab));
  if (d.insulin) {
    files['insuline-par-jour.csv'] = c(['date', 'rapide (U)', 'lente (U)', 'autre (U)', 'total (U)'], d.insulin.days.map((x) => [x.date, x.rapid, x.long, x.other, x.total]));
    files['insuline-changements.csv'] = c(
      ['date', 'concerne', 'avant', 'après', 'décidé par', 'objectif'],
      d.insulin.changes.map((x) => [x.date, x.subject, x.previous, x.next, x.prescribedBy, x.goal]),
    );
  }
  if (d.medications) {
    files['medicaments.csv'] = c(
      ['médicament', 'dosage', 'posologie', 'heures', 'début', 'fin prévue', 'arrêté le', 'motif d’arrêt', 'prescripteur'],
      d.medications.items.map((m) => [m.name, m.strength, m.posology, m.times.join(' '), m.startDate, m.endDate, m.stoppedOn, m.stopReason, m.prescriber]),
    );
    const a = d.medications.adherence;
    files['medicaments-prises.csv'] = c(
      ['prévues', 'prises', 'non prises', 'non renseignées', 'part prise parmi les renseignées (%)'],
      [[a.planned, a.taken, a.skipped, a.unrecorded, a.takenPctOfRecorded]],
    );
  }
  if (d.activity) files['pas.csv'] = c(['date', 'pas'], d.activity.days.map((x) => [x.date, x.steps]));
  if (d.journal) files['journal.csv'] = c(['début', 'fin', 'événement', 'détail'], d.journal.map((j) => [j.at, j.endedAt, j.title, j.detail]));
  if (d.appointments)
    files['rendez-vous.csv'] = c(['date', 'avec', 'lieu', 'notes après', 'à venir'], d.appointments.map((a) => [a.at, a.who, a.location, a.notesAfter, a.upcoming]));
  return files;
}
