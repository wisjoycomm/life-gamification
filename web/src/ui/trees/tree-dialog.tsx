"use client";

import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useLang } from "../../config/language";
import { isRooted, useFocusStore } from "../../store/focus";
import { currentPlace } from "../../store/places";
import {
  growthStage,
  treeCode,
  withSelf,
  GROWTH_STAGES,
  isPremiumColor,
  PREMIUM_COLOR_CHANCE,
  PREMIUM_VARIANTS,
  RARITY_LABELS,
  SPECIES_VARIANTS,
  TREE_MUTATIONS,
  TREE_SPECIES,
  TREE_WONDERS,
  variantColors,
  type TreeSpecies,
} from "../focus/garden-pcg";
import { isPremium } from "../../store/premium";
import { usePremium } from "../use-premium";
import { Button, ButtonLink } from "../primitives";
import { colorsOf, isKind, needsPremium, oneIn, traitMeta, traitsFor, treeOf, type GrownTree, type Kind, type Trait, type Traits, type TreeSeed } from "./kinds";
import { TreePicture } from "./tree-picture";

const GardenStage = lazy(() => import("../focus/GardenStage"));
const NO_FOREST: readonly [] = [];
/** How long a tree takes to grow up when you watch it. */
const LIFE_MS = 10_000;
/** The age at which each stage looks most like itself. */
const STAGE_AGES = GROWTH_STAGES.map(({ from }, i) => i === 0 ? 0 : (from + (GROWTH_STAGES[i + 1]?.from ?? 1)) / 2);

const text = {
  en: {
    close: "Close", previous: "Previous tree", next: "Next tree", hint: "Tap the tree to shake it",
    ages: "The life of this tree", grow: "Watch it grow", stop: "Stop", night: "Night",
    grown: (date: string) => `Fully grown on ${date}`, longAgo: "Grown in your first days", focus: (minutes: number) => `${minutes}m of focus`,
    sessions: "The sessions that grew it", minutes: (count: number) => `${count}m`, earlier: (minutes: number) => `${minutes}m from earlier sessions`,
    code: "No.", species: "Species", color: "Color", trait: "Form or wonder", plain: "A plain tree", forms: "Rare forms", wonders: "Wonders",
    count: (count: number) => count === 0 ? "You have not grown one like this yet." : `You have grown ${count} like this.`,
    colorOdds: (count: number, tree: string) => `${tree}: 1 seed in ${count} has this color.`,
    formOdds: (count: number) => `About 1 seed in ${count} grows this form.`, wonderOdds: (count: number) => `About 1 seed in ${count} has this wonder.`,
    mystery: "Only a Mystery Seed has this color. It hides in the chest of a beaten Boss Raid and on some Mystery Cards.",
    premium: "Only Premium grows this one.", see: "See Premium",
    another: "Another one like this", choose: (tree: string) => `Plant this species: ${tree}`, chooseNext: (tree: string) => `Take it for the next tree: ${tree}`,
  },
  vi: {
    close: "Đóng", previous: "Cây trước", next: "Cây sau", hint: "Chạm vào cây để rung lá",
    ages: "Cuộc đời của cây", grow: "Xem cây lớn lên", stop: "Dừng", night: "Ban đêm",
    grown: (date: string) => `Trưởng thành ngày ${date}`, longAgo: "Lớn lên từ những ngày đầu của bạn", focus: (minutes: number) => `${minutes} phút tập trung`,
    sessions: "Những phiên đã nuôi cây", minutes: (count: number) => `${count} phút`, earlier: (minutes: number) => `${minutes} phút từ các phiên trước đó`,
    code: "Mã cây", species: "Loài", color: "Màu", trait: "Dáng hiếm hoặc điều kỳ diệu", plain: "Cây thường", forms: "Dáng hiếm", wonders: "Điều kỳ diệu",
    count: (count: number) => count === 0 ? "Bạn chưa trồng được cây nào như thế này." : `Bạn đã trồng được ${count} cây như thế này.`,
    colorOdds: (count: number, tree: string) => `${tree}: cứ ${count} hạt thì có 1 hạt màu này.`,
    formOdds: (count: number) => `Khoảng ${count} hạt mới có 1 hạt mọc dáng này.`, wonderOdds: (count: number) => `Khoảng ${count} hạt mới có 1 hạt mang điều kỳ diệu này.`,
    mystery: "Chỉ Hạt giống bí ẩn mới cho màu này. Hạt nằm trong rương Boss Raid khi hạ được boss và ở vài Lá bài bí ẩn.",
    premium: "Chỉ bản Premium trồng được loại này.", see: "Xem Premium",
    another: "Xem cây khác cùng loại", choose: (tree: string) => `Trồng loài này: ${tree}`, chooseNext: (tree: string) => `Chọn cho cây tiếp theo: ${tree}`,
  },
};

const css = (color: number) => `#${color.toString(16).padStart(6, "0")}`;
const speciesLabel = (species: TreeSpecies) => TREE_SPECIES.find(({ id }) => id === species)!.label;

