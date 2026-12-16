/**
 * Glossaire local : explications GÉNÉRALES de ce que mesure une analyse ou de ce que signifie un terme.
 * Aucune interprétation d'un résultat personnel, aucun seuil, aucun conseil : l'interprétation dépend
 * de la situation de chacun et revient au médecin. Rien n'est envoyé à un service externe.
 */

export const GLOSSARY_DISCLAIMER =
  'Explication générale, pour comprendre le vocabulaire. Elle ne tient pas compte de votre situation et ne remplace pas l’avis de votre médecin : seul un professionnel peut interpréter vos résultats.';

/** Ce que mesure chaque analyse du catalogue (même clé que le code de l'analyse). */
export const ANALYTE_GLOSSARY: Record<string, string> = {
  hba1c: 'Part de l’hémoglobine des globules rouges qui a fixé du sucre. Elle reflète la glycémie moyenne des 2 à 3 derniers mois, et sert surtout au suivi du diabète.',
  glucose_fasting: 'Taux de sucre (glucose) dans le sang, mesuré après au moins 8 heures sans manger.',
  ferritin: 'Protéine qui stocke le fer dans l’organisme. Son dosage renseigne sur les réserves en fer ; elle peut aussi augmenter lors d’une inflammation.',
  iron_serum: 'Quantité de fer qui circule dans le sang à un instant donné. Elle varie au cours de la journée et s’interprète avec d’autres analyses (ferritine…).',
  hemoglobin: 'Protéine des globules rouges qui transporte l’oxygène dans le sang.',
  vitamin_d_25oh: 'Forme de réserve de la vitamine D, qui renseigne sur les apports (soleil, alimentation, compléments). La vitamine D intervient notamment dans la solidité des os.',
  vitamin_b12: 'Vitamine apportée par les aliments d’origine animale, utile à la fabrication des globules rouges et au fonctionnement des nerfs.',
  folate: 'Vitamine B9, apportée surtout par les légumes verts, utile à la fabrication des cellules, dont les globules rouges.',
  magnesium: 'Minéral qui intervient dans le fonctionnement des muscles, des nerfs et de nombreuses réactions de l’organisme.',
  calcium: 'Minéral principal des os, qui intervient aussi dans la contraction des muscles et la transmission nerveuse.',
  zinc: 'Oligo-élément qui intervient notamment dans l’immunité et la cicatrisation.',
  potassium: 'Sel minéral (électrolyte) important pour le fonctionnement des muscles, dont le cœur.',
  sodium: 'Sel minéral (électrolyte) qui renseigne sur l’équilibre de l’eau dans l’organisme.',
  creatinine: 'Déchet produit par les muscles et éliminé par les reins. Son dosage sert à évaluer le fonctionnement des reins ; il dépend aussi de la masse musculaire.',
  egfr: 'Débit de filtration glomérulaire estimé : estimation, calculée à partir de la créatinine, de la capacité des reins à filtrer le sang.',
  urine_acr: 'Rapport entre l’albumine et la créatinine dans les urines. Il sert à repérer un passage anormal d’albumine dans les urines, notamment dans le suivi du diabète.',
  urine_albumin: 'Quantité d’albumine (une protéine) présente dans les urines.',
  cholesterol_total: 'Ensemble du cholestérol transporté dans le sang (LDL, HDL et autres).',
  ldl: 'Cholestérol transporté par les LDL, qui l’apportent aux cellules ; il peut se déposer dans la paroi des artères.',
  hdl: 'Cholestérol transporté par les HDL, qui le ramènent des tissus vers le foie.',
  triglycerides: 'Graisses du sang, qui varient beaucoup avec le dernier repas : elles se dosent en général à jeun.',
  tsh: 'Hormone produite par l’hypophyse (dans le cerveau) qui commande la glande thyroïde. C’est l’analyse de base pour explorer le fonctionnement de la thyroïde.',
  ft4: 'Thyroxine libre : hormone produite par la thyroïde, souvent dosée avec la TSH.',
  ft3: 'Triiodothyronine libre : forme active des hormones thyroïdiennes.',
  testosterone_total: 'Hormone sexuelle, présente chez l’homme et en plus faible quantité chez la femme. Son taux varie au cours de la journée.',
  crp: 'Protéine C réactive : protéine fabriquée par le foie lors d’une inflammation ou d’une infection, quelle qu’en soit la cause.',
  leukocytes: 'Globules blancs : cellules qui défendent l’organisme contre les infections.',
  erythrocytes: 'Globules rouges : cellules qui transportent l’oxygène grâce à l’hémoglobine.',
  hematocrit: 'Part du volume du sang occupée par les globules rouges.',
  mcv: 'Volume globulaire moyen : taille moyenne des globules rouges.',
  mch: 'Teneur corpusculaire moyenne en hémoglobine : quantité moyenne d’hémoglobine dans un globule rouge.',
  mchc: 'Concentration corpusculaire moyenne en hémoglobine : concentration de l’hémoglobine dans les globules rouges.',
  platelets: 'Cellules du sang qui participent à la coagulation, pour arrêter les saignements.',
  neutrophils: 'Globules blancs qui luttent surtout contre les bactéries.',
  lymphocytes: 'Globules blancs de l’immunité (anticorps, défense contre les virus…).',
  monocytes: 'Globules blancs qui éliminent les microbes et les débris de cellules.',
  eosinophils: 'Globules blancs impliqués notamment dans les allergies et la défense contre certains parasites.',
  basophils: 'Globules blancs, peu nombreux, impliqués notamment dans les réactions allergiques.',
  urea: 'Déchet issu des protéines, éliminé par les reins. Il varie avec l’alimentation et l’hydratation.',
  uric_acid: 'Déchet issu de la dégradation de certaines substances (purines), éliminé par les reins.',
  ast: 'Enzyme présente dans le foie, les muscles et le cœur ; elle fait partie du bilan hépatique.',
  alt: 'Enzyme présente surtout dans le foie ; elle fait partie du bilan hépatique.',
  ggt: 'Enzyme du foie et des voies biliaires ; elle fait partie du bilan hépatique.',
  alp: 'Enzymes présentes notamment dans le foie, les voies biliaires et les os.',
  bilirubin_total: 'Pigment jaune issu de la dégradation de l’hémoglobine, éliminé par le foie dans la bile.',
  albumin: 'Principale protéine du sang, fabriquée par le foie.',
  protein_total: 'Ensemble des protéines présentes dans le sang.',
  chloride: 'Sel minéral (électrolyte) qui participe à l’équilibre de l’eau et de l’acidité dans l’organisme.',
  phosphorus: 'Minéral présent surtout dans les os, en lien avec le calcium.',
  anti_hbs: 'Anticorps dirigés contre le virus de l’hépatite B, présents après une vaccination ou une infection guérie.',
  hbs_ag: 'Morceau du virus de l’hépatite B : sa présence indique que le virus est présent dans l’organisme.',
  anti_hbc: 'Anticorps qui témoignent d’un contact passé ou présent avec le virus de l’hépatite B (ils n’apparaissent pas après la seule vaccination).',
  hcv_ab: 'Anticorps qui témoignent d’un contact avec le virus de l’hépatite C ; d’autres analyses précisent si le virus est encore présent.',
  hav_igg: 'Anticorps qui témoignent d’une protection contre l’hépatite A (vaccination ou infection ancienne).',
  hiv_ag_ab: 'Test de dépistage du VIH, qui recherche à la fois un morceau du virus (antigène p24) et les anticorps.',
  cmv_igg: 'Anticorps qui témoignent d’une infection ancienne par le cytomégalovirus, un virus très répandu.',
  ebv_vca_igg: 'Anticorps qui témoignent d’une infection par le virus d’Epstein-Barr (mononucléose), très répandu.',
  rubella_igg: 'Anticorps qui témoignent d’une protection contre la rubéole (vaccination ou infection ancienne).',
  toxo_igg: 'Anticorps qui témoignent d’une infection ancienne par le parasite de la toxoplasmose.',
  vzv_igg: 'Anticorps qui témoignent d’une infection ancienne (varicelle) ou d’une vaccination contre le virus varicelle-zona.',
  hcv_viral_load: 'Quantité de virus de l’hépatite C présente dans le sang.',
  hiv_viral_load: 'Quantité de VIH présente dans le sang.',
};

