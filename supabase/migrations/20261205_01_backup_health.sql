-- R4. Read-only summary of the backup. No data is stored or changed.
-- Usage: select * from public.backup_health order by orden;
-- Rollback: drop view public.backup_health;
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE VIEW public.backup_health WITH (security_invoker = true) AS
WITH al AS (
  SELECT count(*) AS total,
    count(*) FILTER (WHERE a.metadata_fetched_at IS NOT NULL) AS con_metadata,
    count(*) FILTER (WHERE a.upc IS NOT NULL) AS con_upc,
    count(*) FILTER (WHERE coalesce(a.cover_url, '') = '') AS sin_portada,
    count(*) FILTER (WHERE a.duration_ms = 0) AS sin_duracion,
    count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.album_artists x WHERE x.album_id = a.spotify_id)) AS con_creditos,
    count(*) FILTER (WHERE a.tracks_fetched_at > now() - interval '30 days') AS tracklist_vigente,
    count(*) FILTER (WHERE a.tracks_fetched_at <= now() - interval '30 days') AS tracklist_vencido
  FROM public.albums a
), ar AS (
  -- 15 days matches the default of TORNAMESA_ARTIST_REFRESH_DAYS.
  SELECT count(*) AS total,
    count(*) FILTER (WHERE image_url IS NOT NULL AND fetched_at > now() - interval '15 days') AS foto_al_dia,
    count(*) FILTER (WHERE image_url IS NOT NULL AND (fetched_at IS NULL OR fetched_at <= now() - interval '15 days')) AS foto_por_revisar,
    count(*) FILTER (WHERE image_url IS NULL) AS sin_foto,
    count(*) FILTER (WHERE fetched_at IS NULL) AS nunca_consultados
  FROM public.artists
), co AS (
  SELECT count(*) AS total,
    count(*) FILTER (WHERE complete AND updated_at > now() - interval '7 days') AS completas_vigentes
  FROM public.artist_discography_coverage
)
SELECT v.orden, v.dato, v.total
FROM al, ar, co, LATERAL (VALUES
  (1, 'albumes_total', al.total),
  (2, 'albumes_con_metadata', al.con_metadata),
  (3, 'albumes_con_upc', al.con_upc),
  (4, 'albumes_con_creditos', al.con_creditos),
  (5, 'albumes_sin_portada', al.sin_portada),
  (6, 'albumes_sin_duracion', al.sin_duracion),
  (7, 'tracklists_vigentes', al.tracklist_vigente),
  (8, 'tracklists_vencidos', al.tracklist_vencido),
  (9, 'artistas_total', ar.total),
  (10, 'artistas_foto_al_dia', ar.foto_al_dia),
  (11, 'artistas_foto_por_revisar', ar.foto_por_revisar),
  (12, 'artistas_sin_foto', ar.sin_foto),
  (13, 'artistas_nunca_consultados', ar.nunca_consultados),
  (14, 'discografias_registradas', co.total),
  (15, 'discografias_completas_vigentes', co.completas_vigentes)
) AS v(orden, dato, total);

REVOKE ALL ON public.backup_health FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.backup_health TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
