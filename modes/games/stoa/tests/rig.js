import trail from "../freight/trails/buried-hall.json" with { type: "json" };
import rows from "../../../../topographies/stoa-english-to-spanish/dataset/literals/buried-hall.js";
import { level } from "../areas/hall.js";

export const TRAIL = trail;

export const ROWS = rows;

export const STRETCHES = trail.steps.filter((step) => step.type === "stretch");

export const LESSONS = Object.fromEntries(
  STRETCHES.map((stretch) => [
    stretch.slug,
    rows
      .filter((row) => row.symbols.some((symbol) => symbol.slug === stretch.lesson.symbol))
      .map((row) => row.slug),
  ]),
);

export const HALL = level(trail, LESSONS, 0);

export const at = (slug) => trail.steps.findIndex((step) => step.slug === slug);

export const seed = async ({ daemon: { entities }, fixtures }) => {
  const symbols = Object.fromEntries(
    [...new Set(rows.flatMap((row) => row.symbols.map((symbol) => symbol.slug)))]
      .filter((slug) => slug.startsWith("trail."))
      .map((slug) => [
        slug,
        entities.symbol.create({
          slug,
          mode: fixtures.mode,
          daemon: fixtures.daemon,
          traits: ["STRUCTURAL"],
          trait: {},
        }),
      ]),
  );
  await entities.em.flush();
  const created = rows.map((row, index) => {
    const literal = entities.literal.create({
      slug: row.slug,
      mode: fixtures.mode,
      daemon: fixtures.daemon,
      ontology: row.slug === "stoic.i" ? "sentence" : "word",
      traits: ["TRANSLATED", "RANKED"],
      trait: {
        TRANSLATED: {
          known: `${row.slug} in english`,
          learning: row.slug.split(".")[0],
        },
        RANKED: { rank: index + 1 },
      },
      symbol: {},
    });
    for (const symbol of row.symbols.filter((each) => each.slug in symbols))
      literal.symbols.add(symbols[symbol.slug]);
    return literal;
  });
  await entities.em.flush();
  return Object.fromEntries(created.map((literal) => [literal.slug, literal]));
};
