"use client";

import { useState } from "react";
import { useLang } from "../../config/language";
import { useFocusStore } from "../../store/focus";
import { currentPlace, dewOf, findLand, isUnlocked, ownedPlaces, PLACE_KINDS, placePrice, samePlace, TREES_TO_OPEN } from "../../store/places";
import { usePremium } from "../use-premium";
import { Button } from "../primitives";
import type { GardenBiome } from "./garden-pcg";
import { placeName, type Place } from "./garden-place";
import { usePanel } from "./use-panel";

const text = {
  en: {
    title: "Your places", close: "Close", dew: (count: number) => `${count} dew`, earn: "Every minute of focus gives one drop of dew.",
    yours: "Go to", premium: (kind: string) => `${kind} \u00b7 Premium`, locked: (kind: string, left: number) => `${kind} · opens in ${left} more ${left === 1 ? "tree" : "trees"}`,
    more: "Find new land", moreHint: "Another land of a kind you know, with its own mountains, shores and landmarks.",
    look: (name: string) => `You are looking at ${name}.`, again: "Look elsewhere", back: "Back", buy: (price: number) => `Settle here · ${price} dew`,
    missing: (count: number) => `${count} dew short: ${count} more minutes of focus.`,
  },
  vi: {
    title: "Vùng đất của bạn", close: "Đóng", dew: (count: number) => `${count} giọt sương`, earn: "Mỗi phút tập trung cho một giọt sương.",
    yours: "Đi tới", premium: (kind: string) => `${kind} \u00b7 Premium`, locked: (kind: string, left: number) => `${kind} · trồng xong ${left} cây nữa`,
    more: "Tìm vùng đất mới", moreHint: "Một nơi khác của cảnh bạn đã mở, với núi, bờ nước và công trình riêng.",
    look: (name: string) => `Bạn đang xem thử ${name}.`, again: "Xem chỗ khác", back: "Quay lại", buy: (price: number) => `Nhận nơi này · ${price} giọt`,
    missing: (count: number) => `Còn thiếu ${count} giọt: tập trung thêm ${count} phút.`,
  },
};

/** The places of the player, at the foot of the garden, which shows the chosen one at once. */
export function PlacePanel({ preview, onPreview, onClose }: { preview: Place | null; onPreview: (place: Place | null) => void; onClose: () => void }) {
  const lang = useLang(), t = text[lang], state = useFocusStore(), { visit, buyPlace } = state;
  const premium = usePremium(), owned = ownedPlaces(state, premium), here = currentPlace(state, premium), dew = dewOf(state), price = placePrice(state);
  const heading = usePanel(onClose), [searching, setSearching] = useState(false);


  const search = (biome: GardenBiome) => onPreview(findLand(biome, owned));
  return (
    <div className="focus-dock focus-places" role="dialog" aria-label={t.title}>
      <div className="focus-places-head">
        <h2 ref={heading} tabIndex={-1}>{searching ? t.more : t.title}</h2>
        <span className="focus-dew" title={t.earn}>{t.dew(dew)}</span>
        <Button aria-label={t.close} onClick={onClose}>&times;</Button>
      </div>
      {searching ? (
        <>
          <p role="status">{preview ? t.look(placeName(preview)[lang]) : t.moreHint}</p>
          <div className="focus-targets" role="group" aria-label={t.more}>
            {PLACE_KINDS.filter(({ id }) => isUnlocked(state, id, premium)).map(({ id, label }) => (
              <Button key={id} aria-pressed={preview?.biome === id} onClick={() => search(id)}>{label[lang]}</Button>
            ))}
          </div>
          {preview && dew < price && <p>{t.missing(price - dew)}</p>}
          <div className="focus-launch">
            <Button onClick={() => { setSearching(false); onPreview(null); }}>{t.back}</Button>
            {preview && <Button onClick={() => search(preview.biome)}>{t.again}</Button>}
            {preview && <Button className="focus-start" disabled={dew < price} onClick={() => { buyPlace(preview); onPreview(null); setSearching(false); }}>{t.buy(price)}</Button>}
          </div>
        </>
      ) : (
        <>
          <div className="focus-targets" role="group" aria-label={t.yours}>
            {owned.map((place) => (
              <Button key={`${place.biome}${place.land}`} aria-pressed={samePlace(place, here)} onClick={() => visit(place)}>{placeName(place)[lang]}</Button>
            ))}
          </div>
          <ul className="focus-locked">
            {PLACE_KINDS.filter(({ id }) => !isUnlocked(state, id, premium)).map(({ id, label, premium: only }) => only
              ? <li key={id}><a href="#premium">{t.premium(label[lang])}</a></li>
              : <li key={id}>{t.locked(label[lang], TREES_TO_OPEN[id] - state.forest.length)}</li>)}
          </ul>
          <Button className="focus-start" onClick={() => { setSearching(true); search(here.biome); }}>{t.more}</Button>
          <p>{t.earn}</p>
        </>
      )}
    </div>
  );
}
