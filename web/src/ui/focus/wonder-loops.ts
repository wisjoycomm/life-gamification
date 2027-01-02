import { flightAt, flightPose, planFlight, planFlightOf, widthOf, type Flight, type FlightPose } from "./bird-flight";

export const WONDER_LOOP_SECONDS = {
  bird_nest: 90,
  fairy_house: 75,
  owl_hollow: 68,
  glow_mushrooms: 60,
  fairy_lanterns: 54,
  wind_chime: 42,
  adornment: 84,
  leaf_turnover: 110,
} as const;

export type BirdNestStage = "incubate" | "hatch" | "feed" | "fledge" | "empty" | "return";

export type BirdNestEggState = {
  visible: boolean;
  xOff: number;
  yOff: number;
  wiggle: number;
  crack: number;
};

export type BirdNestChickState = {
  inNest: boolean;
  visible: boolean;
  dx: number;
  dy: number;
  chirpOpen: number;
  growth: number;
  /** See widthOf in bird-flight.ts. */
  width: number;
  unfold: number;
  flight: FlightPose | null;
  alpha: number;
};

/** `dx` and `dy` are where its feet are. In the nest the rim hides them. */
export type BirdNestMotherState = {
  mode: "nest" | "rim" | "air" | "absent";
  dx: number;
  dy: number;
  width: number;
  unfold: number;
  flight: FlightPose | null;
  hasFood: boolean;
  alpha: number;
};

export type BirdNestLoopState = {
  phase: number;
  stage: BirdNestStage;
  eggs: BirdNestEggState[];
  chicks: BirdNestChickState[];
  mother: BirdNestMotherState;
  strayFeather: { visible: boolean; dx: number; dy: number; rot: number; alpha: number };
};

export type FairyHouseStage = "hearth" | "door_open" | "fairy_dance" | "door_close" | "cozy";

export type FairyHouseLoopState = {
  phase: number;
  stage: FairyHouseStage;
  doorOpen: number;
  hearthGlow: number;
  smokePuffs: { dx: number; dy: number; r: number; alpha: number }[];
  fairy: {
    visible: boolean;
    dx: number;
    dy: number;
    wingPhase: number;
    glow: number;
    trail: { dx: number; dy: number; alpha: number }[];
  };
};

export type OwlHollowStage = "peek" | "hoot" | "glide" | "settle";

export type OwlHollowLoopState = {
  phase: number;
  stage: OwlHollowStage;
  inHollow: boolean;
  eyeOpen: number;
  headTilt: number;
  hootRing: number;
  flyingOwl: {
    visible: boolean;
    dx: number;
    dy: number;
    flight: FlightPose | null;
    alpha: number;
  };
};

export type GlowMushroomsLoopState = {
  phase: number;
  glowPulse: number;
  spores: { dx: number; dy: number; r: number; alpha: number }[];
};

export type WindChimeLoopState = {
  phase: number;
  bellAngle: number;
  slipAngle: number;
  ringPulse: number;
};

