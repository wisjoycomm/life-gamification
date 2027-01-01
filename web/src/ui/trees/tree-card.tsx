"use client";

import { lazy, Suspense, useRef, type CSSProperties, type PointerEvent } from "react";
import { useLang } from "../../config/language";
import type { Lang } from "../../core-engine/text";
import { usePlanStore } from "../../store/plan";
import { CLIMATES } from "../focus/climate";
import { DockIcon } from "../focus/dock-icons";
import { TREE_SPECIES } from "../focus/garden-pcg";
import { WEATHERS } from "../focus/weather";
import { CARD_LABELS, CARD_RARITIES, cardNumber, FRAMES, shotOf, type Card } from "./cards";
import { TreePicture } from "./tree-picture";
import { pictureOf } from "./tree-pictures";
import "./tree-card.css";

const GardenStage = lazy(() => import("../focus/GardenStage"));
const NO_FOREST: readonly [] = [];

const when = (at: number, lang: Lang) => at > 0 ? new Date(at).toLocaleString(lang, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
/** Cards from before the player had a name carry the name of now. */
export const signatureOf = ({ tree: { owner } }: Card) => owner ?? usePlanStore.getState().plan?.playerName ?? "";
/** The words on a card, and there are no others. */
function wordsOf(card: Card, lang: Lang) {
  const { tree, sight, rarity, at } = card, climate = sight && CLIMATES[sight.place.biome];
  return {
    name: tree.name[lang], species: TREE_SPECIES.find(({ id }) => id === tree.species)!.label[lang], rarity: CARD_LABELS[rarity][lang],
    region: climate?.region[lang] ?? "", climate: climate?.name[lang] ?? "", sky: sight ? WEATHERS.find(({ id }) => id === sight.weather)!.label[lang] : "",
    time: when(at, lang), number: tree.id ? `\u2116 ${cardNumber(card)}` : "", signature: signatureOf(card),
  };
}
const gems = ({ rarity }: Card) => CARD_RARITIES.map((_, i) => i <= CARD_RARITIES.indexOf(rarity));

/** The garden of the card, and it lives: wind, water, birds of light, whatever was there. It is drawn from the card itself, so it never ends. */
function LiveArt({ card }: { card: Card }) {
  const shot = shotOf(card), { biome, land, weather, hour, moon } = shot.scenery!, still = pictureOf(shot);
  return (
    <span className="tree-picture tree-card-live">
      {still && <img src={still} alt="" />}
      <Suspense fallback={null}>
        <GardenStage
          card film progress={1} forest={NO_FOREST} seed={shot.seed} species={shot.species} variantIndex={shot.variantIndex} rooted biome={biome} land={land}
          weather={weather} wilt={0} running={false} hasSession target="INT" hourOverride={hour} moonPhaseOverride={moon}
        />
      </Suspense>
    </span>
  );
}

/** The card of a grown tree. The garden fills it, and the words keep to its sky and its grass. `alive`: it moves, and leans to the finger. */
export function TreeCard({ card, alive }: { card: Card; alive?: boolean }) {
  const lang = useLang(), words = wordsOf(card, lang), { edge, gem } = FRAMES[card.rarity];
  const body = useRef<HTMLSpanElement>(null);
  const lean = (event: PointerEvent) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect(), x = (event.clientX - left) / width, y = (event.clientY - top) / height;
    for (const [name, value] of [["--x", x], ["--y", y]] as const) body.current?.style.setProperty(name, Math.max(0, Math.min(1, value)).toFixed(3));
    body.current?.setAttribute("data-held", "");
  };
  return (
    <span className="tree-card" onPointerMove={alive ? lean : undefined} onPointerLeave={() => body.current?.removeAttribute("data-held")}>
      <span
        className="tree-card-body" ref={body} data-rarity={card.rarity}
        style={{ "--card-edge": `linear-gradient(135deg, ${edge.join(", ")})`, "--card-gem": gem } as CSSProperties}
      >
        <span className="tree-card-art">{alive ? <LiveArt card={card} /> : <TreePicture shot={shotOf(card)} />}</span>
        <span className="tree-card-words">
          <span className="tree-card-head">
            <span><strong>{words.name}</strong><em>{words.species}</em></span>
            <span className="tree-card-gems"><span className="sr-only">{words.rarity}</span>{gems(card).map((full, i) => <i key={i} data-full={full || undefined} />)}</span>
          </span>
          <span className="tree-card-foot">
            {card.sight && (
              <span className="tree-card-place">
                <span><strong>{words.region}</strong><small>{words.climate}</small></span>
                <span className="tree-card-sky"><DockIcon name={card.sight.weather} />{words.sky}</span>
              </span>
            )}
            <span className="tree-card-last"><em className="tree-card-signed">{words.signature}</em><span>{words.number}</span><span>{words.time}</span></span>
          </span>
        </span>
      </span>
    </span>
  );
}

