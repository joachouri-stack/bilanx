-- =====================================================================
-- BILANX — Migration 0046 : dossier médical et analyses
--   * nouveaux types de document : analyse d'urine, hospitalisation,
--     certificat médical, vaccination ;
--   * étiquettes personnelles sur les documents (10 au plus) ;
--   * catalogue : T4 libre, T3 libre, rapport albumine/créatinine urinaire,
--     microalbuminurie (depuis packages/domain/src/analytes.ts).
-- Additif : aucun document ni résultat existant n'est modifié.
-- Retour arrière : ALTER TABLE document DROP COLUMN tags;
--   DELETE FROM analyte WHERE code IN ('ft4','ft3','urine_acr','urine_albumin') (si aucun résultat ne les utilise).
-- =====================================================================
ALTER TYPE document_kind ADD VALUE IF NOT EXISTS 'urine_report';
ALTER TYPE document_kind ADD VALUE IF NOT EXISTS 'hospitalization';
ALTER TYPE document_kind ADD VALUE IF NOT EXISTS 'certificate';
ALTER TYPE document_kind ADD VALUE IF NOT EXISTS 'vaccination';

ALTER TABLE document ADD COLUMN tags text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 10);
CREATE INDEX document_tags_idx ON document USING gin (tags) WHERE deleted_at IS NULL;

INSERT INTO analyte (code, name_fr, synonyms, category, canonical_unit, unit_conversions, plausible_min, plausible_max) VALUES
  ('ft4', 'T4 libre', ARRAY['t4 libre', 't4l', 'ft4', 'thyroxine libre', 't4 libre (ft4)']::text[], 'thyroid', 'pmol/L', '[{"unit":"ng/dL","factor":12.87}]'::jsonb, 1, 100),
  ('ft3', 'T3 libre', ARRAY['t3 libre', 't3l', 'ft3', 'triiodothyronine libre']::text[], 'thyroid', 'pmol/L', '[{"unit":"pg/mL","factor":1.536}]'::jsonb, 0.5, 50),
  ('urine_acr', 'Rapport albumine/créatinine urinaire', ARRAY['rapport albumine/créatinine', 'rapport albumine / créatinine', 'rac', 'albumine/créatinine urinaire', 'rapport microalbuminurie/créatininurie', 'microalbuminurie/créatininurie', 'acr']::text[], 'kidney', 'mg/mmol', '[{"unit":"mg/g","factor":0.113}]'::jsonb, 0, 3000),
  ('urine_albumin', 'Microalbuminurie', ARRAY['microalbuminurie', 'albumine urinaire', 'albuminurie']::text[], 'kidney', 'mg/L', '[]'::jsonb, 0, 10000)
ON CONFLICT (code) DO NOTHING;
