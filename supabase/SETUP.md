# Configuración de Supabase para Cinedovo

1. Crea un proyecto en Supabase y abre **SQL Editor**.
2. Ejecuta el contenido de [`setup.sql`](./setup.sql). Esto crea la tabla compartida, bloquea el acceso directo desde el navegador y activa un límite de cinco claves incorrectas por IP cada 15 minutos.
3. En **Project Settings → API** copia el **Project URL** y la clave **service_role**. No compartas ni publiques la clave `service_role`.
4. En Vercel, abre **Project → Settings → Environment Variables** y añade estas variables para el entorno Production:
   - `SUPABASE_URL`: el Project URL.
   - `SUPABASE_SERVICE_ROLE_KEY`: la clave `service_role`.
   - `CINEDOVO_ADD_PASSWORD`: `dovodovo` (o cámbiala por otra frase que prefieras).
5. Guarda los cambios y vuelve a desplegar. La clave compartida se verifica en `/api/movies`; no se incluye en el JavaScript público.

Las películas nuevas se guardan en la tabla compartida y aparecen para todas las personas que visiten la aplicación. El estado de películas vistas sigue guardándose localmente en cada navegador.
