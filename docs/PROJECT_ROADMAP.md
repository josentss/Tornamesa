# Tornamesa — hoja de ruta viva

**Actualizado:** 2026-12-03 (UTC) · **Estado del proyecto:** Fase artistas (A3, cierre en QA) · **Fuente de verdad de ejecución:** GitHub `main` + Supabase desplegado y verificado.

Esta guía se mantiene en el repositorio, se revisa en **cada PR** y reemplaza las listas de tareas informales. Los PDF «Tornamesa: prompt de desarrollo» y «Tornamesa: guía de mejoras y nuevas funcionalidades» (15-11-2026) conservan el contexto histórico; cuando una decisión posterior y validada difiere de los PDF, se documenta aquí. El código y las migraciones realmente aplicadas prevalecen sobre suposiciones.

## Convenciones para mantenerla

1. Antes de comenzar un PR: elegir **una tarea delimitada**, revisar archivos reales y dependencias, indicar pruebas y si necesita SQL manual. No modificar producción ni Supabase desde herramientas automáticas.
2. Al abrir el PR: cambiar su tarea a **En curso**, añadir vínculo de PR y criterios verificables; dejar constancia de riesgos y trabajo expresamente fuera de alcance.
3. Al fusionarlo y verificarlo: marcar **Hecho**, fechar y enlazar PR/validación. Si surge otra idea, añadirla al backlog con prioridad, fundamento y dependencia; **no** introducir cambios no previstos.
4. Si una propuesta queda descartada, moverla a **Descartado/pospuesto** explicando por qué; no borrarla sin dejar rastro. No declarar una prueba como superada si solo fue prevista.
5. En cada PR comprobar: privacidad/autorización, móvil, escritorio, estados vacíos y errores, accesibilidad, rendimiento, compatibilidad con datos históricos. Mantener diseño sobrio y la paleta existente.
6. Migraciones, si fueran necesarias: un archivo nuevo bajo `supabase/migrations/`, respaldo previo, rollback documentado, consultas de solo lectura y ejecución manual por el propietario.

**Estados:** Hecho = implementado y fusionado; Verificar = requiere comprobación reproducible; En curso = PR abierto; Pendiente = tarea aceptada sin iniciar; Idea = no aprobada ni diseñada; Pospuesto = fuera del alcance actual.

## Historial verificado (PR fusionados en main)

