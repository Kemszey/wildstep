// Every value we may want to tune lives here.

export const STEPS = {
  usualEntries: 15,        // "usual" is the average of this many entries that count
  usualMinimum: 2000,
  smallShare: 0.3,         // below this share of usual, an entry does not count
  highShare: 3,            // above this many times usual, ask "is this right?"
  highNeedsEntries: 3,     // ...but only once there is some history to compare with
  highAlways: 40000,       // above this, always ask
  most: 200000,            // above this, it must be a typing mistake
};

// Days on which nothing grows and nothing decays. A year counts from the first entry.
export const PAUSE = { days: 30, year: 365 };

export const GROWTH = {
  // How likely each kind is, compared with the others.
  chances: { trees: 3, settlement: 3, water: 2, hill: 2 },
  firstKind: 'settlement', // the first entry lights the campfire
  smallest: 0.3,           // size 1 is a usual day
  largest: 3,
  // How many tiles a thing covers: fixed + perSize x size.
  tiles: {
    trees: { fixed: 2, perSize: 3 },
    water: { fixed: 1, perSize: 2 },   // plus a shore all the way round
    hill: { fixed: 3, perSize: 5 },
    settlement: { fixed: 1, perSize: 3 }, // new meadow beside the houses
    field: { fixed: 2, perSize: 3 },
    mountain: { fixed: 4, perSize: 6 },
    oldwood: { fixed: 5, perSize: 4 },
    marsh: { fixed: 2, perSize: 4 },
    meadow: { fixed: 3, perSize: 5 },
    farm: { fixed: 4, perSize: 8 },    // the house, and the fields around it
  },
  // Water mostly makes existing lakes bigger. A new pond only starts while there
  // are few of them: this many, plus one more each time the land grows this much.
  lakesAtFirst: 2,
  tilesPerLake: 400,
  lakesApart: 10,          // how far from other water a new pond tries to start
  lakesJoinWithin: 9,      // lakes this close grow towards each other
  lakesWind: 3.2,          // how strongly the lie of the land pulls a lake into bays and arms (0 = round)
  lakesBay: 3,             // how many tiles wide such a bay or arm is
  lakesRound: 0.3,         // how strongly a lake stays together
  lakesUnbox: 4,           // how strongly a lake avoids becoming a rectangle,
  lakesShape: 60,          // up to this many tiles
  lakesFill: 0.15,         // how gladly it fills corners
  lakesPull: 2,            // how strongly lakes that are close grow towards each other
  lakeLarge: 45,           // from this many tiles, other lakes get their turn first
  // Settlements work like lakes: few of them, growing towards each other. Places
  // that meet become one, and that is how a town becomes a city.
  settlementsAtFirst: 1,   // how many more, and how large each becomes, is in PLACES
  settlementsApart: 12,    // how far from the others a new one tries to start
  townsJoinWithin: 14,     // places this close grow towards each other
  // Buildings needed to become a village, a town and a city.
  townSizes: [7, 34, 80],
  citiesMost: 2,
  // Roads link places that have houses, one stretch at a time, and never cross water.
  // Compared with 1 for grass: higher means a longer way round.
  roadCosts: { trees: 4.5, hill: 6, oldwood: 7, mountain: 14, marsh: 6, meadow: 1.5 },
  // Mountains and giant woods gather: one grows until it is large before the next begins,
  // and there is room for one more each time the land grows by `per` tiles.
  gather: { mountain: { large: 120, per: 900 }, oldwood: { large: 90, per: 1100 } },
  roadWinds: 0.6,          // how much chance bends a road on its way
  roadLongest: 90,         // a place that is harder to reach than this gets no road
  // Lanes: small ways to farms, fields, standing stones and the lighthouse. At most this many come with a
  // settlement's growth, no harder to go than `longest`, and to this share of all such places.
  lanes: { perDay: 2, longest: 22, share: 0.85, inTown: 6 },
  // A second road between places that are this near, if the way by road is `detour` times as long.
  shortcuts: { chance: 0.5, near: 22, detour: 2.4, longest: 45 },
  // Fields come with a settlement's growth, on plain grass near the houses.
  fieldChance: 0.75,
  fieldsPerBuilding: 1.3,
  fieldsMost: 90,          // tiles of field around one place
  fieldReach: 7,           // how far from the houses
  villageRadius: 4.3,      // lakes stay out of this circle
  newVillageTiles: 12,
};

// Every land has a river, which the seed plans at the start: see rivers.js. Changing these
// only changes rivers that have not been planned yet.
export const RIVERS = {
  common: ['brook', 'river', 'river', 'broad'],
  sizes: { brook: 0.95, river: 1.25, broad: 1.7 }, // half the width, in tiles
  names: { brook: 'narrow', river: 'middle-sized', broad: 'broad' },
  bends: [0.6, 1.25],      // how much it winds
  away: [8.5, 12.5],       // how far from the first campfire it passes
  slant: 0.95,             // how far it may turn away from straight down the screen; 1.57 is level
  closesWithin: 6,         // parts of a river this close to each other are joined up
  second: 0.4,             // the share of lands where another one meets it
  lakesJoinWithin: 6,      // lakes this close grow towards it
};

// Some new lands have a rift, which the seed plans at the start: see rift.js.
export const RIFT = {
  share: 0.25,             // the share of new lands that have one
  half: [1.8, 2.5],        // half its width in the middle, in tiles
  long: [22, 34],
  away: [12, 16],          // from the first campfire to its middle
  clear: 8.5,              // no part of it comes closer than this
  tilt: 35,                // degrees it may turn away from level, either way, as we see it on the screen
  view: 8,                 // no mountains or giant woods this close in front of it
  closesWithin: 6,         // parts of it this close to each other are joined up
  deep: 4.1,               // the wall we look at, when it lies level; deeper when it is turned
  deepNear: 1.4,           // the other one, which cannot be seen
};

