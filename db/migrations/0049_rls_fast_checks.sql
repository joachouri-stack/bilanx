-- BILANX — Migration 0049 : contrôles d'accès par ligne (RLS) rapides, à règles identiques.
--
-- Avant : chaque règle appelait app_can_access_module(profile_id, module, écriture) POUR CHAQUE LIGNE
-- (une requête par ligne : 35 000 appels pour lire les glycémies d'un an), et empêchait PostgreSQL
-- d'utiliser l'index (type, date) des tables. Toutes les pages ralentissaient avec le volume de données.
--
-- Après : la liste des profils autorisés est calculée une seule fois par requête
-- (app_allowed_profiles, mêmes conditions que app_can_access_module) et la règle devient
-- « profile_id = ANY (cette liste) », utilisable par l'index. Mêmes lignes visibles, mêmes droits.
-- Aucune donnée n'est modifiée.
--
-- Retour arrière : réexécuter le bloc DO en sens inverse (remplacer
-- « (profile_id = ANY ((SELECT app_allowed_profiles('m'::text, b))::uuid[])) » par « app_can_access_module(profile_id, 'm'::text, b) »).

-- Profils dont le compte courant (app.account_id) peut lire (ou modifier) le module, limités au profil
-- courant (app.profile_id) s'il est défini : exactement les profils p pour lesquels
-- app_can_access_module(p, module, want_write) est vrai.
CREATE OR REPLACE FUNCTION app_allowed_profiles(module text, want_write boolean) RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(pa.profile_id), '{}'::uuid[])
  FROM profile_access pa
  WHERE pa.account_id = nullif(current_setting('app.account_id', true), '')::uuid
    AND pa.revoked_at IS NULL
    AND (pa.expires_at IS NULL OR pa.expires_at > now())
    AND (
      pa.role = 'owner'
      OR (CASE WHEN want_write THEN pa.permissions ->> module = 'write'
               ELSE pa.permissions ->> module IN ('read', 'write') END)
    )
    AND (nullif(current_setting('app.profile_id', true), '') IS NULL
         OR pa.profile_id = nullif(current_setting('app.profile_id', true), '')::uuid);
$$;

DO $$
DECLARE
  r record;
  pat constant text := 'app_can_access_module\(profile_id, (''\w+''::text), (true|false)\)';
  rep constant text := '(profile_id = ANY ((SELECT app_allowed_profiles(\1, \2))::uuid[]))';
  n int := 0;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname, qual, with_check FROM pg_policies
    WHERE coalesce(qual, '') || coalesce(with_check, '') ~ pat
  LOOP
    IF r.qual IS NOT NULL AND r.qual ~ pat THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s)', r.policyname, r.schemaname, r.tablename, regexp_replace(r.qual, pat, rep, 'g'));
    END IF;
    IF r.with_check IS NOT NULL AND r.with_check ~ pat THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I WITH CHECK (%s)', r.policyname, r.schemaname, r.tablename, regexp_replace(r.with_check, pat, rep, 'g'));
    END IF;
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'Règles RLS accélérées : %', n;
END $$;
