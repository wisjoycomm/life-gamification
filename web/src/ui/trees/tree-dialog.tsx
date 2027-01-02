"use client";

import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useLang } from "../../config/language";
import { isRooted, useFocusStore } from "../../store/focus";
import { giveCard, type GiveError } from "../../store/cards";
import { usePartyStore, type Member } from "../../store/party";
import { currentPlace } from "../../store/places";
import { shareFile, shareLink } from "../../platform";
import { CLIMATES, yearlyOf } from "../focus/climate";
import { DockIcon } from "../focus/dock-icons";
import { WEATHERS, type Weather } from "../focus/weather";
import {
  growthStage,
  withSelf,
  GROWTH_STAGES,
  isPremiumColor,
  PREMIUM_COLOR_CHANCE,
  PREMIUM_VARIANTS,
  RARITY_LABELS,
  SPECIES_VARIANTS,
  TREE_MUTATIONS,
  growsIn,
  TREE_SPECIES,
  TREE_WONDERS,
  variantColors,
  type TreeSpecies,
} from "../focus/garden-pcg";
import { isPremium } from "../../store/premium";
import { usePremium } from "../use-premium";
import { Button, ButtonLink } from "../primitives";
import { colorsOf, isKind, needsPremium, oneIn, traitMeta, traitsFor, treeOf, type Kind, type Trait, type Traits, type TreeSeed } from "./kinds";
import { CARD_LABELS, cardLink, rarityOfSight, shotOf, type Card } from "./cards";
import { paintCard, signatureOf, TreeCard } from "./tree-card";
import { TreePicture } from "./tree-picture";
import { takePicture } from "./tree-pictures";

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
    give: "Give away", giveTo: "Who gets this card?", sure: (name: string) => `Give it to ${name}? It leaves your collection and gets their signature. Its number stays.`, yes: (name: string) => `Give it to ${name}`, no: "Keep it",
    sign: "Write your name to sign your cards", taken: "This card already belongs to someone else.", gone: "This friend is no longer in your party.", offline: "No connection. The card is still yours.",
    species: "Species", color: "Color", trait: "Form or wonder", plain: "A plain tree", forms: "Rare forms", wonders: "Wonders",
    count: (count: number) => count === 0 ? "You have not grown one like this yet." : `You have grown ${count} like this.`,
    colorOdds: (count: number, tree: string) => `${tree}: 1 seed in ${count} has this color.`,
    formOdds: (count: number) => `About 1 seed in ${count} grows this form.`, wonderOdds: (count: number) => `About 1 seed in ${count} has this wonder.`,
    mystery: "Only a Mystery Seed has this color. It hides in the chest of a beaten Boss Raid and on some Mystery Cards.",
    premium: "Only Premium grows this one.", see: "See Premium",
    share: "Show friends", copied: "Link copied", save: "Save as picture", alive: "See the tree", front: "See the card", failed: "The picture did not work out. Try again.",
    yearly: (times: string) => `With one long session a day you would see it about ${times} times a year here.`,
    another: "Another one like this", choose: (tree: string) => `Plant this species: ${tree}`, chooseNext: (tree: string) => `Take it for the next tree: ${tree}`,
  },
  vi: {
    close: "Đóng", previous: "Cây trước", next: "Cây sau", hint: "Chạm vào cây để rung lá",
    ages: "Cuộc đời của cây", grow: "Xem cây lớn lên", stop: "Dừng", night: "Ban đêm",
    grown: (date: string) => `Trưởng thành ngày ${date}`, longAgo: "Lớn lên từ những ngày đầu của bạn", focus: (minutes: number) => `${minutes} phút tập trung`,
    sessions: "Những phiên đã nuôi cây", minutes: (count: number) => `${count} phút`, earlier: (minutes: number) => `${minutes} phút từ các phiên trước đó`,
    give: "Tặng thẻ", giveTo: "Tặng thẻ này cho ai?", sure: (name: string) => `Tặng cho ${name}? Thẻ rời bộ sưu tập của bạn và mang chữ ký của ${name}. Mã thẻ giữ nguyên.`, yes: (name: string) => `Tặng ${name}`, no: "Giữ lại",
    sign: "Đặt tên để ký lên thẻ", taken: "Thẻ này đã thuộc về người khác.", gone: "Bạn này không còn trong nhóm.", offline: "Không có mạng. Thẻ vẫn là của bạn.",
    species: "Loài", color: "Màu", trait: "Dáng hiếm hoặc điều kỳ diệu", plain: "Cây thường", forms: "Dáng hiếm", wonders: "Điều kỳ diệu",
    count: (count: number) => count === 0 ? "Bạn chưa trồng được cây nào như thế này." : `Bạn đã trồng được ${count} cây như thế này.`,
    colorOdds: (count: number, tree: string) => `${tree}: cứ ${count} hạt thì có 1 hạt màu này.`,
    formOdds: (count: number) => `Khoảng ${count} hạt mới có 1 hạt mọc dáng này.`, wonderOdds: (count: number) => `Khoảng ${count} hạt mới có 1 hạt mang điều kỳ diệu này.`,
    mystery: "Chỉ Hạt giống bí ẩn mới cho màu này. Hạt nằm trong rương Boss Raid khi hạ được boss và ở vài Lá bài bí ẩn.",
    premium: "Chỉ bản Premium trồng được loại này.", see: "Xem Premium",
    share: "Khoe bạn bè", copied: "Đã chép link", save: "Lưu ảnh", alive: "Xem cây", front: "Xem thẻ", failed: "Chưa tạo được ảnh. Thử lại nhé.",
    yearly: (times: string) => `Mỗi ngày một phiên dài thì ở đây một năm gặp khoảng ${times} lần.`,
    another: "Xem cây khác cùng loại", choose: (tree: string) => `Trồng loài này: ${tree}`, chooseNext: (tree: string) => `Chọn cho cây tiếp theo: ${tree}`,
  },
};

