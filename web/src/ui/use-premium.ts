"use client";

import { useSyncExternalStore } from "react";
import { devEdition, subscribeCheat } from "../config/cheats";
import { hasPremium } from "../store/premium";
import { useSync } from "../store/syncWorker";

/** Whether the player has Premium now. What it gives: store/premium.ts. */
export function usePremium() {
  const account = useSync(({ link }) => hasPremium(link));
  return useSyncExternalStore(subscribeCheat, devEdition, () => null) ?? account;
}
