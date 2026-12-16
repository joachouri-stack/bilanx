import { describe, expect, it } from 'vitest';
import { boosterStatus, buildIcsFeed, latestByVaccine, validateVaccination } from '../src';

const today = '2026-12-16';

describe('carnet de vaccination', () => {
  it('valide une dose et nettoie les champs', () => {
    const r = validateVaccination({ vaccine: '  Grippe  ', givenOn: '2026-10-20', dose: ' ', lot: 'AB12', nextDue: '2027-10-15' }, today);
    expect(r.ok && r.value).toMatchObject({ vaccine: 'Grippe', dose: null, lot: 'AB12', nextDue: '2027-10-15', remindDays: 30, documentId: null });
  });
  it('refuse vaccin vide, date future, rappel avant la dose', () => {
    const r = validateVaccination({ vaccine: '', givenOn: '2027-01-01', nextDue: '2026-01-01' }, today);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['givenOn', 'nextDue', 'vaccine']);
    const r2 = validateVaccination({ vaccine: 'DTP', givenOn: '2026-01-10', nextDue: '2026-01-10' }, today);
    expect(!r2.ok && r2.errors.nextDue).toBeTruthy();
    const r3 = validateVaccination({ vaccine: 'DTP', givenOn: '2026-02-30' }, today);
    expect(!r3.ok && r3.errors.givenOn).toBeTruthy();
  });
  it('état du rappel : jamais deviné sans date', () => {
    expect(boosterStatus(null, 30, today)).toEqual({ status: 'none', days: null });
    expect(boosterStatus('2027-06-01', 30, today).status).toBe('later');
    expect(boosterStatus('2027-01-10', 30, today)).toEqual({ status: 'soon', days: 25 });
    expect(boosterStatus('2026-12-01', 30, today)).toEqual({ status: 'overdue', days: -15 });
  });
  it('dernière dose par vaccin (sans accents ni majuscules)', () => {
    const rows = [
      { id: 1, vaccine: 'Hépatite B', givenOn: '2020-01-01' },
      { id: 2, vaccine: 'hepatite b', givenOn: '2021-01-01' },
      { id: 3, vaccine: 'Grippe', givenOn: '2025-10-01' },
    ];
    expect(latestByVaccine(rows).map((r) => r.id).sort()).toEqual([2, 3]);
  });
});

describe('abonnement agenda (.ics)', () => {
  it('événements à l’heure et sur la journée, lignes CRLF', () => {
    const ics = buildIcsFeed(
      [
        { uid: 'a', title: 'Rendez-vous médical', startsAt: new Date('2027-01-05T08:00:00Z'), reminderMinutes: 60 },
        { uid: 'b', title: 'Rappel de vaccin', day: '2027-01-31' },
      ],
      { name: 'BILANX', stamp: new Date('2026-12-16T10:00:00Z') },
    );
    expect(ics).toContain('X-WR-CALNAME:BILANX\r\n');
    expect(ics).toContain('DTSTART:20270105T080000Z\r\nDTEND:20270105T083000Z');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201');
    expect(ics).toContain('TRIGGER:-PT60M');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});
