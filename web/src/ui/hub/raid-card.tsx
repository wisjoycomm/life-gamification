import { useState, type ReactNode } from "react";
import { useLang } from "../../config/language";
import { usePartyStore } from "../../store/party";
import { bossNow, loadRaid, openChest, useRaidStore } from "../../store/raid";
import { useSync } from "../../store/syncWorker";
import { Button, ButtonLink } from "../primitives";
import { useNow } from "../use-now";
import { WyrmArt } from "./wyrm-art";

const text = {
  en: {
    raid: "Weekly Co-op Boss Raid", tag: "WEEKLY CO-OP RAID", tagWide: "WEEKLY CO-OP CARTRIDGE \u00b7 PIXIJS LAYER 2",
    health: "Health of the Chronos Wyrm", days: (days: number) => `${days} days left`, hours: (hours: number) => `${hours}h left`,
    yours: (damage: string) => `you did ${damage}`, power: (stats: string) => `Powered by your real-life stats: ${stats}`,
    signIn: "The raid runs on the server. Sign in to fight along.", toAccount: "Sign in",
    loading: "Asking the server\u2026", offline: "Could not reach the server.", retry: "Try again",
    noParty: "A party fights the wyrm together. A party of one counts as well.", toParty: "Create a party",
    chest: "You brought the wyrm down! Its chest is yours.", open: "Open the chest", opened: "In your bag: a Mystery Seed and a Hub Ticket.",
    beaten: (when: string) => `The wyrm is beaten. The next one comes ${when}.`,
    running: (round: number) => `Your fight waits in round ${round}.`, goOn: "Go on",
    fights: (left: number) => `You have ${left} ${left === 1 ? "fight" : "fights"}.`, fight: "Fight",
    noFights: "Each day on which you earn XP gives you a fight.",
  },
  vi: {
    raid: "Boss Raid Co-op hằng tuần", tag: "RAID CO-OP HẰNG TUẦN", tagWide: "GAME CO-OP HẰNG TUẦN \u00b7 PIXIJS LAYER 2",
    health: "Máu của Chronos Wyrm", days: (days: number) => `còn ${days} ngày`, hours: (hours: number) => `còn ${hours} giờ`,
    yours: (damage: string) => `bạn đã gây ${damage}`, power: (stats: string) => `Sức mạnh từ chỉ số đời thật của bạn: ${stats}`,
    signIn: "Raid chạy trên máy chủ. Hãy đăng nhập để tham gia.", toAccount: "Đăng nhập",
    loading: "Đang hỏi máy chủ\u2026", offline: "Không kết nối được máy chủ.", retry: "Thử lại",
    noParty: "Cả nhóm cùng đánh con wyrm. Nhóm chỉ có mình bạn cũng được.", toParty: "Tạo nhóm",
    chest: "Bạn đã hạ con wyrm! Chiếc rương là của bạn.", open: "Mở rương", opened: "Đã vào túi: một Hạt giống bí ẩn và một Vé Hub.",
    beaten: (when: string) => `Con wyrm đã gục. Con tiếp theo đến lúc ${when}.`,
    running: (round: number) => `Trận của bạn đang dừng ở lượt ${round}.`, goOn: "Đánh tiếp",
    fights: (left: number) => `Bạn có ${left} trận.`, fight: "Vào trận",
    noFights: "Mỗi ngày bạn kiếm được XP, bạn có thêm một trận.",
  },
};

/** This week's wyrm and what the player can do about it now. `stats`: the player's combat stats in one line. */
export function RaidCard({ stats, onFight }: { stats: string; onFight: () => void }) {
  const lang = useLang();
  const t = text[lang];
  const now = useNow().getTime();
  const signedIn = useSync(({ link }) => link?.signedIn === true);
  const party = usePartyStore((state) => state.party);
  const { data: raid, busy, failed } = useRaidStore();
  const [opened, setOpened] = useState(false);
  const boss = raid && bossNow(raid, party);
  const number = (value: number) => value.toLocaleString(lang);
  const damage = party?.boss && party.boss.ends === raid?.ends && party.members.find(({ id }) => id === party.me)?.damage;
  const hours = raid ? Math.max(0, (raid.endsAt - now) / 3_600_000) : 0;

  function state(): [note: string, action?: ReactNode] {
    if (!signedIn) return [t.signIn, <ButtonLink key="account" href="#account">{t.toAccount}</ButtonLink>];
    if (!raid) return failed ? [t.offline, <Button key="retry" onClick={loadRaid}>{t.retry}</Button>] : [t.loading];
    if (raid.chest) return [t.chest, <Button key="chest" disabled={busy} onClick={() => void openChest().then(setOpened)}>{t.open}</Button>];
    if (!boss) return [t.noParty, <ButtonLink key="party" href="#friends">{t.toParty}</ButtonLink>];
    if (boss.hp === 0) return [t.beaten(new Date(raid.endsAt).toLocaleString(lang, { weekday: "long", hour: "2-digit", minute: "2-digit" }))];
    const { fight, fightsLeft } = raid;
    const running = fight && !fight.result;
    if (!running && fightsLeft === 0) return [t.noFights];
    return [running ? t.running(fight.round) : t.fights(fightsLeft),
      <Button key="fight" disabled={busy} onClick={onFight}>{running ? t.goOn : t.fight}</Button>];
  }
  const [note, action] = state();

  return (
    <section className="hub-raid" aria-label={t.raid}>
      <span className="hub-pill raid-tag"><span className="hub-mobile">{t.tag}</span><span className="hub-desktop">{t.tagWide}</span></span>
      <h2>Chronos Wyrm{boss && ` \u00b7 Lv.${boss.level}`}</h2>
      {boss && raid && <>
        <progress aria-label={t.health} value={boss.hp} max={boss.maxHp} />
        <p className="raid-meta">
          {number(boss.hp)} / {number(boss.maxHp)} HP &middot; {hours < 48 ? t.hours(Math.ceil(hours)) : t.days(Math.floor(hours / 24))}
          {damage ? ` \u00b7 ${t.yours(number(damage))}` : ""}
        </p>
      </>}
      <p className="raid-meta hub-desktop">{t.power(stats)}</p>
      <WyrmArt health={boss ? boss.hp / boss.maxHp : 1} />
      <div className="raid-act">
        <p role="status">{opened && `${t.opened} `}{note}</p>
        {raid && failed && <p role="alert">{t.offline}</p>}
        {action}
      </div>
    </section>
  );
}
