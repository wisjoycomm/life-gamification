"use client";

import { cheats } from "../../config/cheats";
import { useMemo, useState } from "react";
import { focusRemaining, useFocusStore } from "../../store/focus";
import {
  findSeedForMutation,
  generateProceduralTree,
  getSpeciesVariants,
  TREE_MUTATIONS,
  TREE_SPECIES,
  type ProceduralTree,
  type TreeMutation,
  type TreeSpecies,
} from "../focus/garden-pcg";
import { TreePicture } from "../trees/tree-picture";
import "../trees/trees.css";
import "./tree-catalog.css";

const hexCss = (color: number) => `#${color.toString(16).padStart(6, "0")}`;
const leafCount = ({ clumps, strands }: ProceduralTree) => clumps.reduce((sum, { sprays }) => sum + sprays.length, strands.length);

export function TreeCatalog() {
  if (!cheats) return null;

  const { session, duration, selectVariant, setActiveTreeMinutes } = useFocusStore();
  const [filter, setFilter] = useState<TreeSpecies | "all" | "mutations">("all");
  const [mutationSpecies, setMutationSpecies] = useState<TreeSpecies>("blossom");
  const [pct, setPct] = useState(100);
  const [cardSeeds, setCardSeeds] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    TREE_SPECIES.forEach((sp, si) => {
      getSpeciesVariants(sp.id).forEach((_, vi) => {
        init[`${sp.id}:${vi}`] = 1000 + si * 137 + vi * 53;
      });
    });
    return init;
  });
  const [mutationSeeds, setMutationSeeds] = useState<Record<Exclude<TreeMutation, "none">, number>>(() => {
    const init = {} as Record<Exclude<TreeMutation, "none">, number>;
    TREE_MUTATIONS.forEach((mut, idx) => {
      init[mut.id] = findSeedForMutation(mut.id, 200 + idx * 17);
    });
    return init;
  });

  const totalVariants = useMemo(
    () => TREE_SPECIES.reduce((acc, s) => acc + getSpeciesVariants(s.id).length, 0),
    [],
  );

  function rerollAll() {
    const next: Record<string, number> = {};
    TREE_SPECIES.forEach((sp) => {
      getSpeciesVariants(sp.id).forEach((_, vi) => {
        next[`${sp.id}:${vi}`] = Math.floor(Math.random() * 0x7fffffff) + 1;
      });
    });
    setCardSeeds(next);
    const nextMut = {} as Record<Exclude<TreeMutation, "none">, number>;
    TREE_MUTATIONS.forEach((mut) => {
      const start = Math.floor(Math.random() * 0x7fffffff) + 1;
      nextMut[mut.id] = findSeedForMutation(mut.id, start);
    });
    setMutationSeeds(nextMut);
  }

  function rerollCard(key: string) {
    setCardSeeds((prev) => ({
      ...prev,
      [key]: Math.floor(Math.random() * 0x7fffffff) + 1,
    }));
  }

  function rerollMutation(mutId: Exclude<TreeMutation, "none">) {
    setMutationSeeds((prev) => ({
      ...prev,
      [mutId]: findSeedForMutation(mutId, (prev[mutId] ?? 1) + 1),
    }));
  }

  function loadIntoGarden(species: TreeSpecies, variantIndex: number, seed: number) {
    if (session) return;
    const item = TREE_SPECIES.find((s) => s.id === species);
    const targetMins = item?.growthMinutes ?? 300;
    selectVariant(species, variantIndex, seed);
    setActiveTreeMinutes(Math.round((targetMins * pct) / 100));
    window.location.hash = "focus";
  }

  const visibleSpecies = filter === "all"
    ? TREE_SPECIES
    : filter === "mutations"
      ? []
      : TREE_SPECIES.filter((s) => s.id === filter);

  return (
    <div className="tree-catalog">
      <header className="cat-header">
        <div>
          <a className="cat-back" href="#focus">&larr; Focus Garden</a>
          <h1>DEV Tree Catalog</h1>
          <p className="cat-sub">{TREE_SPECIES.length} Species &middot; {totalVariants} Variants &middot; {TREE_MUTATIONS.length} Rare Mutations</p>
        </div>
        <button type="button" className="cat-btn" onClick={rerollAll}>&#8635; Reroll All</button>
      </header>

      <section className="cat-controls" aria-label="Catalog controls">
        <div className="cat-filters" role="group" aria-label="Filter by species">
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            All ({totalVariants})
          </button>
          <button type="button" aria-pressed={filter === "mutations"} onClick={() => setFilter("mutations")}>
            &#10022; Mutations ({TREE_MUTATIONS.length})
          </button>
          {TREE_SPECIES.map((sp) => (
            <button key={sp.id} type="button" aria-pressed={filter === sp.id} onClick={() => setFilter(sp.id)}>
              {sp.short.en} ({getSpeciesVariants(sp.id).length})
            </button>
          ))}
        </div>

        <div className="cat-bar">
          <label className="cat-slider">
            <span>Stage: {pct}%</span>
            <input type="range" min={0} max={100} step={1} value={pct} onChange={(e) => setPct(e.target.valueAsNumber)} />
          </label>
          <div className="cat-stage-btns">
            <button type="button" aria-pressed={pct === 20} onClick={() => setPct(20)}>20%</button>
            <button type="button" aria-pressed={pct === 50} onClick={() => setPct(50)}>50%</button>
            <button type="button" aria-pressed={pct === 100} onClick={() => setPct(100)}>100%</button>
          </div>
        </div>
        {session && (
          <p className="cat-warn">
            Focus session active ({Math.ceil(focusRemaining({ duration, session }, Date.now()) / 60_000)}m left) — finish or pause in Focus Garden before loading a variant.
          </p>
        )}
      </section>

      {(filter === "all" || filter === "mutations") && (
        <section className="cat-section" aria-label="Rare Mutations Showcase">
          <div className="cat-sec-head">
            <div>
              <h2>&#10022; Rare Mutations &middot; ~18% roll</h2>
              <p>Special botanical forms preserving each species&apos; bark, leaf shape &amp; palette</p>
            </div>
            <span>{TREE_MUTATIONS.length} forms</span>
          </div>

          <div className="cat-mut-species" role="group" aria-label="Mutation base species">
            {TREE_SPECIES.map((sp) => (
              <button key={sp.id} type="button" aria-pressed={mutationSpecies === sp.id} onClick={() => setMutationSpecies(sp.id)}>
                {sp.short.en}
              </button>
            ))}
          </div>

          <div className="cat-grid">
            {TREE_MUTATIONS.map((mut, idx) => {
              const mutSeed = mutationSeeds[mut.id] ?? 200;
              const variantCount = getSpeciesVariants(mutationSpecies).length;
              const vi = idx % variantCount;
              const tree = generateProceduralTree(mutSeed, {
                species: mutationSpecies,
                variantIndex: vi,
                mutation: mut.id,
              });
              const adornLabel = tree.colors.adornmentKind === "flower" ? "hoa" : "quả";
              return (
                <article key={mut.id} className="cat-card">
                  <TreePicture shot={{ seed: mutSeed, species: mutationSpecies, variantIndex: vi, progress: pct / 100 }} />
                  <div className="cat-card-body">
                    <span className="cat-mutation-pill" data-rarity={mut.rarity}>
                      &#10022; {mut.rarity}
                    </span>
                    <h3>{mut.label.vi} &middot; {mut.label.en}</h3>
                    <p className="cat-stats">
                      {tree.branches.length} nhánh &middot; {leafCount(tree)} lá &middot; {tree.adornments.length} {adornLabel}
                    </p>
                    <p className="cat-mut-desc">{mut.summary.en}</p>
                    <div className="cat-actions">
                      <button type="button" onClick={() => rerollMutation(mut.id)} title="Find next mutated seed">&#8635; Seed</button>
                      <button
                        type="button"
                        className="cat-use"
                        disabled={Boolean(session)}
                        onClick={() => loadIntoGarden(mutationSpecies, vi, mutSeed)}
                      >
                        Load in Garden
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {visibleSpecies.map((sp) => {
        const variants = getSpeciesVariants(sp.id);
        return (
          <section key={sp.id} className="cat-section" aria-label={sp.label.en}>
            <div className="cat-sec-head">
              <div>
                <h2>{sp.label.en} &middot; {sp.growthMinutes}m</h2>
                <p>{sp.shapeSummary.en}</p>
              </div>
              <span>{variants.length} variants</span>
            </div>

            <div className="cat-grid">
              {variants.map((variant, vi) => {
                const key = `${sp.id}:${vi}`;
                const cardSeed = cardSeeds[key] ?? 42;
                const tree = generateProceduralTree(cardSeed, { species: sp.id, variantIndex: vi });
                const adornLabel = variant.adornmentKind === "flower" ? "hoa" : "quả";
                return (
                  <article key={key} className="cat-card">
                    <TreePicture shot={{ seed: cardSeed, species: sp.id, variantIndex: vi, progress: pct / 100 }} />
                    <div className="cat-card-body">
                      {tree.mutation !== "none" && (
                        <span className="cat-mutation-pill" data-rarity={tree.mutationRarity ?? undefined}>
                          &#10022; {tree.mutationRarity} &middot; {tree.mutationLabel?.vi} &middot; {tree.mutationLabel?.en}
                        </span>
                      )}
                      <h3>{variant.name.en}</h3>
                      <p className="cat-stats">
                        {tree.branches.length} nhánh &middot; {leafCount(tree)} lá &middot; {tree.adornments.length} {adornLabel}
                      </p>
                      <div className="cat-swatches" aria-label="Color palette">
                        {[
                          variant.bark[0],
                          variant.foliage[0],
                          variant.foliage[2],
                          variant.foliage[3],
                          variant.adornmentPrimary,
                          variant.adornmentSecondary,
                        ].map((col, idx) => (
                          <span key={idx} style={{ background: hexCss(col) }} />
                        ))}
                      </div>
                      <div className="cat-actions">
                        <button type="button" onClick={() => rerollCard(key)} title="New shape seed">&#8635; Seed</button>
                        <button
                          type="button"
                          className="cat-use"
                          disabled={Boolean(session)}
                          onClick={() => loadIntoGarden(sp.id, vi, cardSeed)}
                        >
                          Load in Garden
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
