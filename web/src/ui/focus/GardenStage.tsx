"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { GardenBiome, TreeSpecies } from "./garden-pcg";
import { mountGardenScene, type GardenController } from "./garden-renderer";

type Props = {
  progress: number;
  grown: number;
  grownSeeds: readonly number[];
  grownSpecies?: readonly TreeSpecies[];
  seed: number;
  species: TreeSpecies | "auto";
  variantIndex?: number;
  biome: GardenBiome;
  withered: boolean;
  running: boolean;
  hasSession: boolean;
  target: "INT" | "PROF";
  hourOverride?: number | null;
  moonPhaseOverride?: number | null;
};

function FallbackGarden({ progress, grown, withered }: Pick<Props, "progress" | "grown" | "withered">) {
  const scale = withered ? 0.55 : progress === 0 ? 0.68 : 0.38 + progress * 0.62;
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

export default function GardenStage({ progress, grown, grownSeeds, grownSpecies, seed, species, variantIndex, biome, withered, running, hasSession, target, hourOverride, moonPhaseOverride }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<GardenController | null>(null);
  const latestRef = useRef({ progress, grown, grownSeeds, grownSpecies, seed, species, variantIndex, biome, withered, running, hasSession, target, hourOverride, moonPhaseOverride });
  const [unavailable, setUnavailable] = useState(false);

  latestRef.current = { progress, grown, grownSeeds, grownSpecies, seed, species, variantIndex, biome, withered, running, hasSession, target, hourOverride, moonPhaseOverride };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const controller = mountGardenScene(host, latestRef.current, () => setUnavailable(true));
    controllerRef.current = controller;
    return () => {
      controllerRef.current = null;
      controller.destroy();
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.update({ progress, grown, grownSeeds, grownSpecies, seed, species, variantIndex, biome, withered, running, hasSession, target, hourOverride, moonPhaseOverride });
  }, [progress, grown, grownSeeds, grownSpecies, seed, species, variantIndex, biome, withered, running, hasSession, target, hourOverride, moonPhaseOverride]);

  function handleTap(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const normX = rect.width ? (event.clientX - rect.left) / rect.width : 0.5;
    const normY = rect.height ? (event.clientY - rect.top) / rect.height : 0.42;
    controllerRef.current?.rustle(normX, normY);
  }

  if (unavailable) return <FallbackGarden progress={progress} grown={grown} withered={withered} />;

  return <div className="focus-art" ref={hostRef} onClick={handleTap} aria-hidden="true" />;
}
