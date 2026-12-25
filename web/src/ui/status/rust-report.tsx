import { useLang } from "../../config/language";
import { pactWaits, STAT_KEYS, type Profile } from "../../core-engine";
import { ButtonLink, Card } from "../primitives";
import { decimal } from "./status-data";

const text = {
  en: {
    title: "While you were away", level: "Level", soon: "Rusting soon",
    lost: "Stats rust when they are not used. The next quest for a stat stops it.",
    warn: "One quest today keeps these stats as they are.",
    pact: (multiplier: number) => `Comeback Pact: your next activity starts 3 days of ${multiplier}\u00d7 XP.`,
    plan: "Open the plan",
  },
  vi: {
    title: "Trong lúc bạn vắng mặt", level: "Level", soon: "Sắp gỉ",
    lost: "Chỉ số không dùng đến sẽ bị gỉ. Làm một nhiệm vụ của chỉ số nào thì chỉ số đó ngừng gỉ.",
    warn: "Làm một nhiệm vụ hôm nay là giữ được các chỉ số này.",
    pact: (multiplier: number) => `Giao ước trở lại: hoạt động tiếp theo của bạn mở ra 3 ngày XP \u00d7${multiplier}.`,
    plan: "Mở kế hoạch",
  },
};

/** What the days since the last action took (`before` is the character after that action), and what goes next. */
export function rustReport(before: Profile, after: Profile) {
  const changes = STAT_KEYS.flatMap((key) => {
    const old = before.stats[key], stat = after.stats[key];
    return stat.value < old.value ? [`${key} ${decimal(old.value)} \u2192 ${decimal(stat.value)}`]
      : stat.xp < old.xp ? [`${key} -${old.xp - stat.xp} XP`] : [];
  });
  return { changes, soon: STAT_KEYS.filter((key) => after.stats[key].rustState === "warning") };
}

export function RustReport({ before, profile }: { before: Profile; profile: Profile }) {
  const t = text[useLang()];
  const { changes, soon } = rustReport(before, profile);
  if (changes.length === 0 && soon.length === 0) return null;
  const pact = profile.comebackPact;
  if (profile.level < before.level) changes.push(`${t.level} ${before.level} \u2192 ${profile.level}`);
  return (
    <Card className="status-rust">
      <div role="status">
        {changes.length > 0 && <><h2>{t.title}</h2><p><strong>{changes.map((change) => change.replaceAll(" ", "\u00a0")).join(" \u00b7 ")}</strong></p><p>{t.lost}</p></>}
        {soon.length > 0 && <p><strong>{t.soon}: {soon.join(", ")}</strong>{changes.length === 0 && <> &middot; {t.warn}</>}</p>}
        {pact && pactWaits(profile) && <p>{t.pact(pact.multiplier)}</p>}
      </div>
      <ButtonLink href="#plan">{t.plan}</ButtonLink>
    </Card>
  );
}
