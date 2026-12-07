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
