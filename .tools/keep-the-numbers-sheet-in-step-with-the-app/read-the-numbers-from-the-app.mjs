#!/usr/bin/env node
// Prints every chance and number of the Focus garden as JSON, read from web/src itself.
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('-h') || process.argv.includes('--help')) {
  console.log('node read-the-numbers-from-the-app.mjs\nPrints the chances and numbers of the Focus garden as JSON. write-the-numbers-into-a-sheet.py uses it. Needs Node 22.18 or later.');
  process.exit(0);
}
// The app leaves .ts out of its imports, and Node wants it.
registerHooks({ resolve(name, context, next) {
  if (name.startsWith('.') && context.parentURL) { const url = new URL(`${name}.ts`, context.parentURL); if (existsSync(fileURLToPath(url))) return next(url.href, context); }
  return next(name, context);
} });
const focus = new URL('../../web/src/ui/focus/', import.meta.url), load = (name) => import(new URL(name, focus).href);
const [climate, pcg, weather, places, visits] = await Promise.all([load('climate.ts'), load('garden-pcg.ts'), load('weather.ts'), load('../../store/places.ts'), load('visits.ts')]);
const label = Object.fromEntries(weather.WEATHERS.map(({ id, label }) => [id, label.vi])), ROLLED = ['rainbow', 'aurora', 'meteors', 'petals', 'hail', 'blizzard', 'sandstorm'];

// store/focus.ts starts the whole app, so its numbers are read as text.
const source = readFileSync(new URL('../../store/focus.ts', focus), 'utf8');
const rule = (name) => { const found = source.match(new RegExp(`export const ${name}(?:: [^=]+)? = ([^;]+);`)); if (!found) throw new Error(`${name} is gone from web/src/store/focus.ts`); return JSON.parse(found[1].replaceAll('_', '')); };

const hex = (color) => color.toString(16).padStart(6, '0').toUpperCase();
const rarity = (roll, rounds = 300_000) => {
  const count = { none: 0, Rare: 0, Epic: 0, Mythic: 0 };
  for (let i = 0; i < rounds; i++) count[pcg.describeTree({ seed: roll(), species: 'oak' }).rare?.rarity ?? 'none']++;
  return Object.fromEntries(Object.entries(count).map(([name, n]) => [name, n / rounds]));
};
const wonders = (roll, rounds = 300_000) => {
  const count = Object.fromEntries(pcg.TREE_WONDERS.map(({ id }) => [id, 0]));
  for (let i = 0; i < rounds; i++) for (const id of pcg.describeTree({ seed: roll(), species: 'oak' }).wonders) count[id]++;
  return Object.fromEntries(Object.entries(count).map(([id, n]) => [id, n / rounds]));
};
/** What the birds do, one visit after the other. The nest is there after the first one that built it. */
const stories = (night, rounds = 100_000) => {
  const count = {};
  let last = null;
  for (let i = 0; i < rounds; i++) { last = visits.chooseVisit({ night, nest: null, mayNest: true, still: false }, last, Math.random); count[last.story] = (count[last.story] ?? 0) + 1 / rounds; }
  return count;
};

console.log(JSON.stringify({
  label, most: climate.MOST_LUCK, rollMinutes: climate.ROLL_MINUTES,
  regions: places.PLACE_KINDS.map(({ id, label: name, premium }) => {
    const { region, name: type, latitude, shares, parts = {}, days } = climate.CLIMATES[id];
    return {
      id, scene: name.vi, premium: Boolean(premium), trees: places.TREES_TO_OPEN[id], region: region.vi, climate: type.vi, latitude, shares, parts,
      sights: climate.sightsOf(id).map((sight) => ({ id: sight, rolled: ROLLED.includes(sight), days: days[sight] ?? null, yearly: climate.yearlyOf(id, sight), rarity: climate.sightRarity(id, sight) ?? 'Common' })),
    };
  }),
  formChance: pcg.MUTATION_CHANCE, wonderChance: pcg.RARE_WONDER_CHANCE, premiumColorChance: pcg.PREMIUM_COLOR_CHANCE,
  forms: pcg.TREE_MUTATIONS.map(({ id, label: name, rarity: rare, weight, summary }) => ({ id, name: name.vi, rarity: rare, weight, looks: summary.vi })),
  wonders: pcg.TREE_WONDERS.map(({ id, label: name, weight, summary }) => ({ id, name: name.vi, weight, looks: summary.vi })),
  wondersPremium: wonders(pcg.rollSeed), wondersMystery: wonders(pcg.rollMysterySeed), rarityPremium: rarity(pcg.rollSeed), rarityMystery: rarity(pcg.rollMysterySeed),
  species: pcg.TREE_SPECIES.map(({ id, label: name, shapeSummary }) => ({ id, name: name.vi, looks: shapeSummary.vi, minutes: pcg.getSpeciesGrowthMinutes(id), premium: pcg.isPremiumSpecies(id), /** How many species grow where it does. */ among: pcg.speciesOf(pcg.GARDEN_BIOMES.find((biome) => pcg.growsIn(id, biome.id)).id).length })),
  stages: pcg.GROWTH_STAGES.map(({ label: name, from }) => ({ name: name.vi, from })),
  colors: pcg.TREE_SPECIES.flatMap(({ id: species, label: name }) => {
    const normal = pcg.SPECIES_VARIANTS[species].length, premium = pcg.PREMIUM_VARIANTS[species].length;
    return [...Array.from({ length: normal }, (_, i) => i), ...Array.from({ length: premium }, (_, i) => pcg.PREMIUM_COLORS + i), 'mystery'].map((variant) => {
      const { name: color, bears, foliage, adornmentPrimary } = pcg.variantColors(species, variant), kind = variant === 'mystery' ? 'mystery' : variant >= pcg.PREMIUM_COLORS ? 'premium' : 'free';
      return { species: name.vi, color: color.vi, bears, leaf: hex(foliage[2]), fruit: hex(adornmentPrimary), kind, many: kind === 'premium' ? premium : normal };
    });
  }),
  weathers: weather.WEATHERS.map(({ id, label: name }) => ({ id, name: name.vi, air: weather.airOf(id), windy: weather.isWindy(id), cover: weather.coverOf(id), sounds: Object.keys(weather.soundsOf({ biome: 'zen', land: 1 }, id)).map((sound) => weather.SOUNDS.find((s) => s.id === sound).label.vi) })),
  rules: Object.fromEntries(['focusChoices', 'strictLimitMs', 'holdLimitMs', 'cancelMs', 'witherLimit', 'healSessions'].map((name) => [name, rule(name)])),
  prices: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => places.placePrice({ bought: Array(n) })),
  storiesDay: stories(false), storiesNight: stories(true), guests: visits.GUESTS,
}));
