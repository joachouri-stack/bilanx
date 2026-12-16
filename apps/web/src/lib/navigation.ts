import type { IconName } from '@/components/icon';

export type NavStatus = 'available' | 'planned';

/**
 * Catégories du menu, dans l'ordre d'affichage (mission d'évolution, phase 2). Chaque catégorie est repliable ;
 * elle regroupe des pages existantes sans dupliquer leurs données.
 */
export const NAV_SECTIONS = [
  { key: 'indicateurs', label: 'Indicateurs de santé', icon: 'chart' },
  { key: 'activite', label: 'Activité physique', icon: 'steps' },
  { key: 'traitements', label: 'Traitements', icon: 'pill' },
  { key: 'quotidien', label: 'Suivi quotidien', icon: 'journal' },
  { key: 'dossier', label: 'Dossier médical', icon: 'folder' },
  { key: 'agenda', label: 'Agenda et prévention', icon: 'calendar' },
  { key: 'comprendre', label: 'Comprendre mes données', icon: 'sparkle' },
  { key: 'rapports', label: 'Rapports', icon: 'share' },
] as const satisfies readonly { key: string; label: string; icon: IconName }[];
export type NavSection = (typeof NAV_SECTIONS)[number]['key'];

export interface NavItem {
  href: string;
  /** Libellé du menu complet. */
  label: string;
  /** Libellé court (barre d'onglets du téléphone). */
  short: string;
  icon: IconName;
  status: NavStatus;
  group: 'main' | 'account';
  /** Rubrique du menu : les éléments consécutifs d'une même rubrique sont regroupés sous son titre. */
  section?: NavSection;
}

/**
 * Menu principal : Accueil, puis les catégories (voir NAV_SECTIONS), puis le compte.
 * Les liens avec une ancre (« Suivis réguliers ») mènent à une partie d'une page existante.
 * La route /assistant (prévue) existe toujours mais n'est plus dans le menu.
 */
export const NAV: NavItem[] = [
  { href: '/tableau-de-bord', label: 'Accueil', short: 'Accueil', icon: 'home', status: 'available', group: 'main' },
  { href: '/indicateurs', label: 'Tous les indicateurs', short: 'Indicateurs', icon: 'chart', status: 'available', group: 'main', section: 'indicateurs' },
  { href: '/glycemie', label: 'Glycémie', short: 'Glycémie', icon: 'drop', status: 'available', group: 'main', section: 'indicateurs' },
  { href: '/hba1c', label: 'HbA1c', short: 'HbA1c', icon: 'flask', status: 'available', group: 'main', section: 'indicateurs' },
  { href: '/poids', label: 'Poids', short: 'Poids', icon: 'scale', status: 'available', group: 'main', section: 'indicateurs' },
  { href: '/activite', label: 'Pas et activité', short: 'Activité', icon: 'steps', status: 'available', group: 'main', section: 'activite' },
  { href: '/salle-de-sport', label: 'Salle de sport', short: 'Sport', icon: 'dumbbell', status: 'available', group: 'main', section: 'activite' },
  { href: '/medicaments', label: 'Médicaments', short: 'Médicaments', icon: 'pill', status: 'available', group: 'main', section: 'traitements' },
  { href: '/traitements', label: 'Insuline', short: 'Insuline', icon: 'syringe', status: 'available', group: 'main', section: 'traitements' },
  { href: '/journal', label: 'Journal de santé', short: 'Journal', icon: 'journal', status: 'available', group: 'main', section: 'quotidien' },
  { href: '/sommeil', label: 'Sommeil', short: 'Sommeil', icon: 'moon', status: 'available', group: 'main', section: 'quotidien' },
  { href: '/nutrition', label: 'Nutrition et eau', short: 'Nutrition', icon: 'meal', status: 'available', group: 'main', section: 'quotidien' },
  { href: '/documents', label: 'Documents', short: 'Documents', icon: 'folder', status: 'available', group: 'main', section: 'dossier' },
  { href: '/ordonnances', label: 'Ordonnances', short: 'Ordonnances', icon: 'prescription', status: 'available', group: 'main', section: 'dossier' },
  { href: '/analyses', label: 'Analyses', short: 'Analyses', icon: 'flask', status: 'available', group: 'main', section: 'dossier' },
  { href: '/rendez-vous', label: 'Rendez-vous', short: 'RDV', icon: 'calendar', status: 'available', group: 'main', section: 'agenda' },
  { href: '/rendez-vous#mes-suivis', label: 'Suivis réguliers', short: 'Suivis', icon: 'clock', status: 'available', group: 'main', section: 'agenda' },
  { href: '/prevention', label: 'Prévention', short: 'Prévention', icon: 'shield', status: 'available', group: 'main', section: 'agenda' },
  { href: '/contacts', label: 'Contacts', short: 'Contacts', icon: 'contact', status: 'available', group: 'main', section: 'agenda' },
  { href: '/synthese', label: 'Synthèse de santé', short: 'Synthèse', icon: 'sparkle', status: 'available', group: 'main', section: 'comprendre' },
  { href: '/croisements', label: 'Croisements', short: 'Croisements', icon: 'chart', status: 'available', group: 'main', section: 'comprendre' },
  { href: '/glossaire', label: 'Glossaire', short: 'Glossaire', icon: 'document', status: 'available', group: 'main', section: 'comprendre' },
  { href: '/rapports', label: 'Partager avec un soignant', short: 'Partager', icon: 'share', status: 'available', group: 'main', section: 'rapports' },
  { href: '/sources', label: 'Sources et intégrations', short: 'Sources', icon: 'globe', status: 'available', group: 'main', section: 'rapports' },
  { href: '/identifiants', label: 'Mes identifiants', short: 'Identifiants', icon: 'key', status: 'available', group: 'account' },
  { href: '/famille', label: 'Famille & profils', short: 'Famille', icon: 'family', status: 'available', group: 'account' },
  { href: '/parametres', label: 'Paramètres', short: 'Paramètres', icon: 'settings', status: 'available', group: 'account' },
];

