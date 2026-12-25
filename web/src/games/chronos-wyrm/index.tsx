import { useEffect, useRef, useState } from "react";
import { useLang } from "../../config/language";
import { usePartyStore } from "../../store/party";
import {
  bossNow, expectedHit, expectedLoss, fullGauge, playRound, raidRounds, raidWeek, startFight, useRaidStore,
  type Exchange, type Raid, type RaidFight, type RaidMove, type Stance,
} from "../../store/raid";
import { Button } from "../../ui/primitives";
import { useNow } from "../../ui/use-now";
import { mountWyrm, type WyrmStage } from "./stage";

const moves: readonly RaidMove[] = ["strike", "spell", "guard", "ultimate"];

const text = {
  en: {
    raid: "Weekly raid", round: (round: number) => `Round ${round} of ${raidRounds}`, over: "Fight over",
    noArt: "The picture of the wyrm is unavailable. You can still fight with the controls below.",
    you: "You", gauge: "Ultimate", choose: "Your move", dodge: "Dodged", crit: "CRIT",
    moves: { strike: "Strike", spell: "Spell", guard: "Guard", ultimate: "Ultimate" },
    about: (hit: string) => `about ${hit}`, guard: "takes a quarter, gauge \u00d72",
    stances: { claw: "The claw comes down.", breath: "It draws breath.", scales: "Its scales close.", ward: "A ward rises.", open: "Its heart lies open." },
    hints: {
      claw: (loss: number, { evasionPct }) => `This costs about ${loss} HP. DEX dodges it ${evasionPct}% of the time.`,
      breath: (loss: number, { resist }) => `This costs about ${loss} HP. WIS already holds back ${resist}%.`,
      scales: () => "No attack this round, but a Strike only does half.",
      ward: () => "No attack this round, but a Spell only does half.",
      open: () => "No attack this round, and every hit does half as much again.",
    },
    hit: (move: string, damage: string, critical: boolean) => `${critical ? "Critical! " : ""}Your ${move} did ${damage}.`,
    guarded: "You guarded.", dodged: "You dodged the claw.", hurt: { claw: (hp: number) => `The claw cost you ${hp} HP.`, breath: (hp: number) => `The breath cost you ${hp} HP.` },
    results: { won: "The wyrm is down!", fell: "The wyrm threw you back", over: "The last round is over" },
    dealt: (damage: string) => `You did ${damage} damage in this fight. It counts for your party all week.`, chest: "A chest waits for you in the Hub.",
    offline: "The server did not answer. Choose again: no round is played twice.",
    again: (left: number) => `Fight again (${left} left)`, back: "Back to the Hub", waits: "You can leave at any time: the fight waits for you until the week ends.",
  },
  vi: {
    raid: "Raid tuần", round: (round: number) => `Lượt ${round} / ${raidRounds}`, over: "Hết trận",
    noArt: "Không hiện được hình con wyrm. Bạn vẫn đánh được bằng các nút bên dưới.",
    you: "Bạn", gauge: "Tuyệt kỹ", choose: "Chọn đòn", dodge: "Né được", crit: "CHÍ MẠNG",
    moves: { strike: "Đánh", spell: "Phép", guard: "Thủ", ultimate: "Tuyệt kỹ" },
    about: (hit: string) => `khoảng ${hit}`, guard: "chịu 1/4 đòn, thanh \u00d72",
    stances: { claw: "Móng vuốt giáng xuống.", breath: "Con wyrm lấy hơi.", scales: "Lớp vảy khép lại.", ward: "Kết giới dựng lên.", open: "Trái tim để hở." },
    hints: {
      claw: (loss: number, { evasionPct }) => `Đòn này lấy khoảng ${loss} HP. DEX giúp bạn né ${evasionPct}% số lần.`,
      breath: (loss: number, { resist }) => `Đòn này lấy khoảng ${loss} HP. WIS đã chặn bớt ${resist}%.`,
      scales: () => "Lượt này nó không tấn công, nhưng Đánh chỉ còn một nửa.",
      ward: () => "Lượt này nó không tấn công, nhưng Phép chỉ còn một nửa.",
      open: () => "Lượt này nó không tấn công, và mọi đòn mạnh thêm một nửa.",
    },
    hit: (move: string, damage: string, critical: boolean) => `${critical ? "Chí mạng! " : ""}${move} gây ${damage} sát thương.`,
    guarded: "Bạn đã thủ.", dodged: "Bạn né được móng vuốt.", hurt: { claw: (hp: number) => `Móng vuốt lấy của bạn ${hp} HP.`, breath: (hp: number) => `Hơi thở lấy của bạn ${hp} HP.` },
    results: { won: "Con wyrm đã gục!", fell: "Con wyrm đã đánh bật bạn", over: "Đã hết lượt cuối" },
    dealt: (damage: string) => `Trận này bạn gây ${damage} sát thương, tính cho cả nhóm đến hết tuần.`, chest: "Một chiếc rương đợi bạn trong Hub.",
    offline: "Máy chủ chưa trả lời. Hãy chọn lại: không lượt nào bị chơi hai lần.",
    again: (left: number) => `Đánh trận nữa (còn ${left})`, back: "Về Hub", waits: "Bạn có thể rời đi bất cứ lúc nào: trận này đợi bạn đến hết tuần.",
  },
} satisfies Record<string, { hints: Record<Stance, (loss: number, combat: RaidFight["combat"]) => string>; [key: string]: unknown }>;

