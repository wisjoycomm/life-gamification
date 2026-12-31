"use client";

import { useEffect, useRef } from "react";
import { useLang } from "../../config/language";
import { useFocusStore } from "../../store/focus";
import { Button } from "../primitives";
import { DockIcon } from "./dock-icons";
import { SOUNDS, WEATHERS, type SoundLevels } from "./weather";

const text = {
  en: { title: "Weather and sounds", close: "Close", weather: "Weather", sounds: "Sounds", auto: "Auto", autoWeather: "Weather changes by itself", autoSounds: "Sounds follow the garden" },
  vi: { title: "Thời tiết và âm thanh", close: "Đóng", weather: "Thời tiết", sounds: "Âm thanh", auto: "Tự động", autoWeather: "Thời tiết tự đổi", autoSounds: "Âm thanh theo khu vườn" },
};

/** Weather and sounds, at the foot of the garden, which shows and plays the choice at once. */
export function AirPanel({ levels, onClose }: { levels: SoundLevels; onClose: () => void }) {
  const lang = useLang(), t = text[lang], { weather, sound, mix, setAir } = useFocusStore();
  const first = useRef<HTMLHeadingElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const playing = SOUNDS.filter(({ id }) => sound && levels[id]).map(({ id }) => id);
  return (
    <div className="focus-dock focus-air" role="dialog" aria-label={t.title}>
      <h2 className="sr-only" ref={first} tabIndex={-1}>{t.title}</h2>
      <div className="focus-air-row" role="group" aria-label={t.weather}>
        <button type="button" aria-pressed={weather === "auto"} aria-label={t.autoWeather} title={t.autoWeather} onClick={() => setAir({ weather: "auto" })}><DockIcon name="auto" />{t.auto}</button>
        {WEATHERS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={weather === id} onClick={() => setAir({ weather: id })}><DockIcon name={id} />{label[lang]}</button>
        ))}
      </div>
      <div className="focus-air-row" role="group" aria-label={t.sounds}>
        <button type="button" aria-pressed={sound && mix === null} aria-label={t.autoSounds} title={t.autoSounds} onClick={() => setAir({ sound: true, mix: null })}><DockIcon name="auto" />{t.auto}</button>
        {SOUNDS.map(({ id, label }) => {
          const on = playing.includes(id);
          return (
            <button
              key={id} type="button" aria-pressed={on}
              onClick={() => { const next = on ? playing.filter((other) => other !== id) : [...playing, id]; setAir({ sound: next.length > 0, mix: next.length > 0 ? next : null }); }}
            >
              <DockIcon name={id} />{label[lang]}
            </button>
          );
        })}
      </div>
      <Button className="focus-air-close" aria-label={t.close} onClick={onClose}>&times;</Button>
    </div>
  );
}
