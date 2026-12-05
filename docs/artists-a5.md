# A5 · Buscar artistas

- La página de búsqueda muestra una fila **Artists** (hasta 6) encima de los discos. La búsqueda de discos no cambia.
- Primero Supabase. Si el nombre exacto ya está guardado y tiene foto, no se consulta Spotify.
- Si no, una consulta de artistas a Spotify (hasta 5), con prioridad media para no quitarle cupo a la de discos. Se repite como mucho cada 6 h por texto, igual que la de discos.
- Lo que devuelve Spotify se guarda en `artists` (nombre, foto y fecha) antes de mostrarse, para que su página abra. Sin foto no se pisa nada guardado.
- Si Spotify no responde o no hay cupo, se muestran los artistas guardados.
- Lo local no ignora acentos ("Alvaro" no encuentra "Álvaro"); en ese caso lo resuelve Spotify.
- Ruta: `GET /api/search/artists?q=`, 45 por minuto. Sin SQL.

## Comprobar en producción
1. Un artista ya guardado aparece primero y su página abre.
2. Un artista que no estaba aparece, y su página carga la discografía.
3. Repetir la búsqueda mantiene los mismos artistas.
4. El flyer mensual: la casilla "artists" coincide con el criterio del ranking.
