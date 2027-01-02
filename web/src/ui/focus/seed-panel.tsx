"use client";

import type { ReactNode } from "react";
import { useLang } from "../../config/language";
import { isRooted, useFocusStore } from "../../store/focus";
import { useStore } from "../../store/store";
import { currentPlace } from "../../store/places";
import { usePremium } from "../use-premium";
import { Button } from "../primitives";
import { growsIn, isMysterySeed, TREE_SPECIES, type TreeSpecies } from "./garden-pcg";
import { usePanel } from "./use-panel";

const text = {
  en: {
    title: "Choose a seed", next: "For the next tree", close: "Close", random: "Random", any: "any", minutes: (count: number) => `${count}m`,
    mystery: (count: number) => `Plant a Mystery Seed (${count})`, hint: "An Epic or Mythic form in colors no other tree has. The tree keeps its minutes.",
  },
  vi: {
    title: "Chọn hạt giống", next: "Cho cây tiếp theo", close: "Đóng", random: "Bất kỳ", any: "mọi loài", minutes: (count: number) => `${count}p`,
    mystery: (count: number) => `Trồng Hạt giống bí ẩn (${count})`, hint: "Cây mang dáng Sử thi hoặc Thần thoại với màu không cây nào khác có. Số phút đã lớn được giữ nguyên.",
  },
};

/** The scales of the cone, in rows that get wider to the bottom. */
const SCALES = [1.5, 2.9, 4.1, 4.7, 4.1].flatMap((half, row) => {
  const count = Math.min(3, row + 1), y = -4.9 + row * 2.35, r = half / count;
  return Array.from({ length: count }, (_, i) => ({ x: ((i + 0.5) / count * 2 - 1) * half, y, r, fill: (i + row) % 2 ? "#a86d42" : "#8f5835" }));
});

const PICTURES: Record<TreeSpecies | "auto", ReactNode> = {
  auto: <><circle r="8.5" fill="#8b5cf6" opacity=".22" /><ellipse cy=".5" rx="4.4" ry="5.6" fill="#6d28d9" stroke="#fde68a" strokeWidth="1.1" /><path d="M0-3.2L1-.5 3.2.3 1 1.1 0 3.8-1 1.1-3.2.3-1-.5z" fill="#fef3c7" /></>,
  oak: <><path d="M0-4.5L.8-7.4" stroke="#5c4033" strokeWidth="1.4" strokeLinecap="round" /><ellipse cy="1.2" rx="4.3" ry="5.1" fill="#b47b48" /><ellipse cx="-1.3" cy=".4" rx="1.3" ry="2.2" fill="#dca56c" opacity=".7" /><ellipse cy="-2.6" rx="4.9" ry="2.5" fill="#5c4033" /></>,
  blossom: <><ellipse cy="1.4" rx="3.8" ry="4.8" fill="#e69db0" /><ellipse cx="-1" cy=".8" rx="1.1" ry="2.3" fill="#fce7f3" opacity=".85" /><g transform="translate(2.2 -3.4)">{[0, 72, 144, 216, 288].map((turn) => <circle key={turn} cy="-2.1" r="1.6" fill="#f9a8d4" transform={`rotate(${turn})`} />)}<circle r="1.1" fill="#facc15" /></g></>,
  fruit: <><path d="M0-3.6L.4-6.8" stroke="#5c4033" strokeWidth="1.3" strokeLinecap="round" /><ellipse cx="3" cy="-5.2" rx="2.6" ry="1.3" fill="#22c55e" /><circle cy="1.4" r="4.9" fill="#e11d48" /><circle cx="-1.5" cy="-.1" r="1.8" fill="#fda4af" opacity=".6" /></>,
  willow: <><path d="M0-5.4Q4.4-.5 0 5.6-4.4-.5 0-5.4z" fill="#3b8c66" /><path d="M-.8-2.6Q-1.8.6-.4 3.4M0 5.2Q2.4 7.2 1.2 8.6" fill="none" stroke="#7fdcb0" strokeLinecap="round" /></>,
  palm: <><path d="M0-6.8C4.2-5 4.4 4.6 0 7-4.4 4.6-4.2-5 0-6.8z" fill="#a9774a" /><ellipse cx="-1.6" cy="-.4" rx=".9" ry="3.6" fill="#dcae78" opacity=".8" /><path d="M.6-5Q1.1 0 .6 5.2" fill="none" stroke="#5d3a20" strokeLinecap="round" /></>,
  coconut: <><circle cy=".4" r="6.2" fill="#7a5233" /><ellipse cx="-2" cy="-1.6" rx="2" ry="2.7" fill="#b98a5c" opacity=".7" />{[[.7, .2], [2.9, .8], [1.5, 2.6]].map(([x, y]) => <circle key={x} cx={x} cy={y} r=".85" fill="#3b2416" />)}</>,
  banyan: <><path d="M0-6.4C2.4-3.6 6-1.6 5.2 2.4 4.2 7.2-4.2 7.2-5.2 2.4-6-1.6-2.4-3.6 0-6.4z" fill="#bf4c36" /><ellipse cx="-2" cy=".7" rx="1.3" ry="2.5" fill="#f0a070" opacity=".8" /><circle cy="5" r="1" fill="#6a2620" /></>,
  pine: <><path d="M0-7.4Q5.6-1.6 4.2 4.2 0 8-4.2 4.2-5.6-1.6 0-7.4z" fill="#4f2d1a" />{SCALES.map(({ x, y, r, fill }, i) => <ellipse key={i} cx={x} cy={y + 1} rx={r} ry="1.5" fill={fill} />)}</>,
};

/** Seeds, at the foot of the garden. One tap plants the seed, or keeps it for the tree after this one. */
export function SeedPanel({ onClose }: { onClose: () => void }) {
  const lang = useLang(), t = text[lang], { activeTree, preferredSpecies, selectSpecies, plantMysterySeed } = useFocusStore();
  const heading = usePanel(onClose), rooted = isRooted(activeTree), mystery = useStore((state) => state.engine?.profile.mysterySeeds ?? 0);
  const state = useFocusStore(), { biome } = currentPlace(state, usePremium());
  const seeds = [{ id: "auto" as const, name: t.random, sub: t.any }, ...TREE_SPECIES.filter(({ id }) => growsIn(id, biome)).map(({ id, short, growthMinutes }) => ({ id, name: short[lang], sub: t.minutes(growthMinutes) }))];
  return (
    <div className="focus-dock focus-choices" role="dialog" aria-label={t.title}>
      <h2 className={rooted ? undefined : "sr-only"} ref={heading} tabIndex={-1}>{rooted ? t.next : t.title}</h2>
      <div className="focus-tiles" role="group" aria-label={t.title}>
        {seeds.map(({ id, name, sub }) => (
          <button key={id} type="button" aria-pressed={preferredSpecies === id} onClick={() => { selectSpecies(id); onClose(); }}>
            <svg className="focus-seed-picture" viewBox="-9 -9 18 18" aria-hidden="true">{PICTURES[id]}</svg>{name}<small>{sub}</small>
          </button>
        ))}
      </div>
      {mystery > 0 && <Button className="focus-mystery" disabled={isMysterySeed(activeTree.seed)} title={t.hint} onClick={() => { plantMysterySeed(); onClose(); }}>{t.mystery(mystery)}</Button>}
      <Button className="focus-close" aria-label={t.close} onClick={onClose}>&times;</Button>
    </div>
  );
}