// Many new lands without a rift lie by the sea, which the seed plans at the start: see sea.js.
export const SEA = {
  share: 0.667,            // of the lands without a rift, which makes about half of all lands
  turn: 85,                // degrees it may lie to either side of straight down the screen
  // How likely each kind of coast is, and how far the nearest water is from the first campfire.
  // Lands from before the others existed have a beach.
  coasts: { beach: 0.25, cliffs: 0.25, fjord: 0.25, islands: 0.25 },
  away: { beach: [8.5, 12.5], cliffs: [11, 14], fjord: [10, 15], islands: [8.5, 12] },
  cliffTurn: 52,           // cliffs only where the coast is turned less than this, or we would not see the rock
  // The fjord: how long, half its width, how much it bends, and how far it stays from the campfire.
  fjord: { long: [17, 26], half: [1.7, 2.3], bend: [0.8, 2.2], clear: 10 },
  // How high the rock stands above the water, and how far inland the ground slopes up to it.
  cliffHeight: { cliffs: [2.1, 3], fjord: [2.6, 3.5] },
  cliffDip: 0.45,          // how low a cliff dips between its crests, as a share of its height
  cliffGap: 16,            // where the coast turns away for fewer tiles than this, the cliff runs on
  stacksApart: [8, 18],    // tiles of cliff from one group of pillars or arches to the next
  cliffReach: 10,
  cliffBank: 3.2,          // tiles of land that show behind the edge of a cliff from the start
  // Few but large islands, each of two or three parts that have grown together, and open water for boats.
  // `apart` is between islands, `channel` between them and the land.
  islets: { tries: 80, most: 5, parts: [2, 3], size: [1.9, 3.3], out: [7, 13], apart: 4.5, channel: 3.2 },
  // How the coast winds: how far in and out, and how long each bend is.
  waves: [[[2.5, 6], [50, 80]], [[0.6, 1.3], [18, 27]], [[0.1, 0.22], [7, 10]]],
  beach: 1.3,              // tiles of sand
  narrowest: 3.5,          // how many tiles of sea there are at first
  widens: 0.17,            // and how fast that grows with the land
  widest: 15,
  closesWithin: 10,        // parts of the coast this close to each other are joined up
  lakesApart: 3,           // no lakes this close to the beach
  harbour: {
    from: 9,               // tiles from the first campfire
    most: 3,               // for the whole land; a cliff opens for one only
    apart: 18,
    clear: 5,              // no lighthouse, rocks or pillars this close
    opens: [3.2, 5.6],     // how far from its middle a cliff begins again, and stands at full height
    buildings: 4,          // houses a place needs to build one
    reach: 16,             // and how far away it may lie
    lightFrom: 9,          // houses the place needs before the lighthouse comes
    grownWithin: 8,        // while the houses are further away than this it stays a fishing village
  },
  duneHeight: 0.26,
};

// Boats, by the size of the place: see boats.js. `speed` is in tiles a second.
export const BOATS = {
  speed: { row: 0.13, fishing: 0.24, sail: 0.3, cutter: 0.27, ferry: 0.32 },
  rests: [8, 30],          // seconds that one lies still while it fishes
  moored: [60, 260],        // and between two trips
  trips: [1, 3],           // places it sails to before it goes home
  stormFrom: 1.75,         // the wind that keeps every boat at home
  most: 4,                 // out at the same time, in a large sea
  watersPer: 170,          // tiles of open water for each of them
  apart: 3.2,              // from here on they steer aside, and
  stopAt: 1.7,             // this close one of them waits
  winter: ['fishing', 'cutter', 'ferry'], // the ones that also go out in winter
};

// The light of the lighthouse, slowly going round.
// Waves that burst in a storm. How high the sea itself goes is `heave` in weather.js.
export const SPRAY = {
  places: 60,              // at most, along the whole coast
  drops: 60,               // for each of them
  level: -0.1,             // where the water stands
};

export const LIGHTHOUSE = {
  wait: 3,                 // seconds before a repaired lamp is lit
  relit: 14,               // seconds that everybody can see its light come back, also by day
  turn: 15,                // seconds for once around; must fit a whole number of times in an hour
  long: 15,                // tiles it reaches
  bright: 0.5,
  calm: 7,                 // tiles to the nearest house when it is built, and later never fewer than
  townsStay: 5.5,          // and woods and mountains
  woodsStay: 4.5,
  fromHarbour: 6,
  fromForest: 2.2,         // better still, further
  fromGiants: 4,
};

// Curtains of light that rise out of the rift, on some clear nights.
export const AURORA = {
  chance: 0.35,            // of nights
  comes: 9,                // seconds to appear and to fade
  height: 9,
  hush: 0.34,              // how much darker the rest of the night gets, so that it stands out
  bright: 0.72,            // low enough to see through, also where curtains overlap
  landLight: 0.42,         // how much it lights the land close by
};

// Roads cross a river, or a narrow part of a lake, on a bridge.
export const BRIDGES = {
  longest: 6,              // tiles of water
  longestRift: 10,         // tiles of rift
  squareness: 0.65,        // how directly it must cross the rift: 1 is right across, 0 is along it
  cost: 5,                 // compared with 1 for a tile of grass
  costPerTile: 2.5,
  apart: 5,                // no other bridge this close, unless the road is already there
  halfTown: 3,             // buildings a town needs on both sides to build one of its own
};

