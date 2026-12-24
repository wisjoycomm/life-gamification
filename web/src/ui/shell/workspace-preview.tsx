import { useEffect } from "react";
import { useLang } from "../../config/language";
import type { EngineState } from "../../core-engine";
import { TEMPO_LABELS } from "../../core-engine/quest-generator";
import { useFocusStore } from "../../store/focus";
import { cheatDayStatus, localDay, planDeck, usePlanStore, weekOf } from "../../store/plan";
import type { FocusBuddy } from "../focus";
import { Button, ButtonLink, Card } from "../primitives";
import { decimal, summarizeStats } from "../status/status-data";
import { useVault } from "../vault";

const text = {
  en: {
    preview: "Workspace preview", plan: "Flexible Weekly Plan", viewPlan: "View Plan",
    quota: "LAST 7 DAYS", exercise: "Exercise", focus: "Focus", friends: "Friends", tempo: "Tempo",
    done: (xp?: number) => `Done +${xp} XP`, test: (stat: string) => `${stat} Rank-Up Test`, raise: "Pass it to raise the ceiling",
    planError: "Weekly plan could not load.", retry: "Retry", loadingPlan: "Loading weekly plan...",
    trees: (count: number, grown: number, target: number) => `${count} grown ${count === 1 ? "tree" : "trees"} \u00b7 Now ${grown}/${target}m`,
    running: "Running", paused: "Paused", ready: "Ready", returnToFocus: "Return to Focus", openFocus: "Open Focus",
    friendsAndVault: "Friends & Vault", garden: "Co-op Garden", nobody: "No friends focusing", minutes: (count: number) => `${count}m`,
    vaultOff: "VAULT OFF (Local)", vaultOpen: "VAULT OPEN (Session)", vaultLocked: "VAULT LOCKED (Session)",
    diaries: "CHA Diary & SOUL Chronicle", openDiary: "Open Friends Diary", openVault: "Open Personal Vault",
  },
  vi: {
    preview: "Xem nhanh", plan: "Kế hoạch tuần linh hoạt", viewPlan: "Xem kế hoạch",
    quota: "7 NGÀY QUA", exercise: "Vận động", focus: "Tập trung", friends: "Bạn bè", tempo: "Nhịp độ",
    done: (xp?: number) => `Xong +${xp} XP`, test: (stat: string) => `Bài thi Rank-Up ${stat}`, raise: "Vượt qua để nâng trần",
    planError: "Không tải được kế hoạch tuần.", retry: "Thử lại", loadingPlan: "Đang tải kế hoạch tuần...",
    trees: (count: number, grown: number, target: number) => `Đã trồng ${count} cây \u00b7 Cây này ${grown}/${target} phút`,
    running: "Đang chạy", paused: "Tạm dừng", ready: "Hoàn thành", returnToFocus: "Quay lại phiên tập trung", openFocus: "Mở Focus Garden",
    friendsAndVault: "Bạn bè & Kho", garden: "Vườn Co-op", nobody: "Chưa có bạn bè nào đang tập trung", minutes: (count: number) => `${count} phút`,
    vaultOff: "KHO ĐANG TẮT (Trên máy)", vaultOpen: "KHO ĐANG MỞ (Phiên này)", vaultLocked: "KHO ĐANG KHÓA (Phiên này)",
    diaries: "Nhật ký CHA & SOUL", openDiary: "Mở nhật ký bạn bè", openVault: "Mở Kho cá nhân",
  },
};

