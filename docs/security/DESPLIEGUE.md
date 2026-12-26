# Seguridad primaria: orden de despliegue

1. Hacer un respaldo de la base.
2. Ejecutar `snapshot-rollback.sql` en el SQL Editor y guardar el resultado.
   Si aparece `ALTER TABLE public.user_connections DISABLE ROW LEVEL SECURITY`
   junto con permisos para `anon`, los `refresh_token` eran legibles: revocarlos.
3. Aplicar `supabase/migrations/20261226_02_delete_account.sql`.
4. En Vercel usar Node 22 o 24. Probar la rama en un Preview y publicar en producción.
5. **Justo después**, en Supabase → Authentication → Attack Protection, activar
   Captcha (Turnstile) con la clave secreta. No activarlo antes: el código
   anterior no envía el token y nadie podría entrar.
6. Probar registro, acceso, recuperar contraseña, ver correo y cambiar
   contraseña en Ajustes.
7. Aplicar `supabase/migrations/20261226_01_close_public_data_api.sql` y
   ejecutar las consultas de verificación del final del archivo.
8. Con una cuenta de prueba: registrar un disco, ver el top, borrar la cuenta.
9. Eliminar `TURNSTILE_SECRET_KEY` de Vercel.

## Si hay que volver atrás

- Código: desactivar primero el Captcha en Supabase y después revertir.
- Permisos: ejecutar el resultado guardado en el paso 2.

Las pestañas abiertas antes del cambio deben recargarse para iniciar sesión.
