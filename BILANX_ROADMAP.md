# BILANX — Feuille de route de l'évolution

> Document de suivi de la mission « Évolution complète de BILANX ». Mis à jour à la fin de chaque phase.
> Dernière mise à jour : 16 décembre 2026 — **Phase 4 validée et envoyée sur `main` ; prochaine étape : phase 5 (après votre feu vert).**

## 0. État d'avancement

| Phase | Contenu | État |
|---|---|---|
| 1 | Audit, inventaire, sauvegarde, protection de l'accueil, plan | ✅ terminée, validée |
| 2 | Architecture et navigation (menu par catégories, garde de l'accueil, modèle « mesures ») | ✅ terminée, validée, envoyée sur `main` (redéploiement à faire) |
| 3 | Indicateurs de santé (tension, fréquence cardiaque, IMC, tour de taille, SpO2, température…) | ✅ terminée, validée, envoyée sur `main` (redéploiement à faire) |
| 4 | Traitements et suivi quotidien (stock, renouvellement, effets indésirables, sommeil, nutrition, hydratation, journal) | ✅ terminée, validée, envoyée sur `main` (redéploiement à faire) |
| 5 | Dossier médical et analyses (recherche, étiquettes, doublons, nouvelles catégories) | ✅ terminée, validée, envoyée sur `main` (redéploiement à faire) |
| 6 | Agenda et prévention (suivis réguliers → espace Prévention, vaccinations, dépistages) | ✅ terminée, validée, envoyée sur `main` (redéploiement à faire) |
| 7 | Intelligence artificielle (locale d'abord ; externe seulement après décision HDS/consentement) | ✅ terminée, validée, envoyée sur `main` (redéploiement à faire) |
| 8 | Rapports et intégrations (périodes, CSV, sources, synchronisations) | ✅ terminée, validée, envoyée sur `main` (redéploiement à faire) |
| 9 | Audit final (tests, sécurité, performance, accueil identique) | ✅ terminée, validée, envoyée sur `main` (redéploiement à faire) |

Aucune modification fonctionnelle n'a été faite pendant la phase 1. Phase 2 : validée et envoyée sur `main` le 16/12/2026 (commit `179ed7c`).

---

## 1. Sauvegarde

| Élément | Action | État |
|---|---|---|
| Code | État de production = commit `04bb849` sur `main`, conservé dans l'historique Git (toute version est récupérable). L'envoi d'une étiquette Git de sauvegarde a été refusé par GitHub (403) : à créer depuis GitHub si vous le souhaitez (Releases → *Draft a new release* → tag `sauvegarde-avant-evolution` sur `04bb849`). | ✅ (étiquette : optionnelle) |
| Base de production (Coolify) | **À faire par vous** : Coolify → base PostgreSQL → *Backups* → *Backup now* (procédure : `docs/deploiement-coolify.md` § Sauvegardes). Je n'ai pas accès au serveur. | ⏳ |
| Clé `BILANX_SECRET_KEY` | Doit être conservée à part (gestionnaire de mots de passe) : sans elle, la sauvegarde est inutilisable. | à vérifier par vous |
| Contrôle de restauration | Outil existant : `npm run sauvegarde:verifier` (déchiffre chaque document et chaque secret, vérifie le journal d'audit). | existant |

---

## 2. Architecture actuelle (audit)

**Pile** : Next.js 16.4 (App Router, React 19.3, composants serveur + actions serveur), Tailwind 4, TypeScript strict,
PostgreSQL 16, monorepo npm. Image Docker autonome déployée par Coolify (VPS Hostinger), migrations appliquées au démarrage.

**Modules (packages/)** — logique métier séparée de l'interface, chacun testé :

| Paquet | Rôle |
|---|---|
| `domain` | Règles pures : unités, glycémie (TIR/TAR/TBR, GMI, AGP), catalogue de 58 analyses, lecteur de bilans et d'ordonnances, rendez-vous, suivis réguliers, contacts… |
| `db` | Connexion, rôle applicatif `bilanx_app`, migrations (40, toutes additives) |
| `auth` | Comptes, mots de passe (argon2), double authentification (TOTP, clés d'accès WebAuthn), sessions, limitation des tentatives, coffre d'identifiants chiffré, jetons d'API |
| `profiles` | Profils, famille, droits par module, transaction « au nom du compte » (RLS) et journal d'accès |
| `records` | Glycémie, LibreLinkUp, HbA1c/analyses, insuline, journal, activité/pas, salle de sport, poids, médicaments, rappels push, rendez-vous, contacts, suivis réguliers, partage |
| `documents` | Dépôt chiffré, OCR local (Tesseract), lecture de bilans/ordonnances, brouillons à valider |
| `reports` | Rapport PDF pour le médecin |
| `privacy` | Export RGPD (ZIP), suppression de compte différée, vérification de sauvegarde |

**Interface (apps/web)** : 26 pages, 12 routes d'API, environ 29 000 lignes de TypeScript.

**Tests** : 45 fichiers de tests unitaires et d'intégration (environ 360 tests, base PostgreSQL réelle) et 24 scénarios de bout en bout
(Chromium, téléphone/ordinateur, clair/sombre, audit d'accessibilité axe WCAG 2.2 AA). Tous verts au dernier passage.

**Dépendances** : peu nombreuses (13 en production pour l'interface) ; `npm audit` en production : **0 vulnérabilité**.

---

## 3. Base de données (audit)

51 tables. Les données de santé sont dans des tables à **Row-Level Security forcée** (filtrage par profil ET par module,
vérifié par PostgreSQL) : `glucose_*`, `lab_result`, `weight_entry`, `activity_*`, `gym_visit`, `insulin_*`, `journal_entry`,
`medication*`, `document*`, `extract*`, `appointment*`, `health_contact`, `care_plan`, `report`, `share_*`, `profile_module`…

Tables sans RLS (vérifiées, justifiées ou à revoir) :

| Table | Pourquoi | Avis |
|---|---|---|
| `account`, `session`, `mfa_*`, `auth_*`, `login_event`, `webauthn_challenge` | Authentification, lue avant toute identité | normal |
| `profile`, `profile_access`, `access_invitation` | Contrôlées par le service `profiles` (droits vérifiés côté serveur) | normal, à documenter |
| `vault_entry` | Coffre par compte, chiffré AES-256-GCM | ⚠️ ajouter une RLS par compte (défense en profondeur) |
| `libre_link` | Identifiants LibreLinkUp chiffrés, lus par la tâche de fond | ⚠️ idem |
| `push_subscription`, `reminder_*`, `care_plan_notified` | Tâches de fond | normal |
| `audit_log` | Journal chaîné (empreintes) | normal |

**Chiffrement** : documents et rapports chiffrés en base (clé par document, enveloppée par la clé maîtresse) ; secrets
MFA, coffre, LibreLinkUp chiffrés. Les mesures (glycémie, poids…) sont en clair dans la base (protégées par RLS) :
acceptable pour un hébergement maîtrisé, **à réexaminer pour l'HDS**.

---

## 4. Inventaire fonctionnel et écarts avec la cible

Légende : ✅ existe · 🟡 partiel · ❌ manque

### Activité physique
- ✅ Pas du jour, historique, objectif, synchronisation iPhone (Raccourci + clé), import Apple Santé (fichier)
- ✅ Séances de salle de sport (objectif hebdomadaire, calendrier)
- ❌ Distance, calories estimées, temps d'activité, types de séance (musculation, marche…), records personnels
- Fusion prévue : **page Activité + Salle de sport** dans une même catégorie, sans changer leurs données.

### Indicateurs de santé
- ✅ Glycémie (capteur LibreLinkUp, lecteur, saisie ; vues jour/période, TIR/TAR/TBR, GMI, AGP, couverture, unités)
- ✅ HbA1c (rubrique dédiée) — ✅ Poids (page, évolution, historique)
- ❌ IMC (manque la taille), tour de taille, tension artérielle, fréquence cardiaque (repos), SpO2, température,
  fréquence respiratoire, composition corporelle
- Décision proposée : une **table unique de mesures** (`vital_measure` : type, valeur(s), unité normalisée, date-heure,
  fuseau, source, profil) pour tous les nouveaux indicateurs ; glycémie, poids et analyses **restent dans leurs tables**
  (aucune copie) et sont seulement regroupées dans le menu.

### Sommeil et récupération
- 🟡 « Sommeil » existe comme type d'événement du journal (sans durée structurée)
- ❌ Durée, coucher/réveil, phases, qualité, réveils, régularité, tendances

### Nutrition et hydratation
- 🟡 Journal des repas (petit-déjeuner, déjeuner, dîner, collation ; glucides indiqués ; photo possible) ; repas
  repérés sur la courbe de glycémie et dans les moments clés
- ❌ Calories/protéines/lipides/fibres, eau, objectifs, comparaison repas ↔ glycémie dédiée

### Traitements et médicaments
- ✅ Liste, dosage, posologie, horaires, suivi des prises, historique des changements, ordonnances liées (lecture
  automatique validée par l'utilisateur), rappels push, insuline (produits, doses), export agenda
- ❌ Stock et rappel de renouvellement, effets indésirables déclarés

### Analyses médicales
- ✅ 58 analyses au catalogue (HbA1c, glycémie à jeun, cholestérol, HDL, LDL, triglycérides, créatinine, DFG,
  vitamines D/B12, fer, ferritine, magnésium, NFS, plaquettes, bilan hépatique, TSH, sérologies…), références du
  laboratoire, évolution, graphique, document source, lecture automatique des bilans avec validation
- ✅ (phase 5) T4 libre, T3 libre, rapport albumine/créatinine urinaire et microalbuminurie ajoutés au catalogue
- Architecture déjà évolutive : ajouter une analyse = une ligne de catalogue + une migration additive.

### Dossier médical (documents)
- ✅ Import PDF/images, photo (bouton ＋), dossiers par type et par spécialité, sous-dossiers, prévisualisation,
  partage (feuille de partage du téléphone), lecture automatique, association aux rendez-vous et aux analyses
- ✅ (phase 5) Catégories analyses d'urine, hospitalisations, certificats médicaux, vaccinations
- ✅ (phase 5) Recherche, étiquettes personnalisées, détection des doublons (non bloquante), téléchargement, export ZIP

### Agenda médical
- ✅ Rendez-vous passés/à venir, motif, à préparer, notes après consultation, documents et résultats associés,
  rappels, fichier agenda (.ics), carnet de contacts (appel, e-mail, itinéraire)
- ✅ (phase 6) Abonnement agenda : lien privé .ics révocable (titres neutres par défaut)

### Prévention médicale
- ✅ « Suivis réguliers » (dernière date, prochaine échéance, rappel push, fréquence configurable, mois fixe)
- ✅ (phase 6) **Espace Prévention** (`/prevention`) : carnet de vaccination, dépistages et bilans, résumé des suivis.

### Journal de santé
- ✅ Événements (repas, activité, stress, sommeil, maladie, symptôme, médicament, autre) avec intensité 1–5, commentaire, photo
- ❌ Douleur (localisation, 0–10), fatigue, humeur, énergie en échelles dédiées

### Intelligence artificielle
- ✅ **Locale** (aucun service externe) : OCR, reconnaissance du type de document, lecture des bilans et ordonnances,
  classement par spécialité, tout validé par l'utilisateur avant enregistrement
- ✅ (phase 7, calculs locaux) Synthèse de santé, glossaire, préparation de consultation, croisements de données
- ❌ IA générative externe : non branchée (décision HDS / contrat / consentement requise)
- Contrainte : **aucune donnée de santé vers une IA externe** sans décision explicite (contrat, conservation, HDS,
  consentement). Proposition : explications à partir d'un glossaire local, croisements statistiques calculés
  localement (corrélations présentées comme telles, jamais comme des causes).

### Rapports et bilans
- ✅ Rapport PDF (période et rubriques au choix), partage sécurisé avec un professionnel (lien + code, durée,
  nombre d'ouvertures), export RGPD complet (ZIP, CSV par rubrique)
- ✅ (phase 8) Périodes 7/30/90 j, 6 mois, 1 an, personnalisée ; CSV (ZIP) du rapport

### Paramètres
- ✅ Profil, famille et profils multiples, droits par module, unités (glycémie, HbA1c), MFA, clés d'accès, appareils,
  notifications, export, suppression différée, identifiants (coffre), favoris du menu
- 🟡 Activation/désactivation des modules par l'utilisateur, objectifs regroupés, page « Sources et intégrations »

### Intégrations

| Intégration | API officielle | Situation | Proposition |
|---|---|---|---|
| Apple Santé / Apple Watch | HealthKit : **app iOS native uniquement**, pas d'accès depuis une PWA | ✅ pas via Raccourci (clé révocable) ; import du fichier d'export | Étendre le Raccourci (FC, sommeil, poids) ; app native = hors périmètre |
| FreeStyle Libre | LibreView : pas d'API publique patient | ✅ LibreLinkUp (non officiel, déjà signalé à l'utilisateur) ; ✅ import du fichier CSV LibreView (phase 8) | Faire vérifier l'import sur un vrai export |
| Google Health Connect | API **Android native** uniquement | ❌ | Import de fichier ; app native hors périmètre |
| Balances / tensiomètres | Withings : API OAuth officielle | ❌ étudiée (phase 8), non branchée | Voir l'étude Withings (journal, phase 8) |
| Google Agenda / Calendrier Apple | Abonnement .ics standard | 🟡 export .ics | Lien d'abonnement privé révocable (phase 6/8) |

---

## 5. Protection de la page d'accueil

**Fichiers propres à l'accueil — gelés** (aucune modification) :
- `apps/web/src/app/(app)/tableau-de-bord/page.tsx`
- `apps/web/src/components/dashboard-cards.tsx`, `key-moments-weeks.tsx`, `weight-card.tsx`, `dashboard-sparkline.tsx`
- `apps/web/src/lib/server/dashboard-data.ts`

**Éléments partagés qui peuvent modifier l'accueil indirectement — à toucher seulement en ajoutant, jamais en changeant
l'existant** : `components/ui.tsx` (Card, Chip…), `components/icon.tsx`, `components/documents-icons.tsx`,
`components/progress-ring.tsx`, `components/gym-shared.ts`, `app/globals.css` (couleurs), `lib/navigation.ts`
(`QUICK_ADD`), `lib/document-categories.ts` (`DOC_SHORTCUTS`), `lib/server/data.ts`, et les services qui alimentent
`dashboard-data.ts`.

**Garde automatique (en place depuis la phase 2)** : scénario `accueil` (`apps/web/e2e/scenarios/accueil.cjs`,
référence `apps/web/e2e/reference/accueil.json`, enregistrée sur l'état de production `04bb849`) :
1. empreinte SHA-256 des 6 fichiers gelés ;
2. structure HTML + styles calculés (couleurs, tailles, espacements, ombres) de l'accueil d'un compte neuf, en
   ordinateur clair, ordinateur sombre et téléphone sombre.
Vérifié en le provoquant : il échoue sur un changement de composant partagé (marge d'une carte) et sur un changement de
couleur (jeton `--petrol`). Lancé avec toute la suite : `npm run e2e -- accueil`.

Remarque : le menu (barre latérale, feuille « Menu ») et la barre du bas sont dans la **coque de l'application**,
pas dans la page d'accueil ; les réorganiser ne change pas l'accueil. La barre du bas (Accueil · Glycémie · ＋ ·
Documents · Menu) restera identique.

---

## 6. Sécurité (audit)

Points solides : mots de passe argon2, MFA obligatoire, clés d'accès, sessions serveur, limitation des tentatives,
RLS forcée sur les données de santé, contrôle des droits côté serveur, requêtes paramétrées (pas d'injection SQL),
actions serveur protégées contre le CSRF par Next.js, documents chiffrés, journal d'audit chaîné, en-têtes HSTS,
nosniff, Referrer-Policy, X-Frame-Options, export et suppression RGPD, consentements enregistrés.

À améliorer (proposé en phase 2 ou 9) :
1. **Content-Security-Policy** absente → l'ajouter (protection XSS supplémentaire).
2. RLS par compte sur `vault_entry` et `libre_link` (défense en profondeur).
3. Sauvegardes : vérifier qu'elles existent, sont **hors du VPS** et ont été restaurées au moins une fois.
4. HDS : l'hébergement actuel (VPS) n'est **pas certifié HDS** — acceptable pour un usage personnel/familial,
   obligatoire avant tout usage par des tiers ou des professionnels (déjà indiqué dans l'appli).
5. Mesures de santé en clair dans la base : envisager un chiffrement au repos du disque/volume (Coolify/Hostinger).

---

## 7. Risques identifiés

| Risque | Parade |
|---|---|
| Modifier l'accueil indirectement (composant partagé) | Garde automatique de l'accueil ; ajouts plutôt que modifications |
| Doublons de données (ex. poids dans deux tables) | Une seule table par donnée ; les catégories du menu ne font que regrouper |
| Migrations | Uniquement additives, testées sur une copie, retour arrière documenté pour chacune |
| Menu trop chargé sur téléphone | Catégories repliables, favoris en haut, recherche dans le menu |
| Intégrations non officielles (LibreLinkUp) | Déjà signalées ; alternative par import ; ne rien présenter comme fiable sans test réel |
| IA externe | Interdite sans votre décision écrite (HDS, contrat, consentement) |
| Volume de travail | Une phase à la fois, validation à chaque étape |

---

## 8. Plan d'action proposé

### Phase 2 — Architecture et navigation (prochaine étape, à valider)
1. **Garde de l'accueil** : test qui fige l'accueil (structure + captures), vert avant/après chaque phase.
2. **Menu par catégories repliables** (barre latérale et feuille « Menu »), favoris conservés en haut :
   - Accueil
   - **Indicateurs de santé** : Glycémie · HbA1c · Poids · (Tension, Fréquence cardiaque… en phase 3)
   - **Activité physique** : Pas et activité · Salle de sport
   - **Traitements** : Médicaments · Insuline
   - **Suivi quotidien** : Journal (repas, symptômes…) · (Sommeil, Hydratation en phase 4)
   - **Dossier médical** : Documents · Ordonnances · Analyses
   - **Agenda et prévention** : Rendez-vous · Suivis réguliers · Contacts
   - **Rapports** : Partager avec un soignant · Rapports
   - **Compte** : Famille & profils · Mes identifiants · Paramètres
3. Pages de catégorie légères (vue d'ensemble de la catégorie) — seulement si utile ; sinon le menu suffit.
4. Modèle de données `vital_measure` (migration additive) préparé et testé, sans interface encore.
5. Vérification des routes et permissions (chaque nouvelle page derrière le bon module).
6. Content-Security-Policy et RLS `vault_entry`/`libre_link`.
7. Tests, commit dédié, compte rendu, mise à jour de ce fichier, **attente de validation**.

### Phases suivantes (rappel)
3. Indicateurs (tension, FC, FC repos, SpO2, température, FR, IMC avec taille du profil, tour de taille, composition) +
   graphiques harmonisés (jour → historique, moyenne/min/max/médiane, comparaison).
4. Stock et renouvellement des médicaments, effets indésirables ; sommeil ; nutrition (macros **estimées**,
   identifiées comme telles) et eau ; échelles douleur/fatigue/humeur/énergie dans le journal.
5. Documents : nouvelles catégories, recherche, étiquettes, doublons (SHA-256), export ; albuminurie/T4 libre.
6. Prévention (fusion des suivis réguliers), vaccinations, dépistages ; abonnement agenda .ics.
7. IA locale : glossaire, résumés structurés, préparation de consultation, croisements (corrélations, jamais causes).
8. Rapports multi-périodes, CSV, page « Sources » (dernière synchro, erreurs), étude Withings.
9. Audit final complet.

---

## 9. Journal des phases

### Accueil : carte « Mes analyses » en tubes (17/12/2026)
Demande : remplacer la carte « Aujourd'hui » par des tubes reprenant les dernières analyses (carences et ce qui va bien) ; 3 maquettes proposées, maquette B (tubes couchés) retenue. Commits `6fcc5e2`, `628f8e7`. Validé et envoyé sur `main` le 17/12/2026.
- 6 analyses au plus (hors HbA1c), seulement avec valeurs de référence du laboratoire : hors référence d'abord, puis carences courantes, puis les plus récentes. Zone de référence en pointillés, Bas / Normal / Haut, date de chaque analyse. Pas de carte sans analyse.
- Le carré « Prises » du bandeau reste ; le total d'insuline du jour reste sur la page Traitements. Référence e2e de l'accueil régénérée (changement demandé). Suite e2e : 35/35.

### Correction : lenteurs (audit performance) (17/12/2026)
Symptôme : boutons et changements de page lents. Commit `adc1fca`. Validé et envoyé sur `main` le 17/12/2026.
- Lectures : le journal d'accès ne bloque plus toutes les lectures (verrou retiré des lectures ; lecture journalisée au plus une fois par minute et par module, écritures toujours journalisées).
- RLS : droits évalués une fois par requête et non par ligne (migration 0049 additive, sans modification de données ; cloisonnement vérifié par tests). Formateurs de fuseau horaire mis en cache.
- Mesures (1 an de données) : accueil 1281 → 316 ms, glycémie 90 j 1393 → 267 ms, PDF 1 an 2480 → 423 ms, CSV 1 an 2230 → 277 ms. Tests 406/406, e2e 35/35.

### Menu : profil, recherche et favoris (17/12/2026)
Demande : menu plus moderne ; 4 maquettes proposées, maquette C retenue avec recherche et favoris. Commit `2d4b093`. Validé et envoyé sur `main` le 17/12/2026.
- Téléphone : carte du profil en haut, recherche de page (libellés + mots courants), favoris en ronds colorés (4 par défaut, 8 au plus), rubriques en panneaux arrondis avec une couleur par rubrique, toujours repliables.
- Ordinateur : même recherche et mêmes icônes colorées. Accueil inchangé. Suite e2e complète : 35/35.

### Contacts : visuel modernisé et e-mail avec pièces jointes (17/12/2026)
Demande : visuel plus moderne et envoi d'un e-mail avec fichier depuis un contact. Commit `bf04f9d`. Validé et envoyé sur `main` le 17/12/2026.
- Liste : bandeau en dégradé, cartes avec avatar coloré, recherche dès 5 contacts. Fiche : en-tête avec actions Appeler / E-mail / Itinéraire.
- « Écrire un e-mail » : objet, message, pièces jointes (téléphone ou documents BILANX). Envoi par l'application Mail de l'utilisateur (mailto ou feuille de partage, adresse copiée), jamais par le serveur BILANX.

### Médicaments : récupérations à la pharmacie (17/12/2026)
Demande : noter la première récupération en pharmacie et voir les suivantes dans l'agenda. Commit `8d7f9f4`. Validé et envoyé sur `main` le 17/12/2026.
- Fiche médicament : date de première récupération + fréquence (1 ou 2 semaines, 28 jours, 1, 2 ou 3 mois) ; date vide = plus de suivi.
- Affichage : calendrier « Pharmacie » (page Médicaments), « Les mois à venir » (Rendez-vous), abonnement agenda .ics (6 mois, titre neutre par défaut).
- Migration 0048 additive (3 colonnes nullables), conservées au changement de posologie. Tests unitaires + e2e « pharmacie ».

### Correction : pas affichés à 0 (17/12/2026)
Symptôme : 3 jours à 0 pas. Commit `0812c80`. Validé et envoyé sur `main` le 17/12/2026.
- Cause : le raccourci iPhone envoyait une valeur vide (Santé illisible : iPhone verrouillé, filtre « Source » sans
  résultat ou accès retiré), enregistrée comme 0.
- Correction : une valeur vide n'est plus enregistrée (donnée absente ≠ zéro) ; la réponse explique quoi vérifier.
  Un 0 chiffré reste enregistré ; les 0 déjà en base ne sont pas modifiés (aucune suppression).
- Tests : `activite`, `sources`, `accueil` verts.

### Correction : erreur au changement de profil (17/12/2026)
Symptôme : « Un problème est survenu » en passant de Jean-Paul à Johane. Commits `5e0b81d`, `6e016ed`. Validé et envoyé sur `main` le 17/12/2026.
- Cause : page ouverte avant un redéploiement → action serveur de l'ancienne version, inconnue du nouveau serveur.
- Correction : changement de profil par formulaire classique vers `/api/profil` (adresse fixe ; contrôle `Sec-Fetch-Site`,
  accès vérifié) ; autres actions périmées → rechargement automatique de la page (une fois par minute au plus).
- Tests : scénario `accueil-carres` étendu (ordinateur, téléphone, page périmée, refus depuis un autre site) ;
  bout en bout 34/34 ; unitaires 398/398.

### Accueil : 6 carrés et « À surveiller » (16/12/2026)
Demande (après maquettes) : 6 carrés en haut, cartes Glycémie et Pas conservées, résultats d'analyse hors références
affichés et mis à jour à chaque analyse, carte « Premiers pas » retirée. Commits `1a8abbf`, `aac5baa`. Modification de
l'accueil autorisée explicitement ; référence de la garde régénérée (`E2E_ACCUEIL_MAJ=1`). Validé et envoyé sur `main` le 16/12/2026.
- Bandeau : Glycémie, Moy. 7 j, Dans la cible (capteur), Poids, Tension (dernière mesure, mmHg), Traitement (prises du
  jour) ; un carré seulement s'il y a une donnée (jamais de zéro) ; le prochain rendez-vous complète s'il reste de la place.
- « À surveiller » (derniers résultats hors valeurs de référence du laboratoire, sans interprétation) placé sous Glycémie.
- Nouveau scénario `accueil-carres` (6 étapes). Bout en bout : 34/34 scénarios (un échec de lenteur passager sur
  « indicateurs », vert en relance) ; unitaires 398/398.

- 17/12/2026 (commit `beb0387`, validé et envoyé sur `main`) : toujours 6 carrés (Glycémie, Moy. 7 j, Cible, Poids,
  Tension, Prises) ; sans donnée, « — » et lien vers le formulaire d'ajout (jamais un zéro) ; libellés courts pour le
  téléphone ; le rendez-vous ne prend plus de carré (sa carte reste). Garde de l'accueil régénérée sur demande.

### Audit des boutons et de la navigation (16/12/2026)
Demande : « les boutons ont du mal à se recharger d'un menu à un autre ». Commit `60d7e48`. Validé et envoyé sur `main` le 16/12/2026.

**Audit automatique** (nouveau scénario `navigation`, téléphone iPhone en mode sombre et ordinateur, 30 jours de données) :

| Contrôle | Résultat |
|---|---|
| 27 entrées du menu (feuille « Menu » du téléphone, menu latéral de l'ordinateur) | ✅ toutes mènent à la bonne page, le menu se referme, le lien actif est mis en évidence |
| Onglets du bas (Accueil, Glycémie, Documents) depuis 4 rubriques | ✅ |
| Bouton ＋ et ses 8 ajouts, puis retour à l'Accueil | ✅ |
| Liens de l'accueil (cartes, documents, raccourcis) puis retour par l'onglet ou le bouton Retour | ✅ (les raccourcis « Glycémie, Pas du jour… » sont masqués sur téléphone : le bouton ＋ les remplace) |
| Deux appuis rapides de suite, Retour / Suivant | ✅ le dernier appui l'emporte |
| 26 pages : 133 liens vérifiés (aucune page introuvable), boutons repliables et boutons à choix | ✅ tous s'ouvrent/se ferment ou changent d'état ; tous ont un nom lisible par VoiceOver |
| Erreurs JavaScript pendant tout l'audit | ✅ aucune |
| Temps de chargement (machine de test) | 0,1 à 1 s par page |

**Cause trouvée** : aucun bouton n'est cassé, mais entre l'appui et l'arrivée de la page suivante **rien ne bougeait à
l'écran**. Sur le téléphone, avec le réseau et le serveur, cette attente peut dépasser une seconde : on a l'impression que
le bouton n'a pas réagi et on appuie à nouveau.

**Correction** (menu uniquement, aucun fichier de l'accueil modifié, garde de l'accueil verte) :
- barre de chargement fine en haut de l'écran dès l'appui sur n'importe quel lien interne (menu, onglets, cartes de
  l'accueil, boutons des pages), qui disparaît quand la page est affichée ; annoncée à VoiceOver (« Chargement de la
  page… ») ; fixe si l'animation est désactivée sur le téléphone ;
- petit indicateur tournant sur l'onglet du bas ou l'entrée du menu latéral touchée.

Testé avec un réseau ralenti (1,5 s par page) : le retour visuel apparaît en moins de 0,3 s. Suite complète : 33 scénarios / 365 étapes.

### Phase 9 — Audit final (16/12/2026)
Commit `57e4435`. Validée et envoyée sur `main` le 16/12/2026. **Mission d'évolution terminée (phases 1 à 9).**

| Contrôle | Résultat |
|---|---|
| Accueil | ✅ identique : garde automatique verte (empreintes, structure, styles) ; aucun des 6 fichiers de l'accueil modifié depuis le 17/11/2026, donc depuis le début de la mission |
| Typage | ✅ 9 paquets sans erreur |
| Tests unitaires | ✅ tous verts (domaine, comptes, profils, données, documents, rapports, RGPD), dont la RLS testée sur une vraie base avec le rôle de l'application |
| Tests de bout en bout | ✅ suite complète : 32 scénarios / 355 étapes, dont l'accessibilité (axe) de toutes les pages ajoutées et le téléphone 390 px |
| Dépendances | ✅ `npm audit` : 0 vulnérabilité connue ; mises à jour mineures disponibles (Next 16.5, nodemailer, SimpleWebAuthn, pdf.js…) non appliquées : à faire dans une session dédiée, avec la suite complète |
| Isolement des données | ✅ RLS forcée sur les 37 tables de données de santé ; tables sans RLS = comptes, sessions, MFA, jetons (hachés), file de notifications : accès uniquement par le serveur ; l'application se connecte avec le rôle `bilanx_app` (sans contournement de la RLS, décision 0007) |
| Routes `/api` | ✅ 13 routes passées en revue : session + MFA, jeton haché (agenda, partage, Raccourci) ou contrôle de santé sans donnée ; import LibreView refusé depuis une autre origine |
| En-têtes | ✅ CSP avec nonce, HSTS, `nosniff`, `no-referrer`, `X-Frame-Options`, `Permissions-Policy` |
| Secrets | ✅ aucun secret dans le dépôt (seulement `.env.example`, valeurs de développement) |
| Performance (un an de données : 35 000 mesures du capteur, pas, ressenti, sommeil) | ✅ pages en 0,1 à 1,9 s sur la machine de test (accueil 1,5 s, glycémie 90 jours 1,9 s, croisements 6 mois 0,4 s) ; rapport PDF ou CSV d'un an ≈ 3,4 s ; nouveau scénario `performance` (alerte au-delà de 4 s) |

**Problème corrigé** : la page de connexion acceptait `?suite=/\autre-site` (lu par les navigateurs comme une autre
adresse) et pouvait donc renvoyer vers un autre site après connexion. Une seule vérification commune
(`isSafeInternalPath`) sert maintenant aux trois endroits ; scénario de bout en bout ajouté.

**Décisions qui vous restent** (rien n'a été fait sans votre accord) :
1. **IA générative externe** (résumés rédigés, questions libres) : seulement après choix d'un fournisseur hébergé en
   conformité HDS, contrat, durée de conservation et consentement explicite ; aujourd'hui tout est calculé localement.
2. **Withings** : compte développeur et accord sur l'échange de données (voir l'étude de la phase 8).
3. **Mises à jour des dépendances** mineures (session dédiée).
4. **Hébergement** : vérifier que le serveur Coolify est hébergé chez un hébergeur certifié HDS si BILANX sert à
   d'autres personnes que votre famille.
5. **LibreView** : faire un premier import réel et contrôler l'aperçu.

### Phase 8 — Rapports et intégrations (16/12/2026)
Commit `0463525`. Validée et envoyée sur `main` le 16/12/2026.

| Élément | Résultat |
|---|---|
| Rapport : période « 1 an » | ✅ ajoutée au PDF, au lien pour le médecin et au CSV (7 j, 30 j, 90 j, 6 mois, 1 an, dates choisies) |
| Rapport en CSV | ✅ « Télécharger le CSV » : ZIP d'un fichier par tableau (résumé glycémique, profil 24 h, lecteur, HbA1c, analyses avec références du labo, insuline, médicaments, pas, journal, rendez-vous) + LISEZ-MOI ; mêmes période, rubriques et droits que le PDF ; point-virgule, virgule décimale ; donnée absente = cellule vide, jamais 0 ; non conservé |
| Import du fichier LibreView (.csv) | ✅ Glycémie › Capteur › « Importer un fichier LibreView » : **aperçu avant tout enregistrement** (appareil, période, nombre de mesures, doublons, premières valeurs), puis confirmation ; anglais ou français, mg/dL ou mmol/L, virgule ou point-virgule ; historique → capteur, bandelette → lecteur ; scans, insuline, repas ignorés ; mesure à ±5 min d'une mesure existante (LibreLinkUp, import précédent) ignorée ; dates futures écartées ; ordre jour/mois signalé quand il est ambigu ; 30 Mo maximum ; fichier non conservé |
| Page « Sources et intégrations » (`/sources`, menu Rapports) | ✅ pour chaque source : état réel (reliée, en erreur, jamais utilisée), dernière synchronisation, dernière mesure, erreurs, lien vers son réglage (pas de doublon) ; intégrations non disponibles expliquées |

**Migration** : aucune (le type de source `libreview_import` existait déjà).

**Étude Withings** (non branchée) : API officielle OAuth 2.0 (poids, tension, fréquence cardiaque, sommeil). Il
faudrait un compte développeur Withings (identifiant et secret d'application, à conserver côté serveur), une adresse
de retour sur bilanx.fr, le stockage chiffré des jetons par profil (comme LibreLinkUp), des notifications Withings ou
une relève périodique, et votre accord sur le transfert de données de santé entre Withings et BILANX. À décider
par vous ; rien n'est présenté comme fonctionnel.

**Tests** : unitaires (lecture LibreView anglais/français, AM/PM, mmol/L, fichier refusé ; import sur base réelle :
aperçu sans écriture, doublons ±5 min, réimport sans effet, dates futures, droits ; CSV : échappement, cellules vides) ;
nouveau scénario de bout en bout `sources` (8 étapes ; suite complète 31 scénarios / 343 étapes : menu, refus sans session ou d'une autre origine, fichier non
reconnu, aperçu, import puis réimport, page Sources, rapport 1 an et ZIP CSV vérifié, téléphone 390 px sombre) ;
page ajoutée au contrôle d'accessibilité ; garde de l'accueil : inchangé.

**À savoir** : le format LibreView n'est pas documenté publiquement ; la lecture a été testée sur des fichiers construits
d'après le format connu. Le premier import réel est à vérifier grâce à l'aperçu (dates et valeurs affichées).

### Phase 7 — Comprendre mes données (16/12/2026)
Commit `0892657`. Validée et envoyée sur `main` le 16/12/2026.

Aucune donnée n'est envoyée à un service d'IA extérieur : tout est calculé par BILANX sur le serveur, sans modèle
de langage. Aucun diagnostic, aucune recommandation de traitement ; les seuls repères sont les valeurs de référence
imprimées par le laboratoire.

| Élément | Résultat |
|---|---|
| Nouvelle rubrique du menu « Comprendre mes données » | ✅ Synthèse de santé, Croisements, Glossaire |
| Glossaire (`/glossaire`) | ✅ définitions générales des 64 analyses connues et de 19 termes (référence, temps dans la cible, IMC, corrélation, médiane…), sans seuils ni interprétation ; recherche ; lien « Mes résultats » |
| Fiche d'une analyse | ✅ encart repliable « Qu'est-ce que c'est ? » avec lien vers le glossaire (l'accueil n'est pas touché) |
| Croisements (`/croisements`) | ✅ 8 paires (sommeil, pas, stress × glycémie moyenne ; sommeil × énergie, fatigue, douleur ; pas × humeur, douleur) ; corrélation de Spearman ; au moins 14 jours où les deux mesures existent, sinon « pas assez de jours » ; un jour sans mesure n'est jamais compté comme zéro ; avertissement « Corrélation ne veut pas dire cause » ; périodes 30 j / 90 j / 6 mois |
| Synthèse de santé (`/synthese`) | ✅ derniers résultats hors des références du labo, dernières mesures, traitements en cours, prochain rendez-vous, suivis/dépistages à prendre, rappels de vaccin, et « ces 30 derniers jours » ; chaque bloc respecte les droits du profil |
| Préparer un rendez-vous | ✅ sur la fiche d'un rendez-vous à venir : nouveaux résultats, traitements commencés ou arrêtés, effets indésirables, ressenti et sommeil moyens depuis le dernier rendez-vous de la même spécialité (sinon 90 jours) |
| Démonstration | pages vides avec explication (pas de calcul sur des données fictives) |

**Migration** : aucune.

**Tests** : unitaires (glossaire complet, corrélation de Spearman, seuil de jours, formulation prudente) ; nouveau
scénario de bout en bout `comprendre` (7 étapes ; suite complète 30 scénarios / 335 étapes : menu, glossaire, encart, synthèse, croisements avec données
insuffisantes puis lien observé, préparation de rendez-vous, téléphone 390 px sombre) ; pages ajoutées au contrôle
d'accessibilité ; garde de l'accueil : inchangé.

### Phase 6 — Agenda et prévention (16/12/2026)
Commit `c5ebff8`. Validée et envoyée sur `main` le 16/12/2026.

| Élément | Résultat |
|---|---|
| Espace Prévention (`/prevention`, menu « Agenda et prévention ») | ✅ résumé (rappels de vaccin, dépistages à prendre, suivis à prendre), rappel explicite : aucune fréquence ni date n'est proposée par BILANX |
| Carnet de vaccination | ✅ vaccin (noms proposés à la saisie), date (jamais future), dose, lot, note, justificatif (document de vaccination ou attestation déjà importé), **prochain rappel saisi par la personne** ; « bientôt » dans la fenêtre choisie, « date passée » ensuite ; seule la dernière dose d'un vaccin compte ; correction et suppression |
| Notification de rappel de vaccin | ✅ une par échéance et par compte, en journée, nom du vaccin masqué sauf choix contraire (même réglage que les rappels de prise) |
| Dépistages et bilans | ✅ même moteur que les suivis réguliers (catégorie « dépistage ») : fréquence choisie, dernier passage, rappel ; noms proposés sans fréquence ; gérés dans Prévention, présents dans « À faire » et le calendrier des rendez-vous, absents de « Mes suivis » (pas de doublon) |
| Abonnement agenda | ✅ lien privé `/api/agenda/<jeton>` (256 bits, seule l'empreinte est conservée), bouton « Ajouter à l'agenda » (webcal) et copie ; un lien actif par profil, nouveau lien = ancien désactivé, désactivation en un appui ; contenu : rendez-vous (1 an passé + à venir), échéances des suivis/dépistages sans RDV, rappels de vaccin ; **titres neutres par défaut**, détails seulement sur choix ; lu au nom du compte (droits actuels) |
| Suivis réguliers | inchangés (rendez-vous), lien vers Prévention |

**Migration** (additive, retour arrière dans le fichier) : `0047_prevention_agenda.sql` (`vaccination` +
`vaccination_notified`, `care_plan.category` par défaut « suivi », `calendar_feed` avec RLS par compte et lecture
par jeton sans fonction SECURITY DEFINER).

**Tests** : unitaires tous verts (validation des vaccinations, état des rappels, calendrier .ics, carnet et dépistages
sur base réelle, jeton d'agenda : révocation, remplacement, cloisonnement entre comptes) ; nouveau scénario de bout
en bout `prevention` (10 étapes ; suite complète 29 scénarios / 328 étapes : menu, vaccinations, dépistages, lien d'agenda neutre puis détaillé, révocation,
téléphone) ; page ajoutée au contrôle d'accessibilité ; garde de l'accueil : inchangé.

**Décisions** : les vaccinations et dépistages suivent les droits de la rubrique Rendez-vous (comme les suivis) ;
aucun calendrier vaccinal ni de dépistage n'est intégré (ce serait une recommandation médicale) ; le lien d'agenda
contourne le mot de passe de démonstration (`BILANX_BASIC_AUTH`) car il a sa propre authentification par jeton.

**Export RGPD complété** : `vaccinations.csv`, `effets-indesirables.csv` (oubli de la phase 4), catégorie des
suivis, étiquettes des documents.

**Problème corrigé** : sur téléphone, une rubrique du menu repliée puis le menu refermé aussitôt pouvait ne pas
rester repliée (mémorisation faite trop tard). Elle est maintenant enregistrée au moment de l'appui.

**À savoir** : l'agenda du téléphone relit le lien toutes les quelques heures (selon l'application) ; un lien
partagé par erreur se désactive dans Rendez-vous › Abonnement agenda.

### Phase 5 — Dossier médical et analyses (16/12/2026)
Commit `666d1cf`. Validée et envoyée sur `main` le 16/12/2026. Tests : 28 scénarios / 318 étapes.

| Élément | Résultat |
|---|---|
| Nouveaux types de documents | ✅ analyse d'urine (lecture automatique possible, comme un bilan sanguin, avec validation), hospitalisation, certificat médical, vaccination ; chacun a sa catégorie dans `/documents` ; les documents existants gardent leur classement |
| Étiquettes | ✅ jusqu'à 10 par document, saisies à l'import ou dans « Classement » ; pastilles cliquables → filtre `?etiquette=` |
| Recherche | ✅ titre, émetteur, étiquettes, type, spécialité, examen, dossier, date (sans accents ni majuscules) |
| Doublons | ✅ même fichier (empreinte SHA-256 déjà enregistrée) : bandeau « N doublons possibles », pastille, lien vers l'autre exemplaire ; **rien n'est bloqué ni supprimé automatiquement** |
| Téléchargement / export | ✅ « Télécharger » sur chaque page (nom lisible) ; « Exporter (ZIP) » des documents affichés (mêmes filtres ; 300 documents / 250 Mo max) ; refusé sans session |
| Document ↔ analyses | ✅ « Résultats issus de ce document » sur la fiche ; dans l'historique d'une analyse, « Bilan sanguin » mène au document source |
| Document ↔ rendez-vous | ✅ associer / retirer un rendez-vous depuis la fiche du document (la liaison existait côté rendez-vous) |
| Catalogue d'analyses | ✅ T4 libre, T3 libre, rapport albumine/créatinine urinaire, microalbuminurie |

**Migration** (additive, retour arrière dans le fichier) : `0046_dossier_medical.sql` (4 types de documents,
colonne `tags` + index, 4 analyses au catalogue).

**Tests** : unitaires tous verts (dont étiquettes, doublons, résultats et rendez-vous liés d'un document) ; nouveau
scénario de bout en bout `dossier-medical` (13 étapes) + étape « document source » dans `documents` ; garde de
l'accueil : inchangé.

**Décisions** : les doublons sont signalés et non refusés (un nouvel envoi volontaire reste possible) ; les
hospitalisations, certificats et vaccinations ne sont jamais lus automatiquement ; la vaccination est rangée ici
comme document, le suivi des rappels viendra en phase 6 (Prévention).

### Phase 4 — Traitements et suivi quotidien (16/12/2026)
Commits sur la branche de travail : `c027276` (journal de santé), `fbb7e19` (sommeil, nutrition et eau),
`a397ffa` (médicaments). Validée et envoyée sur `main` le 16/12/2026.

| Élément | Résultat |
|---|---|
| Journal de santé | ✅ douleur (localisation, 0–10, obligatoire), humeur, énergie, fatigue, stress et symptômes sur 0–10 ; eau bue ; repas avec calories/protéines/lipides/fibres **indiquées** (jamais calculées) ; anciennes entrées inchangées (intensité 1–5 conservée) |
| Sommeil (`/sommeil`) | ✅ lu dans le journal (coucher/réveil existants) : dernière nuit, durée moyenne + comparaison, coucher et réveil moyens (calcul autour de minuit), régularité, qualité, réveils, courbe, liste des nuits ; phases : quand une montre les fournira |
| Nutrition et eau (`/nutrition`) | ✅ eau du jour (boutons rapides, objectif, barre), totaux des repas, moyennes 7 jours (absence ≠ zéro), repas ↔ glycémie avant / 2 h après (rapprochement, pas une cause), objectifs facultatifs, navigation par jour |
| Médicaments | ✅ stock estimé (unités, jours, date de fin ; « inconnu » si quantité non numérique), stock conservé au changement de prescription, notification de renouvellement (stock bas ou fin de traitement proche ; nom masqué sauf choix contraire), effets indésirables déclarés (0–10), badge « à renouveler » |
| Insuline, rappels de prise | inchangés (déjà complets) |
| Menu | ✅ Suivi quotidien : Journal de santé · Sommeil · Nutrition et eau |

**Migrations** (additives, retour arrière dans chaque fichier) : `0043_journal_sante.sql` (5 types d'événements +
colonnes facultatives du journal), `0044_nutrition_goal.sql` (objectifs), `0045_medication_stock_effects.sql`
(stock, effets indésirables, anti-doublon des notifications).

**Tests** : unitaires tous verts (≈ 380, dont stock, sommeil, journal, objectifs, notification de renouvellement sur
base réelle) ; bout en bout **27 scénarios / 302+ étapes**, dont le nouveau `suivi-quotidien`, l'accessibilité des
nouvelles pages et la garde de l'accueil (inchangé).

**Décisions** : le journal existant est étendu (pas de nouvelles tables pour sommeil, eau, douleur) ; le stock est
une **estimation** à partir d'un comptage ; aucune valeur nutritionnelle n'est calculée par BILANX (pas de base
d'aliments : rien d'inventé) ; le stress et les symptômes passent à l'échelle 0–10 demandée.

**Problèmes rencontrés** : deux tests de bout en bout pouvaient quitter la page avant la fin d'un enregistrement
(message de succès précédent encore affiché) — fiabilisés en attendant la réponse du serveur.

### Phase 3 — Indicateurs de santé (16/12/2026)
Commit `d775268`, validé et envoyé sur `main` le 16/12/2026.

| Élément | Résultat |
|---|---|
| Page « Indicateurs de santé » (`/indicateurs`) | ✅ 10 indicateurs (tension, FC, FC au repos, SpO2, température, fréquence respiratoire, tour de taille, taille, masse grasse, masse musculaire) : dernière valeur et date ; liens vers Glycémie, HbA1c, Poids ; IMC calculé |
| Détail par indicateur (`/indicateurs/[type]`) | ✅ périodes 7 j, 30 j, 3 mois, 6 mois, 1 an, tout ; moyenne, médiane, minimum, maximum, nombre ; comparaison avec la période précédente (valeur et %) ; courbe (deux pour la tension) ; historique avec source ; suppression |
| Poids | ✅ mêmes statistiques de période + IMC si la taille est connue |
| Glycémie, HbA1c | inchangées : TIR/TAR/TBR, GMI, couverture, variabilité déjà présents ; regroupées dans la catégorie du menu |
| Statistiques communes | ✅ `packages/domain/src/stats.ts` (testé) : une série vide n'est jamais comptée comme zéro |
| Menu | ✅ « Tous les indicateurs » en tête de « Indicateurs de santé » |

**Fichiers** : pages `indicateurs/page.tsx` et `indicateurs/[type]/page.tsx` (nouvelles), composants `vital-form.tsx`,
`stats-summary.tsx` (nouveaux), `lib/vital-meta.ts` (nouveau), `poids/page.tsx`, `actions.ts`, `auth.ts`,
`context.ts`, `navigation.ts`, `documents-icons.tsx` (4 icônes ajoutées). **Aucun fichier de l'accueil.**
**Migrations** : aucune (table créée en phase 2).
**Tests** : bout en bout **26/26 scénarios, 294 étapes** (nouveau scénario `indicateurs`, pages ajoutées à l'audit
d'accessibilité) ; unitaires verts.

**Décisions** : saisie à la date et à l'heure de Paris ; une mesure par type, instant et source (une resaisie au même
instant remplace) ; couleurs neutres pour les évolutions (aucun jugement « bien / mal »).

**Reporté (dépend des sources de données)** : distance, calories estimées, temps d'activité et records de l'activité
physique — l'iPhone ne les envoie pas encore ; à traiter avec l'extension du Raccourci (phase 8). Graphiques de la
glycémie et de l'activité : périodes déjà adaptées, harmonisation visuelle complète en phase 9.

### Phase 2 — Architecture et navigation (16/12/2026)
Commits distincts sur la branche de travail : `2594418` (garde de l'accueil), `e4fb0d5` (menu), `f607e1a` (indicateurs),
`8024d40` (sécurité).

| Tâche | Résultat |
|---|---|
| 2.1 Garde de l'accueil | ✅ voir § 5 ; référence = production |
| 2.2 Menu par catégories | ✅ 7 catégories repliables (Indicateurs de santé · Activité physique · Traitements · Suivi quotidien · Dossier médical · Agenda et prévention · Rapports) + compte ; tout ouvert par défaut, choix mémorisé sur l'appareil ; lien « Suivis réguliers » ; favoris inchangés ; barre du bas inchangée |
| 2.3 Modèle des indicateurs | ✅ table `vital_measure` (migration 0041), module de droits `vitals`, validation, IMC calculé (jamais stocké), anti-doublon des synchronisations, export RGPD `indicateurs.csv` ; pas d'interface (phase 3) |
| 2.4 Sécurité | ✅ Content-Security-Policy avec nonce sur toutes les pages ; RLS par compte sur `vault_entry` (migration 0042) |
| Routes et permissions | ✅ aucune nouvelle page ; le lien « Suivis réguliers » suit les droits Rendez-vous ; le nouveau module `vitals` n'est visible par un proche que si vous le lui accordez |

**Fichiers modifiés** : `lib/navigation.ts`, `components/app-shell.tsx`, `proxy.ts`, `packages/domain/src/vitals.ts` (nouveau),
`packages/records/src/vitals.ts` (nouveau), `packages/profiles/src/modules.ts`, `packages/privacy/src/service.ts`,
`packages/auth/src/vault.ts`, tests et scénarios. **Aucun fichier de l'accueil.**

**Migrations** (additives, retour arrière écrit dans chaque fichier) : `0041_vital_measure.sql` (nouvelle table),
`0042_vault_rls.sql` (politique de sécurité ; aucune donnée modifiée).

**Tests** : unitaires/intégration tous verts (≈ 370) ; bout en bout **25/25 scénarios, 288 étapes**, dont garde de
l'accueil, accessibilité WCAG 2.2 AA (clair/sombre, téléphone/ordinateur), nouveau contrôle « aucun blocage CSP ».

**Décisions techniques**
- Les catégories du menu regroupent les pages existantes ; aucune page ni donnée déplacée ou dupliquée.
- Nouveaux indicateurs dans une table unique ; poids et glycémie restent dans leurs tables (pas de migration de données).
- Nouveau module de droits `vitals` plutôt que réutiliser « Activité » : partage séparé avec les proches.
- `libre_link` sans RLS (lu par la tâche de synchronisation pour tous les profils ; identifiants chiffrés).

**Problèmes rencontrés**
- Un test existant (partage) échouait depuis début décembre : il créait un partage de 30 jours à une date fixe de
  novembre. Corrigé (test seulement).
- Sélecteurs des tests ambigus avec les nouvelles catégories (menu latéral) : attribut `data-profils` ajouté au
  sélecteur de profil.


### Phase 1 — Audit (16/12/2026)
- Fichiers modifiés : `BILANX_ROADMAP.md` (création). Aucun code applicatif modifié.
- Migrations : aucune.
- Tests : unitaires et bout en bout verts au dernier passage (`poids`, `glycemie`, `accessibilite`, `rendez-vous`…).
- Sauvegarde : code préservé dans l'historique Git (commit `04bb849`) ; étiquette refusée par GitHub (403) ; sauvegarde de la base de production à faire par vous dans Coolify.
- Problèmes rencontrés : aucun.