/** Desktop side panel: today's top quests, the focus tree and social status, read from the local stores. */
export function WorkspacePreview({ engine, now, buddies }: { engine: EngineState; now: Date; buddies: readonly FocusBuddy[] }) {
  const lang = useLang();
  const t = text[lang];
  const vault = useVault();
  const plan = usePlanStore((state) => state.plan);
  const planError = usePlanStore((state) => state.error);
  const loadPlan = usePlanStore((state) => state.load);
  const { session, duration, activeTree, forest } = useFocusStore();
  useEffect(() => { void useFocusStore.persist?.rehydrate(); }, []);

  const vaultDisabled = vault?.disabled === true;
  const vaultOpen = Boolean(vault?.unlocked && !vault.recoveryPhrase);
  const vaultLabel = vaultDisabled ? t.vaultOff : vaultOpen ? t.vaultOpen : t.vaultLocked;
  const ready = summarizeStats(engine.profile).ready[0];
  const quota = weekOf(engine, now);
  const quests = plan ? planDeck(plan, engine, now).allQuests.slice(0, ready ? 3 : 4) : [];
  const done = new Map(plan?.dailyCompletions?.[localDay(now)]?.map((item) => [item.questId, item.xpAwarded]));
  return (
    <aside className="workspace-preview desktop-only" aria-label={t.preview}>
      <Card className="workspace-plan">
        <header><div><h2>{t.plan}</h2></div>
          <span className="paper-pill paper-ochre">Cheat Day ({plan && cheatDayStatus(plan, now) !== "available" ? 1 : 0}/1)</span>
          <ButtonLink href="#plan">{t.viewPlan}</ButtonLink>
        </header>
        {plan ? <>
          <p className="workspace-quota">
            {t.quota}: {t.exercise} {quota.physicalSessions.done}/{quota.physicalSessions.target} &middot; {t.focus} {Number((quota.focusMinutes.done / 60).toFixed(1))}/{quota.focusMinutes.target / 60}h &middot; {t.friends} {quota.friendTouchpoints.done}/{quota.friendTouchpoints.target} &middot; {t.tempo}: {TEMPO_LABELS[engine.profile.tempoMode][lang]}
          </p>
          <ul>
            {quests.map((quest) => (
              <li className="workspace-quest paper-sage" data-done={done.has(quest.id) || undefined} key={quest.id}>
                <span className="workspace-dot" aria-hidden="true">{done.has(quest.id) && "\u2713"}</span>
                <div><h3>{quest.title[lang]}</h3><p>{quest.statKey} &middot; {quest.reasonTag[lang]}</p></div>
                <span className="paper-pill">{done.has(quest.id) ? t.done(done.get(quest.id)) : `+${quest.expectedXp} XP`}</span>
              </li>
            ))}
            {ready && (
              <li className="workspace-quest paper-indigo">
                <span className="workspace-dot" aria-hidden="true" />
                <div><h3>{t.test(`${ready.key} ${decimal(ready.value)}`)}</h3><p>{t.raise}</p></div>
                <a href="#rankup" className="paper-pill paper-indigo">Rank-Up</a>
              </li>
            )}
          </ul>
        </> : planError === "load"
          ? <p className="workspace-quota" role="alert">{t.planError} <Button onClick={() => void loadPlan()}>{t.retry}</Button></p>
          : <p className="workspace-quota" role="status">{t.loadingPlan}</p>}
      </Card>
      <div className="workspace-widgets">
        <Card className="workspace-widget">
          <h2 className="paper-kicker">Focus Garden</h2>
          <div className="workspace-stage"><span aria-hidden="true" /><p>{t.trees(forest.length, Math.round(activeTree.grownMinutes), activeTree.targetMinutes)}</p></div>
          <p className="workspace-clock">{session ? t[session.status] : `${duration}:00`}</p>
          <ButtonLink href="#focus">{session ? t.returnToFocus : t.openFocus}</ButtonLink>
        </Card>
        <Card className="workspace-widget">
          <h2 className="paper-kicker">{t.friendsAndVault}</h2>
          <ul className="workspace-party">
            <li><strong>{t.garden}</strong><p>{buddies.map(({ name, minutes }) => `${name} (${t.minutes(minutes)})`).join(", ") || t.nobody}</p></li>
            <li className="paper-indigo"><strong>{vaultLabel}</strong><p>{t.diaries}</p></li>
          </ul>
          <ButtonLink href={vaultDisabled ? "#friends" : "#vault"} className="paper-button">
            {vaultDisabled ? t.openDiary : t.openVault}
          </ButtonLink>
        </Card>
      </div>
    </aside>
  );
}
