"use client";

import { lazy, Suspense, useState } from "react";
import { useLang } from "../../config/language";
import { isApp } from "../../platform";
import { useSync } from "../../store/syncWorker";
import { GARDEN_BIOMES, PREMIUM_COLORS, PREMIUM_VARIANTS, TREE_SPECIES, type GardenBiome, type TreeSpecies } from "../focus/garden-pcg";
import { WIDE_LAND } from "../focus/garden-place";
import { Button, ButtonLink, Card } from "../primitives";
import { SettingsBack } from "../settings/parts";
import { TreePicture } from "../trees/tree-picture";
import { usePremium } from "../use-premium";
import "../focus/focus.css";
import "../vault/screens.css";
import "../trees/trees.css";
import "./premium.css";

const GardenStage = lazy(() => import("../focus/GardenStage"));

const text = {
  en: {
    title: "Premium", free: "Free", premium: "Premium", you: (edition: string) => `You have: ${edition}`, places: "Places of Premium", trees: "Colors of Premium",
    compare: "What each edition has",
    rows: [
      ["Seed", "By chance", "Your choice"],
      ["Trees", "9 species", "+Banyan, umbrella thorn, juniper, 24 colors, rare forms, wonders"],
      ["Places", "8 kinds", "+Terraces, Karst Bay, Savanna, Canyon"],
      ["Weather & sounds", "By chance", "Your choice"],
    ],
    fair: "Premium is only for looks. It gives no extra XP or stats.",
    soon: "Not on sale yet.", account: "Premium belongs to your account and works on all your devices.", signIn: "Sign in", app: "The phone app has no account yet, so it is Free for now.",
  },
  vi: {
    title: "Premium", free: "Miễn phí", premium: "Premium", you: (edition: string) => `Bạn đang dùng: ${edition}`, places: "Cảnh của Premium", trees: "Màu cây của Premium",
    compare: "Mỗi bản có gì",
    rows: [
      ["Hạt giống", "Ngẫu nhiên", "Tự chọn"],
      ["Cây", "9 loài", "+Cây đa, cây keo, bách xù, 24 màu riêng, dáng hiếm, điều kỳ diệu"],
      ["Cảnh", "8 kiểu", "+Ruộng bậc thang, Vịnh đá, Thảo nguyên, Hẻm núi"],
      ["Thời tiết & âm thanh", "Ngẫu nhiên", "Tự chọn"],
    ],
    fair: "Premium chỉ để đẹp hơn, không cho thêm XP hay chỉ số.",
    soon: "Chưa mở bán.", account: "Premium gắn với tài khoản, dùng được trên mọi máy của bạn.", signIn: "Đăng nhập", app: "App điện thoại chưa có tài khoản nên tạm thời là bản Miễn phí.",
  },
};

/** A tree in a color of Premium for each of its places. */
const VIEWS: Partial<Record<GardenBiome, { land: number; seed: number; species: TreeSpecies; color: number }>> = {
  terraces: { land: 3, seed: 11, species: "oak", color: 1 }, bay: { land: 2, seed: 11, species: "banyan", color: 0 },
  savanna: { land: WIDE_LAND + 1, seed: 31, species: "acacia", color: 0 }, canyon: { land: WIDE_LAND + 1, seed: 12, species: "juniper", color: 0 },
};
const NO_FOREST: never[] = [];
const PLACES = GARDEN_BIOMES.filter(({ premium }) => premium);
const TREES = TREE_SPECIES.flatMap(({ id: species }) => PREMIUM_VARIANTS[species].map(({ name }, i) => ({ name, species, seed: 11, variantIndex: PREMIUM_COLORS + i })));

/** What Free and Premium have. It has no price and nothing to buy until the owner decides how it is sold. */
export function PremiumScreen() {
  const lang = useLang(), t = text[lang], premium = usePremium();
  const signedIn = useSync(({ link }) => Boolean(link?.signedIn));
  const [place, setPlace] = useState(PLACES[0].id), view = VIEWS[place]!;
  return (
    <section className="paper-screen premium-screen" aria-label={t.title}>
      <SettingsBack />
      <header className="paper-header">
        <div>
          <h1>{t.title}</h1>
          <p className="paper-meta" role="status">{t.you(premium ? t.premium : t.free)}</p>
        </div>
      </header>
      <div className="premium-stage">
        <div>
          <Suspense fallback={null}>
            <GardenStage
              fill progress={1} forest={NO_FOREST} seed={view.seed} species={view.species} variantIndex={PREMIUM_COLORS + view.color} rooted
              biome={place} land={view.land} wilt={0} running={false} hasSession zenMode target="INT" hourOverride={10}
            />
          </Suspense>
        </div>
      </div>
      <div className="premium-places" role="group" aria-label={t.places}>
        {PLACES.map(({ id, label }) => <Button key={id} className="paper-secondary" aria-pressed={place === id} onClick={() => setPlace(id)}>{label[lang]}</Button>)}
      </div>
      <h2 className="sr-only">{t.trees}</h2>
      <ul className="premium-trees">
        {TREES.map(({ name, ...shot }) => <li key={name.en}><TreePicture shot={shot} /><span>{name[lang]}</span></li>)}
      </ul>
      <Card className="paper-flow">
        <table className="premium-table" aria-label={t.compare}>
          <thead><tr><td /><th scope="col">{t.free}</th><th scope="col">{t.premium}</th></tr></thead>
          <tbody>{t.rows.map(([name, free, paid]) => <tr key={name}><th scope="row">{name}</th><td>{free}</td><td>{paid}</td></tr>)}</tbody>
        </table>
        <p className="paper-meta">{t.fair}</p>
        {!premium && <p className="paper-meta">{t.soon} {isApp ? t.app : t.account}</p>}
        {!premium && !isApp && !signedIn && <div className="paper-actions"><ButtonLink href="#account" className="paper-secondary">{t.signIn}</ButtonLink></div>}
      </Card>
    </section>
  );
}
