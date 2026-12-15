export type Card = {
  plate: number;
  year: number;
  title: string;
  clue: string;
  fact: string;
  source: string;
  url: string;
  precision?: "circa" | "traditional";
};

// Fixed examples only. Keys refer to plates on the illustration sheet.
export const cards: Card[] = [
  {
    plate: 0,
    year: 1889,
    title: "Iron above Paris",
    clue: "Gustave Eiffel finishes the tower that will bear his name.",
    fact: "The builders were still working inside when the tower was inaugurated.",
    source: "Eiffel Tower",
    url: "https://www.toureiffel.paris/en/news/history-and-culture/133-years-and-1083-feet",
  },
  {
    plate: 1,
    year: 1889,
    title: "Flower cards",
    clue: "A Kyoto craftsman starts selling painted flower cards. His business will become Nintendo.",
    fact: "Fusajiro Yamauchi sold these cards, called hanafuda, in Kyoto’s Shimogyo district.",
    source: "Nintendo",
    url: "https://www.nintendo.co.jp/corporate/en/history/index.html",
  },
  {
    plate: 2,
    year: 1889,
    title: "Around the world",
    clue: "Nellie Bly sets off to beat the fictional traveler in Jules Verne’s Around the World in Eighty Days.",
    fact: "Bly finished in 72 days. A crowd turned out in New Jersey to meet her.",
    source: "Library of Congress",
    url: "https://guides.loc.gov/chronicling-america-nellie-bly",
  },
  {
    plate: 3,
    year: -776,
    title: "A race at Olympia",
    clue: "The traditional record of the Olympic Games begins in Greece.",
    fact: "The games at Olympia probably began even earlier. This is the date used for the official record.",
    source: "British Museum",
    url: "https://www.britishmuseum.org/sites/default/files/2019-09/british_museum_olympic_games.pdf#page=2",
    precision: "traditional",
  },
  {
    plate: 4,
    year: -2550,
    title: "A mountain of stone",
    clue: "Pharaoh Khufu commissions the first of the great pyramids at Giza.",
    fact: "This date estimates when work began. Khufu chose the Giza plateau for his pyramid.",
    source: "National Geographic",
    url: "https://www.nationalgeographic.com/history/article/giza-pyramids",
    precision: "circa",
  },
  {
    plate: 5,
    year: 1455,
    title: "Type and ink",
    clue: "Gutenberg’s workshop completes printing its famous Bible.",
    fact: "One clue to the date is a note on the binding of a single copy in Paris.",
    source: "Library of Congress",
    url: "https://www.loc.gov/item/2021666734/",
    precision: "circa",
  },
  {
    plate: 6,
    year: 1773,
    title: "Tea in the harbor",
    clue: "Protesters throw a cargo of tea overboard in Boston.",
    fact: "All 342 chests came from just three ships.",
    source: "National Park Service",
    url: "https://home.nps.gov/articles/000/boston-tea-party-in-real-time.htm",
  },
  {
    plate: 7,
    year: 1783,
    title: "Royal passengers",
    clue: "A hot-air balloon rises over Versailles with three animals in its basket.",
    fact: "A sheep, a rooster and a duck flew together in the Montgolfier experiment.",
    source: "Palace of Versailles",
    url: "https://en.chateauversailles.fr/discover/history/great-characters/louis-xvi",
  },
  {
    plate: 8,
    year: 1876,
    title: "A voice on a wire",
    clue: "Alexander Graham Bell receives a US patent for the telephone.",
    fact: "Another inventor, Elisha Gray, disputed Bell’s claim.",
    source: "Library of Congress",
    url: "https://guides.loc.gov/chronicling-america-telephone-invention",
  },
  {
    plate: 9,
    year: 1903,
    title: "Twelve seconds",
    clue: "The Wright brothers fly their powered machine over the sands of North Carolina.",
    fact: "Orville piloted that first flight. He was airborne for just twelve seconds.",
    source: "National Park Service",
    url: "https://www.nps.gov/places/000/first-flight-landing.htm",
  },
  {
    plate: 10,
    year: 1969,
    title: "Footprints in dust",
    clue: "Apollo 11 carries the first people to walk on the Moon.",
    fact: "The crew left a plaque on the lunar surface. The whole trip took eight days.",
    source: "NASA",
    url: "https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11ov.html",
  },
  {
    plate: 11,
    year: 1990,
    title: "A web of links",
    clue: "Tim Berners-Lee gets the first web browser and server running at CERN.",
    fact: "The first web address belonged to the very lab where the browser ran.",
    source: "CERN",
    url: "https://home.cern/science/computing/the-birth-of-the-web/short-history-web/",
  },
  {
    plate: 12,
    year: 80,
    title: "The Colosseum",
    clue: "Emperor Titus opens Rome’s new amphitheatre.",
    fact: "The celebrations stretched from June into September.",
    source: "Colosseum Archaeological Park",
    url: "https://colosseo.it/en/event/blood-and-the-arena/",
  },
];

export function dateLabel(card: Card) {
  return (
    (card.precision === "circa" ? "c. " : "") +
    Math.abs(card.year) +
    (card.year < 0 ? " BC" : card.year < 1000 ? " AD" : "")
  );
}

// Every game can return to the same material, in a different starting order.
export const editions = [
  { plates: [1, 2, 0], clues: [cards[1].clue, cards[2].clue, cards[0].clue] },
  {
    plates: [9],
    clues: [
      "A pilot takes off from the sand. In twelve seconds, his machine is back on the ground.",
      "The flight takes place on the windy coast of North Carolina.",
      "Orville Wright is at the controls of the Wright Flyer.",
    ],
  },
  {
    plates: [6],
    clues: [
      "In a single night, the cargoes of three ships end up in the harbor.",
      "The cargo belongs to the East India Company. The port is Boston.",
      "Protesters dump 342 chests of tea into the water.",
    ],
  },
  {
    plates: [10],
    clues: [
      "A crew leaves behind a plaque far beyond the reach of any visitor on Earth.",
      "The trip out and back takes just eight days.",
      "Apollo 11 has made the first crewed landing on the Moon.",
    ],
  },
];
export const anchor = cards[12];
export const thread = [9, 3, 5, 10, 6, 4, 11, 7, 0, 8].map((index) => cards[index]);
