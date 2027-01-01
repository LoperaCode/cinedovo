const { createHmac, timingSafeEqual } = require("node:crypto");

const SUPABASE_TABLE_URL = "/rest/v1/cinedovo_movies";
const SUPABASE_MATCHES_URL = "/rest/v1/cinedovo_tmdb_matches";
const MAX_TITLE_LENGTH = 120;

function sendJson(response, status, body) {
    return response.status(status).json(body);
}

function getSupabaseConfig() {
    const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
        return null;
    }
    return { url, key };
}

async function supabaseRequest(config, path, options = {}) {
    const response = await fetch(`${config.url}${path}`, {
        ...options,
        headers: {
            apikey: config.key,
            Authorization: `Bearer ${config.key}`,
            "Content-Type": "application/json",
            ...options.headers
        }
    });
    const text = await response.text();
    let data;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        throw new Error("Supabase devolvió una respuesta no válida.");
    }
    if (!response.ok) {
        const error = new Error(data?.message || "Supabase no pudo completar la solicitud.");
        error.status = response.status;
        error.code = data?.code;
        throw error;
    }
    return data;
}

function verifyPassword(supplied, expected) {
    if (typeof supplied !== "string" || supplied.length !== expected.length) {
        return false;
    }
    return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

function normalizeTitleKey(title) {
    return title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function getClientIpHash(request, secret) {
    const forwardedFor = request.headers["x-forwarded-for"];
    const clientIp = typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : "unknown";
    return createHmac("sha256", secret).update(clientIp).digest("hex");
}

async function registerFailedAttempt(config, request, secret) {
    const ipHash = getClientIpHash(request, secret);
    const result = await supabaseRequest(config, "/rest/v1/rpc/cinedovo_consume_add_attempt", {
        method: "POST",
        body: JSON.stringify({ p_ip_hash: ipHash })
    });
    return result === true;
}

module.exports = async function handler(request, response) {
    if (!["GET", "POST", "PATCH"].includes(request.method)) {
        response.setHeader("Allow", "GET, POST, PATCH");
        return sendJson(response, 405, { error: "Método no permitido." });
    }

    const config = getSupabaseConfig();
    if (!config) {
        return sendJson(response, 503, { error: "Falta configurar Supabase en las variables de entorno de Vercel." });
    }

    if (request.method === "GET") {
        try {
            const [movies, matches] = await Promise.all([
                supabaseRequest(config, `${SUPABASE_TABLE_URL}?select=id,title&order=created_at.desc`),
                supabaseRequest(config, `${SUPABASE_MATCHES_URL}?select=movie_key,tmdb_id,search_query`)
            ]);
            return sendJson(response, 200, { movies, matches });
        } catch (error) {
            console.error("No se pudo cargar la cartelera compartida de Supabase:", error);
            return sendJson(response, 502, { error: "No se pudo cargar la cartelera compartida." });
        }
    }

    let body;
    try {
        body = typeof request.body === "string" ? JSON.parse(request.body) : request.body;
    } catch {
        return sendJson(response, 400, { error: "El formulario no contiene datos válidos." });
    }
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title || title.length > MAX_TITLE_LENGTH) {
        return sendJson(response, 400, { error: "Escribe un título de hasta 120 caracteres." });
    }
    const isTmdbMatch = request.method === "PATCH" && body?.action === "tmdb-match";
    if (isTmdbMatch && (typeof body?.tmdbId !== "string" || !/^[1-9]\d*$/.test(body.tmdbId))) {
        return sendJson(response, 400, { error: "La película seleccionada de TMDb no es válida." });
    }
    const searchQuery = typeof body?.query === "string" ? body.query.trim() : "";
    if (isTmdbMatch && (!searchQuery || searchQuery.length > MAX_TITLE_LENGTH)) {
        return sendJson(response, 400, { error: "La búsqueda de TMDb debe tener entre 1 y 120 caracteres." });
    }
    if (request.method === "PATCH" && !isTmdbMatch && (typeof body?.id !== "string" || !/^\d+$/.test(body.id))) {
        return sendJson(response, 400, { error: "La película que quieres editar no es válida." });
    }

    const expectedPassword = process.env.CINEDOVO_ADD_PASSWORD;
    if (!expectedPassword) {
        return sendJson(response, 503, { error: "Falta configurar la clave para añadir películas en Vercel." });
    }

    if (!verifyPassword(body?.password, expectedPassword)) {
        try {
            const allowed = await registerFailedAttempt(config, request, config.key);
            if (!allowed) {
                return sendJson(response, 429, { error: "Demasiados intentos. Espera 15 minutos antes de volver a probar." });
            }
        } catch (error) {
            console.error("No se pudo comprobar el límite de intentos en Supabase:", error);
            return sendJson(response, 503, { error: "No se pudo validar el intento. Prueba más tarde." });
        }
        return sendJson(response, 401, { error: "La clave no es correcta." });
    }

    try {
        if (isTmdbMatch) {
            const result = await supabaseRequest(config, "/rest/v1/rpc/cinedovo_set_tmdb_match", {
                method: "POST",
                headers: { Prefer: "return=representation" },
                body: JSON.stringify({
                    p_movie_key: normalizeTitleKey(title),
                    p_tmdb_id: body.tmdbId,
                    p_search_query: searchQuery
                })
            });
            const match = Array.isArray(result) ? result[0] : result;
            if (!match?.movie_key || !match?.tmdb_id || !match?.search_query) {
                return sendJson(response, 502, { error: "No se pudo guardar la coincidencia de TMDb." });
            }
            return sendJson(response, 200, { match });
        }

        const isEdit = request.method === "PATCH";
        const result = await supabaseRequest(config, `/rest/v1/rpc/${isEdit ? "cinedovo_update_movie" : "cinedovo_add_movie"}`, {
            method: "POST",
            headers: { Prefer: "return=representation" },
            body: JSON.stringify(isEdit ? { p_id: body.id, p_title: title } : { p_title: title })
        });
        const movie = Array.isArray(result) ? result[0] : result;
        if (!movie?.title) {
            return sendJson(response, isEdit ? 404 : 409, {
                error: isEdit ? "No se encontró esa película en la cartelera compartida." : "Esa película ya está en la cartelera compartida."
            });
        }
        return sendJson(response, isEdit ? 200 : 201, { movie });
    } catch (error) {
        if (isTmdbMatch && (error.status === 404 || ["PGRST202", "PGRST205", "42P01"].includes(error.code))) {
            return sendJson(response, 503, { error: "Falta ejecutar el setup.sql actualizado en Supabase para habilitar las coincidencias de TMDb." });
        }
        if (isTmdbMatch && [401, 403].includes(error.status)) {
            return sendJson(response, 503, { error: "Supabase rechazó la clave del servidor. Comprueba SUPABASE_SECRET_KEY en Vercel." });
        }
        if (error.status === 409 && !isTmdbMatch) {
            return sendJson(response, 409, { error: "Ya hay una película con ese título en la cartelera compartida." });
        }
        const changeDescription = isTmdbMatch ? "la coincidencia de TMDb" : "el cambio de película";
        const publicError = isTmdbMatch
            ? "No se pudo guardar la coincidencia de TMDb en la cartelera compartida."
            : "No se pudo guardar el cambio en la cartelera compartida.";
        console.error(`No se pudo guardar ${changeDescription} en Supabase:`, error);
        return sendJson(response, 502, { error: publicError });
    }
};
