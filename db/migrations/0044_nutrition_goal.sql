-- =====================================================================
-- BILANX — Migration 0044 : objectifs nutritionnels et d'hydratation
--   * un jeu d'objectifs par profil, tous facultatifs, fixés par la personne
--     (avec son médecin ou son diététicien) : BILANX n'en propose aucun ;
--   * droits de la rubrique Journal (repas et eau sont dans le journal).
-- Retour arrière : DROP TABLE nutrition_goal;
-- =====================================================================
CREATE TABLE nutrition_goal (
  profile_id  uuid PRIMARY KEY REFERENCES profile(id) ON DELETE CASCADE,
  water_ml    int CHECK (water_ml BETWEEN 100 AND 10000),
  kcal        int CHECK (kcal BETWEEN 500 AND 10000),
  carbs_g     int CHECK (carbs_g BETWEEN 0 AND 1000),
  protein_g   int CHECK (protein_g BETWEEN 0 AND 500),
  fat_g       int CHECK (fat_g BETWEEN 0 AND 500),
  fibre_g     int CHECK (fibre_g BETWEEN 0 AND 200),
  updated_by  uuid NOT NULL REFERENCES account(id),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE nutrition_goal ENABLE ROW LEVEL SECURITY;
ALTER TABLE nutrition_goal FORCE ROW LEVEL SECURITY;
CREATE POLICY nutrition_goal_read ON nutrition_goal FOR SELECT USING (app_can_access_module(profile_id, 'journal', false));
CREATE POLICY nutrition_goal_insert ON nutrition_goal FOR INSERT WITH CHECK (app_can_access_module(profile_id, 'journal', true));
CREATE POLICY nutrition_goal_update ON nutrition_goal FOR UPDATE USING (app_can_access_module(profile_id, 'journal', true))
  WITH CHECK (app_can_access_module(profile_id, 'journal', true));
GRANT SELECT, INSERT, UPDATE ON nutrition_goal TO bilanx_app;
