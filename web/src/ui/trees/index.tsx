"use client";

import { useEffect, useMemo, useState } from "react";
import { useLang } from "../../config/language";
import { focusRemaining, useFocusStore } from "../../store/focus";
import { COLOR_SHOWS, describeTree, growthStage, GROWTH_STAGES, RARITY_LABELS, TREE_SPECIES, type MutationRarity } from "../focus/garden-pcg";
import { Button, ButtonLink } from "../primitives";
import type { LangText } from "../../core-engine/text";
import { fetchCards } from "../../store/cards";
import { isUnlocked } from "../../store/places";
import { useSync } from "../../store/syncWorker";
import { CLIMATES } from "../focus/climate";
import { DockIcon } from "../focus/dock-icons";
import { WEATHERS, type Weather } from "../focus/weather";
import { isCardLink, readCardLink, regionOf, sortCards, type Card } from "./cards";
import { ALBUM, ALBUM_SIZE, countKinds, describeForest, needsPremium, treeOf, type AlbumItem } from "./kinds";
import { TreeCard } from "./tree-card";
import { CardDialog, KindDialog } from "./tree-dialog";
import { usePremium } from "../use-premium";
import { TreePicture } from "./tree-picture";
import type { Shot } from "./tree-pictures";
import "../focus/focus.css";
import "../settings/settings.css";
import "../vault/screens.css";
import "./trees.css";

const text = {
  en: {
    title: "Collection", subtitle: "Every tree becomes a card.", back: "Garden", parts: "Parts of the collection",
    mine: (count: number) => `Cards \u00b7 ${count}`, album: (found: number) => `Album \u00b7 ${found}/${ALBUM_SIZE}`,
    growing: "Growing", withered: "Withered", revive: "A session brings it back",
    empty: "Your first tree is still growing. Once it is fully grown it becomes your first card.", seeAlbum: "See every kind of tree",
    summary: (cards: number, found: number, regions: number) => `${cards} ${cards === 1 ? "card" : "cards"} \u00b7 ${found}/${regions} regions`,
    sights: (found: number, all: number) => `${found}/${all} sights`, firstTrees: "First trees", noCard: "This link is no card.",
    albumHint: "Tap any of them to see it at every age, and mix species, colors, forms and wonders.",
    sections: { forms: "Rare forms", wonders: "Wonders" }, times: (count: number) => `\u00d7${count}`, missing: "Not grown yet", premium: "Premium",
    dead: "Dead trees", survived: (grown: number, dead: number) => `${grown} of ${grown + dead} trees grew up`, diedAt: (minutes: number, date: string) => `${minutes}m \u00b7 died ${date}`,
  },
  vi: {
    title: "Bộ sưu tập", subtitle: "Mỗi cây lớn xong là một tấm thẻ.", back: "Khu vườn", parts: "Các phần của bộ sưu tập",
    mine: (count: number) => `Thẻ \u00b7 ${count}`, album: (found: number) => `Album \u00b7 ${found}/${ALBUM_SIZE}`,
    growing: "Đang lớn", withered: "Đã héo", revive: "Một phiên là sống lại",
    empty: "Cây đầu tiên của bạn vẫn đang lớn. Lớn xong, cây thành tấm thẻ đầu tiên.", seeAlbum: "Xem mọi loại cây",
    summary: (cards: number, found: number, regions: number) => `${cards} thẻ \u00b7 ${found}/${regions} vùng`,
    sights: (found: number, all: number) => `${found}/${all} cảnh`, firstTrees: "Những cây đầu tiên", noCard: "Link này không phải là thẻ.",
    albumHint: "Chạm vào một cây để xem cây ở mọi tuổi, rồi tự phối loài, màu, dáng và điều kỳ diệu.",
    sections: { forms: "Dáng hiếm", wonders: "Điều kỳ diệu" }, times: (count: number) => `\u00d7${count}`, missing: "Chưa trồng được", premium: "Premium",
    dead: "Cây đã chết", survived: (grown: number, dead: number) => `${grown}/${grown + dead} cây lớn tới nơi`, diedAt: (minutes: number, date: string) => `${minutes} phút \u00b7 chết ${date}`,
  },
};

