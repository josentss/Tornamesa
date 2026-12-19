# Rediseño de la interfaz

Diseño aprobado el 2026-12-05: [guía con maquetas (PDF)](ui-redesign-guia.pdf). Las maquetas usan carátulas y datos inventados.

## Reglas

- Fondo `#0a0f16`, panel `#131e2c`, control `#1f2b3a`, borde `#2a3645`, acento `#7cc7e8`.
- Texto `#f0f9ff`; secundario `#a8a29e` (`text-stone-400`).
- Texto de 12 px como mínimo y campos de 16 px.
- Zonas táctiles de 44 px o más.
- Menos de 768 px: barra inferior. 768 px o más: cabecera. Sin sesión no hay barra.
- Esquinas serias: paneles 12 px, botones y campos 10 px, carátulas 8 px, hojas 20 px. Solo avatares y etiquetas son redondos.
- Los flyers del Wrapped no cambian.

## Etapas

| Etapa | Incluye | Estado |
|---|---|---|
| 1 | Colores, tamaños, botones y paneles comunes, cabecera y barra inferior | Hecha |
| 2 | Inicio y perfil | Verificar |
| 3A | Búsqueda dinámica adaptable, filtros y restauración al volver | Verificar |
| 3B–3C | Álbum y artista | Pendiente |
| 4 | Diario, tops, comparar, descubrir, listas y reseñas | Pendiente |
| 5 | Ajustes, bienvenida, registro, acceso y páginas restantes | Pendiente |

## Notas de la etapa 1

- `src/components/ui.js` reúne botones y paneles. El control segmentado y los paneles inferior y flotante se crean en la etapa que primero los use.
- El campo de búsqueda de la cabecera es un enlace a `/search`, que ya enfoca su propio campo.
- Los títulos y la distribución de cada pantalla cambian en su etapa.

## Perfil

Diseño aprobado el 2026-12-09, tras revisar los perfiles de Spotify, Letterboxd, Musicboard, Bandcamp e Instagram: identidad breve, la música enseguida y un solo ritmo.

**Móvil y tableta (menos de 1024 px): una columna centrada.**

1. Identidad sin tarjeta: avatar, nombre, @usuario con pronombres, seguidores, bio, enlaces y botones (Edit Profile, Share y ajustes; Follow en el de otra persona).
2. Contadores (This Year, This Month, To Listen) en una banda de 520 px bajo dos líneas finas. Todos del mismo color; los que llevan a otra pantalla muestran una flecha. This Year y This Month abren el diario con ese periodo.
3. Enlaces Monthly top y Yearly top bajo los contadores (solo en móvil; en escritorio están en el panel Monthly Top).
4. Favorite Albums: tres carátulas centradas, de 176 px como máximo, con un borde sutil para que las oscuras no se pierdan.
5. Pestañas Activity, Reviews y Lists a todo el ancho. El gráfico de notas va en Reviews.

**Escritorio (1024 px o más): la identidad a la izquierda y los favoritos a la derecha.**

- Primera franja: a la izquierda, el avatar junto al nombre, la bio, los enlaces, los botones y, debajo de una línea fina, los tres contadores en una fila discreta (24 px, alineados a la izquierda). A la derecha, los tres favoritos en una columna de 560 px.
- Segunda franja: pestañas a la izquierda y, en una columna de 320 px, Monthly Top (lista numerada, para no repetir la fila de favoritos) y el gráfico de notas.
- Si el perfil no tiene favoritos, el héroe se queda centrado también en escritorio (no se reserva la columna vacía).
- El contenido usa el ancho de la cabecera de navegación y queda alineado con ella.

Reglas:

- Un solo borde (`#2a3645`) para los paneles; sin tarjeta alrededor de la identidad.
- Los números grandes usan `tabular-nums` y se escriben con separador de miles.
- Compare (solo en tu perfil) va al final de Activity, junto a «View full diary».
- Gráfico de notas: barras tenues y la nota más repetida en celeste. Los ejes salen de `ratingTicks` (`src/lib/profileFormat.js`).
- Activity muestra el día de cada registro (`formatActivityDay`), leído del texto sin convertir zonas horarias.
- El esqueleto de carga (`ProfileSkeleton`) copia este orden y la rejilla de escritorio.

## Búsqueda (3A)

