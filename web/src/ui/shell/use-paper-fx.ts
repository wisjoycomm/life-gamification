import { useEffect } from "react";
import { gameEvents, mountPaperFxOverlay } from "../../pixi-engine";
import { useFocusStore } from "../../store/focus";
import { questIds, usePlanStore } from "../../store/plan";
import { useStore } from "../../store/store";

export function usePaperFx() {
  useEffect(() => {
    const dispose = mountPaperFxOverlay(document.body);
    const offPlan = usePlanStore.subscribe(({ plan }, { plan: previous }) => {
      if (plan && previous && questIds.some((id) => !previous.quests[id].doneOn && plan.quests[id].doneOn)) {
        gameEvents.emit("questCompleted");
      }
    });
    const offFocus = useFocusStore.subscribe((next, previous) => {
      if (previous.session?.status === "ready" && !next.session && next.history.length === previous.history.length + 1 &&
          next.history.at(-1)?.status === "grown") gameEvents.emit("questCompleted");
    });
    const offEngine = useStore.subscribe(({ engine, pending }, { engine: previous, pending: waited }) => {
      if (!engine || !previous) return;
      // The server's answer replaces the state without a new action. That is not something the player just did.
      if (pending !== waited && pending.length <= waited.length) return;
      if (engine.profile.level > previous.profile.level) gameEvents.emit("levelUp", { level: engine.profile.level });
      if (engine.days === previous.days) return;
      let xp = 0;
      for (const [key, day] of engine.days) xp += Math.max(0, day.credited - (previous.days.get(key)?.credited ?? 0));
      if (xp > 0) gameEvents.emit("xpGained", { xp });
    });
    return () => { offPlan(); offFocus(); offEngine(); dispose(); };
  }, []);
}