export type FairyLanternLoopState = {
  phase: number;
  swingAngle: number;
  flameFlicker: number;
  orb: { dx: number; dy: number; pulse: number };
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function loopPhase(elapsed: number, period: number, initialOffset: number, seedOffset = 0): number {
  const raw = elapsed / period + initialOffset + seedOffset * 0.13;
  return ((raw % 1) + 1) % 1;
}

/** The flights of the birds that live on a tree, always the same ones. Times are seconds of their loop. */
const NEST = WONDER_LOOP_SECONDS.bird_nest, RIM = { x: 5.4, y: -1 }, SEAT = { x: 1.8, y: -0.5 };
const FORAGE_SECONDS = 4.6, FEEDS = [0.38 * NEST, 0.47 * NEST], DEPARTS = 0.7 * NEST, RETURNS = 0.96 * NEST;
const forage = planFlightOf(FORAGE_SECONDS, [RIM, { x: 42, y: -22 }, { x: 14, y: -46 }, { x: -34, y: -26 }, RIM], { leaves: true, lands: true });
const depart = planFlight([RIM, { x: 46, y: -24 }, { x: 108, y: -56 }], { cruise: 46, leaves: true });
const comeBack = planFlight([{ x: -98, y: -52 }, { x: -42, y: -26 }, SEAT], { cruise: 46, lands: true });
const fledge = ([-1, 1] as const).map((side) => planFlight([{ x: side < 0 ? -2 : 1.9, y: 0 }, { x: side * 34, y: -22 }, { x: side * 96, y: -62 }], { cruise: 34, leaves: true }));
const OWL = WONDER_LOOP_SECONDS.owl_hollow, owlOut = 0.44 * OWL;
const owlFlight = planFlight([{ x: 0, y: 3 }, { x: 44, y: -16 }, { x: 4, y: -40 }, { x: -46, y: -20 }, { x: -2, y: -6 }, { x: 40, y: -24 }, { x: 2, y: -46 }, { x: -42, y: -22 }, { x: 0, y: 3 }], { cruise: 36, leaves: true, lands: true });

/** A bird on its feet that came `since` seconds ago and leaves in `left`. It looks to `idle` in between and ahead before it leaves. */
function standing(since: number, left: number, came: -1 | 1, goes: -1 | 1, idle: -1 | 1): { width: number; unfold: number } {
  const k = came + (idle - came) * smoothstep(0.55, 0.8, since);
  return { width: widthOf(k + (goes - k) * (1 - smoothstep(0.25, 0.5, left))), unfold: Math.max(1 - smoothstep(0.02, 0.36, since), 1 - smoothstep(0, 0.2, left)) };
}

/** 90s living loop: incubate eggs -> wiggle & hatch -> feed chicks -> fledge & fly away -> quiet nest -> mother returns. */
export function evalBirdNestCycle(elapsed: number, seedOffset = 0): BirdNestLoopState {
  const phase = loopPhase(elapsed, WONDER_LOOP_SECONDS.bird_nest, 0.14, seedOffset);
  const tSec = phase * WONDER_LOOP_SECONDS.bird_nest;

  let stage: BirdNestStage;
  if (phase < 0.24) stage = "incubate";
  else if (phase < 0.38) stage = "hatch";
  else if (phase < 0.56) stage = "feed";
  else if (phase < 0.78) stage = "fledge";
  else if (phase < 0.87) stage = "empty";
  else stage = "return";

  const hatched = phase >= 0.335 && phase < 0.78;
  const eggVisible = phase < 0.335 || phase >= 0.965;
  const crackProgress = stage === "hatch" ? smoothstep(0.24, 0.335, phase) : 0;
  const hatchBurst = stage === "hatch" && phase >= 0.24 && phase < 0.335 ? Math.sin(tSec * 22) : 0;

  const eggs: BirdNestEggState[] = [
    {
      visible: eggVisible,
      xOff: -1.85,
      yOff: -2.35,
      wiggle: hatchBurst * 0.26 + (stage === "incubate" ? Math.sin(tSec * 2.2) * 0.03 : 0),
      crack: crackProgress,
    },
    {
      visible: eggVisible,
      xOff: 1.35,
      yOff: -2.25,
      wiggle: Math.cos(tSec * 24) * (crackProgress > 0.08 ? 0.28 : 0) + (stage === "incubate" ? Math.cos(tSec * 2.4) * 0.03 : 0),
      crack: smoothstep(0.255, 0.345, phase),
    },
  ];

  // Two chicks: hatch in nest, hop & beg for food, then launch & fly out over the canopy
  const chicks: BirdNestChickState[] = [0, 1].map((idx) => {
    if (!hatched) {
      return {
        inNest: false,
        visible: false,
        dx: 0,
        dy: 0,
        chirpOpen: 0,
        growth: 0.7,
        width: 1,
        unfold: 0,
        flight: null,
        alpha: 0,
      };
    }

    const side = idx === 0 ? -1 : 1, out = (0.56 + idx * 0.045) * NEST, t = tSec - out;
    const growth = clamp01(0.72 + smoothstep(0.34, 0.56, phase) * 0.28);

    if (t < 0) {
      const hopWave = Math.abs(Math.sin(tSec * (5.2 + idx * 0.9) + idx * 1.4)), calm = smoothstep(0.1, 0.5, -t);
      const chirp = stage === "feed" ? Math.max(0, Math.sin(tSec * 6.5 + idx * 2.1)) : 0.25;
      return {
        inNest: true,
        visible: true,
        dx: side < 0 ? -2 : 1.9,
        dy: -hopWave * (stage === "feed" ? 1.1 : 0.63) * calm,
        chirpOpen: chirp,
        growth,
        // They look at each other until they leave.
        ...standing(Infinity, -t, -side as -1 | 1, side, -side as -1 | 1),
        flight: null,
        alpha: 1,
      };
    }

    const flight = fledge[idx], { x, y } = flightAt(flight, t);
    return {
      inNest: false,
      visible: t < flight.seconds,
      dx: x,
      dy: y,
      chirpOpen: 0.15,
      growth: 1,
      width: 1,
      unfold: 0,
      flight: flightPose(flight, t, { rate: 3.9, seed: idx * 0.4 }),
      alpha: 1 - smoothstep(0.72, 1, t / flight.seconds),
    };
  });

  // Mother songbird cycle: warm -> watch hatch -> forage & return with food, twice -> depart -> fly back
  let mother: BirdNestMotherState;
  const inAir = (flight: Flight, t: number, hasFood: boolean, alpha: number): BirdNestMotherState => {
    const { x, y } = flightAt(flight, t);
    return { mode: "air", dx: x, dy: y, width: 1, unfold: 0, flight: flightPose(flight, t, { rate: 3.3, seed: seedOffset }), hasFood, alpha };
  };
  const trip = tSec >= FEEDS[1] ? 1 : 0, t = tSec - FEEDS[trip], hatches = 0.24 * NEST;
  if (tSec >= RETURNS || tSec < hatches) {
    const sat = tSec >= RETURNS ? tSec - RETURNS : tSec + NEST - RETURNS, toHatch = tSec < hatches ? hatches - tSec : NEST;
    // She looks over her shoulder now and then, but not when she has just come or when the eggs break.
    const calm = smoothstep(1, 1.5, sat) * smoothstep(0.1, 0.7, toHatch), look = smoothstep(0.4, 0.56, Math.sin(sat * 0.85)) * calm;
    const { unfold } = standing(sat, Infinity, 1, 1, -1);
    mother = { mode: "nest", dx: SEAT.x, dy: SEAT.y + Math.sin(sat * 2.4) * 0.25 * calm, width: widthOf(1 - 2 * smoothstep(0.55, 0.8, sat) + 2 * look), unfold, flight: null, hasFood: false, alpha: 1 };
  } else if (tSec < FEEDS[0]) {
    // A hop onto the rim, to let the eggs break.
    const hop = smoothstep(0, 0.34, tSec - hatches);
    mother = { mode: hop < 0.5 ? "nest" : "rim", dx: SEAT.x + (RIM.x - SEAT.x) * hop, dy: SEAT.y + (RIM.y - SEAT.y) * hop - Math.sin(hop * Math.PI) * 2.2, ...standing(Infinity, FEEDS[0] - tSec, -1, 1, -1), flight: null, hasFood: false, alpha: 1 };
  } else if (tSec < FEEDS[1] + FORAGE_SECONDS && t < FORAGE_SECONDS) {
    mother = inAir(forage, t, t > FORAGE_SECONDS * 0.5, 1);
  } else if (tSec < DEPARTS) {
    const sinceLanding = t - FORAGE_SECONDS, left = (trip === 0 ? FEEDS[1] : DEPARTS) - tSec;
    mother = { mode: "rim", dx: RIM.x, dy: RIM.y, ...standing(sinceLanding, left, 1, 1, -1), flight: null, hasFood: sinceLanding < 2, alpha: 1 };
  } else if (tSec < DEPARTS + depart.seconds) {
    mother = inAir(depart, tSec - DEPARTS, false, 1 - smoothstep(0.7, 1, (tSec - DEPARTS) / depart.seconds));
  } else if (tSec >= RETURNS - comeBack.seconds) {
    const since = tSec - RETURNS + comeBack.seconds;
    mother = inAir(comeBack, since, false, smoothstep(0, 0.5, since));
  } else mother = { mode: "absent", dx: 0, dy: 0, width: 1, unfold: 0, flight: null, hasFood: false, alpha: 0 };

  const featherActive = stage === "empty";
  const fU = featherActive ? (phase - 0.78) / 0.09 : 0;
  const strayFeather = {
    visible: featherActive,
    dx: Math.sin(fU * Math.PI * 2.5) * 6.5 - 2,
    dy: 2 + fU * 22,
    rot: Math.sin(fU * Math.PI * 3) * 0.65,
    alpha: featherActive ? (1 - smoothstep(0.65, 1, fU)) * 0.85 : 0,
  };

  return { phase, stage, eggs, chicks, mother, strayFeather };
}

/** 75s living loop: warm hearth smoke -> wooden door opens -> winged fairy dances into canopy & returns -> door closes. */
export function evalFairyHouseCycle(elapsed: number, seedOffset = 0): FairyHouseLoopState {
  const phase = loopPhase(elapsed, WONDER_LOOP_SECONDS.fairy_house, 0.28, seedOffset);
  const tSec = phase * WONDER_LOOP_SECONDS.fairy_house;

  let stage: FairyHouseStage;
  if (phase < 0.36) stage = "hearth";
  else if (phase < 0.44) stage = "door_open";
  else if (phase < 0.78) stage = "fairy_dance";
  else if (phase < 0.86) stage = "door_close";
  else stage = "cozy";

  let doorOpen = 0;
  if (stage === "door_open") doorOpen = smoothstep(0.36, 0.44, phase);
  else if (stage === "fairy_dance") doorOpen = 1;
  else if (stage === "door_close") doorOpen = 1 - smoothstep(0.78, 0.86, phase);

  const hearthGlow = 0.68 + 0.32 * (0.5 + 0.5 * Math.sin(tSec * 3.1 + Math.sin(tSec * 1.3)));

  const smokePuffs = [0, 1, 2].map((idx) => {
    const cycle = ((elapsed * 0.32 + idx * 0.33 + seedOffset * 0.07) % 1 + 1) % 1;
    return {
      dx: 1.6 + Math.sin(cycle * Math.PI * 2 + idx) * 2.6 + cycle * 3.2,
      dy: -6.8 - cycle * 15.5,
      r: 0.95 + cycle * 1.4,
      alpha: Math.sin(cycle * Math.PI) * 0.42,
    };
  });

  const fairyActive = stage === "fairy_dance";
  let fairy = {
    visible: false,
    dx: 0,
    dy: 0,
    wingPhase: Math.sin(tSec * 22) * 0.7,
    glow: 0,
    trail: [] as { dx: number; dy: number; alpha: number }[],
  };

  if (fairyActive) {
    const u = (phase - 0.44) / 0.34;
    const envelope = Math.sin(u * Math.PI);
    const orbit = u * Math.PI * 2;
    const posAt = (sampleU: number) => {
      const env = Math.sin(clamp01(sampleU) * Math.PI);
      const ang = sampleU * Math.PI * 2;
      return {
        dx: Math.sin(ang) * 24 * env + Math.sin(ang * 2) * 7 * env,
        dy: -3.5 - env * 34 - Math.cos(ang * 2) * 7 * env,
      };
    };
    const curr = posAt(u);
    fairy = {
      visible: true,
      dx: curr.dx,
      dy: curr.dy,
      wingPhase: Math.sin(tSec * 26 + orbit) * 0.8,
      glow: 0.55 + 0.45 * envelope,
      trail: [0.02, 0.045, 0.07].map((lag, idx) => {
        const prev = posAt(u - lag);
        return {
          dx: prev.dx,
          dy: prev.dy,
          alpha: (0.48 - idx * 0.14) * envelope,
        };
      }),
    };
  }

  return { phase, stage, doorOpen, hearthGlow, smokePuffs, fairy };
}

/** 68s living loop: peek & blink in hollow -> wide eyes + hoot ring -> swoop glide out -> return & settle. */
export function evalOwlHollowCycle(elapsed: number, seedOffset = 0): OwlHollowLoopState {
  const phase = loopPhase(elapsed, WONDER_LOOP_SECONDS.owl_hollow, 0.18, seedOffset);
  const tSec = phase * WONDER_LOOP_SECONDS.owl_hollow;

  let stage: OwlHollowStage;
  if (phase < 0.30) stage = "peek";
  else if (phase < 0.44) stage = "hoot";
  else if (tSec < owlOut + owlFlight.seconds) stage = "glide";
  else stage = "settle";

  const blinkWave = ((elapsed * 0.38 + seedOffset * 0.11) % 1 + 1) % 1;
  const blinkShut = blinkWave > 0.92 ? Math.sin(((blinkWave - 0.92) / 0.08) * Math.PI) : 0;
  const eyeOpen = stage === "hoot" ? 1 : clamp01(1 - blinkShut * 0.92);
  const headTilt = Math.sin(tSec * 0.75) * 0.16;

  let hootRing = 0;
  if (stage === "hoot") {
    hootRing = (((phase - 0.30) / 0.14) * 2) % 1;
  }

  const t = tSec - owlOut, left = owlFlight.seconds - t, inHollow = t < 0 || left <= 0;
  let flyingOwl: OwlHollowLoopState["flyingOwl"] = { visible: false, dx: 0, dy: 0, flight: null, alpha: 0 };
  if (!inHollow) {
    const { x, y } = flightAt(owlFlight, t);
    flyingOwl = { visible: true, dx: x, dy: y, flight: flightPose(owlFlight, t, { rate: 1.7, seed: seedOffset, owl: true }), alpha: smoothstep(0, 0.22, t) * smoothstep(0, 0.22, left) };
  }

  return { phase, stage, inHollow, eyeOpen, headTilt, hootRing, flyingOwl };
}

/** 60s living loop: breathing bioluminescent glow + periodic gentle rising spore bursts. */
export function evalGlowMushroomsCycle(elapsed: number, seedOffset = 0): GlowMushroomsLoopState {
  const phase = loopPhase(elapsed, WONDER_LOOP_SECONDS.glow_mushrooms, 0.22, seedOffset);
  const tSec = phase * WONDER_LOOP_SECONDS.glow_mushrooms;
  const glowPulse = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(tSec * 1.9));

  const spores = Array.from({ length: 6 }, (_, idx) => {
    const cycle = ((phase * 3 + idx * 0.17) % 1 + 1) % 1;
    const baseDx = (idx - 2.5) * 2.2;
    return {
      dx: baseDx + Math.sin(cycle * Math.PI * 2 + idx * 1.4) * 4.5,
      dy: -2.2 - cycle * 19,
      r: 0.75 + Math.sin(cycle * Math.PI) * 0.6,
      alpha: Math.sin(cycle * Math.PI) * 0.78,
    };
  });

  return { phase, glowPulse, spores };
}