function WyrmPicture({ raid, fight, health }: { raid: Raid; fight: RaidFight; health: number }) {
  const t = text[useLang()];
  const now = useNow().getTime();
  const party = usePartyStore((state) => state.party);
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<WyrmStage>();
  const [unavailable, setUnavailable] = useState(false);
  const { last, next, result, friends } = fight;
  const week = 1 - (raid.endsAt - now) / raidWeek;

  useEffect(() => {
    let left = false, mounted: WyrmStage | undefined;
    mountWyrm(host.current!, matchMedia("(prefers-reduced-motion: reduce)").matches).then((ready) => {
      if (left) return ready.destroy();
      mounted = ready;
      setStage(ready);
    }, () => { if (!left) setUnavailable(true); });
    return () => { left = true; mounted?.destroy(); };
  }, []);

  useEffect(() => { stage?.show({ health, week, stance: next, result, friends }); }, [stage, health, week, next, result, friends]);

  // Only a round that ends while this picture is open. A fight from before starts with its next one.
  const turn = `${fight.round} ${result}`;
  const shown = useRef(turn);
  const words = useRef({ dodged: t.dodge, critical: t.crit });
  useEffect(() => { words.current = { dodged: t.dodge, critical: t.crit }; }, [t]);
  useEffect(() => {
    if (!stage || shown.current === turn) return;
    shown.current = turn;
    if (last) stage.play(last, words.current);
  }, [stage, turn, last]);

  const before = useRef(party);
  useEffect(() => {
    for (const { id, name, damage } of party?.members ?? []) {
      const known = before.current?.members.find((member) => member.id === id)?.damage ?? damage;
      if (id !== party?.me && damage > known) stage?.friendHits(name, damage - known);
    }
    before.current = party;
  }, [stage, party]);

  return <><div className="dungeon-stage raid-stage" ref={host} aria-hidden="true" hidden={unavailable} />
    {unavailable && <p role="status">{t.noArt}</p>}</>;
}

/** Plays the fight that useRaidStore holds. The server resolves each round, so nothing is lost by leaving. */
export default function ChronosWyrm({ onLeave }: { onLeave: () => void }) {
  const lang = useLang();
  const t = text[lang];
  const { data: raid, busy, failed } = useRaidStore();
  const party = usePartyStore((state) => state.party);
  const title = useRef<HTMLHeadingElement>(null);
  const boss = raid && bossNow(raid, party), fight = raid?.fight;
  const gone = !boss || !fight;

  useEffect(() => { if (gone) onLeave(); }, [gone, onLeave]); // A new week, or no party any more.
  useEffect(() => { title.current?.focus(); }, [fight?.result]);
  if (gone) return null;

  const { next, last, result, gauge, hp, combat } = fight;
  const number = (value: number) => value.toLocaleString(lang);
  const happened = ({ move, damage, critical, stance, dodged, taken }: Exchange) => [
    move === "guard" ? t.guarded : t.hit(t.moves[move], number(damage), critical),
    dodged ? t.dodged : taken > 0 && (stance === "claw" || stance === "breath") && t.hurt[stance](taken),
  ].filter(Boolean).join(" ");
  const detail = (move: RaidMove) => move === "guard" ? t.guard
    : move === "ultimate" && gauge < fullGauge ? `${gauge} / ${fullGauge}` : t.about(number(expectedHit(fight, move)));
  const bars = [["Chronos Wyrm", boss.hp, boss.maxHp, "HP"], [t.you, hp, combat.hp, "HP"], [t.gauge, gauge, fullGauge, "%"]] as const;

  return <article className="dungeon raid-fight" aria-labelledby="raid-title">
    <p className="hub-kicker">{t.raid} / {result ? t.over : t.round(fight.round)}</p>
    <h1 id="raid-title" tabIndex={-1} ref={title}>{result ? t.results[result] : `Chronos Wyrm \u00b7 Lv.${fight.level}`}</h1>
    <WyrmPicture raid={raid} fight={fight} health={boss.hp / boss.maxHp} />
    <div className="raid-bars">
      {bars.map(([name, value, max, unit], i) => <label key={i}>
        <span>{name}</span><progress value={value} max={max} /><span>{unit === "%" ? `${value}%` : `${number(value)} / ${number(max)}`}</span>
      </label>)}
    </div>
    <div className="raid-events" role="status">
      {last && <p>{happened(last)}</p>}
      {result ? <p>{t.dealt(number(fight.damage))} {raid.chest && t.chest}</p>
        : next && <p><strong>{t.stances[next]}</strong> {t.hints[next](expectedLoss(fight), combat)}</p>}
    </div>
    {failed && <p role="alert">{t.offline}</p>}
    {!result && <div className="raid-moves" role="group" aria-label={t.choose}>
      {moves.map((move) => {
        const ready = move !== "ultimate" || gauge >= fullGauge;
        // Not `disabled`: that would take the focus away from the button after each round.
        return <Button key={move} aria-disabled={busy || !ready} onClick={() => { if (ready) void playRound(move); }}>
          <strong>{t.moves[move]}</strong><small>{detail(move)}</small>
        </Button>;
      })}
    </div>}
    <div className="dungeon-actions">
      {result && boss.hp > 0 && raid.fightsLeft > 0 && <Button disabled={busy} onClick={() => void startFight()}>{t.again(raid.fightsLeft)}</Button>}
      <Button className="raid-back" onClick={onLeave}>{t.back}</Button>
      {!result && <p className="hub-notice">{t.waits}</p>}
    </div>
  </article>;
}
