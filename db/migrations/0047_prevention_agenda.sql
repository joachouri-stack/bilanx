-- =====================================================================
-- BILANX — Migration 0047 : espace Prévention et abonnement agenda
--   * vaccination : carnet de vaccination d'un profil (vaccin, date, dose,
--     lot, document lié, prochain rappel SAISI par la personne : aucune
--     recommandation calculée) ; mêmes droits que les suivis réguliers
--     (module « appointments ») ;
--   * vaccination_notified : une notification par rappel et par compte ;
--   * care_plan.category : « suivi » (existant, par défaut) ou « depistage »
--     (dépistages et bilans de prévention choisis par la personne) ;
--   * calendar_feed : lien privé d'abonnement agenda (.ics) d'un compte pour
--     un profil. Seule l'empreinte SHA-256 du jeton est conservée. Lecture
--     par le jeton via app.feed_token_hash (même principe que les partages,
--     sans fonction SECURITY DEFINER) ; les rendez-vous sont ensuite lus au
--     nom du compte, donc soumis à ses droits actuels.
-- Migration additive : aucune donnée existante n'est modifiée.
-- Retour arrière :
--   DROP TABLE calendar_feed; DROP FUNCTION app_feed_token_hash();
--   DROP TABLE vaccination_notified; DROP TABLE vaccination;
--   ALTER TABLE care_plan DROP COLUMN category;
-- =====================================================================
ALTER TABLE care_plan ADD COLUMN category text NOT NULL DEFAULT 'suivi' CHECK (category IN ('suivi', 'depistage'));

CREATE TABLE vaccination (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id   uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  vaccine      text NOT NULL CHECK (char_length(vaccine) BETWEEN 1 AND 80),
  given_on     date NOT NULL,
  dose         text CHECK (char_length(dose) <= 40),
  lot          text CHECK (char_length(lot) <= 40),
  note         text CHECK (char_length(note) <= 300),
  next_due     date,
  remind_days  int NOT NULL DEFAULT 30 CHECK (remind_days BETWEEN 0 AND 180),
  document_id  uuid REFERENCES document(id) ON DELETE SET NULL,
  created_by   uuid NOT NULL REFERENCES account(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz,
  deleted_at   timestamptz,
  CHECK (next_due IS NULL OR next_due > given_on)
);
CREATE INDEX vaccination_profile_idx ON vaccination (profile_id, given_on DESC) WHERE deleted_at IS NULL;

ALTER TABLE vaccination ENABLE ROW LEVEL SECURITY;
ALTER TABLE vaccination FORCE ROW LEVEL SECURITY;
CREATE POLICY vaccination_read ON vaccination FOR SELECT USING (app_can_access_module(profile_id, 'appointments', false));
CREATE POLICY vaccination_insert ON vaccination FOR INSERT WITH CHECK (app_can_access_module(profile_id, 'appointments', true));
CREATE POLICY vaccination_update ON vaccination FOR UPDATE USING (app_can_access_module(profile_id, 'appointments', true))
  WITH CHECK (app_can_access_module(profile_id, 'appointments', true));
CREATE POLICY vaccination_delete ON vaccination FOR DELETE USING (app_can_access_module(profile_id, 'appointments', true));
GRANT SELECT, INSERT, UPDATE, DELETE ON vaccination TO bilanx_app;

CREATE TABLE vaccination_notified (
  vaccination_id uuid NOT NULL REFERENCES vaccination(id) ON DELETE CASCADE,
  due_on         date NOT NULL,
  account_id     uuid NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  sent_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (vaccination_id, due_on, account_id)
);
GRANT SELECT, INSERT, DELETE ON vaccination_notified TO bilanx_app;

CREATE TABLE calendar_feed (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id   uuid NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  profile_id   uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  token_hash   bytea NOT NULL UNIQUE,
  details      boolean NOT NULL DEFAULT false,   -- spécialité et lieu dans l'agenda (sinon titre neutre)
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);
CREATE INDEX calendar_feed_account_idx ON calendar_feed (account_id, profile_id);

-- Jeton présenté par l'application d'agenda (NULL hors d'une lecture de flux).
CREATE OR REPLACE FUNCTION app_feed_token_hash() RETURNS bytea LANGUAGE sql STABLE AS $$
  SELECT decode(nullif(current_setting('app.feed_token_hash', true), ''), 'hex')
$$;
GRANT EXECUTE ON FUNCTION app_feed_token_hash() TO bilanx_app;

ALTER TABLE calendar_feed ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_feed FORCE ROW LEVEL SECURITY;
-- Le compte gère ses propres liens.
CREATE POLICY calendar_feed_owner ON calendar_feed FOR ALL
  USING (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  WITH CHECK (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
-- L'agenda muni du jeton lit son lien, rien d'autre (la date de dernière lecture est notée
-- ensuite au nom du compte).
CREATE POLICY calendar_feed_by_token ON calendar_feed FOR SELECT USING (token_hash = app_feed_token_hash());
GRANT SELECT, INSERT, UPDATE, DELETE ON calendar_feed TO bilanx_app;
