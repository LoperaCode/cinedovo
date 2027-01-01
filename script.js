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
const grid = document.querySelector("#movie-grid");
const count = document.querySelector("#result-count");
const searchInput = document.querySelector("#search-input");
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
const watchedMovies = new Set(JSON.parse(localStorage.getItem(storageKey) || "[]"));
const movieSearches = new Map();
let activeFilter = "all";
let apiAvailable = false;
let editingMovieId = null;
let editingOriginalTitle = null;

function normalize(text) {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function displayTitleFor(title) {
    return movieDisplayTitles.get(normalize(title)) || title;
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

async function loadSharedMovies() {
    try {
        const { movies: sharedMovies, matches = [] } = await requestMovieApi("GET");
        for (const match of Array.isArray(matches) ? matches : []) {
            if (typeof match.movie_key === "string" && match.tmdb_id !== undefined) {
                tmdbMatches.set(match.movie_key, {
                    id: String(match.tmdb_id),
                    query: typeof match.search_query === "string" ? match.search_query : match.movie_key
                });
            }
        }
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

async function loadPoster(poster, title) {
    if (poster.dataset.requested) {
        return;
    }
    poster.dataset.requested = "true";

    try {
        const movie = await searchMovie(title);
        const releaseYear = typeof movie?.release_date === "string"
            ? movie.release_date.match(/^\d{4}/)?.[0]
            : null;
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
            const toggle = card?.querySelector(".toggle-watched");
            if (toggle) {
                toggle.setAttribute("aria-label", `${toggle.dataset.action}: ${movie.title}`);
            }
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
    const query = normalize(searchInput.value.trim());
    const visibleMovies = movies
        .map((title, index) => ({ title, index, watched: watchedMovies.has(title) }))
        .filter(({ title, watched }) => {
            const matchesFilter = activeFilter === "all"
                || (activeFilter === "watched" && watched)
                || (activeFilter === "pending" && !watched);
            return matchesFilter && (
                normalize(title).includes(query)
                || normalize(displayTitleFor(title)).includes(query)
            );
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
        const toggle = document.createElement("button");
        toggle.className = "toggle-watched";
        toggle.type = "button";
        toggle.textContent = watched ? "Quitar de vistas" : "Marcar como vista";
        toggle.dataset.action = watched ? "Marcar como pendiente" : "Marcar como vista";
        toggle.setAttribute("aria-label", `${watched ? "Marcar como pendiente" : "Marcar como vista"}: ${displayTitleFor(title)}`);
        toggle.addEventListener("click", () => {
            if (watched) {
                watchedMovies.delete(title);
            } else {
                watchedMovies.add(title);
            }
            localStorage.setItem(storageKey, JSON.stringify([...watchedMovies]));
            render();
        });
        const sharedMovieId = sharedMovieIds.get(normalize(title));
        if (sharedMovieId) {
            const edit = document.createElement("button");
            edit.className = "edit-movie";
            edit.type = "button";
            edit.textContent = "Editar título";
            edit.setAttribute("aria-label", `Editar título: ${displayTitleFor(title)}`);
            edit.addEventListener("click", () => openEditMovie(title, sharedMovieId));
            info.append(state, toggle, edit);
        } else {
            info.append(state, toggle);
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

    content.append(heading, facts, overview, changeMatch);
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
                if (watchedMovies.delete(editingOriginalTitle)) {
                    watchedMovies.add(movie.title);
                    localStorage.setItem(storageKey, JSON.stringify([...watchedMovies]));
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

searchInput.addEventListener("input", render);
render();
loadSharedMovies();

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
