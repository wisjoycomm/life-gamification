/** Cards that change hands. The server knows who has a card now; each device keeps the trees that it has grown itself. */
import { cardLink, readCardLink, type Card } from "../ui/trees/cards";
import { useFocusStore, type MatureTreeRecord } from "./focus";
import { api, ApiError } from "./syncWorker";

type Reply = { mine: { id: string; name: string; card: string }[]; gone: string[] };

/** Takes over what the server says: cards from friends come in, and cards that were given away go out. */
function settle(reply: unknown) {
  const { mine, gone } = (reply ?? {}) as Partial<Reply>;
  if (!Array.isArray(mine) || !Array.isArray(gone)) throw new ApiError(0);
  const names = new Map(mine.map(({ id, name }) => [id, name]));
  const { forest } = useFocusStore.getState(), grown = new Set(forest.map(({ id }) => id));
  const received = mine.flatMap(({ id, name, card }): MatureTreeRecord[] => {
    const tree = grown.has(id) ? undefined : readCardLink(card)?.tree;
    return tree ? [{
      id, owner: name, seed: tree.seed, species: tree.species, variantIndex: tree.variantIndex,
      grownMinutes: tree.grownMinutes, targetMinutes: tree.targetMinutes, completedAt: tree.completedAt, sessions: tree.sessions,
    }] : [];
  });
  useFocusStore.setState({
    received,
    // A tree that was given away still counts as grown. Only its card is gone, until it comes back.
    forest: forest.map((tree) => {
      const given = gone.includes(tree.id!) || undefined, owner = names.get(tree.id!) ?? tree.owner;
      return given === tree.given && owner === tree.owner ? tree : { ...tree, given, owner };
    }),
  });
}

/** Call while signed in, after the garden is loaded. Without a connection everything stays as it was. */
export async function fetchCards() {
  try { settle(await api("cards")); } catch { /* The next time will do. */ }
}

export type GiveError = "taken" | "gone" | "offline";
/** Gives a card to a member of the party. It keeps its ID and gets the signature of its new owner. */
export async function giveCard(card: Card, to: string, signature: string): Promise<GiveError | undefined> {
  try {
    settle(await api("cards/give", { id: card.tree.id, card: cardLink(card, signature), to }));
  } catch (error) {
    return ({ 404: "gone", 409: "taken" } as const)[error instanceof ApiError ? error.status : 0] ?? "offline";
  }
}
