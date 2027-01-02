/**
 * The real climate of every scene, and the hunt for what is rare in it. Pure.
 *
 * Each kind of place stands for a real region. Its numbers are counted from the hourly reports that NOAA has of the
 * nearest station from 2020 to 2024, with .tools/count-real-climates/count-the-weather-of-a-real-place.py.
 */
import type { LangText } from "../../core-engine/text";
import type { GardenBiome, MutationRarity } from "./garden-pcg";
import type { Place } from "./garden-place";
import type { Weather } from "./weather";

const HOUR = 3_600_000, DAY = 24 * HOUR;

/** The weathers that come by themselves. What is left of a month is clear. */
const COMMON = ["storm", "snow", "rain", "drizzle", "mist", "wind", "cloud", "dust", "heat"] as const;
type Common = (typeof COMMON)[number];
type Event = "rainbow" | "aurora" | "meteors" | "petals" | "hail" | "blizzard" | "sandstorm";

export type Climate = {
  /** The region, and the name of its climate. */
  region: LangText; name: LangText;
  /** In degrees to the north. It decides how high the sun stands. */
  latitude: number;
  /** For each month from January, in how many of a thousand hours this weather is there. */
  shares: Partial<Record<Common, readonly number[]>>;
  /** How much more often than on average it comes at night (22-5), in the morning (5-10), by day (10-17) and in the evening, in percent. */
  parts?: Partial<Record<Common, readonly [number, number, number, number]>>;
  /** On how many days of a year this can be seen. */
  days: Partial<Record<Event, number>>;
};

