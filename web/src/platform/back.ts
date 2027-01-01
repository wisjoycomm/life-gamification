/** What the back button of the phone does, from the nearest thing to the farthest. */
export type Back = "dialog" | "panel" | "home" | "leave";

export function backStep(page: { dialog: boolean; panel: boolean; hash: string }): Back {
  if (page.dialog) return "dialog";
  if (page.panel) return "panel";
  return page.hash === "" || page.hash === "focus" ? "leave" : "home";
}

/** The screen that back leads to: a screen without a tab goes to its tab first, a page of Settings to their list, a tab to the Garden. */
export const backTo = <View extends string>(view: View, tabOf: Partial<Record<View, View>>, pageOfSettings = false): View | "focus" | "settings" => pageOfSettings ? "settings" : tabOf[view] ?? "focus";