Dirección visual aprobada: campo único con lupa y limpiar, sin botón Search visible ni registro rápido («+» descartado hasta nueva aprobación).
- Bloque de búsqueda centrado (máximo 576 px), con resultados alineados al contenido. Cinco filtros de 44 px de alto y ancho mínimo, con etiquetas completas en una única fila desplazable horizontalmente cuando no caben. Artistas en una fila horizontal desplazable en móvil, con nombre debajo y textos largos con saltos; hasta seis columnas en escritorio. Discos 2–5 columnas, portadas cuadradas y títulos sin recortar. El encabezado de resultados refleja el filtro (Albums, Singles / EPs, Compilations); el tipo de lanzamiento se muestra en cada tarjeta solo en All, conservando la fecha para todos los filtros. Cabecera y barra inferior existentes. Degradados de borde únicamente cuando hay más filtros o artistas por desplazar; no afectan la interacción.
- Búsqueda local tras 500 ms y búsqueda normal tras 1200 ms de pausa, espaciada al menos 2500 ms entre búsquedas automáticas completas. Enter adelanta la consulta normal. Ambas rutas de búsqueda aceptan `scope=local`, que no reserva frescura ni llama a Spotify, incluidos los extras. La consulta normal conserva las protecciones de cuota, caché, frescura y resolución por ID.
- Cancelación en el cliente y control de respuestas fuera de orden; restauración por pestaña durante 10 minutos al volver de un álbum/artista, con consulta, filtro, resultados y scroll. No se guardan datos privados ni historial persistente.
- Verificar visualmente en 320, 360, 390, 768, 1024 y 1440 px; probar teclado, borrar, cambiar filtro, búsquedas rápidas y volver desde una ficha. No hay migración SQL.

## Álbum (3B)

Diseño definitivo proporcionado por el propietario el 19/12/2026. Se conservan cabecera de escritorio, barra inferior de navegación, pie y búsqueda; en la ficha móvil se usa un encabezado específico integrado en el degradado, con volver, el SVG oficial de Tornamesa y tres puntos.

- Cabecera del contenido: carátula y título/acciones en fila en escritorio, carátula centrada y título debajo en móvil. El degradado se obtiene de la imagen ya cargada (sin consultas de Spotify) con fondo neutro si falta la portada. Log listen es directo; calificar y guardar abren diálogos; en móvil son iconos con nombres accesibles. Los tres puntos del contenido ofrecen Share album, Copy link y Open in Spotify.
- Tracklist a la izquierda y Reviews a la derecha desde 1024 px, con proporción 1.4:1; en pantallas menores Reviews debajo. Títulos sin recortar, duraciones alineadas, separadores; se respetan discos múltiples y metadatos parciales. Reviews muestra el promedio calculado con las reseñas visibles, vista previa de dos líneas y Read more abre diálogo con el texto completo, votos sincronizados e indicación Esc to close en escritorio. Las notas sin texto no muestran votos. Se mantienen ordenación, anclas y restricciones de voto.
- Paneles inferiores en móvil y diálogos centrados en escritorio; cierre, Escape, foco devuelto y contenido desplazable. Nota de 1–10, reseña opcional, listas y creación conservan las llamadas actuales. Compartir utiliza Web Share cuando existe; Copy link y la alternativa de compartir usan portapapeles, con selección manual si no está disponible. Interfaz en inglés; no se traduce el contenido escrito por usuarios.
- Sin cambios de cuota, esquema ni catálogo extra; la API de votos refuerza la restricción existente de la interfaz: solo reseñas con texto admiten votos nuevos (se permite retirar un voto antiguo). Se preservan permisos y privacidad.

- Pulido visual tras revisión del propietario: pistas de 40 px en escritorio (52 px en móvil), distancias más contenidas en escritorio y Open in Spotify exclusivamente en los tres puntos. Los paneles de acciones móviles ocupan todo el ancho y se unen al borde inferior con radio superior moderado; controles de al menos 44 px, textos legibles y cierre/teclado/área segura sin cambios. La ventana de lectura completa de reseñas conserva su tamaño.

- Jerarquía de la ficha: encabezados en negrita, canciones en gris claro de peso normal y artistas en gris con acento al interactuar. Acciones de 44 px, diálogos de acción de hasta 416 px con 36 px de margen interior por lado en escritorio y cierre visual reducido sin perder superficie táctil.
- Navegación móvil global: barra flotante azul translúcida con desenfoque, cinco SVG de 22 px en una fila de 48 px y 12 px sobre el área segura. Los nombres se conservan como etiquetas accesibles, sin texto visible.