// The character of a land: see nature.js. What is chosen is saved with the land, so
// anything may be added to these lists, but nothing in them renamed or removed.
export const NATURE = {
  // How likely each kind of growth is in every land, and what its leanings add.
  chances: { settlement: 5.4, trees: 2, water: 1.2, hill: 0.9, meadow: 1, mountain: 0.2, marsh: 0.3, oldwood: 0.4, farm: 0.5 },
  secondShare: 0.35,       // how much the second leaning counts, compared with the main one
  leans: {
    lakes: { name: 'Lakes', more: { water: 4, marsh: 1.6 }, growth: { tilesPerLake: 330, lakeLarge: 220, lakesJoinWithin: 12 } },
    mountains: { name: 'Mountains', more: { mountain: 4.6, hill: 0.6 }, growth: { tilesPerLake: 900, gather: { mountain: { large: 320, per: 500 }, oldwood: { large: 90, per: 1100 } } } },
    forest: { name: 'Forest', more: { trees: 3, oldwood: 2.6 }, growth: { tilesPerLake: 700, gather: { mountain: { large: 120, per: 900 }, oldwood: { large: 260, per: 700 } } } },
    farmland: { name: 'Farmland', more: { farm: 3.2, meadow: 1.8, settlement: 0.6 }, growth: { tilesPerLake: 900 } },
  },
  // Each of these gathers on one side of the land: woods, mountains, and water.
  // Low hills stay out of it, because they would break up the mountains.
  regions: { trees: 0, oldwood: 0, mountain: 1, water: 2, marsh: 2 },
  regionReach: 0.7,        // how far out that is: 1 is the edge
  strays: 0.22,            // the share that grows somewhere else
  mountainHeight: 8,     // how high the very widest mountains could get
};

// How people settle in a land. `shares` says how large each place becomes, compared with the first:
// whoever has the least of its share is most likely to grow next. `more` makes building days more or
// less common, `per` is how much land it takes for one more place, and `joins` lets places grow
// towards each other until they are one. `apart` replaces `settlementsApart`. From `large` buildings on, other places get their turn first.
// Saved by name, so never rename or remove any.
export const PLACES = {
  metropolis: { name: 'one great city', shares: [1, 0.14, 0.12, 0.1], per: 420, most: 5, more: 1.4, joins: true, large: 260 },
  twins: { name: 'two cities', shares: [1, 0.85, 0.18, 0.14, 0.1], per: 330, most: 5, more: 1.6, apart: 24, large: 170 },
  towns: { name: 'several towns', shares: [1, 0.8, 0.65, 0.5, 0.15, 0.1], per: 330, most: 6, more: 1, large: 120 },
  town: { name: 'one large town and its villages', shares: [1, 0.36, 0.3, 0.24, 0.2, 0.15], per: 300, most: 6, more: 0.8, large: 130 },
  villages: { name: 'many villages', shares: [1, 0.6, 0.55, 0.5, 0.5, 0.45, 0.45, 0.4, 0.4], per: 200, most: 9, more: 0.9, large: 80 },
};
// Which of them each kind of land has. Repeats are more common.
export const PLACES_IN = {
  lakes: ['metropolis', 'twins', 'twins', 'towns', 'towns', 'town', 'villages'],
  mountains: ['metropolis', 'twins', 'towns', 'town', 'town', 'villages', 'villages'],
  forest: ['metropolis', 'metropolis', 'twins', 'towns', 'town', 'town', 'villages'],
  farmland: ['metropolis', 'twins', 'towns', 'towns', 'town', 'villages', 'villages'],
};
export const SETTLING = {
  uneven: 0.3,             // how much the shares differ from land to land
  luck: 1.2,               // chance, compared with the share, in who grows next
  elsewhere: 0.35,         // how often the second place is the main one, and not the first
  green: 6,                // tiles of open land that places like to keep between them, if they do not join
  never: 3,                // and closer than this they never build
  long: 0.8,               // how much longer than wide a place may get
  uneasy: 2.2,             // how much its outline follows the lie of the land instead of a circle
};

// The trees of a land. Repeats are more common.
export const WOODS = {
  mixed: ['pine', 'pine', 'round', 'birch'],
  spruce: ['spruce', 'spruce', 'spruce', 'birch'],
  oak: ['oak', 'oak', 'round', 'birch'],
  birch: ['birch', 'birch', 'birch', 'pine'],
  poplar: ['poplar', 'poplar', 'oak', 'round'],
  larch: ['larch', 'larch', 'spruce', 'larch'],
};

// What the meadows of a land are full of.
export const BLOOMS = {
  heather: { model: 'heather', colour: 0xb77fc4 },
  lupins: { model: 'cosmos', colour: 0x9a86f0 },
  fireweed: { model: 'cosmos', colour: 0xf078b4 },
  daisies: { model: 'daisy', colour: 0xffffff },
  buttercups: { model: 'daisy', colour: 0xffd63a },
  cornflowers: { model: 'daisy', colour: 0x4d78ee },
};

// The small flowers all over a land in summer.
export const SUMMER_FLOWERS = {
  poppies: [0xe23d2c, 0xe23d2c, 0xd8322a, 0x4f6fe0],
  bluebells: [0x4f6fe0, 0x5c7cf0, 0x6a5fd8, 0xffffff],
  marguerites: [0xffffff, 0xffffff, 0xfff3c0, 0xffd63a],
  mallows: [0xe86fae, 0xd95a9c, 0xf2a0cb, 0xffffff],
  marigolds: [0xf59a23, 0xf5b52e, 0xe8802a, 0xffd63a],
};