export const CLIMATES: Record<GardenBiome, Climate> = {
  // Munich airport, 108660.
  hills: {
    region: { en: "Bavaria, Germany", vi: "Bayern, Đức" }, name: { en: "Mild oceanic climate", vi: "Ôn đới hải dương" }, latitude: 48.4,
    shares: {
      cloud: [278, 153, 118, 114, 99, 70, 67, 66, 105, 182, 305, 325], wind: [55, 109, 53, 37, 17, 7, 9, 13, 6, 13, 20, 38],
      mist: [44, 29, 9, 3, 5, 5, 9, 9, 36, 89, 106, 71], drizzle: [12, 5, 6, 8, 8, 6, 3, 7, 4, 6, 21, 18],
      rain: [107, 147, 110, 130, 185, 139, 136, 177, 130, 156, 145, 146], storm: [0, 0, 0, 1, 4, 11, 12, 9, 2, 0, 0, 0], snow: [125, 44, 29, 38, 0, 0, 0, 0, 0, 0, 39, 75],
    },
    parts: { mist: [162, 152, 25, 67], wind: [56, 89, 173, 71], storm: [75, 13, 108, 211] },
    days: { rainbow: 111, hail: 8.8, blizzard: 0.2 },
  },
  // Ivalo airport, 028070.
  lake: {
    region: { en: "Lake Inari, Finland", vi: "Hồ Inari, Phần Lan" }, name: { en: "Subarctic climate", vi: "Cận cực" }, latitude: 68.9,
    shares: {
      cloud: [167, 170, 156, 202, 209, 208, 270, 278, 334, 372, 314, 222], wind: [34, 42, 44, 29, 28, 22, 12, 40, 31, 27, 33, 12],
      mist: [10, 3, 1, 1, 4, 1, 9, 13, 15, 4, 6, 2], drizzle: [1, 2, 1, 0, 5, 3, 6, 3, 7, 10, 6, 4],
      rain: [5, 16, 15, 57, 123, 118, 165, 140, 199, 112, 31, 9], storm: [0, 0, 0, 0, 1, 4, 15, 3, 0, 0, 0, 0], snow: [447, 438, 301, 223, 100, 2, 0, 0, 5, 141, 273, 516],
    },
    parts: { mist: [193, 128, 26, 47], wind: [66, 81, 160, 82], storm: [48, 17, 159, 173] },
    // Aurora: 163 clear dark nights, and northern lights on about three of four of them (Finnish Meteorological Institute).
    days: { rainbow: 69, aurora: 122, hail: 0.4, blizzard: 0.2 },
  },
  // Osaka airport, 477710, 40 km from Kyoto.
  zen: {
    region: { en: "Kyoto, Japan", vi: "Kyoto, Nhật Bản" }, name: { en: "Humid subtropical climate", vi: "Cận nhiệt đới ẩm" }, latitude: 35,
    shares: {
      cloud: [381, 395, 328, 331, 359, 471, 479, 420, 473, 333, 291, 293], wind: [31, 27, 25, 42, 26, 12, 12, 16, 13, 16, 12, 28],
      rain: [79, 118, 144, 144, 149, 167, 147, 88, 93, 96, 80, 53], storm: [0, 0, 1, 3, 1, 1, 15, 23, 7, 3, 1, 0], snow: [28, 15, 1, 0, 0, 0, 0, 0, 0, 0, 0, 5],
    },
    parts: { wind: [13, 31, 208, 83], storm: [48, 42, 124, 170] },
    days: { rainbow: 17, hail: 1, petals: 9 },
  },
  // Shannon airport, 039620.
  cliff: {
    region: { en: "West coast of Ireland", vi: "Bờ tây Ireland" }, name: { en: "Windy oceanic climate", vi: "Hải dương nhiều gió" }, latitude: 52.9,
    shares: {
      cloud: [394, 362, 373, 371, 419, 492, 497, 463, 445, 421, 404, 382], wind: [64, 116, 85, 65, 60, 55, 39, 58, 34, 52, 56, 70],
      mist: [36, 2, 14, 10, 8, 3, 4, 13, 13, 17, 42, 39], drizzle: [53, 73, 32, 22, 17, 42, 83, 35, 47, 28, 62, 53],
      rain: [169, 253, 198, 130, 129, 125, 167, 149, 148, 214, 198, 216], storm: [1, 0, 1, 0, 1, 6, 1, 3, 0, 1, 1, 0], snow: [5, 4, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    parts: { mist: [114, 201, 49, 50], wind: [61, 67, 176, 81], storm: [51, 35, 121, 205] },
    days: { rainbow: 54, hail: 7.2 },
  },
  // Da Nang airport, 488550.
  beach: {
    region: { en: "Da Nang, Vietnam", vi: "Đà Nẵng, Việt Nam" }, name: { en: "Tropical monsoon climate", vi: "Nhiệt đới gió mùa" }, latitude: 16,
    shares: {
      cloud: [440, 447, 282, 197, 129, 74, 87, 116, 140, 227, 262, 409], wind: [2, 2, 0, 2, 2, 1, 1, 2, 4, 5, 3, 2], mist: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      rain: [159, 74, 33, 41, 34, 21, 42, 42, 115, 312, 279, 393], storm: [0, 0, 1, 7, 19, 22, 13, 24, 36, 39, 5, 0],
    },
    parts: { storm: [81, 35, 116, 170], wind: [11, 37, 260, 63] },
    days: { rainbow: 39 },
  },
  // Sa Pa, 488020, 1581 m high and 60 km away. It reports every three hours, too seldom to count rainbows: that number is the one of Hai Phong.
  terraces: {
    region: { en: "Mu Cang Chai, Vietnam", vi: "Mù Cang Chải, Việt Nam" }, name: { en: "Subtropical highland climate", vi: "Cận nhiệt đới núi cao" }, latitude: 21.9,
    shares: {
      cloud: [481, 405, 472, 424, 541, 710, 639, 574, 572, 549, 460, 517], mist: [116, 163, 148, 78, 0, 0, 26, 33, 34, 49, 38, 48],
      drizzle: [75, 54, 47, 22, 3, 0, 0, 0, 0, 5, 14, 144], rain: [90, 122, 67, 79, 119, 114, 104, 129, 160, 148, 94, 54], storm: [0, 2, 15, 20, 29, 37, 29, 26, 22, 3, 2, 0],
    },
    parts: { mist: [105, 136, 62, 98], drizzle: [133, 115, 40, 112], rain: [119, 135, 72, 74], storm: [169, 110, 25, 97] },
    days: { rainbow: 61, hail: 0.2 },
  },
  // Hai Phong airport, 488251.
  bay: {
    region: { en: "Ha Long Bay, Vietnam", vi: "Vịnh Hạ Long, Việt Nam" }, name: { en: "Humid subtropical monsoon", vi: "Cận nhiệt đới gió mùa" }, latitude: 20.9,
    shares: {
      cloud: [488, 526, 624, 647, 439, 147, 161, 155, 130, 178, 240, 379], wind: [1, 0, 0, 1, 1, 1, 1, 1, 4, 5, 2, 1], mist: [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      drizzle: [9, 62, 59, 26, 1, 0, 0, 0, 0, 1, 1, 5], rain: [67, 96, 65, 66, 72, 82, 95, 137, 154, 102, 40, 26], storm: [2, 0, 1, 5, 12, 23, 22, 25, 26, 2, 0, 0],
    },
    parts: { drizzle: [110, 136, 77, 83], rain: [102, 136, 99, 62], storm: [113, 138, 98, 46] },
    days: { rainbow: 61 },
  },
  // Errachidia airport, 602100, on the edge of the Sahara.
  desert: {
    region: { en: "Edge of the Sahara, Morocco", vi: "Rìa Sahara, Maroc" }, name: { en: "Hot desert climate", vi: "Hoang mạc nóng" }, latitude: 31.1,
    shares: {
      cloud: [71, 73, 87, 63, 74, 48, 16, 32, 84, 62, 74, 75], wind: [5, 15, 61, 86, 72, 94, 56, 56, 35, 11, 9, 4], mist: [0, 1, 0, 1, 1, 0, 0, 0, 2, 3, 3, 5],
      dust: [7, 3, 25, 23, 7, 13, 11, 26, 5, 5, 2, 0], heat: [0, 0, 0, 2, 37, 218, 495, 423, 103, 3, 0, 0],
      rain: [8, 27, 13, 6, 4, 4, 1, 2, 10, 9, 8, 4], storm: [0, 1, 10, 7, 11, 5, 12, 28, 29, 17, 2, 0],
    },
    parts: { wind: [105, 44, 86, 170], storm: [53, 17, 105, 243], dust: [73, 124, 119, 87], heat: [20, 19, 196, 158] },
    days: { rainbow: 18, hail: 0.4, sandstorm: 1.2 },
  },
  // Quebec airport, 717080.
  maples: {
    region: { en: "Quebec, Canada", vi: "Québec, Canada" }, name: { en: "Humid continental climate", vi: "Lục địa ẩm" }, latitude: 46.8,
    shares: {
      cloud: [325, 286, 354, 325, 367, 447, 458, 440, 396, 430, 399, 328], wind: [45, 73, 112, 171, 142, 100, 79, 51, 66, 66, 75, 85], mist: [5, 2, 5, 5, 1, 1, 7, 5, 9, 8, 6, 9], drizzle: [4, 4, 8, 9, 8, 7, 7, 12, 11, 17, 22, 12], rain: [8, 26, 57, 138, 132, 160, 112, 135, 106, 151, 100, 92], storm: [0, 0, 1, 0, 4, 11, 18, 10, 3, 1, 0, 1], snow: [375, 325, 205, 63, 4, 0, 0, 0, 0, 14, 131, 290],
    },
    parts: { mist: [146, 235, 18, 15], wind: [45, 76, 189, 78], drizzle: [114, 137, 82, 69], storm: [94, 49, 116, 138] },
    days: { rainbow: 3, hail: 9, blizzard: 2.6 },
  },
  // Heraklion airport, 167540.
  island: {
    region: { en: "Crete, Greece", vi: "Đảo Crete, Hy Lạp" }, name: { en: "Mediterranean climate", vi: "Địa Trung Hải" }, latitude: 35.3,
    shares: {
      cloud: [159, 149, 180, 92, 97, 21, 4, 4, 40, 96, 188, 207], wind: [193, 185, 186, 177, 78, 101, 179, 98, 77, 65, 102, 106], drizzle: [8, 2, 4, 0, 0, 0, 0, 0, 1, 1, 4, 9], rain: [113, 73, 67, 24, 19, 6, 0, 1, 10, 16, 52, 77], storm: [10, 9, 8, 2, 6, 4, 0, 4, 4, 13, 9, 8], snow: [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], dust: [0, 0, 0, 6, 1, 0, 0, 0, 0, 0, 1, 0], heat: [0, 0, 0, 0, 2, 4, 10, 7, 1, 0, 0, 0],
    },
    parts: { wind: [72, 94, 150, 75], storm: [103, 69, 114, 107], dust: [36, 149, 118, 116], heat: [12, 44, 248, 72] },
    days: { rainbow: 14, hail: 0.4 },
  },
  // Kilimanjaro airport, 637910.
  savanna: {
    region: { en: "Foot of Kilimanjaro, Tanzania", vi: "Chân núi Kilimanjaro, Tanzania" }, name: { en: "Tropical savanna climate", vi: "Xavan nhiệt đới" }, latitude: -3.4,
    shares: {
      cloud: [317, 284, 373, 647, 699, 650, 658, 574, 482, 335, 426, 301], wind: [70, 47, 60, 7, 2, 2, 4, 12, 16, 41, 46, 58], mist: [0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 0, 1], drizzle: [0, 0, 1, 4, 2, 1, 1, 1, 2, 2, 3, 1], rain: [22, 10, 16, 61, 24, 12, 4, 4, 4, 9, 39, 9], storm: [19, 21, 23, 18, 1, 0, 0, 0, 0, 1, 10, 13], dust: [7, 16, 9, 1, 0, 0, 0, 0, 5, 12, 22, 12], heat: [5, 13, 8, 0, 0, 0, 0, 0, 0, 1, 3, 0],
    },
    parts: { cloud: [94, 139, 109, 56], wind: [127, 13, 55, 216], rain: [117, 165, 60, 69], storm: [106, 44, 107, 138], dust: [62, 0, 123, 218], heat: [0, 0, 240, 135] },
    days: { rainbow: 7, hail: 1.4, sandstorm: 1 },
  },
  // Grand Canyon airport, 723783. No one there reports hail, so there is none.
  canyon: {
    region: { en: "Grand Canyon, USA", vi: "Grand Canyon, Hoa Kỳ" }, name: { en: "Cold semi-arid climate", vi: "Bán khô hạn lạnh" }, latitude: 36,
    shares: {
      cloud: [125, 104, 161, 51, 50, 48, 112, 117, 99, 57, 78, 125], wind: [72, 133, 194, 246, 276, 272, 144, 123, 114, 132, 117, 84], mist: [14, 1, 6, 0, 1, 1, 0, 0, 2, 1, 3, 10], rain: [11, 8, 25, 13, 6, 10, 28, 34, 22, 15, 10, 18], storm: [0, 0, 0, 1, 3, 3, 17, 24, 6, 3, 0, 0], snow: [80, 56, 84, 14, 1, 0, 0, 0, 0, 8, 19, 49], dust: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], heat: [0, 0, 0, 0, 0, 1, 8, 0, 0, 0, 0, 0],
    },
    parts: { mist: [150, 197, 24, 40], wind: [16, 64, 240, 59], rain: [67, 69, 137, 125], storm: [23, 18, 232, 104], heat: [0, 0, 311, 45] },
    days: { rainbow: 17, blizzard: 1.8 },
  },
};

/** A number from 0 to 1 that always belongs to these two. */
function dice(a: number, b: number) {
  let h = Math.imul(a ^ Math.imul(b + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}
function textDice(text: string, n: number) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return dice(h, n);
}

/** A weather stays for three hours. */
const SPELL = 3 * HOUR;
/** The clock of the player is the clock of the garden, also for the month: every region lies in the north, or so near the equator that it makes no difference. */
export function weatherAt({ biome, land }: Place, now: number): Weather {
  const date = new Date(now), hour = date.getHours(), month = date.getMonth();
  const part = hour >= 22 || hour < 5 ? 0 : hour < 10 ? 1 : hour < 17 ? 2 : 3, { shares, parts } = CLIMATES[biome];
  let left = dice(Math.floor(now / SPELL + dice(land, 7)), land) * 1000;
  for (const weather of COMMON) if ((left -= (shares[weather]?.[month] ?? 0) * (parts?.[weather]?.[part] ?? 100) / 100) < 0) return weather;
  return "clear";
}

/** How high the sun stands over this region, in degrees. */
export function sunHeight({ biome }: Pick<Place, "biome">, now: number) {
  const date = new Date(now), day = (now - new Date(date.getFullYear(), 0, 1).getTime()) / DAY, rad = Math.PI / 180;
  const tilt = -23.44 * rad * Math.cos((2 * Math.PI * (day + 10)) / 365), turn = (date.getHours() + date.getMinutes() / 60 - 12) * 15 * rad, north = CLIMATES[biome].latitude * rad;
  return Math.asin(Math.sin(north) * Math.sin(tilt) + Math.cos(north) * Math.cos(tilt) * Math.cos(turn)) / rad;
}

/** The evenings of the great showers of falling stars, as month and day. Each one goes on after midnight. */
const SHOWERS = ["1-3", "4-22", "5-5", "8-11", "8-12", "8-13", "10-21", "11-17", "12-13", "12-14"];
const WET: readonly Weather[] = ["rain", "storm", "drizzle"];
const isOpen = (weather: Weather) => weather === "clear" || weather === "wind";

/** What has to be true first. Only then does luck decide. */
const CONDITIONS: Record<Event, (place: Place, now: number) => boolean> = {
  blizzard: (place, now) => weatherAt(place, now) === "snow",
  sandstorm: (place, now) => ["dust", "wind"].includes(weatherAt(place, now)),
  /** Ice needs the warm air of the day, or a thunderstorm. */
  hail(place, now) {
    const weather = weatherAt(place, now), hour = new Date(now).getHours();
    return weather === "storm" || weather === "rain" && hour >= 11 && hour < 19;
  },
  meteors(place, now) {
    const evening = new Date(now - 6 * HOUR);
    return SHOWERS.includes(`${evening.getMonth() + 1}-${evening.getDate()}`) && sunHeight(place, now) < -12 && isOpen(weatherAt(place, now));
  },
  aurora(place, now) {
    const hour = new Date(now).getHours();
    return (hour >= 21 || hour < 3) && sunHeight(place, now) < -12 && isOpen(weatherAt(place, now));
  },
  /** The blossom of Kyoto falls in the second week of April. */
  petals(place, now) {
    const date = new Date(now);
    return date.getMonth() === 3 && date.getDate() >= 4 && date.getDate() <= 12 && sunHeight(place, now) > 0 && !WET.includes(weatherAt(place, now));
  },
  /** A low sun, and the rain has just gone. */
  rainbow(place, now) {
    const sun = sunHeight(place, now);
    return sun > 0 && sun < 42 && !WET.includes(weatherAt(place, now)) && weatherAt(place, now) !== "snow" && WET.includes(weatherAt(place, now - HOUR));
  },
};
/** When two could come in the same moment, the first one does. A new one goes to the end: its place is part of the dice. */
const EVENTS: readonly Event[] = ["blizzard", "hail", "meteors", "aurora", "petals", "rainbow", "sandstorm"];

/** Nobody can count on a sight, however long the session. */
export const MOST_LUCK = 0.3;
/** Every 15 minutes the dice fall again, and each time the chance is higher: 1, 2, 3 up to 6 parts of 21. */
export const ROLL_MINUTES = 15;
const ROLLS = 6, PARTS = (ROLLS * (ROLLS + 1)) / 2;
/** How likely a whole session of 90 minutes sees it while its condition is true. It is as rare as the days of a year on which it is there. */
export function luckOf({ biome }: Pick<Place, "biome">, event: Event) {
  if (event === "meteors" || event === "petals") return event === "petals" && !CLIMATES[biome].days.petals ? 0 : MOST_LUCK; // Their few days are the condition.
  return Math.min(MOST_LUCK, (CLIMATES[biome].days[event] ?? 0) / 365);
}

export type Hunt = { /** The ID of the session: it holds all the luck, so looking twice changes nothing. */ id: string; from: number; minutes: number };
export type Sight = { weather: Weather; at: number };

/** What this session has found until now. */
export function huntAt(place: Place, { id, from, minutes }: Hunt, now: number): (Sight & { minute: number }) | null {
  for (let n = 1; n <= Math.min(ROLLS, minutes / ROLL_MINUTES) && from + n * ROLL_MINUTES * 60_000 <= now; n++) {
    // The last minute before the dice fall, so that the end of a session counts as part of it.
    const at = from + n * ROLL_MINUTES * 60_000, before = at - 60_000;
    for (const [i, event] of EVENTS.entries()) {
      const luck = luckOf(place, event) * n / PARTS;
      if (luck > 0 && textDice(id, n * 16 + i) < luck && CONDITIONS[event](place, before)) return { weather: event, at, minute: n * ROLL_MINUTES };
    }
  }
  return null;
}

/**
 * How many times a year someone sees it who focuses for 90 minutes once a day, at any time from 7 to 23. Counted from
 * the code above over 3000 years; the test counts again.
 */
const SEEN: Record<GardenBiome, Partial<Record<Weather, number>>> = {
  hills: { snow: 10.6, storm: 1.5, rainbow: 1.96, hail: 0.67, meteors: 0.44, blizzard: 0.01 },
  lake: { snow: 74, storm: 0.92, rainbow: 1.14, aurora: 4.36, hail: 0.02, meteors: 0.19, blizzard: 0.04 },
  zen: { snow: 1.47, storm: 2.02, rainbow: 0.21, petals: 1.32, hail: 0.06, meteors: 0.48 },
  cliff: { snow: 0.43, storm: 0.6, rainbow: 1.44, hail: 0.65, meteors: 0.29 },
  beach: { storm: 6, rainbow: 0.41, meteors: 0.49 },
  terraces: { storm: 4.35, rainbow: 0.63, hail: 0.01, meteors: 0.25 },
  bay: { storm: 3.17, rainbow: 0.61, meteors: 0.55 },
  desert: { storm: 3.9, rainbow: 0.06, hail: 0.01, sandstorm: 0.06, meteors: 0.9 },
  maples: { snow: 41.9, storm: 1.68, rainbow: 0.04, hail: 0.49, meteors: 0.29, blizzard: 0.3 },
  island: { snow: 0.09, storm: 2.5, rainbow: 0.08, hail: 0.01, meteors: 0.75 },
  savanna: { storm: 3.54, rainbow: 0.01, hail: 0.02, sandstorm: 0.05, meteors: 0.53 },
  canyon: { snow: 9.35, storm: 2.42, rainbow: 0.06, meteors: 0.76, blizzard: 0.04 },
};
const REGIONS = Object.values(SEEN);
/** The sights that a region can have, the most common first. */
export const sightsOf = (biome: GardenBiome) => (Object.keys(SEEN[biome]) as Weather[]).sort((a, b) => SEEN[biome][b]! - SEEN[biome][a]!);
export const yearlyOf = (biome: GardenBiome, weather: Weather) => SEEN[biome][weather];

/** As rare as in real life: how often it is seen there, and in how many of the regions there is any. Null: an ordinary day. */
export function sightRarity(biome: GardenBiome, weather: Weather): MutationRarity | null {
  const here = SEEN[biome][weather];
  if (here === undefined) return null;
  const score = here * REGIONS.filter((region) => region[weather]).length / REGIONS.length;
  return score >= 5 ? null : score >= 0.7 ? "Rare" : score >= 0.3 ? "Epic" : "Mythic";
}