| Área | PR | Estado / alcance |
|---|---|---|
| Privacidad y preferencias | [#1–#6](https://github.com/josentss/Tornamesa/pulls?q=is%3Apr+is%3Amerged+privacy) | **Hecho**: controles de visibilidad, seguimiento mutuo y UX de preferencias. |
| Monthly Top / Wrapped | [#7](https://github.com/josentss/Tornamesa/pull/7) | **Hecho**: rebuild atómico y resúmenes dirty-on-write según fechas locales. |
| Diario y reseñas | [#8](https://github.com/josentss/Tornamesa/pull/8), [#9](https://github.com/josentss/Tornamesa/pull/9) | **Hecho**: valoración global por álbum en `reviews.rating`. |
| Import logs y cuota Spotify | [#10](https://github.com/josentss/Tornamesa/pull/10) | **Hecho**: Preview local primero; límite remoto; Commit atómico e idempotente por línea en archivos nuevos. |
| Search | [#11](https://github.com/josentss/Tornamesa/pull/11), [#12](https://github.com/josentss/Tornamesa/pull/12) | **Hecho**: frescura automática de Spotify con caché coordinada; UI minimalista. |
| Líneas inválidas de Import | [#13](https://github.com/josentss/Tornamesa/pull/13), [#14](https://github.com/josentss/Tornamesa/pull/14) | **Hecho**: descartes visibles y discretos; validación de fuente en Commit. |
| Motor anual y personalizado | [#15](https://github.com/josentss/Tornamesa/pull/15) | **Hecho**: `top_albums` read-only, rangos de meses sin duplicados ni cap de 1000 filas. |
| Primer Yearly Top | [#16](https://github.com/josentss/Tornamesa/pull/16) | **Hecho**: API con autorización, estadística anual, página y enlaces. |
| Pulido Yearly Top y hoja de ruta | [#17](https://github.com/josentss/Tornamesa/pull/17) | **Hecho**: 12 meses legibles, teclado/lector de pantalla, ranking y guía viva. Fusionado 2026-11-20 UTC; Vercel success. |

**Datos históricos, tarea operativa (fuera de PR):** se corrigieron por SQL con respaldo las asignaciones de Epistolares, Charlie Parker, Madlib y King Crimson; se excluyó voluntariamente el registro de vídeo «The King of Limbs (FTB)». Cifras **confirmadas visualmente en Yearly Top 2025**: 561 escuchas y 226 álbumes únicos (capturas de escritorio y móvil, 2026-11-19). La verificación exhaustiva del endpoint y los escenarios privados permanece en QA; no confundir visualización correcta con todas las pruebas de regresión superadas. No reimportar los .txt de 2025: el ledger del PR #10 no registró imports anteriores.

## Prioridad inmediata — Fase 2B

| Orden | Tarea | Estado | Cierre / comprobación |
|---|---|---|---|
| 1 | **Yearly Top — ajuste discreto de móvil, accesibilidad y ranking** ([PR #17](https://github.com/josentss/Tornamesa/pull/17)) | **Hecho** | PR fusionado (2026-11-20 UTC), Vercel success; el propietario comprobó en capturas desktop/móvil el diseño y las cifras 561/226 del año 2025. |
| 2 | **QA de Yearly Top con datos corregidos** | **Verificar** | Cuenta principal 2025 = **561 / 226**; agosto 107, septiembre 68; 12 meses suman 561; perfiles privados y diario OFF no filtran datos; 2026 y años vacíos intactos. |
| 3 | **Wrapped Anual básico** ([PR #18](https://github.com/josentss/Tornamesa/pull/18), [#20](https://github.com/josentss/Tornamesa/pull/20)) | **Hecho** | El usuario confirmó un PNG real y compartir exitoso de 2025 (561/226, top 5 y agosto 107). Render PNG cubierto por pruebas reales en PR #20. |
| 3b | **Wrapped stories y cinco colores** ([PR #21](https://github.com/josentss/Tornamesa/pull/21)) | **Hecho** | Fusionado en main; usuario confirma mejora de stories. 5 tarjetas, 5 paletas y PNG compartible. [Alcance y QA](yearly-wrapped-story-pr21.md). |
| 3c | **Galería de Wrapped** ([PR #22](https://github.com/josentss/Tornamesa/pull/22)) | **Hecho** | Una ventana emergente, carrusel horizontal de tarjetas verticales, puntos y flechas; colores y compartir/descargar dentro de la galería. Validación del propietario: móvil y escritorio, generación correcta. [Plan](yearly-wrapped-carousel-pr22.md). |
| 3d | **Wrapped: acabado editorial y rendimiento** ([PR #23](https://github.com/josentss/Tornamesa/pull/23)) | **Hecho** | 4 paletas sobrias, PNG 1080×1920, rankings compactos, carga selectiva de portadas y preview estable. [QA](yearly-wrapped-polish-pr23.md). |
| 3e | **Wrapped: diseño editorial compartible** ([PR #24](https://github.com/josentss/Tornamesa/pull/24)) | **Hecho** | Estructura común, zonas fijas, portada resumen sin top 5 repetido, rankings compactos, cuatro colores intactos. [QA](yearly-wrapped-editorial-pr24.md). |
| 3f | **Marca, acceso y correos** (PR #25–#34) | **Hecho** | Rediseños de Yearly y Monthly, recuperar contraseña, artista al importar, logo nuevo y errores de acceso más claros. |
| 3g | **Preparar diciembre** (PR #34) | **Hecho** | Collage de portadas (sexta tarjeta), aviso del resumen anual en el inicio y logo más pequeño en los tops. El usuario aprobó el resultado. |
| 3h | **Bases de la app** | **Hecho (QA residual)** | Aviso anual desde el 1 de enero (hora del usuario), pantallas de carga, error y no encontrado, instalación en el teléfono (sin modo sin conexión) y pruebas automáticas en cada PR. QA pendiente: instalar en Android e iPhone y exigir la revisión `test` en main. |
| 4 | **Top Personalizado v1** | **Pendiente** | API/UI con `top_albums`: meses no consecutivos hasta 24, atajos, mínimo y orden por escuchas/rating/reescuchas, filtros en URL; mismo resultado que el anual al seleccionar 12 meses equivalentes. |
| 5 | **Guardar selección del Top como lista** | **Pendiente** | Definir UX y permisos, no asumir escritura silenciosa ni duplicar elementos. |

**No perseguir métricas falsas:** no derivar minutos de reproducción ni rachas diarias exactas de importaciones históricas con fechas artificiales. El ranking de artistas usa `albums.artist` (artista principal) y no representa todas las colaboraciones.

### PR #18 — alcance acordado para Wrapped Image

**Incidencia posterior a la fusión (2026-11-20 UTC):** Vercel mostró `failed to pipe response` con causa `Expected <div> to have explicit "display: flex" or "display: none" if it has more than one child node` en `src/app/api/og/yearly/route.js`. Los contenedores de métricas `uniqueAlbums` y `uniqueArtists` tienen texto + `span` sin `display`. PR #19 corrigió solo dos métricas; persistió el error en texto fragmentado (`@username`, `×count` y otros `div`). PR #20 obliga a todos los contenedores de la plantilla a declarar `display: flex`, concatena nodos de texto, renderiza el PNG antes de enviar la respuesta y prueba la plantilla real con Satori para caso con cinco álbumes y caso vacío. **Verificación pendiente:** descarga real PNG de 2025, 561/226, otros años y permisos. La compilación no prueba necesariamente la ejecución de Satori.

- Imagen PNG vertical **1080 × 1350** reutilizando `next/og` del Wrapped Mensual sin nuevas dependencias. Estilo oscuro/cian de Tornamesa: portada del primer álbum protagonista, top 5, total de escuchas, álbumes/artistas únicos, artista más escuchado y mes más activo. No usar métricas de minutos ni datos inferidos.
- **Compartir imagen** desde Web Share API si admite archivos, con descarga PNG como fallback; **Descargar PNG** independiente. Conservar `Share link` anterior y evitar saturar la cabecera móvil.
- Generar con el mismo motor `top_albums`/`yearly_top_stats` y los mismos filtros que el Yearly Top (no mantener un contador separado). Autorizar `canViewWithFollows('top')` antes de leer datos y nunca exponer resúmenes privados en cachés públicas. Sin SQL ni cambios a Import logs, búsqueda o Monthly Wrapped.
- QA: 2025 validado, 2026, vacío, menos de cinco álbumes, nombres largos, carátulas faltantes, móvil/desktop y Web Share/fallback; público, privado/mutuo/diario apagado; errores de año y rate limits. El PR solo se fusiona tras CI y Preview.

### PR #21 — historias visuales y personalización

El PNG básico está validado con la cuenta principal y el usuario aportó referencias visuales 2024/2025. Se adoptan **principios editoriales**, no las composiciones ni las métricas de Spotify. Cinco tarjetas (resumen, álbum #1, top 5 álbumes, top 5 artistas y año en números), cinco paletas (Night, Ocean, Violet, Ember, Forest), vista previa bajo demanda y reutilización temporal del PNG. No se inventan minutos, canciones, porcentaje global ni fotos de artistas. [Plan y pruebas](yearly-wrapped-story-pr21.md).

### PR #22 — galería de historias

El usuario pide navegar por las historias mediante deslizamiento, no con un select, y elegir colores de la tarjeta activa en la misma ventana. Resumen primero; cinco slides, cinco paletas independientes del índice; una acción View Wrapped en Yearly Top. Carrusel horizontal nativo con snap, flechas, puntos y teclado, modal accesible, exportación del Blob activo. Carga bajo demanda tras detener el desplazamiento, cancelación de peticiones obsoletas y caché efímera solo mientras la ventana está abierta. Mantener límite de generación y mostrar reintento en 429. Sin autoplay, música, replay, nuevos datos, cambio de dimensiones PNG o modificaciones de servidor/SQL. [Plan y QA](yearly-wrapped-carousel-pr22.md).

## Integridad, Import logs y catálogo — backlog acotado

| Prioridad | Trabajo | Estado / aceptación |
|---|---|---|
| Alta | Evitar `matched` automático con artista incompatible aunque coincida el título | **Hecho (PR #28)**: pruebas de regresión con King Crimson/The Doraemons, Madlib/Kado, Charlie Parker/Anna Niva; preservar colaboraciones y alias legítimos. |
| Alta | Deduplicación de búsqueda por identidad de lanzamiento | **Pendiente**: conservar dos Spotify IDs diferentes si son ediciones distintas, incluidos `epistolares` y `epistolares+`; sin romper cuotas/frescura/orden. |
| Media | Parsing de artistas múltiples y títulos con comas | **Pendiente**: `Braille` (Méne, Nsqk) y casos de colaboradores, sin inferir un artista equivocado. |
| Media | Ediciones y partes de reediciones | **Pendiente**: distinguir deluxe verdaderos de remasters del álbum original; caso `Inspiration Information` (disco 1) versus `Wings Of Love` (disco 2); no cambiar escuchas válidas automáticamente. |
| Futura | Catálogo externo a Spotify | **Idea de diseño**: identidad interna estable, fuentes opcionales, tracklist, portada, duración, procedencia; revisar derechos/licencias y modelos de acceso antes de almacenar metadatos. |

**Regla para cambios de catálogo:** ninguna reasignación masiva automática. Separar búsquedas (descubrimiento) de Import (identificación conservadora), mantener selección humana para ambiguos y conservar respaldos. **No** volver a importar archivos históricos con el ledger nuevo.

## SEO — fase de descubrimiento y crecimiento (no dentro del PR #17)

**Hallazgo inicial del repositorio:** `src/app/layout.js` ya define metadatos globales, Open Graph y Twitter; `src/app/album/[id]/page.js` es una página de cliente. No se localizaron `src/app/sitemap.js` ni `src/app/robots.js` en el snapshot revisado. Esto requiere un **diagnóstico completo**, no empezar por agregar keywords sin estrategia.

| Etapa | Estado | Alcance y criterio de aceptación |
|---|---|---|
| SEO-0: inventario técnico y privacidad | **Pendiente** | Inventariar rutas indexables, respuestas HTML sin JS, metadatos actuales, status 200/404, canonical y reglas de exclusión; revisar robots.txt y sitemap existentes en producción antes de crear nuevos. Nunca indexar diarios o tops privados, endpoints ni URLs con datos sensibles. |
| SEO-1: álbumes públicos | **Pendiente** | Diseñar `generateMetadata` del álbum usando datos públicos de servidor, título/artista, descripción útil, canonical y OG por álbum, sin duplicar llamadas a Spotify ni filtrar reviews privadas; medir respuesta HTML renderizada. |
| SEO-2: sitemap y canonical | **Pendiente** | Sitemap solo para rutas públicas útiles y canónicas; robots coherente con privacidad, búsqueda interna y páginas dinámicas; comprobar Search Console y cobertura real. |
| SEO-3: rendimiento e indexación | **Pendiente** | Baseline Lighthouse / Core Web Vitals, revisar fuentes de latencia y LCP/CLS; validar OG compartido, datos estructurados de `MusicAlbum` solo si campos reales son completos y visibles. |
| SEO-4: contenidos e internacionalización | **Idea** | Alinear títulos/descripciones y lenguajes con la futura traducción en/es; no insertar hreflang sin versiones reales. |

No prometer posiciones de Google ni cifras de tráfico sin medición. El objetivo inicial es **indexación correcta, metadatos verificables y respeto de la privacidad**.

## Otras fases posteriores (según guía y decisiones actuales)

- **Fase 1 residual — verificar**: revisión separada de integridad del esquema, pipeline CI/lint, i18n, dependencias y rutas; no reabrir privacidad sin un fallo reproducido. La decisión vigente de acceso mutuo prevalece sobre los PDF de noviembre.
- **Fase 3 — pendiente**: comentarios en reseñas con autorización del propietario/terceros, RLS, moderación y tasa; diseñar antes de migrar.
- **Fase 4 — ideas**: traducción es/en, notificaciones, reacciones, metas, PWA y calendario de actividad (sin métricas engañosas). Priorizar con datos de uso.

## Decisiones vivas (registro breve)

| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-11-16 | Privacidad con acceso por **seguimiento mutuo verificado** y `diary_public` independiente | PR #5/#6 cambian la regla del prompt original. |
| 2026-11-17 | Una **reseña canónica** por usuario y álbum, sin promedio de notas de listens | PR #9; evita valoraciones contradictorias. |
| 2026-11-17 | Import offline por defecto; búsqueda Spotify limitada y ledger para **nuevos** archivos | PR #10; protege cuota e integridad. |
| 2026-11-18 | Año y meses agregados por SQL, sin cache anual persistente prematura | PR #15/#16; medir antes de introducir tablas de resumen. |
| 2026-11-19 | Historial 2025 corregido con migraciones manuales y reversibles | Integridad de esc. históricas; conservar backups. |
| 2026-11-19 | Priorizar cierre de Yearly Top y documento mantenible; SEO después | Evitar PR mezclados, regresiones y trabajo sin plan. |
| 2026-11-20 (UTC) | PR #17 fusionado; Wrapped anual 1080×1350 como PR #18 | Confirmación visual del propietario y Vercel success; compartir PNG sin duplicar lógica de datos ni mezclar SEO. |
| 2026-11-20 (UTC) | PR #18 fusionado, error de Satori detectado al descargar imagen; corrección dirigida en PR #19 | `next/og` requiere `display: flex`/`none` para contenedores `div` con múltiples hijos; QA PNG real obligatorio antes de cerrar. |
| 2026-11-30 | Artistas: Supabase primero y metadatos de lanzamiento capturados orgánicamente; sin backfill | Ahorra cuota; la cobertura local crece con el uso. |
| 2026-11-30 | Encabezado de artista con color muestreado de la foto, sin desenfoque ni banner | Spotify no ofrece banner y sus guías prohíben desenfocar carátulas. |
| 2026-11-30 | Artistas como Apple Music: cinco por sección y listado completo en página aparte | Decisión del propietario; sustituye filtros en fila única y Show more. |
| 2026-11-30 | Artistas: la discografía se carga sola (con topes) y el cupo de artistas pasa a 3/30 s | Con 2 un artista nuevo siempre esperaba; el límite global de Spotify no cambia. |
| 2026-11-20 (UTC) | PR #19 insuficiente; PR #20 corrige toda la plantilla y previene errores de streaming | Completar prueba real de imagen poblada y vacía en CI, más descarga autenticada desde Preview. |

## Plantilla de actualización por PR

Copiar este bloque al plan o descripción de cada PR y actualizar esta guía **en el mismo PR** cuando cambie una prioridad o decisión.

```md
### PR # — área / objetivo
- Estado: Pendiente | En curso | Verificar | Hecho
- Problema reproducido / petición:
- Alcance y archivos:
- Fuera de alcance:
- Datos, privacidad y permisos que deben permanecer:
- SQL manual / respaldo / reversión: ninguno o detallar
- Pruebas automatizadas: comandos y resultados reales
- QA Preview: escenarios móvil/escritorio/errores/privacidad
- Riesgos y rollback de código:
- Cierre: fecha, enlace PR, resultado de QA
- Ideas nuevas para backlog (sin implementarlas de improviso):
```

**Regla de cierre:** no fusionar solo porque Vercel compila. Verificar las pruebas relevantes, la apariencia en Preview y, cuando corresponda, los resultados SQL por el propietario.

## Fase de artistas — guía v2 (30-11-2026)

| Etapa | Alcance | Estado |
|---|---|---|
| A1 | Identidades Spotify y créditos por álbum; mantener albums.artist | Hecho (PR #36); migración, permisos e indexación por búsqueda verificados por el propietario |
| A2 | Indexación orgánica con respuestas Spotify ya solicitadas; sin backfill masivo ni peticiones adicionales | Hecho (PR #37); QA manual correcto y cobertura progresiva |
| A3 | Página de artista y discografía paginada; secciones independientes, filas de cinco, caché y reintento según cuota | PR #38–#40 en main. A3.3 fusionado (PR #41), SQL aplicado. A3.4 fusionado (PR #42). A3.5 fusionado (PR #43). A3.6 fusionado (PR #44). A3.7 fusionado (PR #45). A3.8: caché agrupada y carga sin esperas bloqueantes; **Verificar** en Preview ([QA](artists-a3.md)). A3.9 (cierre robusto) en curso: etapa 1 cuota/429 fusionada (PR #47); etapa 2 cobertura remota verificada fusionada (PR #48); etapa 3 carga silenciosa fusionada (PR #49); etapa 3b singles de una pista y presupuesto por sección fusionada (PR #50); etapa 4 prioridades de cuota, tracklists parciales y límite global 4/30 s (PR único de cierre, **Verificar** en Preview). Con esa etapa A3.9 queda completo en código. A3.10: ajuste con logs reales (límite 6/30 s, artistas 4/30 s, espera acotada para búsqueda y tracklists; ver [A3.10](artists-a3.md)). A3.11: tracklists que se reintentan solos ante una pausa de cuota (ver [A3.11](artists-a3.md)). A3.13: reintentos de tracklist más persistentes (12 intentos, dispersión aleatoria, sin caché HTTP, botón «Try again»; ver [A3.13](artists-a3.md)). A3.12: respaldo de tracklists completos en Supabase, con renovación a 30 días e interruptor (ver [A3.12](artists-a3.md); requiere aplicar el SQL). A3.14: tracklists agrupados por disco en álbumes de varios discos (ver [A3.14](artists-a3.md); sin SQL). Seguimiento (no bloquea): medición de tiempos en Preview, paginación local por cursor de clave, precalentado de artistas populares. A4 no iniciada |
| A4 | Estadísticas públicas agregadas, privacidad, umbrales y cinco lanzamientos populares en Tornamesa | Pendiente; ranking real, sin popularidad inventada de Spotify |
| A5 | Búsqueda local de artistas y fallback Spotify | Pendiente |
| A6 | Fotos en el flyer anual de artistas y flyer mensual de artistas ([detalle](wrapped-artists-a6.md)) | Verificar: QA en producción |
| A7 | Artistas favoritos con RLS | Pendiente |

Entregas mediante parches Git locales; el propietario aplica migraciones y abre PR. Ver [A1](artists-a1.md). No cambiar los Wrapped aprobados ni las estadísticas en A1.

## Fase R — respaldos de metadata en Supabase

| Etapa | Alcance | Estado |
|---|---|---|
| R1 | Tracklists respaldados (A3.12) y por disco (A3.14) | Hecho; verificado por el propietario el 3-12-2026 |
| R2 | Escritura única y «solo mejora», UPC ([detalle](backups-r.md)) | Hecho (PR #57); SQL aplicado y verificado por el propietario el 3-12-2026 |
| R3 | Cobertura de discografía en Supabase y protección de datos de artista ([detalle](backups-r.md)) | Hecho (PR #58); verificado por el propietario el 3-12-2026, incluida la recarga sin claves en Redis |
| R4 | Revisión de enlaces al visitar, enlaces rotos y vista `backup_health` ([detalle](backups-r.md)) | Hecho (PR #59); verificado por el propietario el 4-12-2026 |
| R5 | Imágenes en Storage | Descartada por el propietario: acumularía archivos que quedarían obsoletos; se guardan solo enlaces |