// Some things are drawn as something else than they first were. Saves keep the old name.
export const NEW_NAMES = { lavender: 'tulips', lupins: 'purple cosmos', fireweed: 'pink cosmos' };

export const CROP_NAMES = ['wheat', 'rye', 'rape', 'cabbage', 'orchard', 'hay', 'pasture', 'lavender', 'vines', 'sunflowers', 'pumpkins', 'flax'];

export const SHOW = {
  liftSeconds: 1.6,        // a mountain rising higher as it grows wider
  glideSeconds: 1,         // the view moves to the new growth
  riseSeconds: 0.7,        // one tile rising
  popSeconds: 0.6,         // one tree or house popping up
  risingFor: 1.4,          // all the tiles together
  poppingFor: 2.4,         // all the trees and houses together
  roadFor: 2,              // a new road being laid, from one end to the other
  // Recovery, the "circle of life". After a small repair it is gentler.
  waveSeconds: 3,          // crossing the whole land
  frontSeconds: 0.45,      // how long the edge takes to pass one place
  frontWidth: 1.3,         // ...but the edge is never narrower than this, in tiles
  frontLift: 0.32,         // how high the ground swells under the edge
  frontGlow: 0.85,         // how brightly the edge shines
  sparksPerTile: 2.5,
  sparksMost: 600,
  sparkSeconds: 1.8,       // one spark rising and fading
  fadeSeconds: 5,          // decay: all the patches together, newest first
  patchFadeSeconds: 1.2,   // decay: one patch fading
  patchGapSeconds: 0.5,    // decay: the longest wait before the next patch
  zoom: 1.5,
};

// Test mode: how long the time-lapses take.
export const PLAY = {
  month: { days: 30, seconds: 10 },
  year: { days: 365, seconds: 45 },
};

// Life in the houses, as [hour, share]. 0.5 means about half of them.
export const HOMES = {
  windows: [[0, 0.16], [2, 0.06], [5, 0.08], [7, 0.4], [9, 0.2], [15, 0.25], [17, 0.45], [20, 0.55], [22, 0.42], [24, 0.16]],
  fires: [[0, 0.2], [5, 0.2], [7, 0.75], [9, 0.45], [15, 0.45], [18, 1], [21, 0.9], [24, 0.2]],
  summerFires: 0.2,        // the largest share of chimneys that smoke in summer
  winterFires: 0.6,        // ...and in winter
  windowChanges: 20,       // about how many times an hour a window may change
  fireChanges: 12,
};

// Cows and sheep. Seconds are [shortest, longest].
export const ANIMALS = {
  speed: { cow: 0.15, sheep: 0.2 }, // tiles in a second
  seconds: { graze: [3, 8], look: [1.5, 4], lie: [20, 50], walk: [0, 0] },
};

// Seasons go round by themselves, counted from the first walk.
export const SEASONS = {
  days: 14,                // how long each one lasts
  arrival: 0.3,            // the share of a season in which trees change one after another
  snowLies: 0.85,          // how much snow covers the land in winter, between snowfalls
  // `chance` of rain, snow or thunder in any 3 hours on a usual day; `cold` is the chance
  // that it is snow, `thunder` that rain is a thunderstorm, and `rougher` adds strength.
  weather: {
    spring: { chance: 0.36, cold: 0.06, thunder: 0.14, rougher: 0 },
    summer: { chance: 0.26, cold: 0, thunder: 0.42, rougher: 0 },
    autumn: { chance: 0.46, cold: 0.05, thunder: 0.12, rougher: 0.18 },
    winter: { chance: 0.42, cold: 0.9, thunder: 0.02, rougher: 0.05 },
  },
  // The colour of sunlight, as red, green and blue.
  light: [[0.98, 1, 1], [1.08, 1, 0.84], [1.07, 0.95, 0.8], [0.9, 0.97, 1.1]],
  // Fallen leaves: how far the wind carries them past the crown of their tree, how much of the ground
  // they cover right under it, and how finely their map is drawn (in parts of a tile).
  leaves: { blown: 0.75, most: 0.45, mapParts: 5 },
};

// Tiny lights on summer nights.
export const FIREFLIES = {
  size: 0.13,              // across, halo included, where a tile is 1
  leastPixels: 3.5,        // never smaller or larger on the screen than this
  mostPixels: 11,
  cosyTile: 3.2,           // how many live on a tile by the water or the edge of a wood
  openTile: 0.8,           // and in other places
};

export const WEATHER = {
  hours: 3,                // the weather may change this often
  // How likely each kind is depends on the season: see SEASONS.
  coldDays: 3,             // cold comes for this many days at a time
  drabAfter: 10,           // after this many missed days there is only thin rain or snow
  // Seconds to come and to go.
  changeSeconds: { cover: [14, 10], wet: [5, 14], sun: [6, 4], other: [4, 4] },
  boltGap: [2, 7],         // seconds between bolts in the heaviest storm
  // From the calmest to the wildest weather. Speed is in tiles a second, straight
  // down; slant is how many tiles something blows sideways for each tile it falls.
  rainSpeed: [9, 17],
  rainSlant: [0.05, 1.1],
  snowSpeed: [1.2, 3.8],
  snowSlant: [0.1, 2.3],
  // Where the wind blows to on the screen, in degrees: 0 is to the right, 90 towards us, 180 to the left. Every
  // day has a way of its own, and `windShifts` is how far it strays from that during the day. It never
  // blows straight away from us (270): seen from behind, rain and snow would shrink to dots.
  windWays: [-15, 195],
  windShifts: 20,
  windTurns: 9,            // degrees a second, at most
  dropsMost: 10000,
  splashesMost: 1200,
  flakesMost: 20000,
  veilsMost: 700,
  leavesMost: 260,         // leaves or petals in the air, of each colour
  cloudsMost: 16,
  cloudHeight: 8,
};

