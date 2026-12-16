import { describe, expect, it } from 'vitest';
import { bodyMassIndex, formatVital, parseDecimalFr, validateVital } from '../src';

const NOW = new Date('2026-12-16T10:00:00Z');

describe('indicateurs de santé : validation', () => {
  it('lit les décimales à la française', () => {
    expect(parseDecimalFr('37,5')).toBe(37.5);
    expect(parseDecimalFr(' 128 ')).toBe(128);
    expect(parseDecimalFr('abc')).toBeNull();
    expect(parseDecimalFr('')).toBeNull();
  });
  it('tension : systolique et diastolique, ordre et bornes', () => {
    const ok = validateVital('blood_pressure', { value: '128', value2: '82', measuredAt: NOW }, NOW);
    expect(ok.ok && ok.value).toMatchObject({ value: 128, value2: 82, unit: 'mmHg' });
    expect(validateVital('blood_pressure', { value: '128', measuredAt: NOW }, NOW)).toMatchObject({ ok: false, errors: { value2: expect.any(String) } });
    expect(validateVital('blood_pressure', { value: '80', value2: '120', measuredAt: NOW }, NOW).ok).toBe(false);
    expect(validateVital('blood_pressure', { value: '400', value2: '80', measuredAt: NOW }, NOW).ok).toBe(false);
  });
  it('bornes, arrondi, futur, type inconnu', () => {
    const t = validateVital('temperature', { value: '37,46', measuredAt: NOW }, NOW);
    expect(t.ok && t.value.value).toBe(37.5);
    expect(validateVital('temperature', { value: '73', measuredAt: NOW }, NOW).ok).toBe(false);
    expect(validateVital('spo2', { value: '97', measuredAt: new Date(NOW.getTime() + 3_600_000) }, NOW).ok).toBe(false);
    expect(validateVital('glycemie', { value: '1', measuredAt: NOW }, NOW)).toMatchObject({ ok: false, errors: { kind: 'Indicateur inconnu.' } });
    // La diastolique n'est jamais enregistrée pour un autre type.
    const hr = validateVital('heart_rate', { value: '64', value2: '12', measuredAt: NOW }, NOW);
    expect(hr.ok && hr.value.value2).toBeNull();
  });
  it('IMC calculé (jamais enregistré) et affichage', () => {
    expect(bodyMassIndex(104, 180)).toBe(32.1);
    expect(bodyMassIndex(104, 0)).toBeNull();
    expect(formatVital('blood_pressure', 128, 82)).toBe('128/82 mmHg');
    expect(formatVital('temperature', 37.5, null)).toBe('37,5 °C');
  });
});
