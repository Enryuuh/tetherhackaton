# Guía paso a paso: cómo poner a funcionar Previene Quilla

Esta guía explica, desde cero, qué hace falta para correr el prototipo y cada una de sus partes. **Solo los pasos 1 a 4 son obligatorios**: con ellos la app funciona completa con el sample oficial del reto. Los pasos 5 a 8 encienden piezas opcionales (IA local, cuentas reales, API REST y publicación).

Probado el 10 de diciembre de 2026 en Windows 11 con Node 26 y Python 3.12, desde una copia limpia de este proyecto: `npm ci`, 133 tests y build sin errores.

---

## Resumen: qué se necesita

| Pieza | ¿Obligatoria? | Qué hace falta | Sin ella… |
|---|---|---|---|
| **App web** (mapa, ranking, plan, consulta ciudadana, funcionario de campo) | Sí | Node.js 22.12 o superior | — |
| **IA local QVAC** (asistente de planeación y chat de campo `✦ QVAC`) | No | `@qvac/cli`, unos 2,5 GB libres para el modelo y una GPU con Vulkan (sirve la integrada) | El asistente explica cómo encenderla y el chat de campo usa respuestas fijas |
| **Supabase** (cuentas de funcionario, hogares, visitas, citas y auditoría) | No | Archivo `.env.local` con la clave **publicable** | Se entra con «Entrar como funcionario de prueba» y todo funciona con los datos del sample |
| **API REST FastAPI** (`api/`) | No | Python 3.11 o superior | La app no la necesita: es para integrar otros sistemas |
| **Publicación en Vercel** | No | Cuenta de Vercel y el repo en GitHub | Se usa en local |

---

## 1. Descomprimir el proyecto

Descomprime `proyecto.zip`. Se crea la carpeta `proyecto/`. Abre una terminal (PowerShell en Windows; Terminal en macOS o Linux) **dentro de esa carpeta**:

```powershell
cd ruta\a\proyecto
```

## 2. Instalar Node.js

1. Descarga la versión **LTS** desde <https://nodejs.org> e instálala con las opciones por defecto.
2. Cierra y vuelve a abrir la terminal.
3. Comprueba la versión. Debe ser **22.12 o mayor**:

```powershell
node -v
npm -v
```

## 3. Instalar las dependencias

```powershell
npm install
```

Tarda menos de un minuto y crea la carpeta `node_modules/`. No pide claves ni cuentas.

## 4. Abrir la app

```powershell
npm run dev
```

Abre <http://localhost:5173> en el navegador (Chrome o Edge) y pulsa **«Entrar como funcionario de prueba»**. Deja la terminal abierta mientras uses la app; para detenerla, `Ctrl + C`.

### Las tres vistas

| Vista | Dirección | Para quién |
|---|---|---|
| **Planeación del riesgo** | <http://localhost:5173> | Equipo de prevención: mapa, ranking de zonas, presupuesto y «Ejecutar plan» |
| **Funcionario de campo** | pestaña del encabezado o <http://localhost:5173/?vista=campo> | Agenda de visitas por inmueble o por zona, con el canal sugerido y el chat simulado con la familia |
| **Consulta ciudadana** | <http://localhost:5173/consulta> | Cualquier persona, sin cuenta: riesgo de su barrio, qué hacer y números de emergencia |

### Recorrido de prueba (2 minutos)

1. En el menú izquierdo, **1 · Presupuesto**: mueve el control o pulsa 25 %, 50 % o 100 %.
2. Pulsa **▶ Ejecutar plan**. Arriba a la izquierda se ve «Qué mejoró» (críticos antes → después).
3. En **4 · Orden de atención**, haz clic en la primera zona: el panel muestra **«Qué se hizo en esta zona»**.
4. Pestaña **Inmuebles** → clic en un inmueble → **«Ver detalle del puntaje»** muestra la fórmula y **«Ficha técnica (PDF)»** la imprime.
5. Encabezado → **Funcionario de campo** → elige un inmueble → **Agendar** para ver el chat simulado.
6. Abre <http://localhost:5173/consulta> y busca un barrio.

El botón con la luna (o el sol) cambia entre tema claro y oscuro. El selector **Sample / Barranquilla** cambia entre el sample oficial del reto y los datos reales de la ciudad.

---

## 5. (Opcional) Encender la IA local con QVAC

La IA corre **en el mismo computador**, sin internet ni nube. No calcula nada: recibe las cifras del modelo por herramientas y las explica o redacta. Detalle técnico en [`docs/qvac.md`](docs/qvac.md).

1. Instala la herramienta (una sola vez):

```powershell
npm install -g @qvac/cli
```

2. En una **segunda terminal**, dentro de `proyecto/`:

```powershell
npm run ia
```

   La primera vez descarga el modelo Qwen3 4B (unos 2,5 GB) por la red P2P de QVAC; después carga en menos de un minuto. Espera a que diga que escucha en `127.0.0.1:11435`.

3. Comprueba que responde (en otra terminal). Debe aparecer `asistente`:

```powershell
curl.exe http://127.0.0.1:11435/v1/models
```

4. Con `npm run dev` corriendo en la primera terminal, la IA aparece en:
   - **Planeación** → botón **✦ Asistente IA local** (abajo a la derecha). Prueba: «¿Cuáles son las 5 zonas prioritarias?».
   - **Funcionario de campo** → **Agendar** → en el chat aparece la insignia **✦ QVAC** y el bot redacta las respuestas a la familia.