// The shadows of clouds that glide over the land by day, in clear weather. Every day has its own, by chance
// between these two numbers.
export const CLOUD_SHADOWS = {
  dark: [0.38, 0.42],      // how much light they take away
  size: [22, 30],          // how large they are, in tiles
  speed: [0.6, 2],         // tiles a second, in a faint and in a fresh breeze. Half of all days stay below 1
  breeze: [0.8, 1.3],      // how much that same breeze moves trees and smoke, where 1 is the usual wind
  cover: [0.05, 0.55],     // how much of the land lies in shade; most days are in between
  atFirst: [0.2, 0.6],     // how much of the land may lie in shade when the app opens
  changeSeconds: 2,        // when a new day brings others, the old ones fade away and the new ones come
};

// Strange things. They come with a day's growth, and stay.
export const ANOMALIES = {
  after: 6,                // none until this many things have grown
  daysBetween: 35,         // walking days between two of them, on average, with usual days
  boldness: 1.5,           // how much sooner bigger days bring one: 0 is not at all
  // `most` is for one land. New looks can be added at any time.
  // `retired`: no land gets one any more, and those that are there stay in the save but are not shown.
  // New kinds need a name of their own. Lands that began without any get them as they grow.
  kinds: {
    island: { retired: true, most: 4, looks: ['cottage', 'grove', 'falls', 'lighthouse', 'blossom'] },
    stones: { retired: true, most: 3, looks: ['ring', 'spiral', 'avenue', 'giants'] },
  },
  // How high an island floats, as it is neglected. In ruins it has nearly come down.
  islandHeight: { healthy: 3.7, dim: 3.3, weeds: 2.6, ruins: 0 }, // in ruins it lies on the ground
  riseSeconds: 2.6,        // an island rising out of the land
};

export const SKY = {
  latitude: 58.59,         // Norrköping
  longitude: 16.19,
};

export const DECAY = {
  // Days without a counting entry before each stage: a new level every 10 days, and 30 in all, as many
  // as there are rest days in a year. The newest growth reaches a stage first; the oldest holds out longest.
  stages: [
    { name: 'dim', newest: 1, oldest: 5 },
    { name: 'weeds', newest: 10, oldest: 14 },
    { name: 'ruins', newest: 20, oldest: 26 },
  ],
  // On a small land everything fades nearly together. The full difference
  // between newest and oldest needs this many things.
  fullSpread: 20,
  longAway: 30,            // the line of the heartbeat is flat, and the first day back always counts. Nothing is ever lost
};

// Coming back: see repair.js. All of it is a first guess, to be tuned by trying.
export const REPAIR = {
  slight: 10,              // under this many missed days everything heals
  sure: 20,                // from this many on, something always stays behind as a scar
  most: 30,                // as many days to repair as were missed, but never more than this
  scarChance: [0.2, 0.8],  // in between it is up to chance: after 10 missed days, and after 19
  smallScar: 0.03,         // ...and then this share of the land stays behind, at least one thing
  efforts: [0.3, 1, 3],    // steps against the rolling average: few, an average day, and the most that counts
  saves: {                 // the share of the land that is saved with such steps on every repair day
    shortest: [0.6, 0.85, 0.95], // after 20 missed days
    longest: [0.25, 0.6, 0.85],  // after 30 or more
  },
  pace: [0.5, 1, 2],       // how fast the rest heals, where 1 is just in time
  passedOver: 0.12,        // the share of things left for last, scattered between what is repaired
  newGrowth: 0.5,          // most of the effort goes into repair, so new things stay this small
};

// How each stage looks. 1 is full strength, 0 is none.
export const STAGE_LOOK = {
  healthy: { light: 1, move: 1, drab: 0, puffs: 5 },
  dim: { light: 0.3, move: 0.5, drab: 0.42, puffs: 2 },
  weeds: { light: 0, move: 0, drab: 0.72, puffs: 0 },
  ruins: { light: 0, move: 0, drab: 0.92, puffs: 0 },
};

export const LAND = {
  startRadius: 5,      // size of the first patch of grass, in tiles
  soilDepth: 1.1,
  // The outer edge is evened out over this many corners each way, with these weights. `edgeFill` is how far
  // it may reach out into a notch, `edgeCut` how far in at a corner that sticks out.
  edgeReach: [0.95, 0.8, 0.6, 0.4, 0.2],
  edgeFill: 0.65,
  edgeCut: 0.36,
  edgeRoom: 0.28, // ground that is always left between the middle of a tile and its open sides
  roadSmooth: 24,          // how far the bends of a road are drawn out,
  roadWander: 0.22,        // and how far it wanders to the side where it is straight
  roadStray: 0.75,         // the furthest a road leaves the middle of its tiles, over open ground
  tuftsPerTile: 2.2,
  waterLevel: -0.13,
};

// The clock at the top goes from warm cream just after midnight to amber when the day locks.
export const COUNTDOWN = { from: [216, 200, 184], to: [245, 185, 113] };

export const POPUP = {
  fadeSeconds: 0.25,   // as long as `leaving` in style.css
};

// How many pictures a second are drawn. Fewer keep phones cool and save their battery.
export const PACE = {
  lively: 60,         // while the map is moved, or something grows, fades or recovers
  calm: 30,           // while the land is only looked at
  resting: 20,        // when nobody has touched it for a while
  livelySeconds: 1.5, // how long it stays lively after a touch, so that the map can coast
  restsAfter: 120,    // seconds
};

