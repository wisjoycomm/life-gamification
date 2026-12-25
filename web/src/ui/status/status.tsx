import type { ReactNode } from "react";
import { useLang } from "../../config/language";
import { MAX_STAT, type Profile } from "../../core-engine";
import { ITEM_LABELS } from "../../core-engine/quest-generator";
import { ButtonLink, Card, StatValue } from "../primitives";
import { MysteryCard } from "./mystery-card";
import { OctagonStage } from "./OctagonStage";
import { RustReport } from "./rust-report";
import { decimal, levelNumber, summarizeStats } from "./status-data";

type Summary = ReturnType<typeof summarizeStats>;

const text = {
  en: {
    octagon: <>8-Axis <span className="desktop-only">Universal </span>Octagon</>,
    sum: "Sum", min: "Min", rankUpReady: (stats: string) => `${stats} Rank-Up Ready`,
    player: "Player", peak: "Peak", tempo: "Tempo", reports: "Reports",
    maxLevel: "Maximum Level Reached",
    gates: (level: number) => <>Level {level} Gates <span className="mobile-only">(8 Stats &middot; Anti-Imbalance)</span><span className="desktop-only">(8 Stats &middot; True Demotion Active at Lv.3+)</span></>,
    totalSum: "Total Sum", floor: "Min Stat Floor", floorMet: "Minimum stat floor met.",
    bottleneck: (stat: string, missing: string, level: number) => `Bottleneck: ${stat} (+${missing} needed for Lv.${level})`,
    awaiting: (stat: string) => `${stat} awaiting Rank-Up Test`,
    buffs: "Items and rank-up", comeback: "Rank-Up & Comeback", skins: "Skins & Settings",
    diaries: "SOUL Chronicle & PROF Portfolio", vaultOff: "Vault Off \u00b7 Local Storage \u00b7 Tap to open", vaultOn: "Personal Vault Protected \u00b7 Tap to open",
    openSoul: "Open SOUL Chronicle", openProf: "Open PROF Portfolio",
  },
  vi: {
    octagon: "Bát giác 8 trục",
    sum: "Tổng", min: "Thấp nhất", rankUpReady: (stats: string) => `${stats} sẵn sàng Rank-Up`,
    player: "Người chơi", peak: "Cao nhất", tempo: "Nhịp độ", reports: "Báo cáo",
    maxLevel: "Đã đạt Level tối đa",
    gates: (level: number) => <>Cổng lên Level {level} <span className="mobile-only">(8 chỉ số &middot; chống lệch)</span><span className="desktop-only">(8 chỉ số &middot; có thể tụt Level từ Lv.3)</span></>,
    totalSum: "Tổng 8 chỉ số", floor: "Chỉ số thấp nhất", floorMet: "Chỉ số thấp nhất đã đạt.",
    bottleneck: (stat: string, missing: string, level: number) => `Điểm nghẽn: ${stat} (cần thêm ${missing} để lên Lv.${level})`,
    awaiting: (stat: string) => `${stat} chờ bài thi Rank-Up`,
    buffs: "Vật phẩm và Rank-Up", comeback: "Rank-Up & Trở lại", skins: "Giao diện & Cài đặt",
    diaries: "Nhật ký SOUL & Hồ sơ PROF", vaultOff: "Kho đang tắt \u00b7 Lưu trên máy \u00b7 Chạm để mở", vaultOn: "Kho cá nhân bảo vệ \u00b7 Chạm để mở",
    openSoul: "Mở Nhật ký SOUL", openProf: "Mở Hồ sơ PROF",
  },
};

function Radar({ axes, lowest, ready, sum, combat }: Summary) {
  const t = text[useLang()];
  return (
    <Card className="status-radar">
      <header>
        <h2 className="paper-kicker">{t.octagon}</h2>
        <StatValue>{t.sum} {decimal(sum)}<span className="desktop-only"> &middot; {t.min} {decimal(lowest.value)} ({lowest.key})</span>
          {ready.length > 0 && <> &middot; <a href="#rankup">*{t.rankUpReady(ready.map(({ key }) => key).join(", "))}</a></>}
        </StatValue>
      </header>
      <OctagonStage axes={axes} lowest={lowest} ready={ready} combat={combat} />
    </Card>
  );
}

