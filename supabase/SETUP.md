# Configuración de Supabase para Cinedovo

1. Crea un proyecto en Supabase y abre **SQL Editor**.
2. Ejecuta el contenido de [`setup.sql`](./setup.sql). Esto crea la tabla compartida, bloquea el acceso directo desde el navegador y activa un límite de cinco claves incorrectas por IP cada 15 minutos.
3. Para encontrar la URL, en **Connect** elige la pestaña **Framework** y selecciona cualquier framework (o **Other**, si aparece). Copia el valor `SUPABASE_URL` del ejemplo; tiene formato `https://<project-ref>.supabase.co`. También puedes obtener `<project-ref>` de la dirección del dashboard, en `/project/<project-ref>`. No uses la pestaña **Direct**, que muestra conexión SQL a la base de datos. Para la clave del servidor, ve a **Project Settings → API Keys → Secret keys** y copia una clave `sb_secret_...`. No uses la **Publishable key** en el servidor y no compartas ni publiques la Secret key.
4. En Vercel, abre **Project → Settings → Environment Variables** y añade estas variables para el entorno Production:
   - `SUPABASE_URL`: el Project URL.
   - `SUPABASE_SECRET_KEY`: la Secret key `sb_secret_...`.
   - `CINEDOVO_ADD_PASSWORD`: `dovodovo` (o cámbiala por otra frase que prefieras).
5. Guarda los cambios y vuelve a desplegar. La clave compartida se verifica en `/api/movies`; no se incluye en el JavaScript público.

Las películas nuevas se guardan en la tabla compartida y aparecen para todas las personas que visiten la aplicación. El estado de películas vistas sigue guardándose localmente en cada navegador.