export interface GlossaryTerm {
  key: string;
  term: string;
  definition: string;
  /** Autres façons de le chercher. */
  aliases?: string[];
}

/** Termes généraux rencontrés dans BILANX et dans les comptes rendus. */
export const GLOSSARY_TERMS: GlossaryTerm[] = [
  { key: 'reference', term: 'Valeurs de référence', aliases: ['normes', 'intervalle de référence'], definition: 'Intervalle dans lequel se situent les résultats de la plupart des personnes en bonne santé, propre à chaque laboratoire et à sa technique. Un résultat en dehors n’est pas forcément anormal pour vous, et un résultat dedans n’exclut pas un problème : votre médecin les interprète selon votre situation.' },
  { key: 'glycemie', term: 'Glycémie', definition: 'Taux de sucre (glucose) dans le sang à un instant donné. Il varie au fil de la journée, avec les repas, l’activité, le stress ou les traitements.' },
  { key: 'temps-dans-la-cible', term: 'Temps dans la cible', aliases: ['TIR', 'time in range'], definition: 'Part du temps pendant laquelle la glycémie mesurée par un capteur est restée dans la plage choisie (la cible). Elle se calcule sur plusieurs jours de mesures.' },
  { key: 'capteur', term: 'Capteur de glucose', aliases: ['CGM', 'FreeStyle Libre'], definition: 'Petit appareil posé sur la peau qui mesure le glucose dans le liquide entre les cellules, en continu. Ses valeurs peuvent différer un peu de celles d’une glycémie au doigt.' },
  { key: 'imc', term: 'IMC', aliases: ['indice de masse corporelle'], definition: 'Indice de masse corporelle : poids (kg) divisé par la taille (m) au carré. Simple repère de corpulence, qui ne distingue pas les muscles de la graisse.' },
  { key: 'tension', term: 'Tension artérielle', aliases: ['pression artérielle'], definition: 'Pression du sang dans les artères, notée par deux nombres : la systolique (quand le cœur se contracte) puis la diastolique (quand il se relâche), en mmHg.' },
  { key: 'frequence-cardiaque', term: 'Fréquence cardiaque', aliases: ['pouls'], definition: 'Nombre de battements du cœur par minute. Au repos, elle se mesure de préférence assis, au calme.' },
  { key: 'spo2', term: 'SpO2', aliases: ['saturation en oxygène', 'oxymètre'], definition: 'Saturation en oxygène : part de l’hémoglobine qui transporte de l’oxygène, mesurée au bout du doigt ou au poignet.' },
  { key: 'bilan-hepatique', term: 'Bilan hépatique', definition: 'Ensemble d’analyses qui explorent le foie et les voies biliaires : ASAT, ALAT, gamma-GT, phosphatases alcalines, bilirubine.' },
  { key: 'nfs', term: 'NFS', aliases: ['numération formule sanguine', 'hémogramme'], definition: 'Numération formule sanguine : comptage des globules rouges, des globules blancs (et de leurs différents types) et des plaquettes.' },
  { key: 'bilan-lipidique', term: 'Bilan lipidique', aliases: ['EAL', 'exploration d’une anomalie lipidique'], definition: 'Dosage des graisses du sang : cholestérol total, HDL, LDL et triglycérides.' },
  { key: 'serologie', term: 'Sérologie', definition: 'Recherche, dans le sang, d’anticorps (ou de morceaux de microbe) témoignant d’un contact avec une infection ou d’une vaccination. Le résultat est souvent rendu « positif » ou « négatif ».' },
  { key: 'ecbu', term: 'ECBU', aliases: ['examen cytobactériologique des urines'], definition: 'Examen cytobactériologique des urines : recherche de cellules et de bactéries dans les urines.' },
  { key: 'posologie', term: 'Posologie', definition: 'Quantité d’un médicament à prendre, et à quel rythme, telle que prescrite par le médecin.' },
  { key: 'effet-indesirable', term: 'Effet indésirable', definition: 'Effet non recherché d’un médicament. Il se signale à son médecin ou à son pharmacien, et peut être déclaré sur signalement-sante.gouv.fr.' },
  { key: 'depistage', term: 'Dépistage', definition: 'Examen proposé à des personnes sans symptôme pour repérer tôt une maladie. Son rythme dépend de l’âge et de la situation de chacun : il se décide avec le médecin.' },
  { key: 'rappel-vaccinal', term: 'Rappel vaccinal', definition: 'Nouvelle dose d’un vaccin, pour entretenir la protection. Les dates figurent sur le carnet de vaccination ou sont données par le médecin ou le pharmacien.' },
  { key: 'correlation', term: 'Corrélation', definition: 'Deux mesures qui varient ensemble (quand l’une est plus haute, l’autre tend à l’être aussi, ou au contraire plus basse). Une corrélation ne prouve jamais que l’une cause l’autre : un troisième facteur, ou le hasard, peut l’expliquer.' },
  { key: 'mediane', term: 'Médiane', definition: 'Valeur du milieu : la moitié des mesures est en dessous, l’autre moitié au-dessus. Elle est moins sensible qu’une moyenne aux valeurs extrêmes.' },
];

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export interface GlossaryEntry {
  key: string;
  term: string;
  definition: string;
  /** Lien vers l'analyse correspondante (entrées du catalogue). */
  analyteCode?: string;
  aliases: string[];
}

