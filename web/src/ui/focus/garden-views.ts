/** Draws the further views of every region: see `VIEWS` in garden-place.ts for their names, sounds and water. */
import type { CelestialState } from "./garden-pcg";
import type { Line } from "./garden-place";
import type { Garden } from "./garden-scene";
import type { SkyLight } from "./garden-sky";
import { banks, viewKit, type Kit, type Scene } from "./garden-view-kit";
import { bridge, cherries, grove, heights, pass, river } from "./garden-views-east";
import { bend, rim, slot, towers } from "./garden-views-canyon";
import { cove, gorge, olives, whiteTown } from "./garden-views-island";
import { greatRiver, mirrorLake, redHills, sugarCabin } from "./garden-views-maples";
import { flamingos, kopje, snowPeak, waterhole } from "./garden-views-savanna";
import { cave, drawMill, floating, hamlet, mounds, peak } from "./garden-views-karst";
import { alpine, autumn, cabin, fell, foot, islands, karren, tower, town } from "./garden-views-north";

const mud = ({ c }: Kit) => ({ edge: c(0x8d7a56) }), rock = ({ c }: Kit) => ({ edge: c(0x6f6a60), green: c(0x7c9350) });
type Ink = Pick<Kit, "c">;
/** What lies or grows on the banks of the far regions. */
const fallen = ({ c }: Ink) => ({ green: c(0xa39a48) }), dry = ({ c }: Ink) => ({ green: c(0xa9a45e), light: 0xf0e0a0, blade: 0xd6c988 });
const golden = ({ c }: Ink) => ({ green: c(0xc2a658), light: 0xf7e3a0, blade: 0xe9d692 }), red = ({ c }: Ink) => ({ green: c(0xb9704a), light: 0xffcf9a, blade: 0xe0a070 });
/** The scene and the ground of its banks. */
const SCENES: Record<string, readonly [Scene, ((kit: Kit) => NonNullable<Parameters<typeof banks>[1]>)?]> = {
  alpine: [alpine, mud], autumn: [autumn, ({ c }) => ({ green: c(0x9a8f48) })], town: [town],
  islands: [islands, rock], fell: [fell, ({ c }) => ({ green: c(0x7f7f52) })], cabin: [cabin],
  bamboo: [grove, ({ c }) => ({ green: c(0x6f8446) })], bridge: [bridge, mud], cherries: [cherries],
  foot: [foot, rock], karren: [karren, ({ c }) => ({ green: c(0x86976a) })], tower: [tower, rock],
  heights: [heights], pass: [pass, rock], river: [river, ({ c }) => ({ edge: c(0xc2bcaa) })],
  mound: [mounds], hamlet: [hamlet], peak: [peak, rock], floating: [floating, mud], cave: [cave, rock],
  redhills: [redHills, fallen], mirror: [mirrorLake, ({ c }) => ({ ...fallen({ c }), edge: c(0x8d7a56) })], sugarhouse: [sugarCabin, fallen], greatriver: [greatRiver, rock],
  grove: [olives, dry], gorge: [gorge, dry], cove: [cove, ({ c }) => ({ ...dry({ c }), edge: c(0xf0dfba) })], whitetown: [whiteTown, dry],
  plain: [snowPeak, golden], waterhole: [waterhole, ({ c }) => ({ ...golden({ c }), edge: c(0x8d6c46) })], kopje: [kopje, golden], flamingos: [flamingos, ({ c }) => ({ ...golden({ c }), edge: c(0xd9c9a2) })],
  rim: [rim, red], slot: [slot, red], towers: [towers, red], bend: [bend, red],
};

export function drawView(garden: Garden, id: string, celestial: CelestialState, light: SkyLight): { ground: number; ridge: Line } {
  const kit = viewKit(garden, celestial, light, [...id].reduce((salt, letter) => Math.imul(salt, 31) + letter.charCodeAt(0), 7));
  if (id === "mill") return { ground: drawMill(kit), ridge: () => garden.cachedMeadow.farY - 30 };
  const [scene, ground] = SCENES[id], ridge = scene(kit);
  return { ground: banks(kit, ground?.(kit)), ridge };
}