const WIDE = 1080, HIGH = 1512;
/** The same card as a picture to send to friends. */
export async function paintCard(card: Card, art: string, lang: Lang): Promise<Blob> {
  const image = new Image();
  image.src = art;
  await Promise.all([image.decode(), document.fonts.ready]);
  const canvas = document.createElement("canvas"), { edge, gem } = FRAMES[card.rarity], words = wordsOf(card, lang);
  canvas.width = WIDE;
  canvas.height = HIGH;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Canvas unavailable");
  const style = getComputedStyle(document.documentElement), font = (kind: string, weight: number, size: number) => `${weight} ${size}px ${style.getPropertyValue(kind).trim() || "sans-serif"}`;
  const shade = (x0: number, y0: number, x1: number, y1: number, colors: readonly string[]) => {
    const fill = g.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
    return fill;
  };
  const write = (words: string, x: number, y: number, look: string, color = "#fff", align: CanvasTextAlign = "left", most?: number) => {
    g.font = look; g.fillStyle = color; g.textAlign = align;
    g.fillText(words, x, y, most);
  };
  g.fillStyle = shade(0, 0, WIDE, HIGH, edge);
  g.beginPath();
  g.roundRect(0, 0, WIDE, HIGH, 62);
  g.fill();

  const rim = 25, width = WIDE - 2 * rim, height = HIGH - 2 * rim, scale = Math.max(width / image.width, height / image.height);
  g.save();
  g.beginPath();
  g.roundRect(rim, rim, width, height, 40);
  g.clip();
  g.drawImage(image, (WIDE - image.width * scale) / 2, (HIGH - image.height * scale) / 2, image.width * scale, image.height * scale);
  g.fillStyle = shade(0, rim, 0, 330, ["rgb(8 20 36 / 0.62)", "rgb(8 20 36 / 0)"]);
  g.fillRect(rim, rim, width, 330);
  g.fillStyle = shade(0, 1080, 0, HIGH - rim, ["rgb(6 18 24 / 0)", "rgb(6 18 24 / 0.66)", "rgb(6 18 24 / 0.9)"]);
  g.fillRect(rim, 1080, width, HIGH - 1080);
  g.restore();

  const left = 78, right = WIDE - 78, soft = "rgb(255 255 255 / 0.82)", size = 36;
  gems(card).toReversed().forEach((full, i) => {
    const x = right - size / 2 - i * (size + 8), y = 118;
    g.beginPath();
    g.moveTo(x, y - size / 2); g.lineTo(x + size / 2, y); g.lineTo(x, y + size / 2); g.lineTo(x - size / 2, y);
    g.closePath();
    g.globalAlpha = full ? 1 : 0.32;
    g.fillStyle = gem;
    g.fill();
  });
  g.globalAlpha = 1;
  const room = right - left - 4 * (size + 8) - 30;
  let px = 84;
  for (; px > 40; px -= 2) { g.font = font("--font-display", 700, px); if (g.measureText(words.name).width <= room) break; }
  write(words.name, left, 142, font("--font-display", 700, px));
  write(words.species, left, 196, `italic ${font("--font-body", 500, 36)}`, soft);
  if (card.sight) {
    write(words.region, left, 1312, font("--font-body", 700, 46), "#fff", "left", 620);
    write(words.climate, left, 1362, font("--font-body", 500, 34), soft);
    write(words.sky, right, 1312, font("--font-body", 700, 42), gem, "right", 290);
  }
  g.fillStyle = "rgb(255 255 255 / 0.28)";
  g.fillRect(left, 1390, right - left, 2);
  const last = font("--font-body", 600, 33);
  write(words.signature, left, 1452, `italic ${font("--font-display", 700, 46)}`, "#fff", "left", 300);
  write(words.number, 535, 1448, last, soft, "center");
  write(words.time, right, 1448, last, soft, "right");
  return new Promise((done, fail) => canvas.toBlob((png) => png ? done(png) : fail(new Error("PNG encoding failed")), "image/png"));
}