export const VIEW = {
  size: 13,           // how many tiles fit across the shorter side of the screen
  minZoom: 0.6,        // compared with a view of the whole land
  maxZoom: 4,
  fingerSpeed: 1.25,  // how far the land moves for each bit a finger moves; 1 sticks to the finger
  panMargin: 2,        // how far past the edge you can drag, in tiles
  furthestHome: 0.4,   // how far out the recentre button zooms for big lands
  glideSeconds: 0.8,
};

export const COLOURS = {
  frame: 0x12171c,
  grass: [0x7fae55, 0x88b85b, 0x76a550, 0x91bd63],
  tuft: [0x5f9444, 0x6da04a, 0x9cc46a],
  turf: 0x5f8a41,
  soil: [0x7a5a3e, 0x6d4f37, 0x836347],
  forest: [0x5f8f45, 0x678f42, 0x58873f],
  // Walls of cottages, of town and city houses, and of landmarks. Repeats are more common.
  cottage: [0xa8443a, 0xa8443a, 0x9c3b32, 0xb4503f, 0xe0b45c, 0xd9a441, 0xe9e4d6, 0xe9e4d6, 0x9db4c0, 0xa8b48c, 0x9a8f80, 0x7d5a42],
  plaster: [0xd9a648, 0xe3bf74, 0xcf8f7e, 0xdba999, 0xe8dcbc, 0xf0e9d8, 0x9fb08a, 0x8fa6b5, 0xb9c4c4, 0xc4734f, 0xa5604a, 0xb8a27c],
  brick: [0xa9573f, 0x94503f, 0xb5704f, 0xc9a266],
  bridge: [0xa8443a, 0xe9e4d6, 0x5f7f58, 0x4f7484, 0x8f6b4e, 0xd9a441, 0x3f5f5a], // painted wood and iron
  barn: [0xa8443a, 0x9c3b32, 0x8f3a30, 0x7d5a42],
  mill: [0xe9e4d6, 0xe9e4d6, 0xa8443a, 0xb9a88c],
  tent: [0xffffff, 0xffe9d0, 0xe6f0d8, 0xffc9a8, 0xd8e4ea],
  roof: [0x4d4a50, 0x4c5158, 0x7a4638, 0x8d4b39, 0x9a5a42, 0x5a4a40, 0x5d636b, 0x59624f],
  road: 0xd0b583,
  roadMiddle: 0xacb06c,    // the grass between the wheel tracks
  // The ground under each crop.
  crops: {
    wheat: [0xc2a050, 0xbb994a, 0xc8a858],
    rye: [0xb5a566, 0xae9e60, 0xbbac70],
    rape: [0x8fa345, 0x889c40, 0x97ab4c],
    cabbage: [0x7a5b40, 0x745639, 0x806147],
    hay: [0xa9bd63, 0xa2b65c, 0xb1c46c],
    pasture: [0x86b558, 0x7fae52, 0x8dbb60],
    orchard: [0x83b056, 0x7ca950, 0x8ab65d],
    lavender: [0x71863f, 0x6a7f3a, 0x788d45],
    vines: [0x9a8a58, 0x928250, 0xa39360],
    sunflowers: [0x8c7444, 0x856d3f, 0x947c4b],
    pumpkins: [0x7f6242, 0x785b3c, 0x866949],
    flax: [0x7f9f68, 0x789861, 0x87a770],
  },
  paving: [0xb3ab9b, 0xaaa292, 0xbbb3a3],
  yard: [0x9aa85c, 0xa2ab62, 0x93a358],
  slope: [0x7d9a56, 0x879c5e],
  rock: [0x8d8d86, 0x7f807b, 0x99988f],
  snow: 0xf2f6fa,
  sand: 0xcbb387, // where grass ends, just above the water
  bank: 0xb59d6c,
  water: [0x3f93b5, 0x4a9ec0, 0x3889ac],
  fall: [0xdff1f6, 0x8fc6da], // where a river leaves the land
  sea: [0x5fbdb8, 0x2f8bad, 0x1f6492], // by the shore, further out, and far out
  seaFall: [0xd3ebf0, 0x3a7fa3], // where it runs over the edge of the world
  seaBed: 0x2b4657,
  beach: [0xead6a6, 0xc4a877], // dry and wet sand
  shell: [0xffffff, 0xf6d9c8, 0xf0b9a0, 0xe8e2d0],
  mud: [0x5e6a4a, 0x57634a, 0x656c4c],    // water choked with weeds
  dryMud: [0x5a4d3d, 0x534738, 0x62533f], // what is left of it in ruins
  spark: [0xfff3b0, 0xffd95a, 0xd8ff8a, 0xffb3c7, 0xffffff],
  flower: [0xffe066, 0xff8fa3, 0xffffff, 0xb79cff],
  poppy: [0xe23d2c, 0xe23d2c, 0xd8322a, 0x4f6fe0], // summer meadows: red, and sometimes cornflowers
  leaf: [0xd9722b, 0xe3ab35, 0xf6c3d0], // in the air: two for autumn, and petals in spring
  // Floating islands bring their own grass: green, heather, autumn, or pale and strange.
  // Floating islands belong to another world: ground, its shade, dark and light rock, and glow.
  alien: [
    [0x8a5fd0, 0x7448ba, 0x3a2f55, 0x4f4173, 0x5ff0e0],
    [0x2fb8a8, 0x239a90, 0x23384a, 0x33505f, 0xff6fd8],
    [0xd8506a, 0xb83c5a, 0x3b2430, 0x563643, 0xffc24a],
    [0x9fe8f0, 0x7fd0e4, 0x47597a, 0x6078a0, 0xb48cff],
    [0xe8b23a, 0xd09628, 0x4a3340, 0x664858, 0x6fe0ff],
    [0x3f4fa8, 0x323f8c, 0x1f2238, 0x31365a, 0x8cff7a],
  ],
  standingStone: [0x7c8086, 0x868a8e, 0x72767d, 0x8a8880],
  rune: [0x4fe3d0, 0xffb347, 0xb08cff, 0x7fd0ff, 0x9dff8a, 0xff8fa8], // the light in the carvings
};

