"use client";

import { useLang } from "../../config/language";
import { localDay } from "../../core-engine";
import { ITEM_LABELS } from "../../core-engine/quest-generator";
import { cardItem, planDeck, usePlanStore } from "../../store/plan";
import { useStore } from "../../store/store";
import { Button, ButtonLink, Card } from "../primitives";
import { useNow } from "../use-now";
import { blankState } from "./status-data";

const text = {
  en: {
    title: "Daily Mystery Card", reward: "Quest reward", done: "Done",
    sealed: <>Sealed<span className="mobile-only"> Envelope &middot; Reveal Wildcard</span></>,
    hint: "Reveal today's wildcard quest for a Mystery Seed or Hub Ticket.",
    open: <><span className="mobile-only">Open</span><span className="desktop-only">Reveal</span></>, go: "Do it",
  },
  vi: {
    title: "Lá bài bí ẩn hôm nay", reward: "Phần thưởng", done: "Đã xong",
    sealed: "Còn niêm phong",
    hint: "Mở nhiệm vụ bất ngờ hôm nay để nhận Hạt giống bí ẩn hoặc Vé Hub.",
    open: "Mở", go: "Làm ngay",
  },
};

/** The Mystery Card of the Weekly Plan, shown on Status. It is opened once for both and done in the plan. */
export function MysteryCard() {
  const lang = useLang();
  const t = text[lang];
  const now = useNow();
  const engine = useStore((state) => state.engine) ?? blankState;
  const { plan, revealMysteryCard } = usePlanStore();
  const day = localDay(now);
  const card = plan && planDeck(plan, engine, now).mysteryCard;
  const done = card && plan.dailyCompletions?.[day]?.find((entry) => entry.questId === card.id);
  const open = Boolean(done) || (plan !== null && plan.mysteryRevealedDay === day);
  const item = card && cardItem(card, Boolean(done), engine, day);
  const rewards = card && `+${done?.xpAwarded ?? card.expectedXp} ${card.statKey}-XP${item ? ` \u00b7 ${ITEM_LABELS[item][lang]}` : ""}`;

  return (
    <Card className="status-mystery">
      <div aria-live="polite">
        <p className="paper-kicker paper-pill paper-ochre">CD7 &middot; {t.title}</p>
        <h2>{open ? card?.title[lang] : t.sealed}</h2>
        <p className={open ? "" : "desktop-only"}>{open ? `${done ? t.done : t.reward}: ${rewards}` : t.hint}</p>
      </div>
      {!open ? <Button className="mystery-open" disabled={!plan} onClick={() => revealMysteryCard()}>{t.open}</Button>
        : !done && <ButtonLink className="mystery-open" href="#plan">{t.go}</ButtonLink>}
    </Card>
  );
}
