# Publicar Previene Quilla en Vercel

La app es un sitio estático (Vite): Vercel solo corre `npm run build` y sirve `dist/`. La configuración ya está en [`vercel.json`](../vercel.json): build, carpeta de salida y la regla que hace que `/consulta` y cualquier otra ruta abran la app.

Probado el 10 de diciembre de 2026 desde un clon limpio del repo: `npm ci` + `npm run build` compilan sin errores y pasan los 133 tests. El sitio pesa unos 13 MB y no incluye datos por hogar (solo `hogares_resumen.csv`, agregado por inmueble).

## 1. Crear el proyecto (una sola vez)

1. Entra a <https://vercel.com/new> con la cuenta del equipo e importa el repositorio de GitHub.
2. Vercel detecta **Vite** solo. Deja:
   - **Root Directory:** la raíz del repo.
   - **Build Command:** `npm run build` · **Output Directory:** `dist` (ya vienen de `vercel.json`).
   - **Node.js:** 22 o superior (Settings → Build and Deployment → Node.js Version).
3. **Variables de entorno** (Settings → Environment Variables, para Production y Preview):

| Variable | Valor |
|---|---|
| `VITE_SUPABASE_URL` | `https://miclpsqgufsnvmuoqtzk.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | la clave `sb_publishable_…` (la misma de tu `.env.local`) |

   Solo la clave **publicable**. Nunca la clave secreta (`sb_secret_…`) ni la contraseña de la base de datos.
4. **Deploy.** Desde ahí, cada push a `main` se publica solo.

Sin las variables de Supabase la app también funciona: usa los datos estáticos y el acceso «Entrar como funcionario de prueba».

## 2. Supabase: autorizar el dominio

En el panel de Supabase → Authentication → URL Configuration, pon la URL de Vercel (por ejemplo `https://previene-quilla.vercel.app`) en **Site URL** y en **Redirect URLs**. El inicio de sesión con correo y contraseña funciona igual sin esto, pero así quedan bien los enlaces de recuperación de contraseña.

## 3. La IA (QVAC) con la app publicada

QVAC corre en el portátil, no en Vercel. La app publicada le habla a `http://127.0.0.1:11435` **del equipo que abre la página**. Para usarla desde la URL de Vercel en el portátil de la demo:

```powershell
qvac serve --openai -c qvac/qvac.config.json -p 11435 --cors-origin http://localhost:5173 --cors-origin https://previene-quilla.vercel.app
```

(cambia la URL por la que te dé Vercel). Chrome y Edge pueden pedir permiso para que la página acceda a la red local: acéptalo.

En cualquier otro equipo (el celular del jurado, por ejemplo), la app funciona completa sin la IA: el asistente explica cómo encenderla y el chat de campo usa respuestas fijas.

**Para la demo en vivo con IA, lo más seguro es `npm run dev` en el portátil** (ver [INICIAR-IA.md](INICIAR-IA.md)) y dejar la URL de Vercel para que el jurado abra `/consulta` desde el celular.

## 4. Comprobar después de publicar

- `https://<tu-dominio>/` → pantalla de acceso → «Entrar como funcionario de prueba» → mapa, ranking y «▶ Ejecutar plan».
- `https://<tu-dominio>/consulta` → elegir un barrio → recomendaciones y números de emergencia.
- Recargar la página estando en `/consulta` (debe seguir abriendo, no un 404).
- Abrir la URL desde el celular.
