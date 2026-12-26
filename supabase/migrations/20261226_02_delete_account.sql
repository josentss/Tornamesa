-- Tornamesa / Atomic account deletion.
-- Apply BEFORE deploying the code that calls it. Creating the function deletes
-- nothing. It runs in one transaction: any error keeps the whole account.
BEGIN;

CREATE OR REPLACE FUNCTION public.delete_account(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User id is required' USING ERRCODE = '22023';
  END IF;

  -- Same per-user lock as the monthly-top triggers and rebuild.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('monthly_top:' || p_user_id::text, 0::bigint));

  -- Children first: the schema does not guarantee ON DELETE CASCADE.
  DELETE FROM public.review_likes AS v
   WHERE v.user_id = p_user_id
      OR v.review_id IN (SELECT r.id FROM public.reviews AS r WHERE r.user_id = p_user_id);
  DELETE FROM public.import_note_rows WHERE user_id = p_user_id;
  DELETE FROM public.list_items AS i USING public.lists AS l
   WHERE i.list_id = l.id AND l.user_id = p_user_id;
  DELETE FROM public.lists WHERE user_id = p_user_id;
  DELETE FROM public.listens WHERE user_id = p_user_id;
  DELETE FROM public.reviews WHERE user_id = p_user_id;
  DELETE FROM public.monthly_top_entries AS e USING public.monthly_summaries AS s
   WHERE e.summary_id = s.id AND s.user_id = p_user_id;
  DELETE FROM public.monthly_summaries WHERE user_id = p_user_id;
  DELETE FROM public.follows WHERE follower_id = p_user_id OR following_id = p_user_id;
  DELETE FROM public.user_connections WHERE user_id = p_user_id;
  DELETE FROM public.profiles WHERE id = p_user_id;
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_account(uuid) TO service_role;

COMMIT;

-- Manual rollback: DROP FUNCTION public.delete_account(uuid);
