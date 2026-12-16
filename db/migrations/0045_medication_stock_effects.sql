-- =====================================================================
-- BILANX — Migration 0045 : stock, renouvellement, effets indésirables
--   * medication : dernier comptage (unités, jour) et délai d'alerte ;
--     le stock restant est ESTIMÉ à partir du schéma de prise ;
--   * adverse_effect : effets indésirables déclarés par la personne
--     (rattachés ou non à un médicament) ; droits « medications » ;
--   * medication_renewal_notified : une notification par échéance et compte.
-- Colonnes facultatives : aucun traitement existant n'est modifié.
-- Retour arrière : DROP TABLE medication_renewal_notified; DROP TABLE adverse_effect;
--   ALTER TABLE medication DROP COLUMN stock_units, DROP COLUMN stock_on, DROP COLUMN renew_alert_days;
-- =====================================================================
ALTER TABLE medication
  ADD COLUMN stock_units      numeric(7,1) CHECK (stock_units BETWEEN 0 AND 100000),
  ADD COLUMN stock_on         date,
  ADD COLUMN renew_alert_days int NOT NULL DEFAULT 7 CHECK (renew_alert_days BETWEEN 1 AND 60);

CREATE TABLE adverse_effect (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id     uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  medication_id  uuid REFERENCES medication(id) ON DELETE SET NULL,
  occurred_on    date NOT NULL,
  description    text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 500),
  severity       smallint CHECK (severity BETWEEN 0 AND 10),
  created_by     uuid NOT NULL REFERENCES account(id),
  created_at     timestamptz NOT NULL DEFAULT now(),
  deleted_at     timestamptz
);
CREATE INDEX adverse_effect_profile_idx ON adverse_effect (profile_id, occurred_on DESC) WHERE deleted_at IS NULL;
ALTER TABLE adverse_effect ENABLE ROW LEVEL SECURITY;
ALTER TABLE adverse_effect FORCE ROW LEVEL SECURITY;
CREATE POLICY adverse_effect_read ON adverse_effect FOR SELECT USING (app_can_access_module(profile_id, 'medications', false));
CREATE POLICY adverse_effect_insert ON adverse_effect FOR INSERT WITH CHECK (app_can_access_module(profile_id, 'medications', true));
CREATE POLICY adverse_effect_update ON adverse_effect FOR UPDATE USING (app_can_access_module(profile_id, 'medications', true))
  WITH CHECK (app_can_access_module(profile_id, 'medications', true));
GRANT SELECT, INSERT, UPDATE ON adverse_effect TO bilanx_app;

CREATE TABLE medication_renewal_notified (
  medication_id uuid NOT NULL REFERENCES medication(id) ON DELETE CASCADE,
  alert_on      date NOT NULL,
  account_id    uuid NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  sent_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (medication_id, alert_on, account_id)
);
GRANT SELECT, INSERT, DELETE ON medication_renewal_notified TO bilanx_app;
