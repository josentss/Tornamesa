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

## Notas del perfil (pulido)

- **Una sola cabecera.** Identidad y los tres contadores (This Year, This Month, To Listen) forman un único bloque a todo el ancho. En escritorio es un panel con borde, como los del Yearly Top; en móvil sigue plano. La biografía y los enlaces van bajo el nombre y las acciones quedan solas a la derecha.
- **Contadores.** En escritorio son tres columnas iguales con números grandes alineados a la izquierda. Ya no hay una tarjeta de contadores suelta en la columna lateral.
- **Columnas debajo de la cabecera.** A la izquierda, favoritos (tres carátulas que llenan la columna) y pestañas. A la derecha, Monthly Top y notas. Las dos arrancan a la misma altura.
- **Un solo borde.** Cabecera, paneles laterales, Activity y Lists usan `border-[#2a3645]`.
- **Gráfico de notas.** Lenguaje del Yearly Top: barras tenues y la nota más repetida en celeste, con la línea «N rated · Most given: X». Los ejes salen de `ratingTicks` (`src/lib/profileFormat.js`), que da valores redondos y evita que dos etiquetas se pisen. Las barras funcionan con teclado.
- **Activity.** Cada fila muestra el día en que se registró el disco (`formatActivityDay`), leído del texto sin convertir zonas horarias.
- El esqueleto de carga (`ProfileSkeleton`) copia esta forma.
