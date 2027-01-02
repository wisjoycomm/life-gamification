/** Draws the further views of every region: see `VIEWS` in garden-place.ts for their names, sounds and water. */
import type { CelestialState } from "./garden-pcg";
import type { Line } from "./garden-place";
import type { Garden } from "./garden-scene";
import type { SkyLight } from "./garden-sky";
import { banks, viewKit, type Kit, type Scene } from "./garden-view-kit";
import { bridge, cherries, grove, heights, pass, river } from "./garden-views-east";
import { cave, drawMill, floating, hamlet, mounds, peak } from "./garden-views-karst";
import { alpine, autumn, cabin, fell, foot, islands, karren, tower, town } from "./garden-views-north";

const mud = ({ c }: Kit) => ({ edge: c(0x8d7a56) }), rock = ({ c }: Kit) => ({ edge: c(0x6f6a60), green: c(0x7c9350) });
/** The scene and the ground of its banks. */
const SCENES: Record<string, readonly [Scene, ((kit: Kit) => NonNullable<Parameters<typeof banks>[1]>)?]> = {
  alpine: [alpine, mud], autumn: [autumn, ({ c }) => ({ green: c(0x9a8f48) })], town: [town],
  islands: [islands, rock], fell: [fell, ({ c }) => ({ green: c(0x7f7f52) })], cabin: [cabin],
  bamboo: [grove, ({ c }) => ({ green: c(0x6f8446) })], bridge: [bridge, mud], cherries: [cherries],
  foot: [foot, rock], karren: [karren, ({ c }) => ({ green: c(0x86976a) })], tower: [tower, rock],
  heights: [heights], pass: [pass, rock], river: [river, ({ c }) => ({ edge: c(0xc2bcaa) })],
  mound: [mounds], hamlet: [hamlet], peak: [peak, rock], floating: [floating, mud], cave: [cave, rock],
};

export function drawView(garden: Garden, id: string, celestial: CelestialState, light: SkyLight): { ground: number; ridge: Line } {
  const kit = viewKit(garden, celestial, light, [...id].reduce((salt, letter) => Math.imul(salt, 31) + letter.charCodeAt(0), 7));
  if (id === "mill") return { ground: drawMill(kit), ridge: () => garden.cachedMeadow.farY - 30 };
  const [scene, ground] = SCENES[id], ridge = scene(kit);
  return { ground: banks(kit, ground?.(kit)), ridge };
}