/** 42s living loop: breeze-reactive pendulum bell & lagged wish-slip + chime resonance rings. */
export function evalWindChimeCycle(
  elapsed: number,
  wind: number,
  gust: number,
  seedOffset = 0,
): WindChimeLoopState {
  const phase = loopPhase(elapsed, WONDER_LOOP_SECONDS.wind_chime, 0.12, seedOffset);
  const tSec = phase * WONDER_LOOP_SECONDS.wind_chime;
  const bellAngle = wind * 1.9 + Math.sin(tSec * 2.3 + seedOffset) * (0.14 + gust * 0.25);
  const slipAngle = wind * 2.4 + Math.sin(tSec * 2.3 - 0.65 + seedOffset) * (0.24 + gust * 0.34);

  const chimeCycle = (phase * 3) % 1;
  const ringPulse = Math.max(chimeCycle < 0.35 ? chimeCycle / 0.35 : 0, gust > 0.18 ? 1 - gust * 0.5 : 0);

  return { phase, bellAngle, slipAngle, ringPulse: clamp01(ringPulse) };
}

/** 54s living loop: swinging warm lantern + wandering glowing dewdrop orb around crown and return. */
export function evalFairyLanternCycle(
  elapsed: number,
  wind: number,
  gust: number,
  seedOffset = 0,
): FairyLanternLoopState {
  const phase = loopPhase(elapsed, WONDER_LOOP_SECONDS.fairy_lanterns, 0.2, seedOffset);
  const tSec = phase * WONDER_LOOP_SECONDS.fairy_lanterns;
  const swingAngle = wind * 1.6 + Math.sin(tSec * 1.85 + seedOffset) * (0.1 + gust * 0.22);
  const flameFlicker = 0.8 + 0.2 * Math.sin(tSec * 7.2 + Math.cos(tSec * 3.1));

  // First half: orb gently orbits lantern; second half: ventures out around nearby boughs & glides back
  const roam = smoothstep(0.38, 0.58, phase) * (1 - smoothstep(0.76, 0.96, phase));
  const ang = tSec * 1.7 + seedOffset;
  const radius = 6.5 + roam * 22;

  return {
    phase,
    swingAngle,
    flameFlicker,
    orb: {
      dx: Math.cos(ang) * radius,
      dy: -2.5 + Math.sin(ang * 1.4) * (3.2 + roam * 11),
      pulse: 0.68 + 0.32 * Math.sin(tSec * 3.8 + seedOffset),
    },
  };
}

