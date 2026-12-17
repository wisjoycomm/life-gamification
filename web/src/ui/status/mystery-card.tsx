"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "../primitives";

const quests = [
  ["Walk 10 minutes without headphones.", "Mystery Seed"],
  ["Send a note to a friend you haven't spoken to lately.", "Hub Ticket"],
  ["Take a photo of one small thing worth remembering.", "Mystery Seed"],
];
const revealKey = "lifeos:mystery-reveal";

export function MysteryCard() {
  const [daily, setDaily] = useState<{ day: number; revealed: boolean }>();
  useEffect(() => {
    function update() {
      const now = new Date();
      const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000;
      let saved: string | null = null;
      try { saved = localStorage.getItem(revealKey); } catch { /* Storage can be disabled. */ }
      setDaily((current) => current?.day === day ? current : { day, revealed: saved === String(day) });
    }
    update();
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);
  const quest = daily && quests[daily.day % quests.length];

  return (
    <Card className="status-mystery">
      <div aria-live="polite">
        <p className="paper-kicker paper-pill paper-ochre">CD7 &middot; Daily Mystery Card</p>
        <h2>{daily?.revealed ? quest?.[0] : <>Sealed<span className="mobile-only"> Envelope &middot; Reveal Wildcard</span></>}</h2>
        <p className={daily?.revealed ? "" : "desktop-only"}>
          {daily?.revealed ? `Quest reward: ${quest?.[1]}` : "Reveal today's wildcard quest for a Mystery Seed or Hub Ticket."}
        </p>
      </div>
      {!daily?.revealed && <Button className="mystery-open" disabled={!daily} onClick={() => {
        if (!daily) return;
        // ponytail: persist the reveal locally; grant rewards only when quest completion is wired.
        try { localStorage.setItem(revealKey, String(daily.day)); } catch { /* Reveal still works for this visit. */ }
        setDaily({ ...daily, revealed: true });
      }}><span className="mobile-only">Open</span><span className="desktop-only">Reveal</span></Button>}
    </Card>
  );
}