/** Tout le glossaire (termes, puis analyses du catalogue), trié par ordre alphabétique. */
export function glossaryEntries(analytes: readonly { code: string; nameFr: string; synonyms: string[] }[]): GlossaryEntry[] {
  const out: GlossaryEntry[] = GLOSSARY_TERMS.map((t) => ({ key: t.key, term: t.term, definition: t.definition, aliases: t.aliases ?? [] }));
  for (const a of analytes) {
    const def = ANALYTE_GLOSSARY[a.code];
    if (def) out.push({ key: `analyse-${a.code}`, term: a.nameFr, definition: def, analyteCode: a.code, aliases: a.synonyms });
  }
  return out.sort((x, y) => fold(x.term).localeCompare(fold(y.term), 'fr'));
}

/** Recherche sans accents ni majuscules, dans le terme, les synonymes et la définition. */
export function searchGlossary(entries: GlossaryEntry[], query: string): GlossaryEntry[] {
  const q = fold(query.trim());
  if (!q) return entries;
  const inTerm = entries.filter((e) => fold(e.term).includes(q) || e.aliases.some((a) => fold(a).includes(q)));
  const inDef = entries.filter((e) => !inTerm.includes(e) && fold(e.definition).includes(q));
  return [...inTerm, ...inDef];
}
