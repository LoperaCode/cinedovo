# Configuración de Supabase para Cinedovo

1. Crea un proyecto en Supabase y abre **SQL Editor**.
2. Ejecuta el contenido completo de [`setup.sql`](./setup.sql). Esto crea las tablas compartidas de películas, coincidencias TMDb, estados de visionado y puntuaciones; bloquea el acceso directo desde el navegador; activa un límite de cinco claves incorrectas por IP cada 15 minutos; y configura las operaciones del servidor.
3. Para encontrar la URL, en **Connect** elige la pestaña **Framework** y selecciona cualquier framework (o **Other**, si aparece). Copia el valor `SUPABASE_URL` del ejemplo; tiene formato `https://<project-ref>.supabase.co`. También puedes obtener `<project-ref>` de la dirección del dashboard, en `/project/<project-ref>`. No uses la pestaña **Direct**, que muestra conexión SQL a la base de datos. Para la clave del servidor, ve a **Project Settings → API Keys → Secret keys** y copia una clave `sb_secret_...`. No uses la **Publishable key** en el servidor y no compartas ni publiques la Secret key.
4. En Vercel, abre **Project → Settings → Environment Variables** y añade estas variables para el entorno Production:
   - `SUPABASE_URL`: el Project URL.
   - `SUPABASE_SECRET_KEY`: la Secret key `sb_secret_...`.
   - `CINEDOVO_ADD_PASSWORD`: `dovodovo` (o cámbiala por otra frase que prefieras).
5. Guarda los cambios y vuelve a desplegar. La clave compartida se verifica en `/api/movies`; no se incluye en el JavaScript público.

Las películas nuevas, las películas vistas y las notas se comparten con todas las personas que visiten la aplicación. Marcar una película como vista o guardar una nota pide la misma clave compartida. Cada persona (Esther y Álex) puede escribir una nota entre 1 y 10 con hasta dos decimales; se acepta coma o punto decimal (por ejemplo, `8,25`). En el filtro **Vistas** se muestran las medias de cada persona con dos decimales; las películas vistas sin nota no entran en la media correspondiente.

Si este navegador tenía películas vistas guardadas localmente de una versión anterior, la aplicación las conserva y las importa a Supabase al guardar el primer cambio autenticado (marcar una película o guardar una nota). Para que los cambios se reflejen en todos los dispositivos, ejecuta el `setup.sql` actualizado antes de desplegar la nueva versión.

El botón **Editar título** aparece en las películas añadidas a la cartelera compartida y solicita la misma clave. Si ya habías ejecutado una versión anterior del SQL, vuelve a ejecutar el `setup.sql` actualizado para crear la función de edición; no hace falta borrar la tabla ni los datos.

Desde la ficha de una película puedes elegir **Elegir otra película de TMDb**, buscar por otro título y seleccionar el resultado correcto por nombre y año. La selección se guarda en Supabase para toda la cartelera y solicita la misma clave. Si ya tienes Supabase configurado, vuelve a ejecutar el `setup.sql` actualizado para crear la tabla de coincidencias.

Si aparece **“Falta configurar Supabase en las variables de entorno de Vercel”**, verifica que existan `SUPABASE_URL` y `SUPABASE_SECRET_KEY` con esos nombres exactos (sin prefijo `VITE_`), asignadas al entorno donde estás probando. Después crea un nuevo deployment; los cambios en variables no se aplican a deployments anteriores.

Si aparece **“No se pudo guardar la coincidencia de TMDb”**, ejecuta de nuevo el `setup.sql` actualizado en el proyecto Supabase para reemplazar la función de guardado y vuelve a desplegar en Vercel. Si persiste, revisa el registro de la función `/api/movies` en Vercel; no compartas valores de claves.
