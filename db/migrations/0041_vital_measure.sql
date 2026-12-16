-- =====================================================================
-- BILANX — Migration 0041 : indicateurs de santé (mesures ponctuelles)
--   * vital_measure : UNE table pour les nouveaux indicateurs (tension,
--     fréquence cardiaque, FC au repos, SpO2, température, fréquence
--     respiratoire, tour de taille, taille, masse grasse, masse musculaire) ;
--     glycémie, poids et analyses restent dans leurs tables (aucune copie) ;
--   * valeur dans l'unité normalisée du type, date-heure (timestamptz),
--     source et identifiant externe (synchronisations sans doublon) ;
--   * module de droits « vitals » (RLS comme les autres données de santé).
-- Retour arrière (aucune donnée existante touchée) : DROP TABLE vital_measure;
-- =====================================================================
CREATE TABLE vital_measure (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id   uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('blood_pressure', 'heart_rate', 'resting_heart_rate', 'spo2', 'temperature',
                                             'respiratory_rate', 'waist', 'height', 'body_fat', 'muscle_mass')),
  value        numeric NOT NULL,
  value2       numeric,                                  -- diastolique (tension) ; sinon vide
  unit         text NOT NULL CHECK (char_length(unit) <= 10),
  measured_at  timestamptz NOT NULL,
  source_type  data_source_type NOT NULL DEFAULT 'manual',
  source_ref   text CHECK (char_length(source_ref) <= 200), -- identifiant chez la source (anti-doublon)
  note         text CHECK (char_length(note) <= 500),
  created_by   uuid NOT NULL REFERENCES account(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz,
  CHECK ((kind = 'blood_pressure') = (value2 IS NOT NULL))
);
CREATE INDEX vital_measure_profile_idx ON vital_measure (profile_id, kind, measured_at DESC) WHERE deleted_at IS NULL;
-- Une mesure par type, instant et source : une synchronisation rejouée ne crée pas de doublon.
CREATE UNIQUE INDEX vital_measure_unique ON vital_measure (profile_id, kind, measured_at, source_type) WHERE deleted_at IS NULL;

ALTER TABLE vital_measure ENABLE ROW LEVEL SECURITY;
ALTER TABLE vital_measure FORCE ROW LEVEL SECURITY;
CREATE POLICY vital_measure_read ON vital_measure FOR SELECT USING (app_can_access_module(profile_id, 'vitals', false));
CREATE POLICY vital_measure_insert ON vital_measure FOR INSERT WITH CHECK (app_can_access_module(profile_id, 'vitals', true));
CREATE POLICY vital_measure_update ON vital_measure FOR UPDATE USING (app_can_access_module(profile_id, 'vitals', true))
  WITH CHECK (app_can_access_module(profile_id, 'vitals', true));
CREATE POLICY vital_measure_delete ON vital_measure FOR DELETE USING (app_can_access_module(profile_id, 'vitals', true));
GRANT SELECT, INSERT, UPDATE, DELETE ON vital_measure TO bilanx_app;
