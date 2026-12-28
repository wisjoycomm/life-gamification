"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { useLang } from "../../config/language";
import {
  defaultOctagonConfig,
  getOctagonSkinInfo,
  OCTAGON_SKIN_EVENT,
  readSavedOctagonConfig,
  resolveValueHex,
} from "../../config/octagon-skins";
import { defaultTheme, getActiveTheme, themeCatalog } from "../../config/themes";
import { MAX_STAT, type CombatStats, type StatEntry, type StatKey } from "../../core-engine";
import { ButtonLink } from "../primitives";
import {
  mountOctagonScene,
  OCTAGON_CX,
  OCTAGON_CY,
  OCTAGON_H,
  OCTAGON_RING_R,
  OCTAGON_W,
  octagonPoint,
  type OctagonController,
  type OctagonState,
} from "./octagon-renderer";
import { decimal, RADAR_ORDER, RADAR_RING_MAX, RADAR_RINGS, radarRadius, STAT_DETAILS, statXpThreshold } from "./status-data";

type AxisItem = StatEntry & { key: StatKey };
type Point = { key: StatKey; value: number };

const text = {
  en: {
    peak: "Genius Peak", breakout: "Breakout", ready: "Rank-Up Ready", rusty: "Rusty", warning: "Warning", active: "Active",
    title: "Eight-axis stat radar", scale: "Scale -1.0 to 5.0 (genius breakout up to 6.0).", lowest: "Lowest", readyList: "Rank-up ready",
    details: (stat: string) => `${stat} details`, close: "Close stat details",
    value: "Value / Ceiling", max: "(Max)", next: "Next +0.1 XP", maxed: "Maxed", testNeeded: "Rank-Up Test needed", role: "Arena Role", test: "Rank-Up Test",
  },
  vi: {
    peak: "Đỉnh thiên tài", breakout: "Bứt phá", ready: "Sẵn sàng Rank-Up", rusty: "Đang gỉ", warning: "Sắp gỉ", active: "Ổn định",
    title: "Biểu đồ radar 8 chỉ số", scale: "Thang điểm từ -1.0 đến 5.0 (bứt phá thiên tài tới 6.0).", lowest: "Thấp nhất", readyList: "Sẵn sàng Rank-Up",
    details: (stat: string) => `Chi tiết ${stat}`, close: "Đóng chi tiết chỉ số",
    value: "Giá trị / Trần", max: "(Tối đa)", next: "XP để tăng 0.1", maxed: "Đã tối đa", testNeeded: "Cần bài thi Rank-Up", role: "Vai trò đấu trường", test: "Bài thi Rank-Up",
  },
};

type Props = {
  axes: readonly AxisItem[];
  lowest: AxisItem;
  ready: readonly AxisItem[];
  combat: CombatStats;
};

const LABELS: readonly [number, number][] = [
  [190, 22],
  [260, 56],
  [288, 129],
  [260, 198],
  [190, 232],
  [120, 198],
  [92, 129],
  [120, 56],
];

function FallbackSvg({
  ordered,
  lowest,
  ready = [],
}: {
  ordered: readonly Point[];
  lowest?: Point;
  ready?: readonly Point[];
}) {
  const points = ordered.map(({ value }, index) => octagonPoint(index, radarRadius(value, OCTAGON_RING_R)));
  return (
    <>
      {RADAR_RINGS.map((ring) => {
        const radius = radarRadius(ring, OCTAGON_RING_R);
        const ringClass = ring === RADAR_RING_MAX
          ? "radar-ring radar-ring-outer"
          : ring === 0
            ? "radar-ring radar-ring-zero"
            : "radar-ring";
        return (
          <polygon
            key={ring}
            className={ringClass}
            points={ordered.map((_, index) => octagonPoint(index, radius).join(",")).join(" ")}
          />
        );
      })}
      {ordered.map(({ key }, index) => {
        const [x, y] = octagonPoint(index, OCTAGON_RING_R);
        return <line key={key} className="radar-grid" x1={OCTAGON_CX} y1={OCTAGON_CY} x2={x} y2={y} />;
      })}
      <polygon className="radar-shape" points={points.map((xy) => xy.join(",")).join(" ")} />
      {ordered.map((axis, index) => {
        const [ptX, ptY] = points[index];
        const isOvercap = axis.value > RADAR_RING_MAX;
        const isReady = ready.includes(axis);
        const cls = isOvercap ? "radar-overcap" : isReady ? "radar-ready" : axis === lowest ? "radar-low" : undefined;
        return <circle key={axis.key} className={cls} cx={ptX} cy={ptY} r="4" />;
      })}
    </>
  );
}