// The ground of a land. Grass must be greener than it is red or blue, or the seasons
// will not change it, and water must be bluer than it is red.
export const PALETTES = {
  fresh: { grass: COLOURS.grass, soil: COLOURS.soil, rock: COLOURS.rock, water: COLOURS.water, trees: 0xffffff },
  moss: { grass: [0x5f934a, 0x689c50, 0x588a45, 0x72a457], soil: [0x4a3a2e, 0x3f3128, 0x544234], rock: [0x6f7470, 0x636864, 0x7c807a], water: [0x2f6f88, 0x397a92, 0x2a647d], trees: 0xdceeda },
  chalk: { grass: [0x9cbc6c, 0xa5c475, 0x92b264, 0xaecb80], soil: [0xd8cdb2, 0xcabfa5, 0xe2d8c0], rock: [0xd6d2c4, 0xc9c5b7, 0xe0dccf], water: [0x4fb8c4, 0x5ac2cc, 0x45aab8], trees: 0xf6ffe6 },
  redrock: { grass: [0x9aad52, 0xa3b55a, 0x90a34b, 0xadbd64], soil: [0xa8583a, 0x994e33, 0xb56445], rock: [0xb56a4a, 0xa55e41, 0xc27a58], water: [0x3f93a5, 0x4a9eaf, 0x38869a], trees: 0xffefcc },
  slate: { grass: [0x6fa672, 0x79ae7a, 0x659b69, 0x84b784], soil: [0x5a6068, 0x50565e, 0x666c74], rock: [0x66707c, 0x5b6571, 0x747e8a], water: [0x3a86c0, 0x4591ca, 0x337ab4], trees: 0xdcfff2 },
  golden: { grass: [0xa6b84e, 0xafc057, 0x9cae47, 0xb9c862], soil: [0x9a7442, 0x8b683a, 0xa9814c], rock: [0xa89a7c, 0x9b8d70, 0xb5a789], water: [0x4a9ec0, 0x55a8c9, 0x4193b5], trees: 0xfff6d0 },
};

// How people build in a land: the walls of cottages and of town houses, and eight roofs.
export const HOUSES = {
  redwood: { cottage: COLOURS.cottage, plaster: COLOURS.plaster, roofs: COLOURS.roof },
  white: {
    cottage: [0xf6f3ec, 0xf0d488, 0xa3c6dd, 0xeeb3a2, 0xb2d2a4, 0xf1eee4, 0xd8bfe0], plaster: [0xf6f3ec, 0xf2da94, 0xa9cbe2, 0xf0b9a8, 0xb9d8ac, 0xdcc4e4, 0xf3f0e8],
    roofs: [0x46566a, 0xb0533a, 0x3f7a78, 0x506178, 0xc56d4c, 0x3f5f8a, 0x8a4038, 0x4d5e73],
  },
  clay: {
    cottage: [0xd9a066, 0xe3b27c, 0xc97f50, 0xf0ddb4, 0xb8604a, 0xe6c04e, 0x7fa39a], plaster: [0xdfae78, 0xe8c79a, 0xc98058, 0xf4e4c0, 0xd4705a, 0xecc862, 0x92b4a8],
    roofs: [0xb0533a, 0xa34a33, 0xbd6044, 0x7a3a30, 0xc56d4c, 0x96432f, 0x4a6a70, 0xa85842],
  },
  harbour: {
    cottage: [0x7fa8c0, 0x9cc4b4, 0xe8b0a4, 0xf0d488, 0xb7c9e0, 0xf1ece0, 0x88b894], plaster: [0x8db4cc, 0xa8ccbc, 0xeebcb0, 0xf3dc9c, 0xc4d2e6, 0xf4efe4, 0xd9b4cc],
    roofs: [0x5a6470, 0x9a4a40, 0x3f7078, 0xb8604a, 0x8a5a50, 0x3f5878, 0x66727e, 0x4a6a54],
  },
  timber: {
    cottage: [0x8f6b4e, 0xa8443a, 0xd9a441, 0x5f7f58, 0xb88a5a, 0xe9e0c8, 0x4f7484], plaster: [0xb09070, 0xc05a48, 0xe0b45c, 0x7a9a70, 0xe9dcc0, 0xc98a50, 0x6a90a0],
    roofs: [0x6f8048, 0x65763f, 0x8a3f30, 0x7a8b52, 0xb59a52, 0x5a4a3a, 0x9a5a42, 0x586a3a], // turf, straw and tiles
  },
  stone: {
    cottage: [0xc9c0a8, 0xe0c890, 0xb8604a, 0x8fb0a8, 0xe8e2d0, 0xd99a68, 0x7f9cb8], plaster: [0xd6ccb2, 0xe8d09a, 0xc8705a, 0x9cbcb2, 0xf0e8d4, 0xe0a878, 0x92aec8],
    roofs: [0x8a4038, 0x55604f, 0x3f5f78, 0xa85a40, 0x4a5058, 0x6a7a48, 0x9a6a3a, 0x5c4a58],
  },
};

