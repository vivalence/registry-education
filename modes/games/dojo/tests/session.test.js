import { specimen } from "@vivalence/typology";

import * as terms from "../contract/terms.js";
import { describe as describeTerm, terms as readTerms } from "../contract/describe.js";
import * as pio from "../session/pio.js";
import { STREAK } from "../../../../domain/traits/note/streak.js";
import { staked, legOf, implicit } from "../session/stage.js";
import * as types from "../types.js";

const SINCE = "2026-12-11T00:00:00.000Z";
const NOW = Date.parse("2026-12-11T15:00:00.000Z");
const at = (hours) => new Date(Date.parse(SINCE) + hours * 3_600_000).toISOString();
const ms = (hours) => Date.parse(at(hours));

const ledger = terms.ledgerOf({
  total: 4,
  retained: [
    { literal: "a", status: "KNOWN", lastAt: ms(2) },
    { literal: "b", status: "LEARNING", lastAt: ms(3) },
    { literal: "c", status: "GRADUATED", lastAt: ms(-40) },
    { literal: "d", status: "UNKNOWN", lastAt: ms(-200) },
  ],
  traced: [
    { literal: "a", status: "LEARNING", at: at(-30) },
    { literal: "a", status: "KNOWN", at: at(2) },
    { literal: "b", status: "UNKNOWN", at: at(1) },
    { literal: "b", status: "LEARNING", at: at(3) },
    { literal: "c", status: "GRADUATED", at: at(-40) },
  ],
  prior: [{ literal: "b", status: "LEARNING" }],
  streak: { current: 13, reviews: 4 },
  since: SINCE,
  now: NOW,
});

specimen.describe("contract terms", () => {
  specimen.it("updated counts the recall notes touched in the window", () => {
    specimen.expect(terms.read({ measure: "updated", value: 2 }, ledger)).toMatchObject({ reading: 2, met: true });
    specimen.expect(terms.read({ measure: "updated", window: "week", value: 4 }, ledger)).toMatchObject({ reading: 3, met: false, progress: 0.75 });
    specimen.expect(terms.read({ measure: "updated", window: "quarter", value: 4 }, ledger).met).toBe(true);
  });

  specimen.it("moved counts literals whose status rose in the window, any step or across a status", () => {
    specimen.expect(terms.read({ measure: "moved", value: 1 }, ledger)).toMatchObject({ reading: 1, met: true });
    specimen.expect(terms.read({ measure: "moved", to: "KNOWN", value: 1 }, ledger).reading).toBe(1);
    specimen.expect(terms.read({ measure: "moved", to: "LEARNING", value: 1 }, ledger).reading).toBe(0);
    specimen.expect(terms.read({ measure: "moved", window: "week", value: 2 }, ledger)).toMatchObject({ reading: 2, met: true });
  });

  specimen.it("reviews and streak read the assessment note's STREAK", () => {
    specimen.expect(terms.read({ measure: "reviews", value: 10 }, ledger)).toMatchObject({ reading: 4, met: false, progress: 0.4 });
    specimen.expect(terms.read({ measure: "streak", value: 7 }, ledger).met).toBe(true);
    specimen.expect(terms.read({ measure: "streak", value: 1 }, terms.ledgerOf({ since: SINCE })).reading).toBe(0);
    specimen.expect(terms.read({ measure: "reviews", op: "lte", value: 2 }, ledger).met).toBe(false);
  });

  specimen.it("evaluate keeps a contract only when every term holds", () => {
    specimen.expect(terms.evaluate([{ measure: "updated", value: 2 }, { measure: "streak", value: 3 }], ledger)).toMatchObject({ met: true });
    specimen.expect(terms.evaluate([{ measure: "updated", value: 2 }, { measure: "streak", value: 3 }], ledger).terms.map((term) => term.total)).toEqual([4, null]);
    specimen.expect(terms.evaluate([{ measure: "updated", value: 2 }, { measure: "reviews", value: 10 }], ledger).met).toBe(false);
    specimen.expect(terms.evaluate([], ledger).met).toBe(false);
  });

  specimen.it("only updated and moved open a window", () => {
    specimen.expect(terms.earliest([{ measure: "streak", value: 1 }], SINCE)).toBe(undefined);
    specimen.expect(terms.earliest([{ measure: "updated", value: 1 }, { measure: "moved", window: "month", value: 1 }], SINCE)).toBe("2026-11-12T00:00:00.000Z");
  });

  specimen.it("the built-in contracts are legal and read back as one line", () => {
    for (const contract of Object.values(types.CONTRACTS)) specimen.expect(types.contract.faults(contract)).toEqual([]);
    specimen.expect(readTerms(types.CONTRACTS.meaningful.terms)).toBe("moved up · day ≥ 10");
    specimen.expect(readTerms(types.CONTRACTS.streak.terms)).toBe("reviews today ≥ 1");
    specimen.expect(describeTerm({ measure: "updated", window: "day", value: 200 })).toBe("updated · day ≥ 200");
    specimen.expect(describeTerm({ measure: "moved", to: "KNOWN", window: "week", value: 5 })).toBe("moved → known · week ≥ 5");
    specimen.expect(describeTerm({ measure: "streak", value: 14 })).toBe("streak ≥ 14 d");
    specimen.expect(types.term.faults({ measure: "held", value: 1 }).length).toBeGreaterThan(0);
  });
});