function Gate({ label, value, target, floor = false }: { label: string; value: number; target: number; floor?: boolean }) {
  return (
    <div className={floor ? "status-gate status-floor" : "status-gate"}>
      <label>
        <span>{label} (&ge; {decimal(target)})</span>
        <StatValue>{decimal(value)} / {decimal(target)}</StatValue>
        <progress value={Math.min(value, target)} max={target} />
      </label>
    </div>
  );
}

/** Where each item is used. */
const itemLinks = [["mysterySeeds", "#focus"], ["hubTickets", "#hub"]] as const;

/** `before`: the character after the player's last action. Idle days since then can have cost stats. */
export function Status({ profile, before = profile, name: playerName, local, tempo, vaultDisabled }: { profile: Profile; before?: Profile; name?: string; local: ReactNode; tempo: string; vaultDisabled?: boolean }) {
  const lang = useLang();
  const t = text[lang];
  const name = playerName ?? t.player;
  const stats = summarizeStats(profile);
  const { lowest, ready, sum, nextLevel, targetSum } = stats;
  const maxLevel = targetSum > stats.axes.length * MAX_STAT;
  return (
    <div className="status-stack">
      <Card className="status-hero">
        <span className="status-avatar" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>
        <div>
          <h1>{name} <span className="mobile-only">&middot; Lv.&nbsp;{levelNumber(profile.level)}</span></h1>
          <p>{t.peak} Lv.{profile.peakLevel} &middot; {t.tempo}: {tempo}</p>
        </div>
        <div className="status-hero-meta">
          <ButtonLink href="#reports" className="paper-button mobile-only">{t.reports}</ButtonLink>
          <span className="paper-pill desktop-only">LV. {levelNumber(profile.level)}</span>
          <span className="status-local" role="status">{local}</span>
        </div>
      </Card>
      <RustReport before={before} profile={profile} />
      <Radar {...stats} />
      <Card className="status-gates">
        <h2 className="paper-kicker">{maxLevel ? t.maxLevel : t.gates(nextLevel)}</h2>
        {!maxLevel && <>
          <Gate label={t.totalSum} value={sum} target={targetSum} />
          <Gate label={t.floor} value={lowest.value} target={nextLevel} floor />
          <p className="status-bottleneck">
            {lowest.value < nextLevel ? t.bottleneck(`${lowest.key} ${decimal(lowest.value)}`, decimal(nextLevel - lowest.value), nextLevel) : t.floorMet}
            {ready.length > 0 && <span className="desktop-only"> &middot; {t.awaiting(ready[0].key)}</span>}
          </p>
        </>}
      </Card>
      <div className="status-extras">
        <MysteryCard />
        <div className="status-buffs" aria-label={t.buffs}>
          <a className="paper-pill paper-indigo" href="#rankup">&#9733; {ready.length ? t.rankUpReady(ready[0].key) : t.comeback}</a>
          {itemLinks.map(([item, href]) => profile[item] > 0 && (
            <a key={item} className="paper-pill paper-ochre" href={href}>{ITEM_LABELS[item][lang]} &times;{profile[item]}</a>
          ))}
          <a className="paper-pill" href="#settings">{t.skins}</a>
        </div>
      </div>
      <Card className="status-vault mobile-only">
        <div><h2>{t.diaries}</h2><p>{vaultDisabled ? t.vaultOff : t.vaultOn}</p></div>
        <div className="status-vault-actions">
          <ButtonLink href="#soul" aria-label={t.openSoul} className="paper-button">SOUL</ButtonLink>
          <ButtonLink href="#prof" aria-label={t.openProf} className="paper-button">PROF</ButtonLink>
        </div>
      </Card>
    </div>
  );
}
