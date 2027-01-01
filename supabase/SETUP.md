# Configuración de Supabase para Cinedovo

1. Crea un proyecto en Supabase y abre **SQL Editor**.
2. Ejecuta el contenido de [`setup.sql`](./setup.sql). Esto crea las tablas compartidas de películas y de coincidencias de TMDb, bloquea el acceso directo desde el navegador, activa un límite de cinco claves incorrectas por IP cada 15 minutos y configura las operaciones para añadir, editar y corregir fichas.
3. Para encontrar la URL, en **Connect** elige la pestaña **Framework** y selecciona cualquier framework (o **Other**, si aparece). Copia el valor `SUPABASE_URL` del ejemplo; tiene formato `https://<project-ref>.supabase.co`. También puedes obtener `<project-ref>` de la dirección del dashboard, en `/project/<project-ref>`. No uses la pestaña **Direct**, que muestra conexión SQL a la base de datos. Para la clave del servidor, ve a **Project Settings → API Keys → Secret keys** y copia una clave `sb_secret_...`. No uses la **Publishable key** en el servidor y no compartas ni publiques la Secret key.
4. En Vercel, abre **Project → Settings → Environment Variables** y añade estas variables para el entorno Production:
   - `SUPABASE_URL`: el Project URL.
   - `SUPABASE_SECRET_KEY`: la Secret key `sb_secret_...`.
   - `CINEDOVO_ADD_PASSWORD`: `dovodovo` (o cámbiala por otra frase que prefieras).
5. Guarda los cambios y vuelve a desplegar. La clave compartida se verifica en `/api/movies`; no se incluye en el JavaScript público.

Las películas nuevas se guardan en la tabla compartida y aparecen para todas las personas que visiten la aplicación. El estado de películas vistas sigue guardándose localmente en cada navegador.

El botón **Editar título** aparece en las películas añadidas a la cartelera compartida y solicita la misma clave. Si ya habías ejecutado una versión anterior del SQL, vuelve a ejecutar el `setup.sql` actualizado para crear la función de edición; no hace falta borrar la tabla ni los datos.

Desde la ficha de una película puedes elegir **Elegir otra película de TMDb**, buscar por otro título y seleccionar el resultado correcto por nombre y año. La selección se guarda en Supabase para toda la cartelera y solicita la misma clave. Si ya tienes Supabase configurado, vuelve a ejecutar el `setup.sql` actualizado para crear la tabla de coincidencias.

Si aparece **“Falta configurar Supabase en las variables de entorno de Vercel”**, verifica que existan `SUPABASE_URL` y `SUPABASE_SECRET_KEY` con esos nombres exactos (sin prefijo `VITE_`), asignadas al entorno donde estás probando. Después crea un nuevo deployment; los cambios en variables no se aplican a deployments anteriores.

Si aparece **“No se pudo guardar la coincidencia de TMDb”**, ejecuta de nuevo el `setup.sql` actualizado en el proyecto Supabase para reemplazar la función de guardado y vuelve a desplegar en Vercel. Si persiste, revisa el registro de la función `/api/movies` en Vercel; no compartas valores de claves.
