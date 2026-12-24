import { useEffect, useState } from "react";
import type { Profile } from "../../core-engine";
import { useFocusStore } from "../../store/focus";
import { cheatDayStatus, localDay, planDeck, usePlanStore, weeklyQuota } from "../../store/plan";
import { Button, ButtonLink, Card } from "../primitives";
import { decimal, summarizeStats } from "../status/status-data";
import { useVault } from "../vault";

const tempos = { normal: "Normal", sprint: "Sprint", recovery: "Recovery" } as const;
const sessionLabels = { running: "Running", paused: "Paused", ready: "Ready" } as const;

/** Desktop side panel: today's top quests, the focus tree and social status, read from the local stores. */
export function WorkspacePreview({ profile }: { profile: Profile }) {
  const vault = useVault();
  const plan = usePlanStore((state) => state.plan);
  const planError = usePlanStore((state) => state.error);
  const loadPlan = usePlanStore((state) => state.load);
  const { session, duration, activeTree, forest } = useFocusStore();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    void useFocusStore.persist?.rehydrate();
    const refresh = () => setNow(new Date());
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  const vaultDisabled = vault?.disabled === true;
  const vaultOpen = Boolean(vault?.unlocked && !vault.recoveryPhrase);
  const vaultLabel = vaultDisabled ? "VAULT OFF (Local)" : vaultOpen ? "VAULT OPEN (Session)" : "VAULT LOCKED (Session)";
  const ready = summarizeStats(profile).ready[0];
  const quota = plan && weeklyQuota(plan, now);
  const quests = plan ? planDeck(plan, profile, now).allQuests.slice(0, ready ? 3 : 4) : [];
  const done = new Map(plan?.dailyCompletions?.[localDay(now)]?.map((item) => [item.questId, item.xpAwarded]));
  return (
    <aside className="workspace-preview desktop-only" aria-label="Workspace preview">
      <Card className="workspace-plan">
        <header><div><h2>Flexible Weekly Plan</h2></div>
          <span className="paper-pill paper-ochre">Cheat Day ({plan && cheatDayStatus(plan, now) !== "available" ? 1 : 0}/1)</span>
          <ButtonLink href="#plan">View Plan</ButtonLink>
        </header>
        {plan && quota ? <>
          <p className="workspace-quota">
            WEEKLY QUOTA: STR {quota.physicalSessions.done}/{quota.physicalSessions.target} &middot; Focus {Number((quota.focusMinutes.done / 60).toFixed(1))}/{quota.focusMinutes.target / 60}h &middot; Friends {quota.friendTouchpoints.done}/{quota.friendTouchpoints.target} &middot; Tempo: {tempos[plan.tempo]}
          </p>
          <ul>
            {quests.map((quest) => (
              <li className="workspace-quest paper-sage" data-done={done.has(quest.id) || undefined} key={quest.id}>
                <span className="workspace-dot" aria-hidden="true">{done.has(quest.id) && "\u2713"}</span>
                <div><h3>{quest.title}</h3><p>{quest.statKey} &middot; {quest.reasonTag}</p></div>
                <span className="paper-pill">{done.has(quest.id) ? `Done +${done.get(quest.id)} XP` : `+${quest.expectedXp} XP`}</span>
              </li>
            ))}
            {ready && (
              <li className="workspace-quest paper-indigo">
                <span className="workspace-dot" aria-hidden="true" />
                <div><h3>{ready.key} {decimal(ready.value)} Rank-Up Test</h3><p>Pass it to raise the ceiling</p></div>
                <a href="#rankup" className="paper-pill paper-indigo">Rank-Up</a>
              </li>
            )}
          </ul>
        </> : planError === "load"
          ? <p className="workspace-quota" role="alert">Weekly plan could not load. <Button onClick={() => void loadPlan()}>Retry</Button></p>
          : <p className="workspace-quota" role="status">Loading weekly plan...</p>}
      </Card>
      <div className="workspace-widgets">
        <Card className="workspace-widget">
          <h2 className="paper-kicker">Focus Garden</h2>
          <div className="workspace-stage"><span aria-hidden="true" /><p>{forest.length} grown {forest.length === 1 ? "tree" : "trees"} &middot; Now {Math.round(activeTree.grownMinutes)}/{activeTree.targetMinutes}m</p></div>
          <p className="workspace-clock">{session ? sessionLabels[session.status] : `${duration}:00`}</p>
          <ButtonLink href="#focus">{session ? "Return to Focus" : "Open Focus"}</ButtonLink>
        </Card>
        <Card className="workspace-widget">
          <h2 className="paper-kicker">Friends &amp; Vault</h2>
          <ul className="workspace-party">
            <li><strong>Co-op Garden</strong><p>No friends focusing</p></li>
            <li className="paper-indigo"><strong>{vaultLabel}</strong><p>CHA Diary &amp; SOUL Chronicle</p></li>
          </ul>
          <ButtonLink href={vaultDisabled ? "#friends" : "#vault"} className="paper-button">
            {vaultDisabled ? "Open Friends Diary" : "Open Personal Vault"}
          </ButtonLink>
        </Card>
      </div>
    </aside>
  );
}
