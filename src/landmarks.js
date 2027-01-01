// The landmarks: real places and distances that the total distance is compared with, nearest first.
// The user made this list (Notion, section 18) and wants to be SURPRISED by it: never name one to
// them that the app has not shown them yet.
//
// Each text is read twice, on the way there and after arriving, so it must fit both. The app never
// says "walk": steps may come from running or working too. Names begin without "The", to fit on one line with
// the distance. In a text, [times and distances] and {names of places} get their colours. Only real
// names: not "the sea", and not words made from them, such as "Greek".
import { entriesUntil, kmOf } from './statistics.js';

export const LANDMARKS = [
  [8.85, 'Mount Everest', 'From sea level to the summit of the highest mountain on {Earth}.'],
  [11, 'Challenger Deep', 'The deepest point in the ocean. {Everest} would vanish in it, with [2 km] to spare.'],
  [42.2, 'Marathon', 'Named after the messenger said to have run from {Marathon} to {Athens} in [490 BCE].'],
  [50.5, 'Channel Tunnel', 'A railway between {England} and {France}, with [38 km] of it under the sea.'],
  [82, 'Panama Canal', 'The shortcut that saves ships the long trip around {South America}.'],
  [100, 'Kármán line', 'Straight up, to where space officially begins.'],
  [117, 'Hadrian\'s Wall', '{Rome}\'s northern frontier in {Britain}, coast to coast, built nearly [1,900 years] ago.'],
  [135, 'Lake Vättern', 'End to end. One of {Europe}\'s largest lakes, so clear that people drink straight from it.'],
  [165, 'Danyang–Kunshan Grand Bridge', 'The longest bridge in the world, built in {China} for high-speed trains.'],
  [193, 'Suez Canal', 'It joins two seas in {Egypt}, so ships can skip the trip around {Africa}.'],
  [246, 'Spartathlon', 'From {Athens} to {Sparta}. A race in the footsteps of a Greek messenger, run in under [36 hours].'],
  [260, 'Crete', 'End to end. The largest Greek island, home of the Minoans and the legend of the Minotaur.'],
  [346, 'River Thames', 'From a quiet spring in the hills, through {London}, and out to sea.'],
  [386, 'Gandhi\'s Salt March', 'A [24-day] march to the sea in [1930] that shook British rule in {India}.'],
  [408, 'International Space Station', 'Straight up. People live there, circling {Earth} every [90 minutes].'],
  [446, 'Grand Canyon', 'End to end. Carved by the {Colorado River}, and up to [1.6 km] deep.'],
  [492, 'London to Paris', 'By rail, under the sea. The Eurostar needs a little over [two hours].'],
  [563, 'Lake Superior', 'End to end. The largest freshwater lake on {Earth} by area, about the size of {Austria}.'],
  [636, 'Lake Baikal', 'End to end, in {Siberia}. The deepest lake on {Earth}, with a fifth of its unfrozen fresh water.'],
  [686, 'Mammoth Cave', 'The longest cave known, in {Kentucky}. Explorers are still finding new passages.'],
  [704, 'Mauritania\'s iron ore railway', 'Trains up to [2.5 km] long haul rock through the {Sahara} to the sea.'],
  [780, 'Camino Francés', 'A pilgrim route across northern {Spain}, in use since the [Middle Ages].'],
  [830, 'North Coast 500', 'A road trip around the top of {Scotland}, past castles, cliffs and empty beaches.'],
  [1012, 'Loire', 'The longest river in {France}. Kings and nobles lined its valley with hundreds of castles.'],
  [1085, 'Serum run', 'In [1925] sled dogs, Balto among them, raced medicine across {Alaska} to save the town of {Nome}.'],
  [1200, 'Alps', 'From {Nice} to {Vienna}. Eight countries share {Europe}\'s great mountain range.'],
  [1233, 'Rhine', 'From the {Swiss Alps} to the {North Sea}. {Europe}\'s busiest river, lined with castles.'],
  [1288, 'Trans-Alaska Pipeline', 'It zigzags so that it can survive earthquakes, and lets caribou pass below.'],
  [1300, 'Shackleton\'s rescue voyage', 'In [1916] six men crossed the {Southern Ocean} in a small boat to save their crew.'],
  [1322, 'Iceland\'s Ring Road', 'Full circle. One road around the island, past glaciers, volcanoes and waterfalls.'],
  [1450, 'Santa Fe Trail', 'The wagon road that traders followed across the American prairie from [1821].'],
  [1569, 'Iditarod', 'The world\'s most famous sled dog race. Across frozen {Alaska} to {Nome}, in about [ten days].'],
  [1776, 'China\'s Grand Canal', 'From {Beijing} to {Hangzhou}. The longest canal in the world, begun some [2,500 years] ago.'],
  [1850, 'Canning Stock Route', 'A lonely track across three deserts in {Australia}, made for driving cattle.'],
  [1956, 'Railway to Tibet', 'The highest in the world, up to [5,072 m], with extra oxygen in the carriages.'],
  [2140, 'Orinoco', 'A river in {South America}, fed by {Angel Falls}, the tallest waterfall on {Earth}.'],
  [2232, 'Alaska Highway', 'Soldiers cut it through the wilderness in [1942], in only about [eight months].'],
  [2300, 'Great Barrier Reef', 'The largest living structure on {Earth}, built by tiny corals off {Australia}.'],
  [2400, 'Himalayas', 'End to end. The highest mountains on {Earth}, and still growing a little [every year].'],
  [2525, 'Ganges', 'From the {Himalayas} to the sea. Sacred to Hindus, and lifeline to hundreds of millions.'],
  [2550, 'Mariana Trench', 'End to end this time, along the bottom of the {Pacific}, instead of straight down.'],
  [2699, 'Persian Royal Road', 'Riders carried messages along it in [nine days], [2,500 years] ago.'],
  [2824, 'Amur', 'The river between {Russia} and {China}. The world\'s largest cats, Amur tigers, live in its forests.'],
  [2850, 'Danube', 'From {Germany} to the {Black Sea}. It passes through ten countries, more than any other river.'],
  [3000, 'Te Araroa', '"The long pathway", a trail through all of {New Zealand}, from beach to volcano to alp.'],
  [3100, 'Pony Express', 'In [1860], riders in relay took mail across the {American West} in about [ten days].'],
  [3320, 'Tour de France', 'The one of [2025]. The riders took 21 stages and [three weeks]. They also had bicycles.'],
  [3476, 'Straight through the Moon', 'As far as a tunnel from one side to the other.'],
  [3490, 'Oregon Trail', 'In the [1840s], families spent about [five months] heading west beside their wagons.'],
  [3530, 'Volga', '{Europe}\'s longest river. It means so much to Russians that they call it "Mother Volga".'],
  [3766, 'Mississippi', 'Down to the {Gulf of Mexico}. Mark Twain steered steamboats here before he wrote books.'],
  [3940, 'Route 66', 'From {Chicago} to {Santa Monica}. {America}\'s most famous road, no car needed.'],
  [4000, 'Valles Marineris', 'A canyon on {Mars}, nine times as long as the {Grand Canyon}, and far deeper.'],
  [4265, 'Pacific Crest Trail', 'From {Mexico} to {Canada}, over deserts, snowy passes and through forests. A hike of about [five months].'],
  [4350, 'Mekong', 'From {Tibet} to the {South China Sea}. It feeds tens of millions through fish and rice.'],
  [4635, 'Flight of a monarch', 'The longest known trip of a tagged monarch butterfly. It weighed about half a gram.'],
  [4800, 'Sahara', 'From the {Atlantic} to the {Red Sea}. The largest hot desert on {Earth}, nearly as big as {China}.'],
  [4990, 'Continental Divide Trail', 'It follows the ridge where rain runs to one ocean or the other.'],
  [5194, 'Ruta 40', 'A legendary road along the {Andes} in {Argentina}, from near the continent\'s tip to {Bolivia}.'],
  [5464, 'Yellow River', 'Named after its muddy colour, and the cradle of Chinese civilisation.'],
  [5614, 'Australia\'s Dingo Fence', 'The longest fence in the world, built to keep wild dogs away from sheep.'],
  [5950, 'Lewis and Clark\'s journey', 'From {St. Louis} to the {Pacific}. It took them [a year and a half] to cross the unmapped {West}.'],
  [6300, 'Yangtze', '{Asia}\'s longest river. It carves the {Three Gorges} on its way to {Shanghai}.'],
  [6371, 'Centre of the Earth', 'Straight down. It\'s about as hot there as on the surface of the {Sun}.'],
  [6650, 'Nile', 'The river that made ancient {Egypt} possible, and by most counts the longest on {Earth}.'],
].map(([km, name, text]) => ({ km, name, text }));

// The landmarks that were reached, each with the day, and the one ahead (null after the last).
// The bar runs from the last one to the next, so `share` starts again at 0 each time.
export function landmarksOf(save, today, list = LANDMARKS) {
  const reached = [];
  let steps = 0;
  for (const entry of entriesUntil(save, today)) {
    steps += entry.steps;
    while (reached.length < list.length && kmOf(steps) >= list[reached.length].km) reached.push({ ...list[reached.length], date: entry.date });
  }
  const current = list[reached.length] ?? null;
  const from = reached.at(-1)?.km ?? 0;
  return {
    reached,
    current,
    left: list.length - reached.length,
    toGo: current ? current.km - kmOf(steps) : 0,
    share: current ? (kmOf(steps) - from) / (current.km - from) : 1,
  };
}

// How many days it still takes at this many steps a day; null if there is no telling.
export const daysTo = (km, average) => (average > 0 ? Math.max(1, Math.ceil(km / kmOf(average))) : null);
