import { expect, it } from "vitest";
import { resolveView, settingsPage, tabOf } from "../ui/shell/navigation";
import { backStep, backTo } from "./back";

const page = { dialog: false, panel: false, hash: "" };

it("closes what lies on top before it leaves a screen, and leaves the app only from the garden", () => {
  expect(backStep({ dialog: true, panel: true, hash: "trees" })).toBe("dialog");
  expect(backStep({ ...page, panel: true, hash: "focus" })).toBe("panel");
  expect(backStep({ ...page, hash: "soul" })).toBe("home");
  expect(backStep(page)).toBe("leave");
  expect(backStep({ ...page, hash: "focus" })).toBe("leave");
});

it("goes from a screen to its tab, and from a tab to the garden", () => {
  const from = (hash: string) => backTo(resolveView(hash), tabOf, settingsPage(hash) !== undefined);
  expect([from("plan"), from("reports"), from("trees"), from("settings"), from("soul"), from("backup")]).toEqual(["settings", "soul", "focus", "focus", "focus", "settings"]);
});
