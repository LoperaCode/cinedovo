(function () {
    const movies = [
        "Leviticus",
        "Un muerto a la hora del té",
        "Wicker",
        "Ella McCay",
        "Te van a matar",
        "Dream Scenario",
        "I saw the TV glow",
        "Adolescencia sexo y muerte en campamento miasma",
        "Coyote vs acme",
        "Un amor posible",
        "Primetime",
        "Erase una vez en hollywood",
        "Buena suerte pasalo bien no mueras",
        "La bola negra",
        "Decision to leave",
        "No hay otra opción",
        "The furious",
        "O agente secreto",
        "La odisea",
        "Marty Supreme",
        "Hope",
        "Proyecto Salvación",
        "Resurrection de Bi Gan",
        "Wildwood",
        "Puedes verlo todo",
        "Encuentros en la tercera fase",
        "Motor City",
        "Frankenstein de Guillermo del Toro",
        "Nosferatu",
        "Possible Love"
    ];

    if (typeof module !== "undefined" && module.exports) {
        module.exports = movies;
    } else {
        window.movieTitles = movies;
    }
}());
