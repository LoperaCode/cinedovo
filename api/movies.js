const { createHmac, timingSafeEqual } = require("node:crypto");

const SUPABASE_TABLE_URL = "/rest/v1/cinedovo_movies";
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
            const movies = await supabaseRequest(config, `${SUPABASE_TABLE_URL}?select=id,title&order=created_at.desc`);
            return sendJson(response, 200, { movies });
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
    if (request.method === "PATCH" && (typeof body?.id !== "string" || !/^\d+$/.test(body.id))) {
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
        if (error.status === 409) {
            return sendJson(response, 409, { error: "Ya hay una película con ese título en la cartelera compartida." });
        }
        console.error("No se pudo guardar el cambio de película en Supabase:", error);
        return sendJson(response, 502, { error: "No se pudo guardar el cambio en la cartelera compartida." });
    }
};
