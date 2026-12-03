import { expect, test } from "vitest";
import { initialState, type Profile, type StatEntry } from "../../core-engine";
import { buildChronicle, partyInvite } from "./chronicle";

test("UTC periods and public feeds never read or include private data", () => {
  const stat = { value: 2.5 } as StatEntry;
  const privateRead = () => { throw new Error("Read private data"); };
  const profile: Profile = {
    stats: { STR: stat, END: stat, DEX: stat, INT: stat, WIS: stat, PROF: stat,
      get CHA() { return privateRead(); }, get SOUL() { return privateRead(); } },
    get level() { return privateRead(); }, get peakLevel() { return privateRead(); }, mana: 0, comebackPact: null,
  };
  const engine = initialState(profile);
  const raw = { get CHA() { return privateRead(); }, get SOUL() { return privateRead(); } };
  for (const day of ["2025-12-31", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-04"]) {
    engine.days.set(day, { credited: 1, raw: day === "2026-12-02" ? raw : { STR: 1 }, micro: {} });
  }
  const now = new Date("2026-12-03T12:00:00Z");
  const week = buildChronicle(engine, "Weekly", now, {
    trees: [{ day: "2026-11-29" }, { day: "2026-11-30" }, { day: "2026-12-04" }],
    cardio: [{ day: "2026-12-01", distanceMeters: 1250 }, { day: "2026-12-01", distanceMeters: -1250 }],
    skills: [{ day: "2026-12-01", name: "Writing", mastery: 4.2 }, { day: "2026-12-04", name: "Future", mastery: 10 }],
  });
  expect(week.from).toBe("2026-11-30");
  expect(week.stats.map(([key]) => key)).toEqual(["STR", "END", "DEX", "INT", "WIS", "PROF"]);
  expect(week.highlights.map(({ value }) => value)).toEqual(["1 tree", "1.3 km", "4.2", "2"]);
  expect(week.highlights[2].skill).toBe("Writing");
  expect(buildChronicle(engine, "Monthly", now)).toMatchObject({ from: "2026-12-01", activeDays: 1 });
  const year = buildChronicle(engine, "Yearly", now, { trees: [{ day: "2026-02-30" }] });
  expect(year).toMatchObject({ from: "2026-01-01", activeDays: 2 });
  expect(year.highlights[0].value).toBe("0 trees");
  expect(partyInvite("https://example.com/invite/party")).toBe("https://example.com/invite/party");
  expect(partyInvite("https://user:password@example.com/invite")).toBeUndefined();
  expect(partyInvite("javascript:void(0)")).toBeUndefined();
});
