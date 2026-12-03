# Respaldos de metadata (fase R)

R1 (tracklists) está documentado en [A3.12 y A3.14](artists-a3.md).

## R2 · Metadata de álbum «solo mejora»

**Problemas corregidos**
- Cinco rutas (escuchas, listas ×2, reseñas de perfil y de amigos) guardaban álbumes por su cuenta y sumaban solo la primera página de pistas (máx. 50) como si fuera la duración completa. Ahora todas usan `upsertAlbumFromSpotify`; sin tracklist completo la duración queda en 0 (desconocida) hasta abrir el disco.
- Una respuesta sin portada podía borrar la portada guardada.
- La vista básica de un álbum mostraba `N/A` como año aunque la fecha estuviera guardada.

**Nuevo**
- `albums.upc`, capturado solo de respuestas de álbum que la app ya pide. Sin peticiones extra ni carga masiva.
- Trigger `albums_keep_best`: ningún UPDATE puede vaciar título, artista, portada, duración, tipo, número de pistas, fecha o UPC, ni cambiar una fecha por otra menos precisa.
- El sello (`label`) queda fuera: Spotify lo retiró del objeto álbum (changelog de febrero 2026).

**Antes de aplicar** (solo lectura; anota triggers que ya existan):
```sql
select tgname from pg_trigger where tgrelid = 'public.albums'::regclass and not tgisinternal;
```
**Aplicar:** ejecutar `supabase/migrations/20261203_01_album_catalog_keep_best.sql` en el editor SQL. El código funciona antes y después.

**Verificar**
```sql
select exists (select 1 from information_schema.columns
         where table_schema='public' and table_name='albums' and column_name='upc') as columna,
       exists (select 1 from pg_trigger
         where tgrelid='public.albums'::regclass and tgname='albums_keep_best') as trigger;
-- Tras abrir en la app un disco que no esté en caché ni respaldado:
select title, upc, release_date, total_tracks, metadata_fetched_at
from public.albums where upc is not null order by metadata_fetched_at desc limit 5;
```
Los discos con respaldo vigente no reciben UPC hasta que se renueven desde Spotify (30 días).

**Correcciones manuales:** cambiar un valor por otro funciona igual. Para vaciar uno a propósito:
```sql
begin;
alter table public.albums disable trigger albums_keep_best;
-- corrección
alter table public.albums enable trigger albums_keep_best;
commit;
```

**Revertir** (primero el código; `drop column` borra los UPC guardados):
```sql
begin;
drop trigger albums_keep_best on public.albums;
drop function public.albums_keep_best();
alter table public.albums drop column upc;
commit;
```

**Pendiente, fuera de R2:** las duraciones parciales ya guardadas se corrigen al abrir el disco y recibir su tracklist completo de Spotify.

## Línea base (3-12-2026)

5.057 álbumes; 3.854 sin tipo, fecha ni número de pistas; 4.821 sin duración; 3.630 sin créditos; 7 con tracklist respaldado; 675 artistas, 644 sin foto; 0 huérfanos en reseñas, listas y tops mensuales.

## R3 · Cobertura de discografía durable

**Qué había ya:** la página de artista sirve los lanzamientos guardados desde `albums` y `album_artists`. Lo único que vivía solo en Redis era hasta dónde se había verificado la discografía; al vaciarse, se volvía a pedir a Spotify.

**Nuevo**
- `artist_discography_coverage`: copia de esa frontera, con las mismas reglas (solo avanza con páginas leídas y guardadas; completa dura 7 días, parcial 30).
- La cobertura que hoy está en Redis se copia sola cuando alguien visita el artista. Sin carga masiva ni peticiones extra.
- Trigger `artists_keep_best`: un UPDATE no puede vaciar nombre, foto ni `fetched_at`.

**Descartado de la guía:** `artist_releases` (duplicaba `album_artists`) y géneros (Spotify marca `genres` como obsoleto en el objeto artista).

**Aplicar:** `supabase/migrations/20261204_01_artist_discography_coverage.sql`. El código funciona antes y después.

**Verificar**
```sql
select to_regclass('public.artist_discography_coverage') is not null as tabla,
       to_regprocedure('public.advance_artist_coverage(text,text,text,integer,integer)') is not null as funcion,
       exists (select 1 from pg_trigger
         where tgrelid='public.artists'::regclass and tgname='artists_keep_best') as trigger;
-- Tras visitar un par de artistas:
select a.name, c.release_group, c.market, c.next_offset, c.complete, c.updated_at
from public.artist_discography_coverage c join public.artists a on a.spotify_id = c.artist_id
order by c.updated_at desc limit 10;
```

**Apagar sin parche:** `TORNAMESA_DISCOGRAPHY_BACKUP=off` en Vercel y redeploy.

**Revertir** (primero el código):
```sql
begin;
drop trigger artists_keep_best on public.artists;
drop function public.artists_keep_best();
drop function public.advance_artist_coverage(text,text,text,integer,integer);
drop table public.artist_discography_coverage;
commit;
```

## R4 · Mantenimiento con las visitas y salud del respaldo

**Regla:** se muestra al instante lo guardado; Spotify solo se consulta cuando alguien entra y el dato ya venció. No hay tareas programadas. Spotify no avisa de los cambios, así que un cambio se ve en la primera visita posterior al plazo.

| Dato | Cuándo se revisa |
|---|---|
| Foto y nombre de artista | Al visitar el artista, pasados 15 días (`TORNAMESA_ARTIST_REFRESH_DAYS`, 1–90) |
| Artista sin foto, o enlace que no carga | Como máximo una vez al día por artista |
| Discografía completa | A los 7 días vence la cobertura y la visita vuelve a preguntar |
| Portada de álbum | Gratis, cuando llega en cualquier respuesta (búsqueda, discografía, álbum) |
| Tracklist | Al abrir el álbum, pasados 30 días |

Las imágenes se guardan solo como enlace (R5 descartada). Un enlace que no carga muestra una imagen neutra.

**Aplicar:** `supabase/migrations/20261205_01_backup_health.sql` (requiere R2 y R3).

**Consultar**
```sql
select * from public.backup_health order by orden;
```
Si cambias `TORNAMESA_ARTIST_REFRESH_DAYS`, la vista sigue contando con 15 días.

**Revertir:** `drop view public.backup_health;`
