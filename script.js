const addedMoviesStorageKey = "cinedovo-peliculas-añadidas";
const movies = [...window.movieTitles];
const sharedMovieIds = new Map();
const tmdbMatches = new Map();
const savedMovies = JSON.parse(localStorage.getItem(addedMoviesStorageKey) || "[]");
for (const title of savedMovies) {
    if (typeof title === "string" && title.trim() && !movies.some((movie) => normalize(movie) === normalize(title))) {
        movies.push(title.trim());
    }
}

const palettes = [
    ["#755142", "#f4e8d5"], ["#b06d50", "#f7ead6"], ["#505e4d", "#f0e6d3"],
    ["#b4976c", "#382c24"], ["#6f4240", "#f3e2ce"], ["#596474", "#f0e6d5"],
    ["#776454", "#f1e7d7"], ["#727251", "#f4e9d4"], ["#ae6f4c", "#382c24"],
    ["#52665f", "#f2e7d5"], ["#997956", "#382c24"], ["#875a48", "#f3e5d1"],
    ["#4d5a61", "#f3e6d2"], ["#755f59", "#efe1ce"], ["#7f6d4e", "#f4e7d0"],
    ["#65705d", "#f4ead7"], ["#a25a47", "#f7e6d1"], ["#5c6049", "#f1e8d5"],
    ["#51606b", "#f1e6d1"], ["#a27a54", "#382c24"], ["#5d6871", "#f1e6d4"],
    ["#58684e", "#f3e8d4"], ["#765050", "#f0e2cf"], ["#75816e", "#f1e6d4"],
    ["#986246", "#f2e5d2"], ["#556977", "#f2e3ce"], ["#7d694d", "#f4e7d1"],
    ["#6d4940", "#f1dfc8"], ["#6d6770", "#f0e7d8"], ["#a27954", "#382c24"]
];

const storageKey = "mi-cinemateca-2026-vistas";
const movieDisplayTitles = new Map();
const movieRatings = new Map();
const sharedViewKeys = new Set();
const legacyWatchedMovies = new Set(
    JSON.parse(localStorage.getItem(storageKey) || "[]")
        .filter((title) => typeof title === "string")
        .map(normalize)
);
const grid = document.querySelector("#movie-grid");
const count = document.querySelector("#result-count");
const movieFilterType = document.querySelector("#movie-filter-type");
const yearFilterOption = document.querySelector("#year-filter-option");
const yearDescFilterOption = document.querySelector("#year-desc-filter-option");
const runtimeFilterOption = document.querySelector("#runtime-filter-option");
const nameFilterField = document.querySelector("#name-filter-field");
const searchInput = document.querySelector("#search-input");
const filterStatus = document.querySelector("#filter-status");
const clearMovieFilters = document.querySelector("#clear-movie-filters");
const filterButtons = [...document.querySelectorAll(".filter-button")];
const apiNotice = document.querySelector("#api-notice");
const moviesNotice = document.querySelector("#movies-notice");
const movieDialog = document.querySelector("#movie-dialog");
const dialogContent = document.querySelector("#movie-dialog-content");
const addMovieDialog = document.querySelector("#add-movie-dialog");
const addMovieForm = document.querySelector("#add-movie-form");
const newMovieTitle = document.querySelector("#new-movie-title");
const addMoviePassword = document.querySelector("#add-movie-password");
const addMovieMessage = document.querySelector("#add-movie-message");
const addMovieSubmit = document.querySelector(".add-movie-submit");
const addDialogEyebrow = document.querySelector("#add-dialog-eyebrow");
const addDialogTitle = document.querySelector("#add-dialog-title");
const movieTitleLabel = document.querySelector("#movie-title-label");
const moviePasswordLabel = document.querySelector("#movie-password-label");
const watchedAverages = document.querySelector("#watched-averages");
const estherAverage = document.querySelector("#esther-average");
const alexAverage = document.querySelector("#alex-average");
const watchedMovies = new Set(legacyWatchedMovies);
const movieSearches = new Map();
const movieMetadata = new Map();
const movieMetadataRequests = new Map();
const filterMetadataJobs = new Map();
let activeFilter = "all";
let apiAvailable = false;
let legacyViewsNeedMigration = false;
let editingMovieId = null;
let editingOriginalTitle = null;

