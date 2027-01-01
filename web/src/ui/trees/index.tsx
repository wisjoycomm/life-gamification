"use client";

import { useEffect, useMemo, useState } from "react";
import { useLang } from "../../config/language";
import { focusRemaining, useFocusStore } from "../../store/focus";
import { COLOR_SHOWS, describeTree, growthStage, GROWTH_STAGES, RARITY_LABELS, TREE_SPECIES, type MutationRarity } from "../focus/garden-pcg";
import { Button, ButtonLink } from "../primitives";
import { ALBUM, ALBUM_SIZE, arrange, countKinds, describeForest, ORDERS, needsPremium, treeOf, type AlbumItem, type Filter, type Order } from "./kinds";
import { GrownTreeDialog, KindDialog } from "./tree-dialog";
import { usePremium } from "../use-premium";
import { TreePicture } from "./tree-picture";
import type { Shot } from "./tree-pictures";
import "../focus/focus.css";
import "../settings/settings.css";
import "../vault/screens.css";
import "./trees.css";

/** With fewer trees than this there is nothing to sort or to look for. */
const MANY = 7;

const text = {
  en: {
    title: "Collection", subtitle: "Your trees, and every kind there is.", back: "Garden", parts: "Parts of the collection",
    mine: (count: number) => `Your trees \u00b7 ${count}`, album: (found: number) => `Album \u00b7 ${found}/${ALBUM_SIZE}`,
    growing: "Growing", withered: "Withered", revive: "A session brings it back",
    empty: "Your first tree is still growing. Once it is fully grown it moves in here and stays for good.", seeAlbum: "See every kind of tree",
    summary: (trees: number, minutes: string, rare: number) => `${trees} ${trees === 1 ? "tree" : "trees"} \u00b7 ${minutes}m of focus \u00b7 ${rare} rare`,
    show: "Show", all: "All", rare: "Rare finds", order: "Order", orders: { new: "Newest first", old: "Oldest first", rare: "Rarest first" },
    none: "No tree of yours is like this yet.", longAgo: "Your first days",
    albumHint: "Tap any of them to see it at every age, and mix species, colors, forms and wonders.",
    sections: { forms: "Rare forms", wonders: "Wonders" }, times: (count: number) => `\u00d7${count}`, missing: "Not grown yet", premium: "Premium",
    dead: "Dead trees", survived: (grown: number, dead: number) => `${grown} of ${grown + dead} trees grew up`, diedAt: (minutes: number, date: string) => `${minutes}m \u00b7 died ${date}`,
  },
  vi: {
    title: "Bộ sưu tập", subtitle: "Cây của bạn và mọi loại cây.", back: "Khu vườn", parts: "Các phần của bộ sưu tập",
    mine: (count: number) => `Cây của bạn \u00b7 ${count}`, album: (found: number) => `Album \u00b7 ${found}/${ALBUM_SIZE}`,
    growing: "Đang lớn", withered: "Đã héo", revive: "Một phiên là sống lại",
    empty: "Cây đầu tiên của bạn vẫn đang lớn. Khi trưởng thành, cây sẽ vào đây và ở lại mãi.", seeAlbum: "Xem mọi loại cây",
    summary: (trees: number, minutes: string, rare: number) => `${trees} cây \u00b7 ${minutes} phút tập trung \u00b7 ${rare} cây hiếm`,
    show: "Hiện", all: "Tất cả", rare: "Cây hiếm", order: "Thứ tự", orders: { new: "Mới nhất trước", old: "Cũ nhất trước", rare: "Hiếm nhất trước" },
    none: "Bạn chưa có cây nào như vậy.", longAgo: "Những ngày đầu",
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

/** Every tree the player has grown, however many. */
function MyTrees({ trees, onAlbum }: { trees: ReturnType<typeof describeForest>; onAlbum: () => void }) {
  const lang = useLang(), t = text[lang];
  const [filter, setFilter] = useState<Filter>("all");
  const [order, setOrder] = useState<Order>("new");
  const [open, setOpen] = useState<number>();
  const shown = useMemo(() => arrange(trees, filter, order), [trees, filter, order]);
  const at = shown.findIndex(({ index }) => index === open);
  const rare = arrange(trees, "rare", "old").length;
  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: t.all, count: trees.length },
    ...TREE_SPECIES.map(({ id, short }) => ({ id, label: short[lang], count: arrange(trees, id, "old").length })),
    { id: "rare", label: t.rare, count: rare },
  ];
  return (
    <>
      {trees.length > 0 && <p className="paper-meta">{t.summary(trees.length, trees.reduce((sum, { targetMinutes }) => sum + targetMinutes, 0).toLocaleString(lang), rare)}</p>}
      {trees.length >= MANY && (
        <div className="tree-tools" role="group" aria-label={t.show}>
          {filters.map(({ id, label, count }) => (
            <button key={id} type="button" className="tree-chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label} {count}</button>
          ))}
          <select className="ui-input" aria-label={t.order} value={order} onChange={(event) => setOrder(event.target.value as Order)}>
            {ORDERS.map((id) => <option key={id} value={id}>{t.orders[id]}</option>)}
          </select>
        </div>
      )}
      <ul className="tree-grid">
        {filter === "all" && <li><GrowingTile /></li>}
        {shown.map((tree) => (
          <li key={tree.index}>
            <button type="button" className="tree-tile" data-rarity={tree.rare?.rarity} onClick={() => setOpen(tree.index)}>
              <TreePicture shot={{ seed: tree.seed, species: tree.species, variantIndex: tree.variantIndex }} />
              <TileText
                name={tree.name[lang]} rarity={tree.rare?.rarity}
                note={tree.completedAt > 0 ? new Date(tree.completedAt).toLocaleString(lang, { day: "numeric", month: "short", year: "numeric" }) : t.longAgo}
              />
            </button>
          </li>
        ))}
      </ul>
      {trees.length === 0 && (
        <div className="tree-empty">
          <p>{t.empty}</p>
          <Button className="paper-secondary" onClick={onAlbum}>{t.seeAlbum}</Button>
        </div>
      )}
      {trees.length > 0 && shown.length === 0 && <p className="tree-empty">{t.none}</p>}
      {filter === "all" && <DeadTrees grown={trees.length} />}
      {at >= 0 && <GrownTreeDialog trees={shown} at={at} onMove={setOpen} onClose={() => setOpen(undefined)} />}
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

export function TreeCollection() {
  const lang = useLang(), t = text[lang];
  const forest = useFocusStore((state) => state.forest);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<"mine" | "album">("mine");
  const trees = useMemo(() => describeForest(forest), [forest]);
  const counts = useMemo(() => countKinds(trees), [trees]);
  useEffect(() => {
    let mounted = true;
    Promise.resolve(useFocusStore.persist?.rehydrate()).then(() => { if (mounted) setLoaded(true); });
    return () => { mounted = false; };
  }, []);
  const tabs = { mine: t.mine(trees.length), album: t.album([...counts.values()].filter(Boolean).length) };
  return (
    <section className="paper-screen tree-collection" aria-label={t.title}>
      <header className="paper-header">
        <div>
          <h1>{t.title}</h1>
          <p className="paper-meta">{t.subtitle}</p>
        </div>
        <ButtonLink href="#focus" className="paper-secondary">&larr; {t.back}</ButtonLink>
      </header>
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
            {tab === "mine" ? <MyTrees trees={trees} onAlbum={() => setTab("album")} /> : <Album trees={trees} counts={counts} />}
          </div>
        </>
      )}
    </section>
  );
}
