-- =====================================================================
-- BILANX — Migration 0042 : coffre d'identifiants isolé par compte dans la base
--   * Row-Level Security forcée : une ligne n'est visible et modifiable qu'au
--     nom de son compte (app.account_id), en plus du filtre de l'application ;
--   * aucune donnée modifiée. Retour arrière :
--     ALTER TABLE vault_entry NO FORCE ROW LEVEL SECURITY; ALTER TABLE vault_entry DISABLE ROW LEVEL SECURITY;
--     DROP POLICY vault_entry_own ON vault_entry;
-- (libre_link reste sans RLS : lue par la tâche de synchronisation pour tous les profils ; identifiants chiffrés.)
-- =====================================================================
ALTER TABLE vault_entry ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_entry FORCE ROW LEVEL SECURITY;
CREATE POLICY vault_entry_own ON vault_entry
  USING (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  WITH CHECK (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