const css = (color: number) => `#${color.toString(16).padStart(6, "0")}`;
const speciesLabel = (species: TreeSpecies) => TREE_SPECIES.find(({ id }) => id === species)!.label;

/** One tree, alive and at any age, and beside it what there is to know about it. */
function TreeDialog({ tree, title, card, onStep, onClose, children }: {
  tree: TreeSeed; title: string; /** Shown first, in place of the living tree. */ card?: Card; onStep?: (by: -1 | 1) => void; onClose: () => void; children: ReactNode;
}) {
  const lang = useLang(), t = text[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [age, setAge] = useState(1);
  const [growing, setGrowing] = useState(false);
  const [night, setNight] = useState(false);
  const [alive, setAlive] = useState(!card);
  const [here] = useState(() => currentPlace(useFocusStore.getState(), isPremium())), place = card?.sight?.place ?? here;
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
          <div className="tree-stage" data-card={!alive || undefined}>
            {!alive && card ? <TreeCard key={card.tree.id ?? card.tree.index} card={card} alive /> : <Suspense fallback={null}>
              <GardenStage
                progress={age} forest={NO_FOREST} seed={tree.seed} species={tree.species} rooted
                variantIndex={tree.variantIndex} biome={place.biome} land={place.land} wilt={0} running={false} hasSession zenMode closeUp
                target="INT" hourOverride={night ? 21.5 : 10}
              />
            </Suspense>}
            <button type="button" className="tree-round tree-close" aria-label={t.close} onClick={() => dialog.current?.close()}>&times;</button>
            <div className="tree-stage-foot">
              {alive && <span>{t.hint}</span>}
              {onStep && (
                <>
                  <button type="button" className="tree-round" aria-label={t.previous} onClick={() => onStep(-1)}>&lsaquo;</button>
                  <button type="button" className="tree-round" aria-label={t.next} onClick={() => onStep(1)}>&rsaquo;</button>
                </>
              )}
            </div>
          </div>
          {alive && <div className="tree-ages" role="group" aria-label={t.ages}>
            {GROWTH_STAGES.map(({ id, label }, i) => (
              <button key={id} type="button" aria-pressed={stage === i} onClick={() => { setGrowing(false); setAge(STAGE_AGES[i]); }}>
                <TreePicture shot={{ ...tree, progress: STAGE_AGES[i] }} />
                {label[lang]}
              </button>
            ))}
          </div>}
          <div className="tree-view-actions">
            {alive && <Button className="paper-secondary" onClick={() => setGrowing(!growing)}>{growing ? t.stop : t.grow}</Button>}
            {alive && <Button className="paper-secondary" aria-pressed={night} onClick={() => setNight(!night)}>{t.night}</Button>}
            {card && <Button className="paper-secondary" onClick={() => { setGrowing(false); setAge(1); setAlive(!alive); }}>{alive ? t.front : t.alive}</Button>}
            {!alive && card && <ShareButtons card={card} />}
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

/** Hands out a link on which the card lives on, or the card as a picture. */
function ShareButtons({ card }: { card: Card }) {
  const lang = useLang(), t = text[lang];
  const [state, setState] = useState<"busy" | "failed" | "copied">();
  const save = async () => {
    setState("busy");
    try {
      const art = await new Promise<string>((done, fail) => takePicture(shotOf(card), done, fail));
      await shareFile(`${card.tree.name.en.toLowerCase().replaceAll(/[^a-z]+/g, "-")}.png`, await paintCard(card, art, lang));
      setState(undefined);
    } catch { setState("failed"); }
  };
  return (
    <>
      <Button className="paper-secondary" disabled={state === "busy"} onClick={() => void save()}>{t.save}</Button>
      <Button onClick={() => void shareLink(`${location.origin}/#${cardLink(card, signatureOf(card))}`).then((copied) => setState(copied ? "copied" : undefined), () => setState("failed"))}>{t.share}</Button>
      {state === "copied" && <p role="status">{t.copied}</p>}
      {state === "failed" && <p role="alert">{t.failed}</p>}
    </>
  );
}

/** Hands the card itself to a friend of the group, and signs it with their name. */
function GiveCard({ card }: { card: Card }) {
  const lang = useLang(), t = text[lang], signature = signatureOf(card);
  const party = usePartyStore((state) => state.party), friends = party?.members.filter(({ id }) => id !== party.me) ?? [];
  const [step, setStep] = useState<"closed" | "choose" | "busy" | Member>("closed");
  const [error, setError] = useState<GiveError>();
  const give = async (to: Member) => {
    setStep("busy");
    const problem = await giveCard(card, to.id, signature);
    // After a gift the card is gone, and this with it.
    setError(problem);
    setStep("closed");
  };
  return (
    <div className="tree-give">
      {!signature && <p><a href="#account">{t.sign}</a></p>}
      {step === "closed" && (friends.length > 0 ? <Button className="paper-secondary" onClick={() => { setError(undefined); setStep("choose"); }}>{t.give}</Button> : <ButtonLink className="paper-secondary" href="#friends">{t.give}</ButtonLink>)}
      {step === "choose" && (
        <div className="tree-species" role="group" aria-label={t.giveTo}>
          <p>{t.giveTo}</p>
          {friends.map((friend) => <button key={friend.id} type="button" className="tree-chip" onClick={() => setStep(friend)}>{friend.name}</button>)}
          <button type="button" className="tree-chip" onClick={() => setStep("closed")}>{t.no}</button>
        </div>
      )}
      {typeof step === "object" && (
        <>
          <p role="status">{t.sure(step.name)}</p>
          <div className="tree-actions">
            <Button className="paper-secondary" onClick={() => setStep("closed")}>{t.no}</Button>
            <Button onClick={() => void give(step)}>{t.yes(step.name)}</Button>
          </div>
        </>
      )}
      {error && <p role="alert">{t[error]}</p>}
    </div>
  );
}

const weatherLabel = (weather: Weather) => WEATHERS.find(({ id }) => id === weather)!.label;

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

/** How often one meets this sight in real life. */
function Yearly({ card: { sight } }: { card: Card }) {
  const lang = useLang(), times = sight && yearlyOf(sight.place.biome, sight.weather);
  return times ? <span>{text[lang].yearly(times.toLocaleString(lang, { maximumSignificantDigits: times < 10 ? 1 : 2 }))}</span> : null;
}

/** A tree that the player has grown, as a card and alive. The arrows go through `cards` in the order in which they are shown. */
export function CardDialog({ mine, cards, at, onMove, onClose }: {
  /** The card belongs to the player, who can sign it and give it away. */ mine?: boolean;
  cards: readonly Card[]; at: number; onMove: (index: number) => void; onClose: () => void;
}) {
  const lang = useLang(), t = text[lang];
  const card = cards[at], { tree, sight } = card;
  // The card of a link says nothing about the sessions.
  const sessions = (tree.sessions ?? []).filter(({ minutes }) => minutes > 0);
  const date = (time: number, options: Intl.DateTimeFormatOptions) => new Date(time).toLocaleString(lang, options);
  const earlier = Math.round(tree.targetMinutes - sessions.reduce((sum, { minutes }) => sum + minutes, 0));
  return (
    <TreeDialog
      tree={tree} card={card} title={tree.name[lang]} onClose={onClose}
      onStep={cards.length > 1 ? (by) => onMove(cards[(at + by + cards.length) % cards.length].tree.index) : undefined}
    >
      {sight && (
        <div className="tree-sight">
          <DockIcon name={sight.weather} />
          <p>
            <strong>{weatherLabel(sight.weather)[lang]}{sight.wild && ` \u00b7 ${CARD_LABELS[rarityOfSight(sight.place.biome, sight.weather)][lang]}`}</strong>
            {CLIMATES[sight.place.biome].region[lang]} &middot; {CLIMATES[sight.place.biome].name[lang]}
            {sight.wild && <Yearly card={card} />}
          </p>
        </div>
      )}
      <p className="paper-meta">{speciesLabel(tree.species)[lang]} &middot; {t.focus(tree.targetMinutes)}</p>
      <p>{tree.completedAt > 0 ? t.grown(date(tree.completedAt, { day: "numeric", month: "long", year: "numeric" })) : t.longAgo}</p>
      {mine && <GiveCard key={tree.id} card={card} />}
      <TraitList traits={[tree.mutation, ...tree.wonders]} />
      {sessions.length > 0 && (
        <>
          <h3>{t.sessions}</h3>
          <ol className="tree-sessions">
            {earlier > 0 && <li><span className="paper-meta">{t.earlier(earlier)}</span></li>}
            {sessions.map(({ at: time, minutes, note, sight: seen }) => (
              <li key={time}>
                <span className="paper-meta">{date(time, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} &middot; {t.minutes(minutes)}{seen && ` \u00b7 ${weatherLabel(seen.weather)[lang]}`}</span>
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
  const state = useFocusStore(), { activeTree, session, selectSpecies } = state, premium = usePremium();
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
        {premium && variant !== "mystery" && !session && growsIn(species, currentPlace(state, premium).biome) && (
          <Button onClick={() => { selectSpecies(species); window.location.hash = "focus"; }}>{isRooted(activeTree) ? t.chooseNext(label) : t.choose(label)}</Button>
        )}
      </div>
    </TreeDialog>
  );
}
