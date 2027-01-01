import { useSyncExternalStore } from "react";
import { isCheatEnabled, subscribeCheat } from "../dev/cheat-panel";

/**
 * Whether this player may choose the weather and the sounds. Everyone else gets the weather by chance and can only turn
 * the sound on and off. Today only the DEV tools open it. It is meant for premium too: that check belongs here once there is one.
 */
export const useAirChoice = () => useSyncExternalStore(subscribeCheat, isCheatEnabled, () => false);