/** Onglets de la barre du bas du téléphone (le bouton ＋ et « Menu » s'intercalent : Accueil · Glycémie · ＋ · Documents · Menu). */
export const MOBILE_TABS = ['/tableau-de-bord', '/glycemie', '/documents'] as const;

export interface QuickAddItem {
  href: string;
  label: string;
  /**
   * Émoji historique, encore affiché par les pastilles du tableau de bord.
   * @deprecated utiliser `svg` avec `<Icon name={q.svg} />`.
   */
  icon: string;
  /** Icône SVG (components/icon.tsx). */
  svg: IconName;
  /** Rubrique d'appartenance : l'ajout est masqué si cette rubrique est interdite pour le profil affiché. */
  base: string;
  /** Couleur de la pastille : la même que la carte correspondante du tableau de bord. */
  tone: 'glucose' | 'petrol' | 'sage' | 'violet' | 'rose' | 'indigo';
  /** Feuille « Ajouter » : « gym » coche la séance du jour sans changer de page ; « documents » ouvre le choix du dossier. */
  special?: 'gym' | 'documents';
}

/** Ajouts rapides (feuille « Ajouter » du bouton ＋ sur téléphone, pastilles du tableau de bord). */
export const QUICK_ADD: QuickAddItem[] = [
  { href: '/glycemie#ajouter-glycemie', label: 'Glycémie', icon: '🩸', svg: 'drop', base: '/glycemie', tone: 'glucose' },
  { href: '/activite#saisir-pas', label: 'Pas du jour', icon: '👟', svg: 'steps', base: '/activite', tone: 'sage' },
  { href: '/salle-de-sport', label: 'Séance de sport', icon: '🏋️', svg: 'dumbbell', base: '/salle-de-sport', tone: 'sage', special: 'gym' },
  { href: '/poids#ajouter-poids', label: 'Poids', icon: '⚖️', svg: 'scale', base: '/poids', tone: 'indigo' },
  { href: '/traitements#injection', label: 'Injection d’insuline', icon: '💉', svg: 'syringe', base: '/traitements', tone: 'petrol' },
  { href: '/journal#ajouter-journal', label: 'Repas ou événement', icon: '🍽️', svg: 'meal', base: '/journal', tone: 'petrol' },
  { href: '/medicaments#prises', label: 'Prise de médicament', icon: '💊', svg: 'pill', base: '/medicaments', tone: 'petrol' },
  { href: '/analyses/ajouter?analyse=hba1c', label: 'HbA1c', icon: '🧪', svg: 'flask', base: '/hba1c', tone: 'petrol' },
  { href: '/rendez-vous#nouveau-rendez-vous', label: 'Rendez-vous', icon: '📅', svg: 'calendar', base: '/rendez-vous', tone: 'violet' },
  { href: '/documents#ajouter', label: 'Document ou photo', icon: '📄', svg: 'camera', base: '/documents', tone: 'rose', special: 'documents' },
];

/**
 * Fiche d'une analyse : l'HbA1c a sa propre rubrique (/hba1c),
 * les autres analyses (vitamines, fer, calcium, sérologies…) sont sous /analyses.
 */
export function analyteHref(code: string): string {
  return code === 'hba1c' ? '/hba1c' : `/analyses/${encodeURIComponent(code)}`;
}

/** Ce que chaque module « prévu » nécessitera — affiché honnêtement sur sa page. */
export const PLANNED_DETAILS: Record<string, { title: string; version: string; needs: string[] }> = {
  '/assistant': { title: 'Assistant IA', version: 'V2 (bêta)', needs: ['Analyse réglementaire préalable (MDR)', "Réponses limitées aux données enregistrées, avec citations"] },
};