/** One tree, alive and at any age, and beside it what there is to know about it. */
function TreeDialog({ tree, title, onStep, onClose, children }: {
  tree: TreeSeed; title: string; onStep?: (by: -1 | 1) => void; onClose: () => void; children: ReactNode;
}) {
  const lang = useLang(), t = text[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [age, setAge] = useState(1);
  const [growing, setGrowing] = useState(false);
  const [night, setNight] = useState(false);
  const [place] = useState(() => currentPlace(useFocusStore.getState(), isPremium()));
  const stage = growthStage(age);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (!growing) return;
    const start = performance.now();
    const timer = window.setInterval(() => {
      const next = Math.min(1, (performance.now() - start) / LIFE_MS);
      setAge(next);
      if (next === 1) setGrowing(false);
    }, 50);
    return () => window.clearInterval(timer);
  }, [growing]);

  return (
    <dialog
      className="tree-dialog"
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className="tree-dialog-body">
        <div className="tree-view">
          <div className="tree-stage">
            <Suspense fallback={null}>
              <GardenStage
                progress={age} forest={NO_FOREST} seed={tree.seed} species={tree.species} rooted
                variantIndex={tree.variantIndex} biome={place.biome} land={place.land} wilt={0} running={false} hasSession zenMode closeUp
                target="INT" hourOverride={night ? 21.5 : 10}
              />
            </Suspense>
            <button type="button" className="tree-round tree-close" aria-label={t.close} onClick={() => dialog.current?.close()}>&times;</button>
            <div className="tree-stage-foot">
              <span>{t.hint}</span>
              {onStep && (
                <>
                  <button type="button" className="tree-round" aria-label={t.previous} onClick={() => onStep(-1)}>&lsaquo;</button>
                  <button type="button" className="tree-round" aria-label={t.next} onClick={() => onStep(1)}>&rsaquo;</button>
                </>
              )}
            </div>
          </div>
          <div className="tree-ages" role="group" aria-label={t.ages}>
            {GROWTH_STAGES.map(({ id, label }, i) => (
              <button key={id} type="button" aria-pressed={stage === i} onClick={() => { setGrowing(false); setAge(STAGE_AGES[i]); }}>
                <TreePicture shot={{ ...tree, progress: STAGE_AGES[i] }} />
                {label[lang]}
              </button>
            ))}
          </div>
          <div className="tree-view-actions">
            <Button className="paper-secondary" onClick={() => setGrowing(!growing)}>{growing ? t.stop : t.grow}</Button>
            <Button className="paper-secondary" aria-pressed={night} onClick={() => setNight(!night)}>{t.night}</Button>
          </div>
        </div>
        <div className="tree-facts">
          <h2 id={titleId}>{title}</h2>
          {children}
        </div>
      </div>
    </dialog>
  );
}

/** What makes this tree special. */
function TraitList({ traits }: { traits: readonly Trait[] }) {
  const lang = useLang();
  const special = traits.flatMap((trait) => traitMeta(trait) ?? []);
  if (special.length === 0) return null;
  return (
    <ul className="tree-traits">
      {special.map(({ id, label, summary, rarity }) => (
        <li key={id}>
          <span className="focus-mutation-pill" data-rarity={rarity}>&#10022; {RARITY_LABELS[rarity][lang]} &middot; {label[lang]}</span>
          {summary[lang]}.
        </li>
      ))}
    </ul>
  );
}

