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