export type FallingBodyKind = "leaf" | "flower" | "fruit";

export type FallingLeafShape = "oak" | "blossom" | "fruit" | "willow" | "pine" | "palm" | "coconut" | "banyan" | "acacia" | "olive" | "maple" | "juniper" | "petal";

/** Distance-weighted shake drop probability: intense near tap, tapering across whole canopy. */
export function evalShakeDropChance(dist: number, shakeStress: number, kind: FallingBodyKind): number {
  const radius = kind === "leaf" ? 30 : 26;
  const prox = Math.exp(-(dist * dist) / (2 * radius * radius));
  const stress = Math.max(0, Math.min(2.4, shakeStress));
  if (kind === "fruit") return clamp01(0.05 + stress * 0.05 + (0.48 + stress * 0.2) * prox);
  if (kind === "flower") return clamp01(0.06 + stress * 0.05 + (0.42 + stress * 0.18) * prox);
  return clamp01(0.055 + stress * 0.045 + (0.34 + stress * 0.16) * prox);
}

export type FallingBodyPhysicsSpec = {
  mass: number;
  gravity: number;
  dragY: number;
  terminalVy: number;
  windDrift: number;
  flutterAmp: number;
  flutterFreq: number;
  restitution: number;
};

export const FALLING_BODY_PHYSICS: Record<FallingBodyKind, FallingBodyPhysicsSpec> = {
  leaf: {
    mass: 0.15,
    gravity: 28,
    dragY: 2.7,
    terminalVy: 20,
    windDrift: 24,
    flutterAmp: 9.5,
    flutterFreq: 4.8,
    restitution: 0,
  },
  flower: {
    mass: 0.38,
    gravity: 48,
    dragY: 1.9,
    terminalVy: 30,
    windDrift: 15,
    flutterAmp: 6.0,
    flutterFreq: 3.6,
    restitution: 0.08,
  },
  fruit: {
    mass: 2.8,
    gravity: 240,
    dragY: 0.22,
    terminalVy: 165,
    windDrift: 2.4,
    flutterAmp: 0,
    flutterFreq: 0,
    restitution: 0.28,
  },
};

