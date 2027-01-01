import { HERO_X, HERO_Y, W, H, type Garden } from "./garden-scene";
import { clamp, crownSize, ease, mix } from "./tree-crown";

/**
 * Where the picture is seen from. The camera kneels in front of a seed and steps back while the tree grows, so that
 * the tree fills the view at every age and no stage begins with a jump.
 */
export function placeCamera(garden: Garden) {
  const { scene, skyLayer, farHillsG, fallsG, horizonMistG, farForestLayer, viewW: w, viewH: h, state } = garden;
  const upright = w < h;
  let scale: number, zoom = 1;
  if (state.card) {
    // The sky above the tree and the grass below it stay free for the words.
    const { reach, top } = crownSize(garden.cachedTree);
    scale = Math.max(w / 330, h / 400, Math.min((h * 0.5) / top, (w * 0.4) / reach));
    scene.position.set(w / 2 - HERO_X * scale, h * 0.72 - HERO_Y * scale);
  } else if (state.zenMode && state.closeUp) {
    const { reach, top } = crownSize(garden.cachedTree);
    scale = Math.max(w / 490, Math.min((h * 0.78) / top, (w * 0.46) / reach));
    scene.position.set(w / 2 - HERO_X * scale, h * 0.86 - HERO_Y * scale);
  } else if (state.zenMode || state.fill) {
    const base = Math.max(w / 420, upright ? (w / W) * 1.12 : Math.min((h * 0.72) / H, w / W));
    const { reach, top } = crownSize(garden.cachedTree);
    const grown = clamp(Math.min((w * 0.48) / reach, (h * (upright ? 0.36 : 0.52)) / top) / base, 1, 1.32);
    zoom = mix(upright ? 2.15 : 1.7, grown, ease(0, 0.82, garden.cameraM));
    scale = base * zoom;
    scene.position.set(w / 2 - HERO_X * scale, h * (state.fill ? (upright ? 0.6 : 0.64) : upright ? 0.6 : 0.68) - HERO_Y * scale);
  } else {
    scale = Math.max(w / W, h / H);
    scene.position.set((w - W * scale) / 2, (h - H * scale) / 2);
  }
  scene.scale.set(scale);
  // What is far away hardly moves.
  for (const [layer, y, follow] of [[skyLayer, 140, 0.72], [farHillsG, 152, 0.3], [fallsG, 152, 0.3], [horizonMistG, 152, 0.3], [farForestLayer, 152, 0.3]] as const) {
    layer.pivot.set(HERO_X, y);
    layer.position.set(HERO_X, y);
    layer.scale.set(zoom ** -follow);
  }
}
