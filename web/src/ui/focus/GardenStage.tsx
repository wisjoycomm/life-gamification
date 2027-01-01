"use client";

import { subscribeDevGuest } from "../dev/dev-clock";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { StatKey } from "../../core-engine";
import type { GardenBiome, TreeSpecies } from "./garden-pcg";
import { mountGardenScene, type GardenController } from "./garden-renderer";
import type { ForestTree, GardenState } from "./garden-scene";
import type { Weather } from "./weather";

type Props = {
  progress: number;
  forest: readonly ForestTree[];
  seed: number;
  species: TreeSpecies;
  rooted: boolean;
  variantIndex?: number;
  biome: GardenBiome;
  land?: number;
  /** How withered the tree is, 0 to 1. */
  wilt: number;
  /** How far a tree that dies has dried up, 0 to 1. */
  husk?: number;
  running: boolean;
  hasSession: boolean;
  zenMode?: boolean;
  film?: boolean;
  closeUp?: boolean;
  card?: boolean;
  weather?: Weather;
  target: StatKey;
  hourOverride?: number | null;
  moonPhaseOverride?: number | null;
  loopSpeed?: number;
  loopTimeOverride?: number | null;
  shakeNonce?: number;
  /** See GardenMood. */
  lanterns?: boolean;
  lush?: boolean;
  fog?: boolean;
  milestones?: GardenState["milestones"];
  /** Counts the finished sessions of this visit: each one makes the garden glow. */
  bloomNonce?: number;
  /** Counts the goals written in this visit: for each one a star plants its flag. */
  flagNonce?: number;
  fill?: boolean;
  /** The player touched the garden itself. */
  onTouch?: () => void;
  onLightning?: (far: number) => void;
};

function FallbackGarden({ progress, grown, withered }: Pick<Props, "progress"> & { withered: boolean; grown: number }) {
  const scale = 0.24 + progress * 0.76;
  return (
    <svg className="focus-art" viewBox="0 0 350 236" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <ellipse className="focus-hill" cx="175" cy="203" rx="205" ry="55" />
      <g opacity={grown > 0 ? 1 : 0.35}>
        <rect x="62" y="124" width="6" height="26" className="focus-trunk" />
        <ellipse cx="65" cy="113" rx="16" ry="17" fill="#84a98c" className="focus-leaves" />
      </g>
      <g opacity={grown > 1 ? 1 : 0.35}>
        <rect x="282" y="128" width="6" height="24" className="focus-trunk" />
        <ellipse cx="285" cy="118" rx="14" ry="14" fill="#a3b18a" className="focus-leaves" />
      </g>
      <circle cx="175" cy="89" r="55" className="focus-aura" />
      <g transform={`translate(175 144) scale(${scale})`}>
        <rect x="-5" y="-48" width="10" height="48" rx="3" className="focus-trunk" />
        <ellipse cx="0" cy="-65" rx="33" ry="31" className={withered ? "focus-wilt" : "focus-crown"} />
        {!withered && <ellipse cx="0" cy="-87" rx="19" ry="17" fill="#52b788" />}
      </g>
    </svg>
  );
}

export default function GardenStage({
  progress,
  forest,
  seed,
  species,
  rooted,
  variantIndex,
  biome,
  land,
  wilt,
  husk,
  running,
  hasSession,
  zenMode,
  film,
  closeUp,
  card,
  weather,
  target,
  hourOverride,
  moonPhaseOverride,
  loopSpeed,
  loopTimeOverride,
  shakeNonce,
  lanterns,
  lush,
  fog,
  milestones,
  bloomNonce,
  flagNonce,
  fill,
  onTouch,
  onLightning,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<GardenController | null>(null);
  const callbacksRef = useRef({ onTouch, onLightning });
  callbacksRef.current = { onTouch, onLightning };
  const latestRef = useRef({ progress, forest, seed, species, rooted, variantIndex, biome, land, wilt, husk, running, hasSession, zenMode, film, closeUp, card, weather, target, hourOverride, moonPhaseOverride, loopSpeed, loopTimeOverride, fill, lanterns, lush, fog, milestones });
  const [unavailable, setUnavailable] = useState(false);

  latestRef.current = { progress, forest, seed, species, rooted, variantIndex, biome, land, wilt, husk, running, hasSession, zenMode, film, closeUp, card, weather, target, hourOverride, moonPhaseOverride, loopSpeed, loopTimeOverride, fill, lanterns, lush, fog, milestones };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const controller = mountGardenScene(host, latestRef.current, {
      onUnavailable: () => setUnavailable(true),
      onLightning: (far) => callbacksRef.current.onLightning?.(far),
    });
    controllerRef.current = controller;
    return () => {
      controllerRef.current = null;
      controller.destroy();
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.update(latestRef.current);
  }, [progress, forest, seed, species, rooted, variantIndex, biome, land, wilt, husk, running, hasSession, zenMode, film, closeUp, card, weather, target, hourOverride, moonPhaseOverride, loopSpeed, loopTimeOverride, fill, lanterns, lush, fog, milestones]);

  useEffect(() => {
    if (!shakeNonce) return;
    controllerRef.current?.rustle(0.5, 0.38, false);
  }, [shakeNonce]);

  useEffect(() => {
    if (bloomNonce) controllerRef.current?.bloom();
  }, [bloomNonce]);

  useEffect(() => {
    if (flagNonce) controllerRef.current?.plantFlag();
  }, [flagNonce]);

  useEffect(() => subscribeDevGuest((wish) => controllerRef.current?.invite(wish)), []);

  function handleTap(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    if (controllerRef.current?.tap(localX, localY)) return;
    callbacksRef.current.onTouch?.();
    const normX = rect.width ? localX / rect.width : 0.5;
    const normY = rect.height ? localY / rect.height : 0.42;
    controllerRef.current?.rustle(normX, normY, true);
  }

  if (unavailable) return <FallbackGarden progress={progress} grown={forest.length} withered={wilt > 0.5} />;

  return (
    <div
      className="focus-art"
      ref={hostRef}
      onClick={handleTap}
      aria-hidden="true"
    />
  );
}
