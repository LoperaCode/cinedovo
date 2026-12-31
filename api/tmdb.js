const movies = require("../movies.js");

const TMDB_API_URL = "https://api.themoviedb.org/3";
const DATA_CACHE = "public, s-maxage=86400, stale-while-revalidate=604800";

function normalize(text) {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function sendJson(response, body, status = 200, cacheControl = "no-store") {
    response.setHeader("Cache-Control", cacheControl);
    return response.status(status).json(body);
}

function isCatalogTitle(title) {
    return movies.some((movie) => normalize(movie) === normalize(title));
}

async function requestTmdb(path, parameters, token) {
    const url = new URL(`${TMDB_API_URL}${path}`);
    for (const [key, value] of Object.entries(parameters)) {
        url.searchParams.set(key, value);
    }

    const response = await fetch(url, {
        headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`
        }
    });
    const body = await response.json();

    if (!response.ok) {
        throw new Error(body.status_message || "TMDb no pudo completar la solicitud.");
    }

    return body;
}

module.exports = async function handler(request, response) {
    if (request.method !== "GET") {
        response.setHeader("Allow", "GET");
        return sendJson(response, { error: "Método no permitido." }, 405);
    }

    const { searchParams } = new URL(request.url, `https://${request.headers.host || "localhost"}`);
    const type = searchParams.get("type");
    const token = process.env.TMDB_READ_ACCESS_TOKEN;

    if (type === "health") {
        return sendJson(response, { configured: Boolean(token) });
    }

    if (!token) {
        return sendJson(response, { error: "Falta configurar TMDB_READ_ACCESS_TOKEN en Vercel." }, 503);
    }

    if (type === "search") {
        const title = searchParams.get("query")?.trim();
        if (!title || !isCatalogTitle(title)) {
            return sendJson(response, { error: "La búsqueda debe corresponder a una película del catálogo." }, 400);
        }

        try {
            const data = await requestTmdb("/search/movie", {
                query: title,
                include_adult: "false",
                language: "es-ES",
                page: "1"
            }, token);
            return sendJson(response, { results: data.results ?? [] }, 200, DATA_CACHE);
        } catch (error) {
            console.error("Error al buscar películas en TMDb:", error);
            return sendJson(response, { error: "No se pudo buscar la película en TMDb." }, 502);
        }
    }

    if (type === "details") {
        const title = searchParams.get("title")?.trim();
        const id = searchParams.get("id");
        if (!title || !isCatalogTitle(title) || !id || !/^\d+$/.test(id)) {
            return sendJson(response, { error: "La película solicitada no es válida." }, 400);
        }

        try {
            const matches = await requestTmdb("/search/movie", {
                query: title,
                include_adult: "false",
                language: "es-ES",
                page: "1"
            }, token);
            const isCatalogMatch = (matches.results ?? []).some((movie) => String(movie.id) === id);
            if (!isCatalogMatch) {
                return sendJson(response, { error: "La película no coincide con los resultados de búsqueda." }, 404);
            }

            const details = await requestTmdb(`/movie/${id}`, { language: "es-ES" }, token);
            return sendJson(response, details, 200, DATA_CACHE);
        } catch (error) {
            console.error("Error al cargar la ficha de TMDb:", error);
            return sendJson(response, { error: "No se pudo cargar la ficha de la película desde TMDb." }, 502);
        }
    }

    return sendJson(response, { error: "Tipo de consulta no válido." }, 400);
};
