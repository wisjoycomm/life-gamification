"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useLang } from "../../config/language";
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
  preferredSpecies: TreeSpecies | "auto";
  rooted: boolean;
  variantIndex?: number;
  biome: GardenBiome;
  land?: number;
  withered: boolean;
  running: boolean;
  hasSession: boolean;
  zenMode?: boolean;
  covered?: boolean;
  closeUp?: boolean;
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
  onSelectSpecies?: (choice: TreeSpecies | "auto") => void;
  onOpenPlaces?: () => void;
  fill?: boolean;
  /** The player touched the garden itself. */
  onTouch?: () => void;
  onLightning?: (far: number) => void;
  onPopupChange?: (open: boolean) => void;
};

function FallbackGarden({ progress, grown, withered }: Pick<Props, "progress" | "withered"> & { grown: number }) {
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
  preferredSpecies,
  rooted,
  variantIndex,
  biome,
  land,
  withered,
  running,
  hasSession,
  zenMode,
  covered,
  closeUp,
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
  onSelectSpecies,
  onOpenPlaces,
  fill,
  onTouch,
  onLightning,
  onPopupChange,
}: Props) {
  const lang = useLang();
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<GardenController | null>(null);
  const callbacksRef = useRef({ onSelectSpecies, onOpenPlaces, onTouch, onLightning, onPopupChange });
  callbacksRef.current = { onSelectSpecies, onOpenPlaces, onTouch, onLightning, onPopupChange };
  const latestRef = useRef({ lang, progress, forest, seed, species, preferredSpecies, rooted, variantIndex, biome, land, withered, running, hasSession, zenMode, covered, closeUp, weather, target, hourOverride, moonPhaseOverride, loopSpeed, loopTimeOverride, fill, lanterns, lush, fog, milestones });
  const [unavailable, setUnavailable] = useState(false);
  const [seedHover, setSeedHover] = useState(false);

  latestRef.current = { lang, progress, forest, seed, species, preferredSpecies, rooted, variantIndex, biome, land, withered, running, hasSession, zenMode, covered, closeUp, weather, target, hourOverride, moonPhaseOverride, loopSpeed, loopTimeOverride, fill, lanterns, lush, fog, milestones };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const controller = mountGardenScene(host, latestRef.current, {
      onUnavailable: () => setUnavailable(true),
      onSelectSpecies: (choice) => callbacksRef.current.onSelectSpecies?.(choice),
      onOpenPlaces: () => callbacksRef.current.onOpenPlaces?.(),
      onLightning: (far) => callbacksRef.current.onLightning?.(far),
      onPopupChange: (open) => callbacksRef.current.onPopupChange?.(open),
    });
    controllerRef.current = controller;
    return () => {
      controllerRef.current = null;
      controller.destroy();
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.update(latestRef.current);
  }, [lang, progress, forest, seed, species, preferredSpecies, rooted, variantIndex, biome, land, withered, running, hasSession, zenMode, covered, closeUp, weather, target, hourOverride, moonPhaseOverride, loopSpeed, loopTimeOverride, fill, lanterns, lush, fog, milestones]);

  useEffect(() => {
    if (!shakeNonce) return;
    controllerRef.current?.rustle(0.5, 0.38, false);
  }, [shakeNonce]);

  useEffect(() => {
    if (bloomNonce) controllerRef.current?.bloom();
  }, [bloomNonce]);

  useEffect(() => {
    if (zenMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") controllerRef.current?.closePopup();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zenMode]);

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

  function handleMove(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const hovering = controllerRef.current?.hover(event.clientX - rect.left, event.clientY - rect.top) ?? false;
    if (hovering !== seedHover) setSeedHover(hovering);
  }

  function handleLeave() {
    controllerRef.current?.hover(-1, -1);
    if (seedHover) setSeedHover(false);
  }

  if (unavailable) return <FallbackGarden progress={progress} grown={forest.length} withered={withered} />;

  return (
    <div
      className="focus-art"
      data-seed-hover={seedHover || undefined}
      ref={hostRef}
      onClick={handleTap}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      aria-hidden="true"
    />
  );
}
