// Illustrations follow words the player can already see. No date or hidden clue is consulted.
const subjects: [RegExp, number][] = [
  [/Eiffel/i, 12],
  [/Nintendo|hanafuda/i, 13],
  [/Nellie Bly/i, 14],
  [/ancient olymp|olympia\b/i, 15],
  [/pyramids?|pharaoh/i, 16],
  [/printing|gutenberg|movable type/i, 17],
  [/tea party|tea into|chests of tea/i, 18],
  [/hot.air balloon|Montgolfier/i, 19],
  [/telephone|Alexander Graham Bell/i, 20],
  [/Wright brothers|Wright Flyer|Orville Wright|Kitty Hawk/i, 21],
  [/Apollo 11|moon landing|Neil Armstrong/i, 22],
  [/World Wide Web|Berners-Lee|computer|web browser/i, 23],
  [/olympic|athlete|marathon|championship|tournament|football|baseball|sport/i, 11],
  [/railway|railroad|locomotive|train station/i, 8],
  [
    /planet|telescope|astronom|eclipse|moon|orbit|spacecraft|comet|satellite|rover|space |voyager|sputnik|nasa/i,
    6,
  ],
  [/music|artis|sculpt|opera\b|paint|exhibition|museum|theat/i, 7],
  [/shogun|coronat|crown|queen|\bking\b|empero|monarch|throne|prince/i, 5],
  [
    /philosoph|academy|greek|athens|plato|aristotle|temple|pontifex|sacred|senate|orator|ancient rome/i,
    0,
  ],
  [/\bship|voyage|fleet|sail|naval|harbou?r|maritime|expedition|explorer/i, 2],
  [
    /bastille|fortress|siege|castle|wall|army|battle|conquer|invad|troops|military|legion|revolt|rebellion|defeat|fortif|stronghold|fight|surrender/i,
    1,
  ],
  [/marco polo|pilgrimage|silk road|caravan|camel|desert|trade route/i, 3],
  [
    /publishe|novel|author|poet|writ|treaty|declar|constitution|law\b|act\b|signs?\b|papers?|book|university|parliament|minister|announc|vote|calendar|harvard|independen|magna carta|election|congress|president/i,
    4,
  ],
  [/tram|subway|skyscraper|motor|automobile|film|television|broadcast/i, 9],
];
export function illustration(story: string) {
  return (
    "/classic/print-" + (subjects.find(([pattern]) => pattern.test(story))?.[1] ?? 10) + ".webp"
  );
}