/** A tree that the player has grown. The arrows go through `trees` in the order in which they are shown. */
export function GrownTreeDialog({ trees, at, onMove, onClose }: {
  trees: readonly GrownTree[]; at: number; onMove: (index: number) => void; onClose: () => void;
}) {
  const lang = useLang(), t = text[lang];
  const tree = trees[at], { sessions = [] } = tree;
  const date = (time: number, options: Intl.DateTimeFormatOptions) => new Date(time).toLocaleString(lang, options);
  const earlier = Math.round(tree.targetMinutes - sessions.reduce((sum, { minutes }) => sum + minutes, 0));
  return (
    <TreeDialog
      tree={tree} title={tree.name[lang]} onClose={onClose}
      onStep={trees.length > 1 ? (by) => onMove(trees[(at + by + trees.length) % trees.length].index) : undefined}
    >
      <p className="paper-meta">{speciesLabel(tree.species)[lang]} &middot; {t.focus(tree.targetMinutes)}</p>
      <p className="paper-meta">{t.code} {treeCode(tree.seed, tree.species, tree.variant)}</p>
      <p>{tree.completedAt > 0 ? t.grown(date(tree.completedAt, { day: "numeric", month: "long", year: "numeric" })) : t.longAgo}</p>
      <TraitList traits={[tree.mutation, ...tree.wonders]} />
      {sessions.length > 0 && (
        <>
          <h3>{t.sessions}</h3>
          <ol className="tree-sessions">
            {earlier > 0 && <li><span className="paper-meta">{t.earlier(earlier)}</span></li>}
            {sessions.map(({ at: time, minutes, note }) => (
              <li key={time}>
                <span className="paper-meta">{date(time, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} &middot; {t.minutes(minutes)}</span>
                {note}
              </li>
            ))}
          </ol>
        </>
      )}
    </TreeDialog>
  );
}

/** About one seed in how many has this color. Premium shares its seeds between the colors of everyone and its own. */
const oneInColor = (species: TreeSpecies, variant: number, premium: boolean) => Math.round(isPremiumColor(variant)
  ? PREMIUM_VARIANTS[species].length / PREMIUM_COLOR_CHANCE
  : SPECIES_VARIANTS[species].length / (premium ? 1 - PREMIUM_COLOR_CHANCE : 1));

/** Any tree that can grow. Every mix of species, color, form and wonder can be chosen here. */
export function KindDialog({ start, trees, onClose }: { start: { kind: Kind; nth: number }; trees: readonly Traits[]; onClose: () => void }) {
  const lang = useLang(), t = text[lang];
  const { activeTree, session, selectSpecies } = useFocusStore(), premium = usePremium();
  const [kind, setKind] = useState(start.kind);
  const [nth, setNth] = useState(start.nth);
  // The first one is the kind as the album shows it. Each one after it has a self of its own.
  const tree = useMemo(() => { const plain = treeOf(kind, nth); return nth === start.nth ? plain : { ...plain, seed: withSelf(plain.seed, nth) }; }, [kind, nth, start.nth]);
  const { species, variant, trait } = kind;
  const meta = traitMeta(trait), traits = traitsFor(variant), locked = !premium && needsPremium(kind), label = speciesLabel(species)[lang];
  const choose = (change: Partial<Kind>) => {
    const next = { ...kind, ...change };
    // The colors are other ones in each species, and a Mystery Seed has no Rare forms.
    if (typeof next.variant === "number" && !isPremiumColor(next.variant)) next.variant %= SPECIES_VARIANTS[next.species].length;
    const possible = traitsFor(next.variant);
    setKind({ ...next, trait: possible.includes(next.trait) ? next.trait : possible[0] });
    setNth(0);
  };
  return (
    <TreeDialog tree={tree} title={variantColors(species, variant).name[lang]} onClose={onClose}>
      <div className="tree-species" role="group" aria-label={t.species}>
        {TREE_SPECIES.map(({ id, short }) => (
          <button key={id} type="button" className="tree-chip" aria-pressed={species === id} onClick={() => choose({ species: id })}>{short[lang]}</button>
        ))}
      </div>
      <div className="tree-colors" role="group" aria-label={t.color}>
        {colorsOf(species).map((option) => {
          const { name, foliage, adornmentPrimary } = variantColors(species, option);
          return (
            <button
              key={option} type="button" aria-pressed={variant === option} aria-label={name[lang]} title={name[lang]}
              style={{ background: `linear-gradient(135deg, ${css(foliage[2])} 0 38%, ${css(foliage[1])} 38% 68%, ${css(adornmentPrimary)} 68%)` }}
              onClick={() => choose({ variant: option })}
            />
          );
        })}
      </div>
      <label className="tree-trait">
        {t.trait}
        <select className="ui-input" value={trait} onChange={(event) => choose({ trait: event.target.value as Trait })}>
          {traits.includes("none") && <option value="none">{t.plain}</option>}
          <optgroup label={t.forms}>
            {TREE_MUTATIONS.filter(({ id }) => traits.includes(id)).map(({ id, label: name }) => <option key={id} value={id}>{name[lang]}</option>)}
          </optgroup>
          <optgroup label={t.wonders}>
            {TREE_WONDERS.map(({ id, label: name }) => <option key={id} value={id}>{name[lang]}</option>)}
          </optgroup>
        </select>
      </label>
      <TraitList traits={[trait]} />
      {locked ? <p>{t.premium}</p> : <p>{variant === "mystery" ? t.mystery : t.colorOdds(oneInColor(species, variant, premium), label)}</p>}
      {!locked && meta && variant !== "mystery" && <p>{TREE_MUTATIONS.some(({ id }) => id === trait) ? t.formOdds(oneIn(meta.id)) : t.wonderOdds(oneIn(meta.id))}</p>}
      <p>{t.count(trees.filter(isKind(kind)).length)}</p>
      <div className="tree-actions">
        <Button className="paper-secondary" onClick={() => setNth(nth + 1)}>{t.another}</Button>
        {locked && <ButtonLink href="#premium">{t.see}</ButtonLink>}
        {premium && variant !== "mystery" && !session && (
          <Button onClick={() => { selectSpecies(species); window.location.hash = "focus"; }}>{isRooted(activeTree) ? t.chooseNext(label) : t.choose(label)}</Button>
        )}
      </div>
    </TreeDialog>
  );
}
