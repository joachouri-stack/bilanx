-- =====================================================================
-- BILANX — Migration 0043 : journal de santé, sommeil, nutrition et eau
-- Le journal existant est ÉTENDU (aucune nouvelle table, aucune copie) :
--   * nouveaux types : douleur, humeur, énergie, fatigue, eau bue ;
--   * score de 0 à 10 (douleur, humeur, énergie, fatigue, stress, symptôme,
--     qualité du sommeil) et localisation de la douleur ;
--   * sommeil : réveils nocturnes (coucher = occurred_at, réveil = ended_at) ;
--   * eau : volume en mL ;
--   * repas : calories, protéines, lipides, fibres INDIQUÉES par l'utilisateur
--     (estimations : BILANX ne calcule rien à sa place).
-- Colonnes facultatives : les entrées existantes sont inchangées.
-- Retour arrière : ALTER TABLE journal_entry DROP COLUMN score, DROP COLUMN body_location, DROP COLUMN awakenings,
--   DROP COLUMN volume_ml, DROP COLUMN kcal, DROP COLUMN protein_g, DROP COLUMN fat_g, DROP COLUMN fibre_g;
--   (les valeurs ajoutées à l'énumération restent, sans effet).
-- =====================================================================
ALTER TYPE event_kind ADD VALUE IF NOT EXISTS 'pain';
ALTER TYPE event_kind ADD VALUE IF NOT EXISTS 'mood';
ALTER TYPE event_kind ADD VALUE IF NOT EXISTS 'energy';
ALTER TYPE event_kind ADD VALUE IF NOT EXISTS 'fatigue';
ALTER TYPE event_kind ADD VALUE IF NOT EXISTS 'hydration';

ALTER TABLE journal_entry
  ADD COLUMN score          smallint CHECK (score BETWEEN 0 AND 10),
  ADD COLUMN body_location  text CHECK (char_length(body_location) <= 80),
  ADD COLUMN awakenings     smallint CHECK (awakenings BETWEEN 0 AND 30),
  ADD COLUMN volume_ml      int CHECK (volume_ml BETWEEN 1 AND 5000),
  ADD COLUMN kcal           int CHECK (kcal BETWEEN 0 AND 5000),
  ADD COLUMN protein_g      numeric(5,1) CHECK (protein_g BETWEEN 0 AND 400),
  ADD COLUMN fat_g          numeric(5,1) CHECK (fat_g BETWEEN 0 AND 400),
  ADD COLUMN fibre_g        numeric(5,1) CHECK (fibre_g BETWEEN 0 AND 400);
