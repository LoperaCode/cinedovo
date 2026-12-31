const movies = window.movieTitles;

const palettes = [
    ["#354c49", "#ede4d3"], ["#a54b36", "#f4e7d2"], ["#384766", "#e5e0cd"],
    ["#a17d4c", "#2d332b"], ["#6d3330", "#f0dcc3"], ["#445e75", "#eee5d4"],
    ["#54405f", "#efe4d5"], ["#697451", "#f4e8d1"], ["#bf6a43", "#352b25"],
    ["#596b6b", "#f2e7d3"], ["#b58a5b", "#332d29"], ["#89513e", "#f0e4d1"],
    ["#40556b", "#efe3ce"], ["#54474b", "#e8d8bf"], ["#85704f", "#302d28"],
    ["#527066", "#f3e9d5"], ["#a14436", "#f3dfc6"], ["#525b44", "#ede4ce"],
    ["#4d5b6e", "#f3e6ce"], ["#b07e49", "#302a25"], ["#626d7d", "#f0e5d2"],
    ["#495d4e", "#f1e7d3"], ["#6e4645", "#eddfca"], ["#718276", "#f0e4ce"],
    ["#8e5942", "#f1e5d0"], ["#4c6470", "#f2e4cc"], ["#77614a", "#f2e4ce"],
    ["#4d3834", "#ead9c3"], ["#656166", "#e9e1d2"], ["#9a724b", "#302b26"]
];

const storageKey = "mi-cinemateca-2026-vistas";
const grid = document.querySelector("#movie-grid");
const count = document.querySelector("#result-count");
const searchInput = document.querySelector("#search-input");
const filterButtons = [...document.querySelectorAll(".filter-button")];
const apiNotice = document.querySelector("#api-notice");
const movieDialog = document.querySelector("#movie-dialog");
const dialogContent = document.querySelector("#movie-dialog-content");
const watchedMovies = new Set(JSON.parse(localStorage.getItem(storageKey) || "[]"));
const movieSearches = new Map();
let activeFilter = "all";
let apiAvailable = false;

function normalize(text) {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

async function requestApi(parameters) {
    const query = new URLSearchParams(parameters);
    const response = await fetch(`/api/tmdb?${query}`);
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || "No se pudo completar la solicitud.");
    }
    return data;
}

function reportApiError(error) {
    apiNotice.textContent = `No se pudo cargar la información de TMDb: ${error.message}`;
    apiNotice.hidden = false;
    console.error("Error al cargar datos de TMDb:", error);
}

function searchMovie(title) {
    if (!movieSearches.has(title)) {
        const request = requestApi({ type: "search", query: title }).then((data) => {
            const results = Array.isArray(data.results) ? data.results : [];
            const requestedTitle = normalize(title);
            return results.find((movie) => (
                normalize(movie.title || "") === requestedTitle
                || normalize(movie.original_title || "") === requestedTitle
            )) || results[0] || null;
        });
        movieSearches.set(title, request);
    }
    return movieSearches.get(title);
}

async function loadPoster(poster, title) {
    if (poster.dataset.requested) {
        return;
    }
    poster.dataset.requested = "true";

    try {
        const movie = await searchMovie(title);
        if (!movie?.poster_path) {
            poster.querySelector(".poster-caption").textContent = "Cartel no disponible";
            return;
        }

        const image = document.createElement("img");
        image.className = "poster-image";
        image.alt = "";
        image.loading = "lazy";
        image.src = `https://image.tmdb.org/t/p/w500${movie.poster_path}`;
        image.addEventListener("error", () => {
            image.remove();
            poster.classList.remove("has-image");
            poster.querySelector(".poster-caption").textContent = "Cartel no disponible";
        }, { once: true });
        poster.prepend(image);
        poster.classList.add("has-image");
        poster.dataset.movieId = String(movie.id);
        posterObserver?.unobserve(poster);
    } catch (error) {
        poster.dataset.requested = "";
        reportApiError(error);
    }
}

const posterObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (entry.isIntersecting) {
                loadPoster(entry.target, entry.target.dataset.title);
            }
        }
    }, { rootMargin: "300px" })
    : null;

function watchPosters() {
    if (!apiAvailable) {
        return;
    }
    const posters = grid.querySelectorAll(".poster:not([data-requested])");
    posters.forEach((poster) => {
        if (posterObserver) {
            posterObserver.observe(poster);
        } else {
            loadPoster(poster, poster.dataset.title);
        }
    });
}

function render() {
    const query = normalize(searchInput.value.trim());
    const visibleMovies = movies
        .map((title, index) => ({ title, index, watched: watchedMovies.has(title) }))
        .filter(({ title, watched }) => {
            const matchesFilter = activeFilter === "all"
                || (activeFilter === "watched" && watched)
                || (activeFilter === "pending" && !watched);
            return matchesFilter && normalize(title).includes(query);
        });

    const watchedCount = watchedMovies.size;
    count.textContent = `${visibleMovies.length} ${visibleMovies.length === 1 ? "película" : "películas"} · ${watchedCount} ${watchedCount === 1 ? "vista" : "vistas"}`;
    grid.replaceChildren();

    if (visibleMovies.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "No encontramos películas con esa búsqueda.";
        grid.append(empty);
        return;
    }

    for (const { title, index, watched } of visibleMovies) {
        const card = document.createElement("article");
        card.className = `movie-card${watched ? " is-watched" : ""}`;

        const openButton = document.createElement("button");
        openButton.className = "movie-open";
        openButton.type = "button";
        openButton.setAttribute("aria-label", `Ver ficha de ${title}`);
        openButton.addEventListener("click", () => openMovieDetails(title));

        const poster = document.createElement("div");
        poster.className = "poster";
        poster.dataset.title = title;
        poster.style.setProperty("--poster", palettes[index][0]);
        poster.style.setProperty("--poster-ink", palettes[index][1]);
        poster.setAttribute("aria-hidden", "true");

        const posterTop = document.createElement("div");
        posterTop.className = "poster-top";
        const indexLabel = document.createElement("span");
        indexLabel.className = "poster-index";
        indexLabel.textContent = `Selección ${String(index + 1).padStart(2, "0")}`;
        const year = document.createElement("span");
        year.textContent = "2026";
        posterTop.append(indexLabel, year);

        const symbol = document.createElement("span");
        symbol.className = "poster-symbol";
        symbol.textContent = title.trim().charAt(0).toLocaleUpperCase("es");

        const posterBottom = document.createElement("div");
        posterBottom.className = "poster-bottom";
        const edition = document.createElement("span");
        edition.textContent = "C · 26";
        const caption = document.createElement("span");
        caption.className = "poster-caption";
        caption.textContent = "Cartel pendiente";
        posterBottom.append(edition, caption);
        poster.append(posterTop, symbol, posterBottom);

        const heading = document.createElement("h3");
        heading.className = "movie-title";
        heading.textContent = title;
        openButton.append(poster, heading);

        const info = document.createElement("div");
        info.className = "movie-info";
        const state = document.createElement("span");
        state.className = "movie-state";
        state.textContent = watched ? "Vista" : "Pendiente";
        const toggle = document.createElement("button");
        toggle.className = "toggle-watched";
        toggle.type = "button";
        toggle.textContent = watched ? "Quitar de vistas" : "Marcar como vista";
        toggle.setAttribute("aria-label", `${watched ? "Marcar como pendiente" : "Marcar como vista"}: ${title}`);
        toggle.addEventListener("click", () => {
            if (watched) {
                watchedMovies.delete(title);
            } else {
                watchedMovies.add(title);
            }
            localStorage.setItem(storageKey, JSON.stringify([...watchedMovies]));
            render();
        });
        info.append(state, toggle);
        card.append(openButton, info);
        grid.append(card);
    }

    watchPosters();
}