// Backups. The button gets a small dot when the last one is older than this many days, or when a land
// of that age has none, but only if something was walked since.
export const BACKUP = { remindAfter: 14 };

export const STATISTICS = { metresPerStep: 0.75 };

// The timeline. The words get stronger from these differences with the day before (0.15 is 15%), and
// from this many days of rest in a row. For neglect they follow the stages of DECAY.
export const MOOD = { days: 15, changes: [0.15, 0.4], restDays: [2, 4] };

// The graph of Mood (moodline.js). Sizes in pixels, times in seconds.
export const MOOD_LINE = {
  side: 11,                // free room left and right of the days, so that no glow is cut off; as in style.css
  top: 18,                 // from the edge of the picture to the best day,
  foot: 8,                 // and from the floor of the graph to the lower edge
  takes: 6,                // to draw the line through all days, once for each new day
  least: 0.25,             // a short line takes less, but never less than this share
  glide: 7,                // how quickly the light goes to a chosen day
  line: 3,
  point: 3.5,
  colours: { more: [137, 172, 70], less: [181, 84, 84], rest: [93, 110, 199], neglect: [115, 85, 87], none: [48, 48, 48], light: [216, 200, 184] },
};

// The campfire of Today (campfire.js), which follows the number of steps. Every value was chosen by eye.
export const CAMPFIRE = {
  seconds: 16,             // to count up to the average, once a day; a small day takes less, a huge one up to 20
  slowest: 0.03,           // speed of the number at the streak and at the average, where 1 is full speed,
  slowWithin: 0.05,        // and how near it gets before it slows down: 500 steps for an average of 10,000
  wait: 0.5,               // the number stands at 0 for a moment before it begins
  holds: 0.75,             // so long before the average the fire begins to hold its breath
  height: 0.8,             // of the roar
  embers: 0.6,
  shake: 2.2,              // pixels, at the roar
  rest: { height: 36, warmth: 0.4, fireflies: 7 }, // the low, blue fire of a rest day
  colours: {
    red: [181, 84, 84], yellow: [222, 231, 145], green: [137, 172, 70], blue: [93, 110, 199], cream: [216, 200, 184], amber: [245, 185, 113],
    log: [52, 40, 34], nearLog: [64, 49, 41], firefly: [255, 255, 166], fireflyGlow: [184, 242, 64],
  },
};

// The fireworks of Records (fireworks.js): sizes in pixels, times in seconds. Every value was chosen by eye.
export const FIREWORKS = {
  height: 236,             // of the panel for which the sizes were chosen; they shrink with it
  seconds: 5.5,            // for the rockets of all records before the last one,
  apart: 1.1,              // which set off at most so long after each other
  flight: 0.8,
  lower: 15,               // the last explosion hangs this far below the middle
  radius: 60,
  glitter: 0.9,
  mostStrands: 60,         // one amber strand for each time the record was beaten, up to this many
  strand: { reach: 0.8, strength: 0.4 },
  comet: {
    climbs: 2,             // from its number to the ring; the current streak sets off a little later
    later: 0.7,
    speed: 0.6,            // on the ring, in radians a second
    tilt: -7,              // degrees
    ring: 27,              // half the height of the ring
    sparks: 108,
    calm: 0.6,             // brightness of the longest streak when it is not the current one
  },
  veil: { reach: 0.5, speed: 0.5 }, // for as long as the ring is closed
  colours: {
    yellow: [222, 231, 145], green: [137, 172, 70], amber: [245, 185, 113], blue: [93, 110, 199], cream: [216, 200, 184], pink: [214, 126, 140],
    white: [255, 250, 235], leaf: [96, 190, 120], violet: [150, 104, 200], dying: [150, 154, 82],
  },
};

// The breathing rings of Rest (vitals.js). Times in seconds, sizes in pixels. Every value was chosen by
// eye, together: three thin rings, wild when the lungs are full and calm when they are empty.
export const BREATH = {
  inhale: 4,
  exhale: 6,
  small: 12,               // radius when breathed out,
  large: 42,               // and when breathed in
  rings: 3,
  line: 1,
  ripple: 0.027,           // how strong the waves in a ring are,
  changes: 0.45,           // and how fast they change
  spin: 4,                 // turns a minute of the first ring; every other one turns the other way,
  faster: 1.5,             // and each next one is this much faster
  dots: { radius: 55, size: 3.6 },
  colours: { rest: [93, 110, 199], used: [48, 48, 48], light: [216, 200, 184] },
  // When all days are used: how much the small rings still grow, their colour, and the light that goes
  // round the dots once in a breath, with a trail of some dots.
  asleep: { grows: 5, colour: [70, 82, 145], trail: 5, light: 0.85 },
};

// The heartbeat of Neglect (vitals.js): seconds for one round of the light, on a healthy land and at the end.
export const PULSE = {
  quickest: 2.6,
  slowest: 5,
  line: 3,
  edge: 6,                 // free room at both ends of the line
  level: 59,               // how far the line is below the top
  trail: 0.85,             // how much of a round it takes the line to fade,
  ghost: 0.14,             // and what is always left of it
  turns: 3,                // days until green has become the colour of neglect
  dot: 4.5,
  colours: { healthy: [137, 172, 70], neglected: [115, 85, 87], light: [216, 200, 184] },
};

// Photos. `longest` is in dots along the longer side, `margin` the dark edge around the whole land.
export const PHOTO = { longest: 2560, margin: 0.06, quality: 0.92 };
