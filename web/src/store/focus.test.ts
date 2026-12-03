import { expect, test } from "vitest";
import { focusRemaining, strictLimitMs, useFocusStore } from "./focus";

test("focus pauses, grows with a note, and withers once after the strict limit", () => {
  const { select, toggle, observe, complete, abandon } = useFocusStore.getState();
  select({ duration: 25, target: "PROF" });
  toggle(0);
  select({ duration: 90 });
  toggle(1_000);
  expect(focusRemaining(useFocusStore.getState(), 5_000)).toBe(1_499_000);
  toggle(5_000);
  observe(6_000, true);
  observe(6_000 + strictLimitMs, false);
  expect(useFocusStore.getState().session?.status).toBe("running");

  const end = 1_504_000;
  observe(end - 1_000, true);
  observe(end + strictLimitMs, false);
  expect(useFocusStore.getState().session?.status).toBe("ready");
  complete("first\nsecond");
  expect(useFocusStore.getState().history).toEqual([]);
  complete("  Shipped a patch.  ");
  expect(useFocusStore.getState().history).toEqual([{ status: "grown", target: "PROF", note: "Shipped a patch." }]);

  const away = end + strictLimitMs + 2_000;
  toggle(away - 1_000);
  observe(away, true);
  observe(away + strictLimitMs + 1, false);
  abandon(away + strictLimitMs + 2);
  expect(useFocusStore.getState().session).toBeNull();
  expect(useFocusStore.getState().history.slice(1)).toEqual([{ status: "withered", wisDelta: -0.1 }]);

  toggle(away + strictLimitMs + 3);
  abandon(away + strictLimitMs + 4);
  expect(useFocusStore.getState().history.at(-1)).toEqual({ status: "withered", wisDelta: -0.1 });
  expect(useFocusStore.getState().history).toHaveLength(3);
});