export type FallingBody = {
  kind: FallingBodyKind;
  shape?: FallingLeafShape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  groundY: number;
  size: number;
  primary: number;
  secondary: number;
  center: number;
  phase: number;
  age: number;
  settled: boolean;
  bounces: number;
  decay: number;
};

/**
 * Advances one falling leaf, flower, or fruit by `dt` seconds.
 * Returns `true` while still visible, `false` once decayed after landing.
 */
export function stepFallingBody(
  body: FallingBody,
  dt: number,
  windVal: number,
  decaySpeed = 1,
): boolean {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const spec = FALLING_BODY_PHYSICS[body.kind];
  body.age += safeDt;

  if (!body.settled) {
    // Heavier objects accelerate faster under gravity and resist vertical air drag.
    body.vy = Math.min(
      spec.terminalVy,
      body.vy + (spec.gravity - body.vy * spec.dragY) * safeDt,
    );
    const flutter =
      spec.flutterAmp > 0
        ? Math.sin(body.age * spec.flutterFreq + body.phase) * spec.flutterAmp
        : 0;
    const targetVx = windVal * spec.windDrift + flutter;
    const airFollow = body.kind === "fruit" ? 0.9 : 3.2;
    body.vx += (targetVx - body.vx) * Math.min(1, safeDt * airFollow);

    body.x += body.vx * safeDt;
    body.y += body.vy * safeDt;
    body.rot += body.vrot * safeDt + flutter * 0.015 * safeDt;

    if (body.y >= body.groundY) {
      body.y = body.groundY;
      if (spec.restitution > 0 && body.bounces < 2 && body.vy > 18) {
        body.vy = -body.vy * spec.restitution;
        body.vx *= 0.6;
        body.vrot *= 0.55;
        body.bounces += 1;
      } else {
        body.vy = 0;
        body.vx = 0;
        body.vrot = 0;
        body.settled = true;
      }
    }
    return true;
  }

  // After landing, gradually decompose back into earth before removal.
  const decayDuration = body.kind === "fruit" ? 7.5 : 4.5;
  body.decay = Math.min(1, body.decay + (safeDt * Math.max(0.2, decaySpeed)) / decayDuration);
  return body.decay < 1;
}

