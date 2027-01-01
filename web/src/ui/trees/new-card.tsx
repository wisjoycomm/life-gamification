"use client";

import { useMemo } from "react";
import { useFocusStore } from "../../store/focus";
import { cardOf } from "./cards";
import { describeForest } from "./kinds";
import { CardDialog } from "./tree-dialog";
import "../settings/settings.css";
import "../vault/screens.css";
import "./trees.css";

/** The tree that has just grown up, as the card that it has become. */
export default function NewCard({ onClose }: { onClose: () => void }) {
  const forest = useFocusStore((state) => state.forest);
  const cards = useMemo(() => describeForest(forest).slice(-1).map(cardOf), [forest]);
  return cards.length > 0 ? <div className="paper-screen new-card"><CardDialog mine cards={cards} at={0} onMove={() => {}} onClose={onClose} /></div> : null;
}
