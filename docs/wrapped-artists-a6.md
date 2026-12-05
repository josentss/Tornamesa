# A6 · Fotos de artista en los flyers

- **Anual:** la tarjeta "Top five artists" muestra la foto de cada artista y el resumen la del artista principal. El resto no cambia.
- **Mensual:** en la ventana de Wrapped se elige "Albums" o "Artists" (mes completo o semana). Los artistas suman las escuchas de sus álbumes, con el mismo criterio que el anual (artista principal). El número uno muestra hasta cuatro portadas de sus discos más escuchados en el periodo.
- **De dónde sale la foto:** del enlace guardado en `artists`, localizado por los créditos de los álbumes escuchados, nunca solo por nombre. Sin foto se muestra la inicial.
- **Spotify:** solo cuando el propietario genera su flyer y falta la foto o pasaron 15 días. Comparte caché y cupo con la página de artista (4 llamadas cada 30 s); si faltan créditos, consulta un álbum por artista. Lo que no entre en una generación se pide de nuevo solo: el flyer mensual reintenta hasta tres veces, cada 31 s, con la ventana abierta. El anual se completa al volver a generarlo. Otras personas que ven la tarjeta anual solo reciben lo guardado.
- Las fotos van en círculo (los discos siguen cuadrados): llenan la forma sin estirarse, con un recorte centrado que conserva la parte alta. Las guías de Spotify piden no recortar sus imágenes; es una decisión del propietario. Nada se dibuja encima. No se guardan archivos (solo enlaces).
- **Atribución:** por decisión del propietario se retiró el logo de Spotify de las páginas de artista. Las guías de marca de Spotify indican que el contenido se atribuya con su logo; queda como riesgo a revisar antes de pedir ampliación de cuota.
- Sin SQL.
