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
| 3 | Búsqueda (filtro, «+», conservar resultados), álbum y artista | Pendiente |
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