function showDialogMessage(title, message) {
    dialogContent.replaceChildren();
    const heading = document.createElement("h2");
    heading.className = "dialog-title";
    heading.id = "dialog-title";
    heading.textContent = title;
    const description = document.createElement("p");
    description.className = "dialog-message";
    description.textContent = message;
    dialogContent.append(heading, description);
}

function renderMovieDetails(requestedTitle, movie) {
    dialogContent.replaceChildren();

    const layout = document.createElement("div");
    layout.className = "dialog-layout";
    const poster = document.createElement("div");
    poster.className = "dialog-poster";
    if (movie.poster_path) {
        const image = document.createElement("img");
        image.src = `https://image.tmdb.org/t/p/w500${movie.poster_path}`;
        image.alt = `Cartel de ${movie.title || requestedTitle}`;
        poster.append(image);
    } else {
        poster.textContent = "Cartel no disponible";
    }

    const content = document.createElement("div");
    content.className = "dialog-movie-info";
    const heading = document.createElement("h2");
    heading.className = "dialog-title";
    heading.id = "dialog-title";
    heading.textContent = movie.title || requestedTitle;
    const overview = document.createElement("p");
    overview.className = "dialog-overview";
    overview.textContent = movie.overview || "TMDb todavía no tiene una sinopsis disponible.";

    const facts = document.createElement("dl");
    facts.className = "movie-facts";
    const genres = Array.isArray(movie.genres) ? movie.genres.map((genre) => genre.name).join(", ") : "";
    const releaseYear = movie.release_date?.slice(0, 4) || "No disponible";
    const runtime = movie.runtime ? `${movie.runtime} min` : "No disponible";
    for (const [label, value] of [
        ["Año", releaseYear],
        ["Duración", runtime],
        ["Género", genres || "No disponible"]
    ]) {
        const fact = document.createElement("div");
        fact.className = "movie-fact";
        const term = document.createElement("dt");
        term.textContent = label;
        const detail = document.createElement("dd");
        detail.textContent = value;
        fact.append(term, detail);
        facts.append(fact);
    }

    content.append(heading, facts, overview);
    layout.append(poster, content);
    dialogContent.append(layout);
}

async function openMovieDetails(title) {
    showDialogMessage(title, "Buscando información y cartel en TMDb…");
    movieDialog.showModal();

    try {
        if (!apiAvailable) {
            throw new Error("La API estará disponible al publicar la app en Vercel y configurar TMDB_READ_ACCESS_TOKEN.");
        }
        const match = await searchMovie(title);
        if (!match) {
            showDialogMessage(title, "No encontramos una película que coincida en TMDb.");
            return;
        }
        const movie = await requestApi({ type: "details", id: String(match.id), title });
        renderMovieDetails(title, movie);
    } catch (error) {
        showDialogMessage(title, error.message);
        console.error(`No se pudo abrir la ficha de ${title}:`, error);
    }
}

document.querySelector("#dialog-close").addEventListener("click", () => movieDialog.close());
movieDialog.addEventListener("click", (event) => {
    if (event.target === movieDialog) {
        movieDialog.close();
    }
});

filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
        activeFilter = button.dataset.filter;
        filterButtons.forEach((filter) => {
            filter.setAttribute("aria-pressed", String(filter === button));
        });
        render();
    });
});

searchInput.addEventListener("input", render);
render();

requestApi({ type: "health" })
    .then(({ configured }) => {
        apiAvailable = configured;
        if (!configured) {
            apiNotice.textContent = "Las carátulas y fichas estarán disponibles al configurar TMDB_READ_ACCESS_TOKEN en Vercel.";
            apiNotice.hidden = false;
            return;
        }
        render();
    })
    .catch((error) => {
        apiNotice.textContent = "Las carátulas y fichas estarán disponibles al servir la app desde Vercel.";
        apiNotice.hidden = false;
        console.error("No se pudo comprobar la configuración de TMDb:", error);
    });