function normalize(text) {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function parseRating(value) {
    const formatted = value.trim().replace(",", ".");
    if (!/^(?:[1-9](?:\.\d{1,2})?|10(?:\.0{1,2})?)$/.test(formatted)) {
        return null;
    }
    return Number(formatted);
}

function formatRating(score) {
    return Number(score).toFixed(2).replace(".", ",");
}

function displayTitleFor(title) {
    return movieDisplayTitles.get(normalize(title)) || title;
}

function renderWatchedAverages() {
    if (!watchedAverages) {
        return;
    }
    const scores = { Esther: [], "Álex": [] };
    for (const [key, movieRating] of movieRatings) {
        if (!watchedMovies.has(key)) {
            continue;
        }
        for (const rater of Object.keys(scores)) {
            if (Number.isFinite(movieRating[rater])) {
                scores[rater].push(movieRating[rater]);
            }
        }
    }
    const average = (values) => values.length
        ? `${formatRating(values.reduce((sum, score) => sum + score, 0) / values.length)} / 10`
        : "—";
    estherAverage.textContent = average(scores.Esther);
    alexAverage.textContent = average(scores["Álex"]);
    watchedAverages.hidden = activeFilter !== "watched";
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

async function requestMovieApi(method, body) {
    const response = await fetch("/api/movies", {
        method,
        headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || "No se pudo completar la solicitud.");
    }
    return data;
}

function saveWatchedMovies() {
    localStorage.setItem(storageKey, JSON.stringify([...watchedMovies]));
}

async function migrateLegacyViews(password) {
    if (!legacyViewsNeedMigration) {
        return;
    }
    const movieKeys = [...legacyWatchedMovies].filter((key) => !sharedViewKeys.has(key));
    if (movieKeys.length) {
        const { views = [] } = await requestMovieApi("PATCH", {
            action: "migrate-watched",
            movieKeys,
            password
        });
        for (const view of views) {
            if (typeof view.movie_key === "string") {
                sharedViewKeys.add(view.movie_key);
                if (view.watched) {
                    watchedMovies.add(view.movie_key);
                }
            }
        }
    }
    legacyViewsNeedMigration = false;
    saveWatchedMovies();
}

async function saveWatchedState(title, watched, password) {
    await migrateLegacyViews(password);
    const { view } = await requestMovieApi("PATCH", {
        action: "watched",
        title,
        watched,
        password
    });
    const key = normalize(title);
    sharedViewKeys.add(key);
    if (view.watched) {
        watchedMovies.add(key);
    } else {
        watchedMovies.delete(key);
    }
    saveWatchedMovies();
    render();
}

async function saveMovieRating(title, rater, score, password) {
    await migrateLegacyViews(password);
    const { rating } = await requestMovieApi("PATCH", {
        action: "rating",
        title,
        rater,
        score,
        password
    });
    const key = normalize(title);
    const ratings = movieRatings.get(key) || {};
    ratings[rating.rater] = Number(rating.score);
    movieRatings.set(key, ratings);
    renderWatchedAverages();
}

async function loadSharedMovies() {
    try {
        const { movies: sharedMovies, matches = [], views = [], ratings = [] } = await requestMovieApi("GET");
        for (const match of Array.isArray(matches) ? matches : []) {
            if (typeof match.movie_key === "string" && match.tmdb_id !== undefined) {
                tmdbMatches.set(match.movie_key, {
                    id: String(match.tmdb_id),
                    query: typeof match.search_query === "string" ? match.search_query : match.movie_key
                });
            }
        }
        sharedViewKeys.clear();
        watchedMovies.clear();
        for (const view of Array.isArray(views) ? views : []) {
            if (typeof view.movie_key !== "string" || typeof view.watched !== "boolean") {
                continue;
            }
            sharedViewKeys.add(view.movie_key);
            if (view.watched) {
                watchedMovies.add(view.movie_key);
            }
        }
        for (const key of legacyWatchedMovies) {
            if (!sharedViewKeys.has(key)) {
                watchedMovies.add(key);
            }
        }
        legacyViewsNeedMigration = [...legacyWatchedMovies].some((key) => !sharedViewKeys.has(key));
        movieRatings.clear();
        for (const rating of Array.isArray(ratings) ? ratings : []) {
            if (typeof rating.movie_key === "string" && (rating.rater === "Esther" || rating.rater === "Álex")) {
                const movieRating = movieRatings.get(rating.movie_key) || {};
                movieRating[rating.rater] = Number(rating.score);
                movieRatings.set(rating.movie_key, movieRating);
            }
        }
        saveWatchedMovies();
        movieSearches.clear();
        for (const movie of sharedMovies) {
            if (typeof movie.title === "string") {
                if (movie.id !== undefined) {
                    sharedMovieIds.set(normalize(movie.title), String(movie.id));
                }
                if (!movies.some((title) => normalize(title) === normalize(movie.title))) {
                    movies.push(movie.title);
                }
            }
        }
        render();
    } catch (error) {
        moviesNotice.textContent = `No se pudo cargar la cartelera compartida: ${error.message}`;
        moviesNotice.hidden = false;
        console.error("No se pudo cargar la cartelera compartida:", error);
    }
}

function reportApiError(error) {
    apiNotice.textContent = `No se pudo cargar la información de TMDb: ${error.message}`;
    apiNotice.hidden = false;
    console.error("Error al cargar datos de TMDb:", error);
}

function searchMovie(title) {
    if (!movieSearches.has(title)) {
        const selectedMatch = tmdbMatches.get(normalize(title));
        const searchQuery = selectedMatch?.query || title;
        const request = requestApi({ type: "search", query: searchQuery }).then((data) => {
            const results = Array.isArray(data.results) ? data.results : [];
            if (selectedMatch) {
                return results.find((movie) => String(movie.id) === selectedMatch.id) || null;
            }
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

function getReleaseYear(movie) {
    return typeof movie?.release_date === "string"
        ? movie.release_date.match(/^\d{4}/)?.[0] || null
        : null;
}

async function loadMovieMetadata(title, includeRuntime) {
    const key = normalize(title);
    const currentMetadata = movieMetadata.get(key) || {};
    const alreadyLoaded = includeRuntime ? currentMetadata.runtimeLoaded : currentMetadata.yearLoaded;
    if (alreadyLoaded) {
        return;
    }

    const requestKey = `${key}:${includeRuntime ? "details" : "year"}`;
    if (movieMetadataRequests.has(requestKey)) {
        return movieMetadataRequests.get(requestKey);
    }

    const request = (async () => {
        const match = await searchMovie(title);
        if (!match) {
            movieMetadata.set(key, {
                ...movieMetadata.get(key),
                year: null,
                yearLoaded: true,
                ...(includeRuntime ? { runtime: null, runtimeLoaded: true } : {})
            });
            return;
        }

        if (includeRuntime) {
            const searchQuery = tmdbMatches.get(key)?.query || title;
            const details = await requestApi({ type: "details", id: String(match.id), title: searchQuery });
            const runtime = Number(details.runtime);
            movieMetadata.set(key, {
                ...movieMetadata.get(key),
                year: getReleaseYear(details),
                yearLoaded: true,
                runtime: Number.isFinite(runtime) && runtime > 0 ? runtime : null,
                runtimeLoaded: true
            });
            return;
        }

        movieMetadata.set(key, {
            ...movieMetadata.get(key),
            year: getReleaseYear(match),
            yearLoaded: true
        });
    })();
    movieMetadataRequests.set(requestKey, request);
    try {
        await request;
    } finally {
        movieMetadataRequests.delete(requestKey);
    }
}

let activeFilterMetadataJobs = 0;
let filterMetadataHadError = false;

function loadFilterMetadata(includeRuntime) {
    const jobKey = includeRuntime ? "runtime" : "year";
    if (filterMetadataJobs.has(jobKey)) {
        return filterMetadataJobs.get(jobKey);
    }

    activeFilterMetadataJobs += 1;
    if (activeFilterMetadataJobs === 1) {
        filterMetadataHadError = false;
        filterStatus.hidden = false;
        filterStatus.textContent = includeRuntime
            ? "Cargando duraciones desde TMDb…"
            : "Cargando años desde TMDb…";
    }

    const job = (async () => {
        const pendingMovies = movies.filter((title) => {
            const metadata = movieMetadata.get(normalize(title));
            return includeRuntime ? !metadata?.runtimeLoaded : !metadata?.yearLoaded;
        });
        const errors = [];
        let nextMovie = 0;
        const worker = async () => {
            while (nextMovie < pendingMovies.length) {
                const title = pendingMovies[nextMovie];
                nextMovie += 1;
                try {
                    await loadMovieMetadata(title, includeRuntime);
                } catch (error) {
                    errors.push(error);
                }
            }
        };
        await Promise.all(Array.from({ length: 4 }, worker));
        render();
        if (errors.length) {
            filterMetadataHadError = true;
            filterStatus.textContent = "No se pudo cargar toda la información de TMDb. Prueba de nuevo.";
            reportApiError(errors[0]);
        }
    })().finally(() => {
        activeFilterMetadataJobs -= 1;
        if (activeFilterMetadataJobs === 0 && !filterMetadataHadError) {
            filterStatus.hidden = true;
        }
        filterMetadataJobs.delete(jobKey);
    });
    filterMetadataJobs.set(jobKey, job);
    return job;
}

async function loadPoster(poster, title) {
    if (poster.dataset.requested) {
        return;
    }
    poster.dataset.requested = "true";

    try {
        const movie = await searchMovie(title);
        const releaseYear = getReleaseYear(movie);
        const key = normalize(title);
        movieMetadata.set(key, {
            ...movieMetadata.get(key),
            year: releaseYear,
            yearLoaded: true
        });
        const posterYear = poster.querySelector(".poster-year");
        if (posterYear) {
            posterYear.textContent = releaseYear || "—";
        }
        if (movie?.title) {
            movieDisplayTitles.set(normalize(title), movie.title);
            const card = poster.closest(".movie-card");
            const heading = card?.querySelector(".movie-title");
            if (heading) {
                heading.textContent = movie.title;
            }
            card?.querySelector(".movie-open")?.setAttribute("aria-label", `Ver ficha de ${movie.title}`);
            card?.querySelector(".edit-movie")?.setAttribute("aria-label", `Editar título: ${movie.title}`);
        }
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
    renderWatchedAverages();
    const selectedFilter = movieFilterType.value;
    const query = selectedFilter === "name" ? normalize(searchInput.value.trim()) : "";
    const visibleMovies = movies
        .map((title, index) => ({
            title,
            index,
            watched: watchedMovies.has(normalize(title)),
            metadata: movieMetadata.get(normalize(title))
        }))
        .filter(({ title, watched, metadata }) => {
            const matchesFilter = activeFilter === "all"
                || (activeFilter === "watched" && watched)
                || (activeFilter === "pending" && !watched);
            return matchesFilter && (
                normalize(title).includes(query)
                || normalize(displayTitleFor(title)).includes(query)
            );
        });

    const sortKey = selectedFilter === "year" || selectedFilter === "year-desc"
        ? "year"
        : selectedFilter === "runtime"
            ? "runtime"
            : null;
    if (sortKey) {
        visibleMovies.sort((first, second) => {
            const firstValue = first.metadata?.[sortKey];
            const secondValue = second.metadata?.[sortKey];
            const loadedKey = `${sortKey}Loaded`;
            const firstLoaded = first.metadata?.[loadedKey] && firstValue !== null && Number.isFinite(Number(firstValue));
            const secondLoaded = second.metadata?.[loadedKey] && secondValue !== null && Number.isFinite(Number(secondValue));
            if (!firstLoaded || !secondLoaded) {
                if (firstLoaded !== secondLoaded) {
                    return firstLoaded ? -1 : 1;
                }
                return first.index - second.index;
            }
            const direction = selectedFilter === "year-desc" ? -1 : 1;
            return (Number(firstValue) - Number(secondValue)) * direction || first.index - second.index;
        });
    }

    const watchedCount = movies.filter((title) => watchedMovies.has(normalize(title))).length;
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
        const palette = palettes[index % palettes.length];
        poster.style.setProperty("--poster", palette[0]);
        poster.style.setProperty("--poster-ink", palette[1]);
        poster.setAttribute("aria-hidden", "true");

        const posterTop = document.createElement("div");
        posterTop.className = "poster-top";
        const year = document.createElement("span");
        year.className = "poster-year";
        year.textContent = "—";
        posterTop.append(year);

        const symbol = document.createElement("span");
        symbol.className = "poster-symbol";
        symbol.textContent = title.trim().charAt(0).toLocaleUpperCase("es");

        const posterBottom = document.createElement("div");
        posterBottom.className = "poster-bottom";
        const caption = document.createElement("span");
        caption.className = "poster-caption";
        caption.textContent = "Cartel pendiente";
        posterBottom.append(caption);
        poster.append(posterTop, symbol, posterBottom);

        const heading = document.createElement("h3");
        heading.className = "movie-title";
        heading.textContent = displayTitleFor(title);
        openButton.append(poster, heading);

        const info = document.createElement("div");
        info.className = "movie-info";
        const state = document.createElement("span");
        state.className = "movie-state";
        state.textContent = watched ? "Vista" : "Pendiente";
        const sharedMovieId = sharedMovieIds.get(normalize(title));
        if (sharedMovieId) {
            const edit = document.createElement("button");
            edit.className = "edit-movie";
            edit.type = "button";
            edit.textContent = "Editar título";
            edit.setAttribute("aria-label", `Editar título: ${displayTitleFor(title)}`);
            edit.addEventListener("click", () => openEditMovie(title, sharedMovieId));
            info.append(state, edit);
        } else {
            info.append(state);
        }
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

    const changeMatch = document.createElement("button");
    changeMatch.className = "change-match-button";
    changeMatch.type = "button";
    changeMatch.textContent = "Elegir otra película de TMDb";
    changeMatch.addEventListener("click", () => openTmdbMatchPicker(requestedTitle));

    const actions = document.createElement("section");
    actions.className = "movie-actions";
    const actionHeading = document.createElement("h3");
    actionHeading.className = "movie-actions-title";
    actionHeading.textContent = "Tu seguimiento";
    const passwordLabel = document.createElement("label");
    passwordLabel.className = "movie-action-password";
    passwordLabel.textContent = "Clave compartida";
    const passwordInput = document.createElement("input");
    passwordInput.type = "password";
    passwordInput.autocomplete = "current-password";
    passwordInput.placeholder = "Introduce la clave";
    passwordInput.setAttribute("aria-label", "Clave compartida para guardar cambios");
    passwordLabel.append(passwordInput);

    const watchedButton = document.createElement("button");
    watchedButton.className = "toggle-watched";
    watchedButton.type = "button";
    const updateWatchedButton = () => {
        const isWatched = watchedMovies.has(normalize(requestedTitle));
        watchedButton.textContent = isWatched ? "Marcar como pendiente" : "Marcar como vista";
    };
    updateWatchedButton();

    const actionMessage = document.createElement("p");
    actionMessage.className = "movie-action-message";
    actionMessage.setAttribute("role", "status");
    watchedButton.addEventListener("click", async () => {
        const password = passwordInput.value;
        if (!password) {
            actionMessage.textContent = "Introduce la clave compartida para guardar el cambio.";
            passwordInput.focus();
            return;
        }
        watchedButton.disabled = true;
        actionMessage.textContent = "Guardando estado…";
        try {
            const watched = !watchedMovies.has(normalize(requestedTitle));
            await saveWatchedState(requestedTitle, watched, password);
            updateWatchedButton();
            actionMessage.textContent = "Estado actualizado para la cartelera compartida.";
        } catch (error) {
            actionMessage.textContent = error.message;
            console.error("No se pudo guardar el estado de visionado:", error);
        } finally {
            watchedButton.disabled = false;
        }
    });

    const ratingsHeading = document.createElement("h3");
    ratingsHeading.className = "movie-actions-title";
    ratingsHeading.textContent = "Puntuaciones";
    const ratingHelp = document.createElement("p");
    ratingHelp.className = "rating-help";
    ratingHelp.textContent = "De 1 a 10, con hasta dos decimales (por ejemplo, 8,25).";
    const ratingControls = document.createElement("div");
    ratingControls.className = "movie-rating-controls";
    const movieRating = movieRatings.get(normalize(requestedTitle)) || {};
    for (const rater of ["Esther", "Álex"]) {
        const ratingRow = document.createElement("div");
        ratingRow.className = "movie-rating-row";
        const ratingLabel = document.createElement("label");
        ratingLabel.textContent = rater;
        const ratingInput = document.createElement("input");
        ratingInput.type = "text";
        ratingInput.inputMode = "decimal";
        ratingInput.placeholder = "8,25";
        ratingInput.autocomplete = "off";
        ratingInput.setAttribute("aria-label", `Nota de ${rater}, entre 1 y 10`);
        if (Number.isFinite(movieRating[rater])) {
            ratingInput.value = formatRating(movieRating[rater]);
        }
        ratingLabel.append(ratingInput);

        const saveRatingButton = document.createElement("button");
        saveRatingButton.className = "save-rating-button";
        saveRatingButton.type = "button";
        saveRatingButton.textContent = "Guardar nota";
        saveRatingButton.addEventListener("click", async () => {
            const password = passwordInput.value;
            if (!password) {
                actionMessage.textContent = "Introduce la clave compartida para guardar el cambio.";
                passwordInput.focus();
                return;
            }
            const score = parseRating(ratingInput.value);
            if (score === null) {
                actionMessage.textContent = "Escribe una nota entre 1 y 10 con hasta dos decimales, por ejemplo 8,25.";
                ratingInput.focus();
                return;
            }
            saveRatingButton.disabled = true;
            actionMessage.textContent = "Guardando nota…";
            try {
                await saveMovieRating(requestedTitle, rater, score, password);
                actionMessage.textContent = `Nota de ${rater} guardada.`;
            } catch (error) {
                actionMessage.textContent = error.message;
                console.error(`No se pudo guardar la nota de ${rater}:`, error);
            } finally {
                saveRatingButton.disabled = false;
            }
        });
        ratingRow.append(ratingLabel, saveRatingButton);
        ratingControls.append(ratingRow);
    }

    actions.append(actionHeading, passwordLabel, watchedButton, ratingsHeading, ratingHelp, ratingControls, actionMessage);
    content.append(heading, facts, overview, actions, changeMatch);
    layout.append(poster, content);
    dialogContent.append(layout);
}

function renderTmdbMatchPicker(title, results, query) {
    const options = Array.isArray(results) ? results : [];
    dialogContent.replaceChildren();

    const heading = document.createElement("h2");
    heading.className = "dialog-title";
    heading.id = "dialog-title";
    heading.textContent = "Elige la película correcta";
    const description = document.createElement("p");
    description.className = "dialog-message";
    description.textContent = `Selecciona la ficha de TMDb que corresponde a «${title}». La elección se compartirá con toda la cartelera.`;

    const searchForm = document.createElement("form");
    searchForm.className = "tmdb-match-search";
    const queryLabel = document.createElement("label");
    queryLabel.className = "form-field";
    const queryText = document.createElement("span");
    queryText.textContent = "Buscar con otro título (opcional)";
    const queryInput = document.createElement("input");
    queryInput.type = "search";
    queryInput.value = query;
    queryInput.required = true;
    queryInput.autocomplete = "off";
    queryLabel.append(queryText, queryInput);
    const searchButton = document.createElement("button");
    searchButton.className = "match-secondary-button";
    searchButton.type = "submit";
    searchButton.textContent = "Buscar";
    const searchMessage = document.createElement("p");
    searchMessage.className = "form-message";
    searchMessage.setAttribute("role", "status");
    searchMessage.setAttribute("aria-live", "polite");
    searchForm.append(queryLabel, searchButton, searchMessage);

    const form = document.createElement("form");
    form.className = "tmdb-match-form";
    const resultLabel = document.createElement("label");
    resultLabel.className = "form-field";
    const resultText = document.createElement("span");
    resultText.textContent = "Resultado de TMDb";
    const resultSelect = document.createElement("select");
    resultSelect.required = true;
    for (const result of options) {
        const option = document.createElement("option");
        const year = result.release_date?.match(/^\d{4}/)?.[0] || "Año desconocido";
        const originalTitle = result.original_title && result.original_title !== result.title
            ? ` · ${result.original_title}`
            : "";
        option.value = String(result.id);
        option.textContent = `${result.title || result.original_title || "Película sin título"} (${year})${originalTitle}`;
        resultSelect.append(option);
    }
    resultLabel.append(resultText, resultSelect);

    const passwordLabel = document.createElement("label");
    passwordLabel.className = "form-field";
    const passwordText = document.createElement("span");
    passwordText.textContent = "Clave para guardar el cambio compartido";
    const passwordInput = document.createElement("input");
    passwordInput.type = "password";
    passwordInput.required = true;
    passwordInput.autocomplete = "current-password";
    passwordLabel.append(passwordText, passwordInput);

    const message = document.createElement("p");
    message.className = "form-message";
    message.setAttribute("role", "status");
    message.setAttribute("aria-live", "polite");
    const actions = document.createElement("div");
    actions.className = "match-form-actions";
    const submit = document.createElement("button");
    submit.className = "add-movie-submit";
    submit.type = "submit";
    submit.textContent = "Guardar coincidencia";
    const cancel = document.createElement("button");
    cancel.className = "match-secondary-button";
    cancel.type = "button";
    cancel.textContent = "Volver a la ficha";
    cancel.addEventListener("click", () => openMovieDetails(title));
    actions.append(submit, cancel);
    form.append(resultLabel, passwordLabel, message, actions);

    searchForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        searchButton.disabled = true;
        searchMessage.textContent = "";
        try {
            const searchQuery = queryInput.value.trim();
            const { results: searchResults = [] } = await requestApi({ type: "search", query: searchQuery });
            renderTmdbMatchPicker(title, searchResults, searchQuery);
        } catch (error) {
            searchMessage.textContent = error.message;
            console.error("No se pudieron cargar alternativas de TMDb:", error);
        } finally {
            searchButton.disabled = false;
        }
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        submit.disabled = true;
        message.textContent = "Guardando la coincidencia compartida…";
        try {
            const searchQuery = queryInput.value.trim();
            const { match } = await requestMovieApi("PATCH", {
                action: "tmdb-match",
                title,
                query: searchQuery,
                tmdbId: resultSelect.value,
                password: passwordInput.value
            });
            tmdbMatches.set(normalize(title), {
                id: String(match.tmdb_id),
                query: match.search_query || searchQuery
            });
            movieSearches.delete(title);
            movieDisplayTitles.delete(normalize(title));
            render();
            await openMovieDetails(title);
        } catch (error) {
            message.textContent = error.message;
            if (error.message.includes("clave no es correcta")) {
                passwordInput.select();
            }
            console.error("No se pudo guardar la coincidencia de TMDb:", error);
        } finally {
            submit.disabled = false;
        }
    });

    dialogContent.append(heading, description, searchForm);
    if (options.length) {
        dialogContent.append(form);
    } else {
        const noResults = document.createElement("p");
        noResults.className = "dialog-message";
        noResults.textContent = "TMDb no devolvió resultados para esta búsqueda. Prueba con otro título.";
        dialogContent.append(noResults);
    }
}

async function openTmdbMatchPicker(title) {
    showDialogMessage(title, "Buscando alternativas en TMDb…");
    try {
        const { results = [] } = await requestApi({ type: "search", query: title });
        renderTmdbMatchPicker(title, results, title);
    } catch (error) {
        showDialogMessage(title, `No se pudieron cargar alternativas de TMDb: ${error.message}`);
        console.error("No se pudieron cargar alternativas de TMDb:", error);
    }
}

async function openMovieDetails(title) {
    showDialogMessage(title, "Buscando información y cartel en TMDb…");
    if (!movieDialog.open) {
        movieDialog.showModal();
    }

    try {
        if (!apiAvailable) {
            throw new Error("La API estará disponible al publicar la app en Vercel y configurar TMDB_READ_ACCESS_TOKEN.");
        }
        const match = await searchMovie(title);
        if (!match) {
            showDialogMessage(title, "No encontramos una película que coincida en TMDb.");
            const changeMatch = document.createElement("button");
            changeMatch.className = "change-match-button";
            changeMatch.type = "button";
            changeMatch.textContent = "Buscar y elegir una ficha de TMDb";
            changeMatch.addEventListener("click", () => openTmdbMatchPicker(title));
            dialogContent.append(changeMatch);
            return;
        }
        const searchQuery = tmdbMatches.get(normalize(title))?.query || title;
        const movie = await requestApi({ type: "details", id: String(match.id), title: searchQuery });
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

function setAddDialogMode(isEditing) {
    addDialogEyebrow.textContent = isEditing ? "Corrige el título" : "Una peli más para el sofá";
    addDialogTitle.textContent = isEditing ? "Editar película" : "Añadir a Cinedovo";
    movieTitleLabel.textContent = "Nombre de la película";
    moviePasswordLabel.textContent = isEditing ? "Clave para editar" : "Clave para añadir";
    addMovieSubmit.textContent = isEditing ? "Guardar cambios" : "Añadir película";
}

function openEditMovie(title, id) {
    editingMovieId = id;
    editingOriginalTitle = title;
    addMovieForm.reset();
    setAddDialogMode(true);
    newMovieTitle.value = title;
    addMovieMessage.textContent = "";
    addMovieDialog.showModal();
    newMovieTitle.focus();
}

document.querySelector("#open-add-movie").addEventListener("click", () => {
    editingMovieId = null;
    editingOriginalTitle = null;
    addMovieForm.reset();
    setAddDialogMode(false);
    addMovieMessage.textContent = "";
    addMovieDialog.showModal();
    newMovieTitle.focus();
});

document.querySelector("#add-dialog-close").addEventListener("click", () => addMovieDialog.close());
addMovieDialog.addEventListener("click", (event) => {
    if (event.target === addMovieDialog) {
        addMovieDialog.close();
    }
});

addMovieForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = newMovieTitle.value.trim();
    if (movies.some((movie) => (
        normalize(movie) === normalize(title)
        && (!editingMovieId || sharedMovieIds.get(normalize(movie)) !== editingMovieId)
    ))) {
        addMovieMessage.textContent = "Esa película ya está en tu cartelera.";
        newMovieTitle.focus();
        return;
    }

    addMovieSubmit.disabled = true;
    addMovieMessage.textContent = "Guardando en la cartelera compartida…";
    try {
        const isEditing = Boolean(editingMovieId);
        const { movie } = await requestMovieApi(isEditing ? "PATCH" : "POST", {
            ...(isEditing ? { id: editingMovieId } : {}),
            title,
            password: addMoviePassword.value
        });
        if (isEditing) {
            const originalKey = normalize(editingOriginalTitle);
            const originalIsBaseMovie = window.movieTitles.some((baseTitle) => normalize(baseTitle) === originalKey);
            if (originalIsBaseMovie) {
                if (!movies.some((existingTitle) => normalize(existingTitle) === normalize(movie.title))) {
                    movies.push(movie.title);
                }
            } else {
                const originalIndex = movies.findIndex((existingTitle) => normalize(existingTitle) === originalKey);
                if (originalIndex >= 0) {
                    movies[originalIndex] = movie.title;
                } else {
                    movies.push(movie.title);
                }
                if (watchedMovies.delete(originalKey)) {
                    watchedMovies.add(normalize(movie.title));
                    saveWatchedMovies();
                }
                const updatedKey = normalize(movie.title);
                if (sharedViewKeys.delete(originalKey)) {
                    sharedViewKeys.add(updatedKey);
                }
                if (legacyWatchedMovies.delete(originalKey)) {
                    legacyWatchedMovies.add(updatedKey);
                }
                const previousRating = movieRatings.get(originalKey);
                if (previousRating) {
                    movieRatings.delete(originalKey);
                    movieRatings.set(updatedKey, previousRating);
                }
                const previousMatch = tmdbMatches.get(originalKey);
                if (previousMatch) {
                    tmdbMatches.delete(originalKey);
                    tmdbMatches.set(updatedKey, previousMatch);
                }
                const savedIndex = savedMovies.findIndex((savedTitle) => normalize(savedTitle) === originalKey);
                if (savedIndex >= 0) {
                    savedMovies[savedIndex] = movie.title;
                    localStorage.setItem(addedMoviesStorageKey, JSON.stringify(savedMovies));
                }
            }
            sharedMovieIds.delete(originalKey);
            sharedMovieIds.set(normalize(movie.title), String(movie.id || editingMovieId));
            movieDisplayTitles.delete(originalKey);
            movieSearches.delete(editingOriginalTitle);
            movieSearches.delete(movie.title);
        } else {
            if (!movies.some((existingTitle) => normalize(existingTitle) === normalize(movie.title))) {
                movies.push(movie.title);
            }
            sharedMovieIds.set(normalize(movie.title), String(movie.id));
        }
        addMovieDialog.close();
        editingMovieId = null;
        editingOriginalTitle = null;
        setAddDialogMode(false);
        searchInput.value = "";
        activeFilter = "all";
        filterButtons.forEach((filter) => {
            filter.setAttribute("aria-pressed", String(filter.dataset.filter === "all"));
        });
        render();
    } catch (error) {
        addMovieMessage.textContent = error.message;
        if (error.message.includes("clave no es correcta")) {
            addMoviePassword.select();
        }
        console.error("No se pudo guardar la película:", error);
    } finally {
        addMovieSubmit.disabled = false;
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

function renderSelectedFilter() {
    nameFilterField.hidden = movieFilterType.value !== "name";
    render();
    if (movieFilterType.value === "year" || movieFilterType.value === "year-desc") {
        loadFilterMetadata(false);
    } else if (movieFilterType.value === "runtime") {
        loadFilterMetadata(true);
    }
}

movieFilterType.addEventListener("change", renderSelectedFilter);
searchInput.addEventListener("input", render);
clearMovieFilters.addEventListener("click", () => {
    movieFilterType.value = "";
    searchInput.value = "";
    nameFilterField.hidden = true;
    filterStatus.hidden = true;
    render();
});
render();
loadSharedMovies();

requestApi({ type: "health" })
    .then(({ configured }) => {
        apiAvailable = configured;
        yearFilterOption.disabled = !configured;
        yearDescFilterOption.disabled = !configured;
        runtimeFilterOption.disabled = !configured;
        if (!configured) {
            apiNotice.textContent = "Las carátulas y fichas estarán disponibles al configurar TMDB_READ_ACCESS_TOKEN en Vercel.";
            apiNotice.hidden = false;
            filterStatus.textContent = "Los filtros de año y duración requieren conexión con TMDb.";
            filterStatus.hidden = false;
            return;
        }
        filterStatus.hidden = true;
        render();
    })
    .catch((error) => {
        apiNotice.textContent = "Las carátulas y fichas estarán disponibles al servir la app desde Vercel.";
        apiNotice.hidden = false;
        filterStatus.textContent = "No se pudo conectar con TMDb para habilitar los filtros de año y duración.";
        filterStatus.hidden = false;
        console.error("No se pudo comprobar la configuración de TMDb:", error);
    });
