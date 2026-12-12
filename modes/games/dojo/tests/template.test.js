import { specimen } from "@vivalence/typology";

import * as template from "../buffer/template.js";
import * as types from "../types.js";

const round = (clause) => template.clauseOf(template.draftOf(clause));

specimen.describe("template drafts", () => {
  specimen.it("a clause survives a round trip through the draft", () => {
    const clauses = [
      { pick: "feed", where: { ontology: "conjugation" }, limit: 2 },
      { pick: "byStrength", where: { symbols: { $all: ["domain.food"], $in: ["word.part-of-speech.noun"], $none: ["proficiency.cefr.b1"] }, traits: { $contains: ["VOCALIZED"] }, search: "pan", rank: { $gte: 3, $lte: 40 } }, limit: 12 },
      { pick: "byLastSignal", signals: ["FAILURE"], limit: 5 },
      { pick: "sample", status: ["KNOWN", "LEARNING"], limit: 8 },
      { pick: "literals", literals: ["a", "b"] },
      { pick: "authored", knowables: [{ known: "hello", learning: "ciao" }] },
    ];
    for (const clause of clauses) specimen.expect(round(clause)).toEqual(clause);
  });

  specimen.it("a term's where survives the draft round trip: traits, search, rank", () => {
    const [built] = types.CONTRACTS.meaningful.terms;
    const term = {
      ...built,
      where: {
        symbols: {
          $all: ["domain.food"],
          $in: ["word.part-of-speech.noun"],
          $none: ["proficiency.cefr.b1"],
        },
        traits: { $contains: ["VOCALIZED"], $none: ["RANKED"] },
        ontology: ["word", "sentence"],
        search: "pan",
        rank: { $gte: 3, $lte: 40 },
      },
    };
    const draft = template.draftOf({ where: term.where });
    const bare = template.draftOf({ where: built.where });
    const trait = { kind: "trait", key: "VOCALIZED" };
    const never = template.place(draft, trait, "none");
    const back = template.place(never, trait, "all");
    specimen.expect(template.whereOf(draft)).toEqual(term.where);
    specimen.expect(template.whereOf(back)).toEqual(term.where);
    specimen.expect(template.tidy({ ...term, where: template.whereOf(draft) })).toEqual(term);
    specimen.expect(template.tidy({ ...built, where: template.whereOf(bare) })).toEqual(built);
  });

  specimen.it("array shorthands widen to their operators", () => {
    specimen.expect(round({ pick: "all", where: { symbols: ["domain.food"], traits: ["RANKED"] }, limit: 3 }).where).toEqual({ symbols: { $all: ["domain.food"] }, traits: { $contains: ["RANKED"] } });
  });

  specimen.it("placing moves a chip between bins and drops it from the others", () => {
    const draft = template.place(template.draftOf({ pick: "feed", where: { symbols: { $all: ["domain.food"] } } }), { kind: "symbol", key: "domain.food" }, "none");
    specimen.expect(template.whereOf(draft)).toEqual({ symbols: { $none: ["domain.food"] } });
    specimen.expect(template.without(draft, "none")).toEqual({});
  });

  specimen.it("every word type is the same as none", () => {
    const draft = { ...template.draftOf({ pick: "feed" }), ontology: [...types.ONTOLOGY] };
    specimen.expect(template.whereOf(draft)).toEqual({});
  });
});

specimen.describe("template axes", () => {
  specimen.it("toggling keeps at least one entry and collapses singles", () => {
    specimen.expect(template.toggled("TYPE", types.GAMEPLAYS, "TYPE")).toBe("TYPE");
    specimen.expect(template.toggled("TYPE", types.GAMEPLAYS, "PICK")).toEqual(["TYPE", "PICK"]);
    specimen.expect(template.toggled(["TYPE", "PICK"], types.GAMEPLAYS, "TYPE")).toBe("PICK");
  });

  specimen.it("patching drops only what is unset, so no randomness stays an empty list", () => {
    specimen.expect(template.patched({ random: "GAMEPLAY", streak: 2 }, { random: [], streak: undefined })).toEqual({ random: [] });
  });

  specimen.it("a preset lights only when it is the most specific match", () => {
    const { axes, set } = template.preset("drill", { gameplay: "PICK" }, []);
    specimen.expect(template.presetsOn(axes)).toEqual(["drill"]);
    specimen.expect(set).toEqual([{ pick: "feed", limit: types.PRESET_FEED }]);
  });

  specimen.it("the dress line reads the axes", () => {
    specimen.expect(template.dress({ gameplay: ["TYPE", "PICK"], prompt: "AUDIO", streak: 2, limit: { seconds: 300 } })).toBe("type / pick · audio · ×2 · 5 min");
  });
});