export type AdornmentLifecycleStage = "bud" | "ripe" | "drop" | "decay" | "rest";

export type AdornmentLifecycleState = {
  phase: number;
  stage: AdornmentLifecycleStage;
  onBranch: boolean;
  scale: number;
  alpha: number;
  decayMix: number;
  budMix: number;
  dropT: number;
  bounceY: number;
  driftX: number;
  rotOffset: number;
};

/** 84s staggered post-100% flower/fruit cycle with mass-based drop physics. */
export function evalAdornmentLifecycle(
  elapsed: number,
  index: number,
  seed: number,
  kind: "flower" | "fruit" = "flower",
): AdornmentLifecycleState {
  const stagger = (((index * 0.6180339887 + (seed % 97) * 0.017) % 1) + 1) % 1;
  const phase = loopPhase(elapsed, WONDER_LOOP_SECONDS.adornment, stagger, 0);

  if (phase < 0.12) {
    const u = smoothstep(0.0, 0.12, phase);
    return {
      phase,
      stage: "bud",
      onBranch: true,
      scale: 0.25 + u * 0.75,
      alpha: 0.7 + u * 0.3,
      decayMix: 0,
      budMix: 1 - u,
      dropT: 0,
      bounceY: 0,
      driftX: 0,
      rotOffset: (1 - u) * -0.4,
    };
  }
  if (phase < 0.72) {
    return {
      phase,
      stage: "ripe",
      onBranch: true,
      scale: 1,
      alpha: 1,
      decayMix: 0,
      budMix: 0,
      dropT: 0,
      bounceY: 0,
      driftX: 0,
      rotOffset: Math.sin(elapsed * 1.8 + index) * 0.08,
    };
  }

  // Heavy fruit drops steeply and bounces sharply; light flower flutters slowly sideways.
  const dropEnd = kind === "fruit" ? 0.735 : 0.79;
  const swayDir = index % 2 === 0 ? 1 : -1;

  if (phase < dropEnd) {
    const u = (phase - 0.72) / (dropEnd - 0.72);
    if (kind === "fruit") {
      const impactU = 0.68;
      const fall = u < impactU ? Math.pow(u / impactU, 2.0) : 1;
      let bounce = 0;
      if (u >= impactU) {
        const b = (u - impactU) / (1 - impactU);
        bounce = b < 0.65
          ? Math.sin((b / 0.65) * Math.PI) * 5.2
          : Math.sin(((b - 0.65) / 0.35) * Math.PI) * 1.9;
      }
      return {
        phase,
        stage: "drop",
        onBranch: false,
        scale: 1,
        alpha: 1,
        decayMix: 0,
        budMix: 0,
        dropT: fall,
        bounceY: bounce,
        driftX: swayDir * 1.4 * fall,
        rotOffset: swayDir * fall * 0.65,
      };
    }

    const fall = u < 0.9 ? u / 0.9 : 1;
    const bounce = u >= 0.9 ? Math.sin(((u - 0.9) / 0.1) * Math.PI) * 1.1 : 0;
    return {
      phase,
      stage: "drop",
      onBranch: false,
      scale: 1,
      alpha: 1,
      decayMix: 0,
      budMix: 0,
      dropT: fall,
      bounceY: bounce,
      driftX: swayDir * (6.2 * fall + Math.sin(fall * Math.PI * 3) * 4.5),
      rotOffset: swayDir * fall * 3.1,
    };
  }
  if (phase < 0.94) {
    const u = smoothstep(dropEnd, 0.94, phase);
    const settleX = kind === "fruit" ? swayDir * 1.4 : swayDir * 6.2;
    const settleRot = kind === "fruit" ? swayDir * 0.65 : swayDir * 3.1;
    return {
      phase,
      stage: "decay",
      onBranch: false,
      scale: 1 - u * 0.55,
      alpha: Math.max(0, 1 - smoothstep(0.35, 1.0, u)),
      decayMix: u,
      budMix: 0,
      dropT: 1,
      bounceY: 0,
      driftX: settleX,
      rotOffset: settleRot,
    };
  }
  return {
    phase,
    stage: "rest",
    onBranch: false,
    scale: 0,
    alpha: 0,
    decayMix: 1,
    budMix: 0,
    dropT: 1,
    bounceY: 0,
    driftX: 0,
    rotOffset: 0,
  };
}