function subscribeOctagonSkin(callback: () => void) {
  window.addEventListener(OCTAGON_SKIN_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(OCTAGON_SKIN_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function subscribeTheme(callback: () => void) {
  window.addEventListener("lifeos:theme-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("lifeos:theme-change", callback);
    window.removeEventListener("storage", callback);
  };
}

/** Draws the octagon in the returned element. `unavailable`: there is no WebGL here. */
function useOctagonScene(state: OctagonState) {
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<OctagonController | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const latestRef = useRef(state);
  latestRef.current = state;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const controller = mountOctagonScene(host, latestRef.current, () => setUnavailable(true));
    controllerRef.current = controller;
    return () => {
      controllerRef.current = null;
      controller.destroy();
    };
  }, []);

  const drawn = JSON.stringify(state);
  useEffect(() => {
    controllerRef.current?.update(latestRef.current);
  }, [drawn]);

  return { hostRef, controllerRef, unavailable };
}

/** The same shape with no number, name or warning: something to look at, not to read. */
export function OctagonMirror({ stats, label }: { stats: Record<StatKey, { value: number }>; label: string }) {
  const ordered = RADAR_ORDER.map((key) => ({ key, value: stats[key].value }));
  const { hostRef, unavailable } = useOctagonScene({
    axes: ordered.map((axis) => ({ ...axis, isLowest: false, isReady: false })),
    selectedKey: null,
    bare: true,
  });
  return (
    <div className="status-radar-stage soul-mirror" role="img" aria-label={label}>
      {!unavailable && <div className="status-radar-canvas" ref={hostRef} aria-hidden="true" />}
      {unavailable && (
        <svg className="status-radar-labels" viewBox={`0 0 ${OCTAGON_W} ${OCTAGON_H}`} aria-hidden="true">
          <FallbackSvg ordered={ordered} />
        </svg>
      )}
    </div>
  );
}

export function OctagonStage({ axes, lowest, ready, combat }: Props) {
  const lang = useLang();
  const t = text[lang];
  const [selectedKey, setSelectedKey] = useState<StatKey | null>(null);
  const octagonConfig = useSyncExternalStore(subscribeOctagonSkin, readSavedOctagonConfig, () => defaultOctagonConfig);
  const skinId = octagonConfig.skin;
  const activeTheme = useSyncExternalStore(subscribeTheme, getActiveTheme, () => defaultTheme);
  const isDark = themeCatalog.find((item) => item.id === activeTheme)?.mode === "dark";
  const skinInfo = getOctagonSkinInfo(skinId);

  const byKey = new Map(axes.map((axis) => [axis.key, axis]));
  const ordered = RADAR_ORDER.map((key) => byKey.get(key)!);

  const { hostRef, controllerRef, unavailable } = useOctagonScene({
    axes: ordered.map((axis) => ({
      key: axis.key,
      value: axis.value,
      isLowest: axis === lowest,
      isReady: ready.includes(axis),
    })),
    selectedKey,
  });

  function toggleAxis(key: StatKey) {
    setSelectedKey((prev) => {
      if (prev === key) return null;
      controllerRef.current?.pulseAt(key);
      return key;
    });
  }

  function handleStageClick(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((event.clientX - rect.left) / rect.width) * OCTAGON_W;
    const y = ((event.clientY - rect.top) / rect.height) * OCTAGON_H;

    let bestKey: StatKey | null = null;
    let bestDist = 56;
    ordered.forEach((axis, index) => {
      const [vx, vy] = octagonPoint(index, radarRadius(axis.value, OCTAGON_RING_R));
      const [lx, ly] = LABELS[index];
      const d = Math.min(Math.hypot(x - vx, y - vy), Math.hypot(x - lx, y - ly));
      if (d < bestDist) {
        bestDist = d;
        bestKey = axis.key;
      }
    });

    if (bestKey) {
      toggleAxis(bestKey);
    } else if (selectedKey) {
      setSelectedKey(null);
    }
  }

  function handleLabelKeyDown(event: KeyboardEvent<SVGGElement>, key: StatKey) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleAxis(key);
    }
  }

  const selectedAxis = selectedKey ? byKey.get(selectedKey) : undefined;
  const selectedDetails = selectedKey ? STAT_DETAILS[selectedKey] : undefined;
  const isSelectedReady = selectedAxis ? ready.includes(selectedAxis) : false;
  const selectedColor = selectedAxis
    ? resolveValueHex(selectedAxis.value, skinId, isDark, {
      isOvercap: selectedAxis.value > RADAR_RING_MAX,
      isReady: isSelectedReady,
      isLowest: selectedAxis === lowest,
    })
    : undefined;
  const selectedBadge = !selectedAxis
    ? null
    : selectedAxis.value >= MAX_STAT
      ? { label: `${t.peak} ${decimal(MAX_STAT)} \u2726`, tone: "paper-indigo" }
      : selectedAxis.value > RADAR_RING_MAX
        ? { label: t.breakout, tone: "paper-indigo" }
        : isSelectedReady
          ? { label: t.ready, tone: "paper-indigo" }
          : selectedAxis.rustState === "rusty"
            ? { label: t.rusty, tone: "paper-ochre" }
            : selectedAxis.rustState === "warning"
              ? { label: t.warning, tone: "paper-ochre" }
              : { label: t.active, tone: "paper-sage" };

  return (
    <>
      <div className="status-radar-stage" onClick={handleStageClick}>
        {!unavailable && <div className="status-radar-canvas" ref={hostRef} aria-hidden="true" />}
        <svg className="status-radar-labels" viewBox={`0 0 ${OCTAGON_W} ${OCTAGON_H}`} role="img" aria-labelledby="radar-title radar-desc">
          <title id="radar-title">{t.title}</title>
          <desc id="radar-desc">
            {t.scale} {ordered.map(({ key, value }) => `${key} ${decimal(value)}`).join(", ")}. {t.lowest}: {lowest.key}.
            {ready.length > 0 && ` ${t.readyList}: ${ready.map(({ key }) => key).join(", ")}.`}
          </desc>
          {unavailable && <FallbackSvg ordered={ordered} lowest={lowest} ready={ready} />}
          {ordered.map((axis, index) => {
            const [x, y] = LABELS[index];
            const isOvercap = axis.value > RADAR_RING_MAX;
            const isPeak = axis.value >= MAX_STAT;
            const isReady = ready.includes(axis);
            const isSelected = selectedKey === axis.key;
            const customAccent = skinInfo.byTier
              ? resolveValueHex(axis.value, skinId, isDark)
              : !skinInfo.useThemeAccent && (isOvercap || isReady || isSelected)
                ? resolveValueHex(axis.value, skinId, isDark, { isOvercap, isReady, isLowest: axis === lowest })
                : undefined;
            const cls = [
              !customAccent && (isOvercap ? "radar-overcap" : isReady ? "radar-ready" : axis === lowest ? "radar-low" : ""),
              isSelected ? "radar-label-selected" : "",
            ].filter(Boolean).join(" ") || undefined;

            return (
              <g
                key={axis.key}
                className={cls}
                style={customAccent ? ({ "--radar-accent": customAccent } as CSSProperties) : undefined}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${axis.key} ${decimal(axis.value)}`}
                onKeyDown={(e) => handleLabelKeyDown(e, axis.key)}
              >
                <text x={x} y={y} textAnchor={x === OCTAGON_CX ? "middle" : x < OCTAGON_CX ? "end" : "start"}>
                  {axis.key} {decimal(axis.value)}{isPeak ? " \u2726" : isReady ? "*" : ""}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {selectedAxis && selectedDetails && selectedBadge && (
        <div className="radar-inspector" role="region" aria-label={t.details(selectedAxis.key)}>
          <div className="radar-inspector-head">
            <div className="radar-inspector-title">
              <span className="radar-inspector-dot" style={{ backgroundColor: selectedColor }} aria-hidden="true" />
              <strong>{selectedAxis.key} &middot; {selectedDetails.name[lang]}</strong>
              <span className="paper-pill">{selectedDetails.pillar[lang]}</span>
              <span className={`paper-pill ${selectedBadge.tone}`}>{selectedBadge.label}</span>
            </div>
            <button
              type="button"
              className="radar-inspector-close"
              aria-label={t.close}
              onClick={() => setSelectedKey(null)}
            >
              &times;
            </button>
          </div>
          <p className="radar-inspector-summary">{selectedDetails.summary[lang]}</p>
          <dl className="radar-inspector-metrics">
            <div>
              <dt>{t.value}</dt>
              <dd>{decimal(selectedAxis.value)} / {decimal(selectedAxis.rankCeiling)}{selectedAxis.value >= MAX_STAT ? ` ${t.max}` : ""}</dd>
            </div>
            <div>
              <dt>{t.next}</dt>
              <dd>{selectedAxis.value >= MAX_STAT ? t.maxed : isSelectedReady ? t.testNeeded : `${selectedAxis.xp} / ${statXpThreshold(selectedAxis.value)} XP`}</dd>
            </div>
            <div>
              <dt>{t.role}</dt>
              <dd>{selectedDetails.combatLabel(combat)[lang]}</dd>
            </div>
          </dl>
          <div className="radar-inspector-links">
            {selectedDetails.links.map((link) => (
              <ButtonLink key={link.href} href={link.href} className="paper-button">{link.label[lang]} &rarr;</ButtonLink>
            ))}
            {isSelectedReady && (
              <ButtonLink href="#rankup" className="paper-button">{t.test} &rarr;</ButtonLink>
            )}
          </div>
        </div>
      )}
    </>
  );
}
