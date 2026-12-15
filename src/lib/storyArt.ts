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
const plates = new Set([
  "117v9gw",
  "12dq3jl",
  "12pov9l",
  "14l7780",
  "169a1li",
  "17pjgz7",
  "188l51a",
  "19u9kaj",
  "1aghk0n",
  "1bz5lc5",
  "1bzi9dj",
  "1dzpzzp",
  "1ehiz6f",
  "1gb1fet",
  "1gkfx4i",
  "1gwxlen",
  "1haujbq",
  "1hixbb4",
  "1hrfd4a",
  "1i239kw",
  "1ikoarr",
  "1ipkbs7",
  "1k3raxy",
  "1kxba7n",
  "1mt7x0g",
  "1ndlnod",
  "1nnk5wp",
  "1oo8rgn",
  "1qbahit",
  "1t6bba6",
  "1voxaro",
  "1yvflff",
  "3fyqv0",
  "5obtct",
  "6b4xdj",
  "a847m2",
  "afzi9s",
  "c93jcw",
  "cde77c",
  "clf07e",
  "dkti26",
  "dxqe3e",
  "fybzud",
  "gez3ts",
  "gx39aq",
  "idppet",
  "jpofwh",
  "l37mmq",
  "n2q8bp",
  "p3wvlu",
  "qo8gxg",
  "ro6ugg",
  "t3os7d",
  "uo9059",
  "wc9eia",
  "x9rurr",
  "xe2ix6",
  "xew06",
  "xyx5jd",
  "y07rli",
]);
const originals: Record<string, number> = { ge04q9: 20, "10ydscn": 12, yt25bo: 21 };
export function printId(story: string) {
  let h = 2166136261;
  for (const char of story.trim().normalize()) h = Math.imul(h ^ char.codePointAt(0)!, 16777619);
  return (h >>> 0).toString(36);
}

// An illustrated cut on the verso of each subject engraving. Use only
// generated numbers and local colours in the SVG, never interpolate story text.
function landscape(seed: number, subject: number) {
  const roll = (n: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
  const [sky, sun, mid, ink] = [
    ["#f9c575", "#be4428", "#996137", "#12393b"],
    ["#144e58", "#ffd382", "#41817d", "#082632"],
    ["#ae4626", "#ffcd66", "#773923", "#162f37"],
    ["#9fc4be", "#da5227", "#3a7070", "#0e3236"],
    ["#2b3547", "#f9c883", "#625768", "#141b29"],
  ][roll(5)];
  const x = 86 + roll(166),
    y = 42 + roll(56),
    r = 31 + roll(32);
  const reverse = roll(2);
  const path = (d: string, fill: string) => '<path d="' + d + '" fill="' + fill + '"/>';
  const ridge = (level: number, depth: number, fill: string) => {
    let line = "M-10 210";
    for (let i = -10; i < 490; i += 12 + roll(38)) line += " L" + i + " " + (level - roll(depth));
    return path(line + " V210Z", fill);
  };
  let scene = '<rect width="480" height="200" fill="' + sky + '"/>';
  for (let angle = 0; angle < 360; angle += 9) {
    scene +=
      '<path transform="translate(' +
      x +
      " " +
      y +
      ") rotate(" +
      angle +
      ')" d="M0 0L400 -5v10Z" fill="#fff4cd" opacity=".28"/>';
  }
  scene += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + sun + '"/>';
  scene += ridge(142, 61, mid);
  const sea = subject === 2 || subject === 18;
  const town = roll(3);
  if (sea) {
    scene += path("M0 141H460V210H0Z", ink);
    for (let i = 0; i < 42; i++)
      scene += path(
        "M" + roll(370) + " " + (145 + roll(55)) + "h" + (8 + roll(42)) + "l-8 2Z",
        sky,
      );
  } else {
    scene += ridge(179, 47, ink);
    const start = roll(170),
      count = 5 + roll(13);
    for (let i = 0; i < count; i++) {
      const px = start + i * 14,
        h = 100 + roll(58);
      let outline = "M0 78V0";
      if (town === 0) outline += "h4v4h5v-4h6";
      if (town === 1) outline += "L8 -" + (6 + roll(40)) + "L16 0";
      if (town === 2) outline += "q8 -21 16 0";
      scene +=
        '<g transform="translate(' +
        px +
        " " +
        h +
        ')">' +
        path(outline + "V78Z", ink) +
        path("M6 6h3v6H6Z", sky) +
        "</g>";
    }
  }
  for (let i = 0, n = 3 + roll(7); i < n; i++)
    scene += path(
      "M" + (30 + roll(272)) + " " + (12 + roll(68)) + "q9 0 12 5q5 -6 14 -5q-9 2 -14 9Z",
      ink,
    );
  let edge = "M0 0H" + (281 + roll(95));
  for (let i = 0; i < 20; i++) edge += "l" + (roll(17) - 8) + " 10";
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 200" preserveAspectRatio="none"><defs><clipPath id="cut">' +
    path(edge + "H0Z", "#000") +
    '</clipPath><pattern id="hatch" width="6" height="5" patternUnits="userSpaceOnUse"><path d="M0 1h6" stroke="#fff2cb" opacity=".25"/><path d="M0 4h6" stroke="#151811" opacity=".23"/></pattern></defs><g transform="' +
    (reverse ? "translate(720 0) scale(-1 1)" : "translate(0 0)") +
    '" clip-path="url(#cut)">' +
    scene +
    '<rect width="480" height="200" fill="url(#hatch)"/></g></svg>';
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
}

export function illustration(story: string) {
  const id = printId(story);
  if (Object.hasOwn(originals, id)) return 'url("/classic/print-' + originals[id] + '.webp")';
  if (plates.has(id)) return 'url("/press/' + id + '.webp")';
  const subject = subjects.find(([pattern]) => pattern.test(story))?.[1] ?? 10;
  return landscape(parseInt(id, 36), subject) + ',url("/classic/print-' + subject + '.webp")';
}