function TileText({ name, note, rarity, state }: { name: string; note: string; rarity?: MutationRarity; state?: string }) {
  const lang = useLang();
  return (
    <span className="tree-tile-text">
      <strong>{name}</strong>
      <span>{note}</span>
      {rarity && <span className="focus-mutation-pill" data-rarity={rarity}>&#10022; {RARITY_LABELS[rarity][lang]}</span>}
      {state && <span className="focus-mutation-pill">{state}</span>}
    </span>
  );
}

/** The tree in the garden, as big as it is now. */
function GrowingTile() {
  const lang = useLang(), t = text[lang];
  const { activeTree: tree, session, duration } = useFocusStore();
  const passed = session ? duration - focusRemaining({ duration, session }, Date.now()) / 60_000 : 0;
  const progress = Math.min(1, (tree.grownMinutes + passed) / tree.targetMinutes);
  const withered = !session && Boolean(tree.withered);
  const name = progress < COLOR_SHOWS ? TREE_SPECIES.find(({ id }) => id === tree.species)!.label : describeTree(tree).name;
  return (
    <a className="tree-tile tree-tile-growing" href="#focus">
      <TreePicture shot={{ seed: tree.seed, species: tree.species, variantIndex: tree.variantIndex, progress: withered ? Math.max(0.06, progress) : progress, withered }} />
      <TileText name={name[lang]} note={withered ? t.revive : `${GROWTH_STAGES[growthStage(progress)].label[lang]} \u00b7 ${Math.floor(progress * 100)}%`} state={withered ? t.withered : t.growing} />
    </a>
  );
}

/** What has to come together for a sight, in as few words as there are. */
const HINTS: Partial<Record<Weather, LangText>> = {
  rainbow: { en: "Low sun, just after rain", vi: "Nắng thấp, vừa tạnh mưa" }, aurora: { en: "Clear night, 21\u20133h", vi: "Đêm quang, 21\u20133 giờ" },
  meteors: { en: "Night of falling stars", vi: "Đêm có mưa sao băng" }, petals: { en: "4\u201312 April", vi: "4\u201312 tháng 4" },
  hail: { en: "Afternoon rain, or a storm", vi: "Mưa chiều hoặc giông" }, blizzard: { en: "While it snows", vi: "Khi đang có tuyết" },
  snow: { en: "Winter", vi: "Mùa đông" }, storm: { en: "Season of storms", vi: "Mùa giông" },
  sandstorm: { en: "While dust or wind is in the air", vi: "Khi trời có bụi hoặc gió" },
};

/** A sight of this region that is still to be found. */
function MissingCard({ weather }: { weather: Weather }) {
  const lang = useLang(), name = WEATHERS.find(({ id }) => id === weather)!.label[lang];
  return (
    <div className="tree-missing">
      <DockIcon name={weather} />
      <span><strong>{name}</strong>{HINTS[weather]?.[lang]}</span>
    </div>
  );
}

/** The cards of the player, region by region. */
function MyCards({ trees, grown, onAlbum }: { trees: ReturnType<typeof describeForest>; /** How many trees grew up, also those whose card is gone. */ grown: number; onAlbum: () => void }) {
  const lang = useLang(), t = text[lang];
  const [open, setOpen] = useState<number>();
  const state = useFocusStore(), premium = usePremium();
  const { regions, old } = useMemo(() => sortCards(trees), [trees]);
  const shown = regions.filter(({ biome, cards }) => cards.length > 0 || isUnlocked(state, biome, premium)).sort((a, b) => b.cards.length - a.cards.length);
  const all = [...shown.flatMap(({ cards }) => cards), ...old], at = all.findIndex(({ tree }) => tree.index === open);
  const list = (cards: readonly Card[]) => cards.length > 0 && (
    <ul className="card-grid">
      {cards.map((card) => (
        <li key={card.tree.index}>
          <button type="button" className="tree-card-button" onClick={() => setOpen(card.tree.index)}><TreeCard card={card} /></button>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      {trees.length > 0
        ? <p className="paper-meta">{t.summary(trees.length, regions.filter(({ cards }) => cards.length > 0).length, regions.length)}</p>
        : (
          <div className="tree-empty">
            <ul className="tree-grid tree-first"><li><GrowingTile /></li></ul>
            <p>{t.empty}</p>
            <Button className="paper-secondary" onClick={onAlbum}>{t.seeAlbum}</Button>
          </div>
        )}
      {shown.map(({ biome, cards, missing, sights }) => (
        <section key={biome} className="tree-section" aria-labelledby={`region-${biome}`}>
          <h2 id={`region-${biome}`}>{regionOf(biome)[lang]} <span className="paper-meta">{CLIMATES[biome].name[lang]} &middot; {t.sights(sights - missing.length, sights)}</span></h2>
          {list(cards)}
          {missing.length > 0 && <ul className="missing-grid">{missing.map((weather) => <li key={weather}><MissingCard weather={weather} /></li>)}</ul>}
        </section>
      ))}
      {old.length > 0 && (
        <section className="tree-section" aria-labelledby="region-old">
          <h2 id="region-old">{t.firstTrees} <span className="paper-meta">{old.length}</span></h2>
          {list(old)}
        </section>
      )}
      <DeadTrees grown={grown} />
      {at >= 0 && <CardDialog mine cards={all} at={at} onMove={setOpen} onClose={() => setOpen(undefined)} />}
    </>
  );
}

/** Trees that withered too often, or were left for another one. They stay as they were. */
function DeadTrees({ grown }: { grown: number }) {
  const lang = useLang(), t = text[lang];
  const dead = useFocusStore((state) => state.dead);
  if (dead.length === 0) return null;
  return (
    <section className="tree-section" aria-labelledby="dead-trees">
      <h2 id="dead-trees">{t.dead} <span className="paper-meta">{dead.length} &middot; {t.survived(grown, dead.length)}</span></h2>
      <ul className="tree-grid">
        {dead.toReversed().map((tree) => {
          const progress = tree.grownMinutes / tree.targetMinutes;
          const name = progress < COLOR_SHOWS ? TREE_SPECIES.find(({ id }) => id === tree.species)!.label : describeTree(tree).name;
          return (
            <li key={`${tree.completedAt}-${tree.seed}`}>
              <div className="tree-tile tree-tile-dead">
                <TreePicture shot={{ seed: tree.seed, species: tree.species, variantIndex: tree.variantIndex, progress: Math.max(0.06, progress), withered: true }} />
                <TileText name={name[lang]} note={t.diedAt(Math.round(tree.grownMinutes), new Date(tree.completedAt).toLocaleString(lang, { day: "numeric", month: "short" }))} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const albumShot = ({ id, kind, nth }: AlbumItem, section: string): Shot => ({ ...treeOf(kind, nth), closeUp: section === "wonders" ? id as Shot["closeUp"] : undefined });

/** Every kind of tree that can grow, whether the player has one or not. */
function Album({ trees, counts }: { trees: ReturnType<typeof describeForest>; counts: ReadonlyMap<string, number> }) {
  const lang = useLang(), t = text[lang];
  const premium = usePremium();
  const [open, setOpen] = useState<AlbumItem>();
  return (
    <>
      <p className="paper-meta">{t.albumHint}</p>
      {ALBUM.map(({ id: section, items }) => {
        const species = TREE_SPECIES.find(({ id }) => id === section);
        return (
          <section key={section} className="tree-section" aria-labelledby={`album-${section}`}>
            <h2 id={`album-${section}`}>
              {section === "forms" || section === "wonders" ? t.sections[section] : species!.label[lang]}
              <span className="paper-meta"> {items.filter(({ id }) => counts.get(id)).length}/{items.length}{species && ` \u00b7 ${species.shapeSummary[lang]}`}</span>
            </h2>
            <ul className="tree-grid">
              {items.map((item) => {
                const count = counts.get(item.id) ?? 0;
                return (
                  <li key={item.id}>
                    <button type="button" className="tree-tile" data-rarity={item.rarity} data-missing={count === 0 || undefined} onClick={() => setOpen(item)}>
                      <TreePicture shot={albumShot(item, section)} />
                      <TileText name={item.name[lang]} note={count > 0 ? t.times(count) : !premium && needsPremium(item.kind) ? t.premium : t.missing} rarity={item.rarity} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {open && <KindDialog start={open} trees={trees} onClose={() => setOpen(undefined)} />}
    </>
  );
}

/** `hash`: a link to the card of someone else opens it on top. */
export function TreeCollection({ hash = "" }: { hash?: string }) {
  const lang = useLang(), t = text[lang];
  const forest = useFocusStore((state) => state.forest);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<"mine" | "album">("mine");
  const received = useFocusStore((state) => state.received), signedIn = useSync(({ link }) => link?.signedIn === true);
  const trees = useMemo(() => describeForest(forest), [forest]);
  const cards = useMemo(() => describeForest([...forest.filter(({ given }) => !given), ...received]), [forest, received]);
  const counts = useMemo(() => countKinds(trees), [trees]);
  useEffect(() => {
    let mounted = true;
    Promise.resolve(useFocusStore.persist?.rehydrate()).then(() => { if (mounted) setLoaded(true); });
    return () => { mounted = false; };
  }, []);
  useEffect(() => { if (loaded && signedIn) void fetchCards(); }, [loaded, signedIn]);
  const shared = useMemo(() => isCardLink(hash) ? readCardLink(hash) : undefined, [hash]);
  const tabs = { mine: t.mine(cards.length), album: t.album([...counts.values()].filter(Boolean).length) };
  return (
    <section className="paper-screen tree-collection" aria-label={t.title}>
      <header className="paper-header">
        <div>
          <h1>{t.title}</h1>
          <p className="paper-meta">{t.subtitle}</p>
        </div>
        <ButtonLink href="#focus" className="paper-secondary">&larr; {t.back}</ButtonLink>
      </header>
      {shared === null && <p role="alert">{t.noCard}</p>}
      {shared && <CardDialog key={hash} cards={[shared]} at={0} onMove={() => {}} onClose={() => { window.location.hash = "trees"; }} />}
      {loaded && (
        <>
          <div className="settings-tabs" role="tablist" aria-label={t.parts}>
            {(["mine", "album"] as const).map((id) => (
              <button
                key={id} type="button" role="tab" id={`trees-tab-${id}`} aria-selected={tab === id} aria-controls={`trees-panel-${id}`}
                className="settings-tab" onClick={() => setTab(id)}
              >
                {tabs[id]}
              </button>
            ))}
          </div>
          <div className="settings-panel" role="tabpanel" id={`trees-panel-${tab}`} aria-labelledby={`trees-tab-${tab}`}>
            {tab === "mine" ? <MyCards trees={cards} grown={trees.length} onAlbum={() => setTab("album")} /> : <Album trees={trees} counts={counts} />}
          </div>
        </>
      )}
    </section>
  );
}