specimen.describe("session legs", () => {
  specimen.it("stakes lay their axes over a template's", () => {
    specimen.expect(staked({ gameplay: "TYPE", streak: 3 }, ["twice", "ear"])).toEqual({ gameplay: "TYPE", streak: 2, prompt: "AUDIO" });
  });

  specimen.it("a leg freezes a template: its set as written, its axes staked", () => {
    const template = { slug: "drill", name: "drill", set: [{ pick: "feed", limit: 4 }], axes: { gameplay: "TYPE", streak: 2, knowables: [] } };
    const leg = legOf(template, { stakes: ["clock"] });
    specimen.expect(leg).toEqual({ template: "drill", name: "drill", set: [{ pick: "feed", limit: 4 }], axes: { gameplay: "TYPE", streak: 2, limit: { seconds: 90 } } });
    specimen.expect(types.leg.faults(leg)).toEqual([]);
  });

  specimen.it("an emitted buffer without a session plays as one implicit leg", () => {
    const session = implicit({ set: [{ pick: "due", limit: 3 }], gameplay: "PICK", knowables: [] });
    specimen.expect(session.legs[0]).toEqual({ name: "set", set: [{ pick: "due", limit: 3 }], axes: { gameplay: "PICK" } });
    specimen.expect(types.session.faults(session)).toEqual([]);
  });

  specimen.it("every preset builds a legal template", () => {
    for (const [slug, preset] of Object.entries(types.PRESETS))
      specimen.expect(types.template.faults({ name: slug, note: preset.note, set: [{ pick: "feed", limit: preset.count ?? types.PRESET_FEED }], axes: { ...types.DEFAULTS, ...preset.axes } })).toEqual([]);
  });
});

specimen.describe("pio reads the assessment note", () => {
  const day = (back) => new Date(NOW - back * 86_400_000).toISOString().slice(0, 10);
  const held = (last, extra = {}) => ({
    current: 5, longest: 9, last: day(last), reviews: 12, goal: 10, bridges: 1, bridged: [], lost: 0,
    days: [5, 4, 3, 2, 1].map(day).filter((entry) => entry <= day(last)), ...extra,
  });

  specimen.it("the level is MEASURED's band; the bar is the vocabulary held toward the next one", () => {
    const measured = { measured: SINCE, level: "A1", vocabulary: 21.5 };
    specimen
      .expect(pio.levelOf(measured))
      .toEqual({ band: measured.level, next: "A2", vocabulary: measured.vocabulary, ratio: 0.043 });
    specimen.expect(pio.levelOf({ measured: SINCE, level: "A2", vocabulary: 750 }).ratio).toBe(0.5);
    specimen
      .expect(pio.levelOf({ measured: SINCE, level: "C2", vocabulary: 9000 }))
      .toMatchObject({ band: "C2", next: null, ratio: 1 });
    specimen.expect(pio.levelOf({ level: "A1" })).toBe(null);
  });

  specimen.it("the streak stands as the domain folds it: a bridge carries a missed day, more missed days break it", () => {
    const yesterday = pio.streakOf(held(1), NOW);
    specimen.expect(yesterday).toMatchObject({ current: 5, bridges: 1, reviews: 0, goal: 10, next: 7, lost: 0 });
    specimen.expect(yesterday.week.map((entry) => entry.mark)).toEqual(["missed", "reviewed", "reviewed", "reviewed", "reviewed", "reviewed", "today"]);
    const bridged = pio.streakOf(held(2), NOW);
    specimen.expect(bridged).toMatchObject({ current: 5, bridges: 0 });
    specimen.expect(bridged.week.at(-2).mark).toBe("bridged");
    specimen.expect(pio.streakOf(held(3), NOW)).toMatchObject({ current: 0, lost: 5 });
    specimen.expect(pio.streakOf(held(0, { days: [day(0)], reviews: 7 }), NOW).reviews).toBe(7);
  });

  specimen.it("rollup: today's reviews against the goal feed the mood; sessions and the clean run come from RAN", () => {
    const ran = [
      { at: new Date(NOW - 30 * 3_600_000).toISOString(), legs: 1, clean: 0 },
      { at: new Date(NOW - 2 * 3_600_000).toISOString(), legs: 3, clean: 3 },
      { at: new Date(NOW - 3_600_000).toISOString(), legs: 2, clean: 2 },
    ];
    const fed = pio.rollup({ streak: held(0, { days: [day(1), day(0)], reviews: 7 }), ran, now: NOW });
    specimen.expect(fed).toMatchObject({ reviews: 7, goal: 10, mood: 2, sessions: 2, clean: 2, level: null });
    specimen.expect(pio.rollup({ now: NOW })).toMatchObject({ streak: null, reviews: 0, goal: 10, mood: 0, sessions: 0 });
    specimen.expect(pio.rollup({ now: NOW }).goal).toBe(STREAK.schematic.fill({}).goal);
    specimen.expect(pio.moodOf(10, 10)).toBe(3);
  });
});
