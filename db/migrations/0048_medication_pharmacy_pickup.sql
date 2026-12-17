-- =====================================================================
-- BILANX — Migration 0048 : récupération des médicaments à la pharmacie
--   * medication : date de la première récupération et fréquence
--     (tous les N jours, N semaines ou N mois) ; les dates suivantes sont
--     calculées (calendrier de la page Médicaments, frise des rendez-vous,
--     abonnement agenda).
-- Colonnes facultatives : aucun traitement existant n'est modifié.
-- Retour arrière : ALTER TABLE medication DROP CONSTRAINT medication_pickup_complete,
--   DROP COLUMN pickup_first, DROP COLUMN pickup_every, DROP COLUMN pickup_unit;
-- =====================================================================
ALTER TABLE medication
  ADD COLUMN pickup_first date,
  ADD COLUMN pickup_every smallint CHECK (pickup_every BETWEEN 1 AND 365),
  ADD COLUMN pickup_unit  text CHECK (pickup_unit IN ('day', 'week', 'month')),
  ADD CONSTRAINT medication_pickup_complete CHECK (
    (pickup_first IS NULL AND pickup_every IS NULL AND pickup_unit IS NULL)
    OR (pickup_first IS NOT NULL AND pickup_every IS NOT NULL AND pickup_unit IS NOT NULL)
  );