La primera respuesta tarda más mientras el modelo se calienta. Si el equipo va justo de memoria, `qvac/qvac.config.json` trae un modelo más liviano (`asistente-ligero`, Qwen3 1.7B). Guía rápida para el día de la demo: [`docs/INICIAR-IA.md`](docs/INICIAR-IA.md).

---

## 6. (Opcional) Conectar Supabase: cuentas reales y datos protegidos

Sin este paso la app funciona igual en modo demo. Con él, un funcionario con cuenta ve los hogares (protegidos por la Ley 1581), registra visitas y citas, y cada envío de alerta queda auditado.

1. Copia la plantilla de variables:

```powershell
Copy-Item .env.example .env.local
```

2. Abre `.env.local` y pega en `VITE_SUPABASE_PUBLISHABLE_KEY` la clave **publicable** (`sb_publishable_…`) del proyecto de Supabase. La URL ya viene puesta.
3. Reinicia la app (`Ctrl + C` y otra vez `npm run dev`).

**Usar un proyecto de Supabase propio** (en vez del del equipo):

1. Crea un proyecto en <https://supabase.com>.
2. En **SQL Editor**, pega y ejecuta todo el contenido de [`supabase/instalar.sql`](supabase/instalar.sql). Crea las tablas con seguridad por filas (RLS) y carga los 1.220 hogares del sample.
3. En **Authentication → Users**, crea el usuario del funcionario (correo y contraseña).
4. Autorízalo como funcionario en el SQL Editor:

```sql
insert into public.funcionarios (user_id)
select id from auth.users where email = 'correo@entidad.gov.co';
```

5. Pon la URL y la clave publicable de **ese** proyecto en `.env.local`.

> **Nunca** pongas en `.env.local`, en el código ni en Vercel la clave secreta (`sb_secret_…`) ni la contraseña de la base de datos. En el navegador solo va la clave publicable; la protección la dan las políticas RLS.

---

## 7. (Opcional) API REST con FastAPI

Para integrar Previene Quilla con otros sistemas (catastro, SISBÉN, atención de emergencias). La app web no la necesita.

1. Instala Python 3.11 o superior desde <https://www.python.org> (marca «Add Python to PATH»).
2. Dentro de `proyecto/`:

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r api/requirements.txt
uvicorn api.main:app --reload --port 8000
```

   En macOS o Linux, activa el entorno con `source .venv/bin/activate`.

3. Abre <http://localhost:8000/docs>: es la documentación interactiva (Swagger) con todos los endpoints (`/api/v1/zonas`, `/api/v1/indicadores`, `/api/v1/inmuebles`, `/api/v1/campo/*`, `/api/v1/alertas/*`). El estado del servicio está en <http://localhost:8000/health>.

La API usa las mismas variables de Supabase de `.env.local`. Sin sesión, las citas funcionan en modo demo en memoria. Más detalle en [`api/README.md`](api/README.md) y en [`docs/integracion.md`](docs/integracion.md).

---

## 8. (Opcional) Publicar en Vercel

La app es un sitio estático: Vercel ejecuta `npm run build` y sirve la carpeta `dist/`. La configuración ya está en `vercel.json`. Pasos completos (variables, dominio en Supabase y cómo usar la IA con la app publicada) en [`docs/DESPLIEGUE-VERCEL.md`](docs/DESPLIEGUE-VERCEL.md).

---

## Comandos útiles

| Comando | Qué hace |
|---|---|
| `npm run dev` | Abre la app en modo desarrollo en <http://localhost:5173> |
| `npm test` | Corre los 133 tests (modelo, limpieza del sample, plan, costos, alertas, privacidad) |
| `npm run build` | Compila la versión de producción en `dist/` |
| `npm run preview` | Sirve la versión compilada en <http://localhost:4173> |
| `npm run entregables` | Regenera los CSV de resultados y del plan en `docs/entregables/` y la semilla de Supabase |
| `npm run ia` | Enciende la IA local QVAC en el puerto 11435 |
| `npm run ia:compartir` / `npm run ia:conectar -- <llave>` | Comparte la IA con otro equipo por Holesail (P2P); requiere `npm install -g holesail` |

## Problemas frecuentes

| Síntoma | Solución |
|---|---|
| `npm` no se reconoce | Node no quedó en el PATH: reinstálalo y abre una terminal nueva |
| Error de versión al instalar o compilar | Actualiza Node a 22.12 o superior (`node -v`) |
| El puerto 5173 está ocupado | Vite usa el siguiente libre (5174…): mira la dirección que imprime la terminal |
| El asistente dice que la IA está apagada | Falta `npm run ia` en otra terminal, o aún está cargando el modelo (paso 5) |
| El navegador pide permiso para «acceder a la red local» | Acéptalo: es la app hablando con la IA en tu propio equipo |
| No puedo iniciar sesión con correo | Sin `.env.local` solo funciona «Entrar como funcionario de prueba»; con cuenta, revisa que el usuario esté en `funcionarios` (paso 6) |
| El mapa sale en blanco | El fondo del mapa (CARTO) necesita internet; los datos y el ranking funcionan igual |

## Datos y privacidad

- `public/data/reto/` tiene el sample oficial del reto, sin modificar; la app lo limpia al abrir (5 duplicados, 3 coordenadas invertidas, 6 barrios en mayúsculas y 37 vacíos).
- `data/privado/hogares.csv` tiene las filas por hogar del sample (sintéticas, con teléfonos enmascarados). Solo lo usan los tests y el generador de la semilla de Supabase; **la app nunca lo publica**. Lo público es `public/data/reto/hogares_resumen.csv`, agregado por inmueble.
- La consulta ciudadana muestra solo agregados por barrio, sin direcciones ni datos personales.