export type LeafTurnoverStage = "lush" | "autumn" | "shed" | "sprout";

export type LeafTurnoverState = {
  phase: number;
  stage: LeafTurnoverStage;
  scale: number;
  autumnMix: number;
  sproutMix: number;
  shedDrop: number;
};

/** 110s staggered post-100% canopy cluster cycle: lush -> amber autumn -> shed golden leaf -> fresh sprout. */
export function evalLeafTurnover(
  elapsed: number,
  index: number,
  seed: number,
): LeafTurnoverState {
  const stagger = (((index * 0.3819660113 + (seed % 131) * 0.013) % 1) + 1) % 1;
  const phase = loopPhase(elapsed, WONDER_LOOP_SECONDS.leaf_turnover, stagger, 0);

  if (phase < 0.74) {
    return { phase, stage: "lush", scale: 1, autumnMix: 0, sproutMix: 0, shedDrop: 0 };
  }
  if (phase < 0.85) {
    const u = smoothstep(0.74, 0.85, phase);
    return {
      phase,
      stage: "autumn",
      scale: 1 - u * 0.14,
      autumnMix: u,
      sproutMix: 0,
      shedDrop: 0,
    };
  }
  if (phase < 0.91) {
    const u = (phase - 0.85) / 0.06;
    return {
      phase,
      stage: "shed",
      scale: 0.86 - u * 0.42,
      autumnMix: 1 - u * 0.3,
      sproutMix: 0,
      shedDrop: u,
    };
  }
  const u = smoothstep(0.91, 1.0, phase);
  return {
    phase,
    stage: "sprout",
    scale: 0.44 + u * 0.56,
    autumnMix: 0,
    sproutMix: 1 - u,
    shedDrop: 0,
  };
}
