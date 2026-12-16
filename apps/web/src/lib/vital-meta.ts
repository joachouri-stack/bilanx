import type { VitalKind } from '@bilanx/domain';
import type { DocCategoryIcon } from './document-categories';
import type { ToneName } from './tones';

/** Icône, couleur et ordre d'affichage de chaque indicateur (page Indicateurs, détail, formulaire). */
export const VITAL_META: Record<VitalKind, { icon: DocCategoryIcon; tone: ToneName; short: string; hint: string }> = {
  blood_pressure: { icon: 'heart', tone: 'red', short: 'Tension', hint: 'ex. 12/8 se note 120 et 80' },
  heart_rate: { icon: 'pulse', tone: 'rose', short: 'Fréquence cardiaque', hint: 'battements par minute' },
  resting_heart_rate: { icon: 'pulse', tone: 'violet', short: 'FC au repos', hint: 'le matin, au calme' },
  spo2: { icon: 'oxygen', tone: 'glucose', short: 'Oxygène (SpO2)', hint: 'oxymètre au doigt' },
  temperature: { icon: 'thermo', tone: 'amber', short: 'Température', hint: 'en degrés Celsius' },
  respiratory_rate: { icon: 'lungs', tone: 'petrol', short: 'Respiration', hint: 'respirations par minute' },
  waist: { icon: 'ruler', tone: 'indigo', short: 'Tour de taille', hint: 'au niveau du nombril' },
  height: { icon: 'ruler', tone: 'indigo', short: 'Taille', hint: 'sert au calcul de l’IMC' },
  body_fat: { icon: 'scale', tone: 'sage', short: 'Masse grasse', hint: 'balance impédancemètre' },
  muscle_mass: { icon: 'dumbbell', tone: 'sage', short: 'Masse musculaire', hint: 'balance impédancemètre' },
};

export const VITAL_ORDER: VitalKind[] = ['blood_pressure', 'heart_rate', 'resting_heart_rate', 'spo2', 'temperature', 'respiratory_rate', 'waist', 'height', 'body_fat', 'muscle_mass'];
