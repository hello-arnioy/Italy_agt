"use strict";

const MY_OFFICE = "POPULAR TRAVELS · ROMA";

const MASS_PERMISSION_PEOPLE = (() => {
  const first = [
    "Giulia",
    "Marco",
    "Sara",
    "Luca",
    "Chiara",
    "Alessandro",
    "Francesca",
    "Davide",
    "Elena",
    "Matteo",
    "Valentina",
    "Simone",
    "Laura",
    "Andrea",
    "Martina",
    "Paolo",
    "Federica",
    "Stefano",
    "Anna",
    "Roberto",
    "Ilaria",
    "Tommaso",
    "Noemi",
    "Fabio",
  ];
  const last = [
    "Conti",
    "Ferri",
    "Galli",
    "Moretti",
    "Rinaldi",
    "Bruno",
    "Greco",
    "Marino",
    "Lombardi",
    "Costa",
    "Fontana",
    "Caruso",
    "Mariani",
    "Rizzo",
    "De Luca",
    "Testa",
    "Barbieri",
    "Villa",
    "Serra",
    "Longo",
    "Gatti",
    "Pellegrini",
    "Sala",
    "Monti",
  ];
  const agencies = [
    "VIAGGI SOLE SRL",
    "AGENZIA MARE BLU",
    "ROMA TOUR & TRAVEL",
    "MILANO VIAGGI",
    "LAGUNA HOLIDAYS",
    "NAPOLI EXPRESS TRAVEL",
  ];
  return first.map((given, index) => {
    const surname = last[(index * 7) % last.length];
    const company = index % 5 === 4;
    return {
      id: index + 1,
      office: company ? (index % 2 ? MY_OFFICE : "POPULAR TRAVELS · MILANO") : agencies[index % agencies.length],
      officeType: company ? "company" : "agency",
      username: (given[0] + surname.replace(/\s/g, "")).toUpperCase(),
      name: given + " " + surname,
    };
  });
})();
