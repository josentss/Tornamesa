-- Read-only. Run BEFORE 20261226_01 and save the "statement" column.
-- Running those statements later restores the previous access.
SELECT format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY;', c.relname) AS statement
FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r','p') AND NOT c.relrowsecurity
UNION ALL
SELECT format('GRANT %s ON %s public.%I TO %s;', a.privilege_type,
  CASE c.relkind WHEN 'S' THEN 'SEQUENCE' ELSE 'TABLE' END, c.relname,
  CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END)
FROM pg_class c
CROSS JOIN LATERAL aclexplode(c.relacl) a
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r','p','v','m','S')
  AND (a.grantee = 0 OR a.grantee IN ('anon'::regrole, 'authenticated'::regrole))
UNION ALL
SELECT format('GRANT EXECUTE ON %s %s TO %s;',
  CASE p.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END, p.oid::regprocedure,
  CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END)
FROM pg_proc p
CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
WHERE p.pronamespace = 'public'::regnamespace
  AND (a.grantee = 0 OR a.grantee IN ('anon'::regrole, 'authenticated'::regrole));

-- Also review current policies (they are not changed by the migration).
-- SELECT tablename, policyname, cmd, roles, qual, with_check
-- FROM pg_policies WHERE schemaname = 'public';

-- Default privileges for future objects (Supabase defaults), if reverting:
-- ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
-- ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
-- ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated;
