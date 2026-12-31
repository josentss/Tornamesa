# Tornamesa — hoja de ruta

**Actualizado:** 2026-12-19 · Aquí solo va lo que está **en proceso** y lo que **falta**. Lo terminado sale de esta guía y queda en el historial de PR y en los documentos de `docs/`.

**Estados:** En curso = PR abierto · Verificar = fusionado o entregado, falta comprobarlo · Pendiente = aceptado, sin empezar · Idea = sin aprobar ni diseñar.

## En proceso

| Tarea | Estado | Para cerrarla |
|---|---|---|
| **Yearly y monthly** | Verificar | Aplicar `20261228_01_yearly_artists_by_albums.sql` y probar el Wrapped en móviles reales antes del 1 de enero. |
| **Seguridad primaria** ([despliegue](security/DESPLIEGUE.md)) | Verificar | Aplicar las dos migraciones, activar el captcha en Supabase y probar registro, acceso, ajustes y borrado de cuenta. |
| **Rediseño de la interfaz · etapas 1, 2 y 3A de 5** ([detalle](ui-redesign.md)) | Verificar | Etapas 1, 2 y 2b aplicadas; este parche suaviza el tono (esquinas de 12 px en paneles y 10 px en botones). Revisar inicio y perfil en móvil y escritorio; verificar búsqueda dinámica (3A) y restauración al volver. |

## Siguiente, en este orden

| Orden | Tarea | Estado | Alcance |
|---|---|---|---|
| 1 | **Rediseño · etapas 3B a 5** | Pendiente | Álbum y artista; diario, tops y social; cuenta y acceso. Vista previa antes de cada pantalla sin maqueta. |
| 2 | **Top personalizado** | Pendiente | Pantalla sobre `top_albums`: hasta 24 meses no consecutivos, atajos, mínimo y orden (escuchas, nota, reescuchas), filtros en la URL. Con 12 meses equivalentes debe dar lo mismo que el anual. |
| 3 | **A4 · Lo popular en Tornamesa en la página de artista** | Pendiente | Hasta cinco lanzamientos según escuchas reales, con umbrales mínimos y sin exponer datos de perfiles privados. |
| 4 | **SEO** | Pendiente | Por etapas: (1) inventario de qué se puede indexar sin exponer nada privado; (2) metadatos de álbum desde el servidor; (3) `sitemap` y `robots`, que hoy no existen; (4) rendimiento y Search Console. |

## Pendiente, sin orden fijado

| Tarea | Notas |
|---|---|
| A7 · Artistas favoritos | Con RLS. |
| Guardar un Top como lista | Depende del Top personalizado. Definir permisos; nada de escrituras silenciosas ni duplicados. |
| Duplicados en la búsqueda de discos | Por identidad de lanzamiento. Ediciones distintas se conservan (p. ej. `epistolares` y `epistolares+`). |
| Artistas múltiples y nombres con comas | Al importar y al mostrar, sin inferir un artista equivocado. |
| Ediciones y reediciones | Distinguir deluxe de remaster; no cambiar escuchas válidas automáticamente. |
| Comentarios en reseñas | Permisos, RLS, moderación y límites antes de migrar. |

## Evento anual (Liner Notes)

Ideas dibujadas, sin aprobar. Regla: nadie aparece en comparaciones o juegos si su privacidad no lo permite, y nada se comparte sin que el usuario lo decida.

| Idea | Notas |
|---|---|
| Gemelo musical y amigos en el inicio | Requiere una consulta nueva sobre los seguidos, con privacidad. |
| Adivina mi número uno | El usuario decide compartir el reto. |
| Intercambia un disco | Se apoya en la lista «To listen». |
| Sellos del año y El año de Tornamesa | El segundo, solo con totales agregados. |
| Flyer para dos | Después de validar la comparación. |

## Verificaciones pendientes

- Instalar la app en Android e iPhone.
- Exigir la revisión `test` para fusionar en `main`.
- Yearly Top: que un perfil privado o con el diario apagado no filtre datos.

## Técnico y riesgos

- **Spotify:** el logo se retiró de las páginas de artista y las fotos se muestran en círculo (recortadas). Sus guías piden atribuir con el logo y no recortar; revisar antes de pedir ampliación de cuota. También revisar cuánto tiempo se conservan los metadatos guardados.
- Medir tiempos de la página de artista; paginación local por cursor; precalentar artistas populares.
- Revisar integridad del esquema, lint y dependencias.

## Ideas

Traducción es/en, notificaciones, reacciones, metas, calendario de actividad y catálogo fuera de Spotify. Priorizar con datos de uso.

## Reglas vigentes

- El acceso restringido exige seguimiento mutuo; `diary_public` es independiente.
- Una reseña por usuario y álbum.
- Sin métricas inventadas (minutos, rachas) a partir de historiales importados.
- Sin reasignaciones masivas del catálogo. No volver a importar los archivos de 2025.
- Los artistas se relacionan por su ID de Spotify, nunca solo por nombre.
- De las imágenes se guarda el enlace, no el archivo. La foto de artista se revisa cada 15 días.
- Las migraciones van en `supabase/migrations/`, con respaldo y reversión, y las aplica el propietario.
- Un cambio por PR, con pruebas reales y revisión en móvil y escritorio. Actualizar esta guía en el mismo PR.
