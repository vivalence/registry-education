import { assert, assertEquals } from "@std/assert";
import * as play from "../buffer/play.js";
import { route, rules } from "../engine/index.js";
import { Hall } from "../areas/hall.js";
import { HALL, LESSONS, ROWS } from "./rig.js";

const BEGUN = {
  lessons: Object.fromEntries(
    Object.entries(LESSONS).map(([stretch, slugs]) => [
      stretch,
      slugs.map((slug) => ({
        slug,
        learning: `${slug} learned`,
        known: `${slug} known`,
        audio: null,
      })),
    ]),
  ),
};

const KNOWN = play.words(BEGUN);

const ask = (format, literal) => ({
  id: 3,
  by: 2,
  literal,
  format,
});

Deno.test("the words of a run are every lesson's literals by slug, a shared one once", () => {
  assertEquals(
    Object.keys(KNOWN).sort(),
    ROWS.map((row) => row.slug)
      .filter((slug) => slug !== "stoic.i")
      .sort(),
  );
});

Deno.test("a card asks one side and offers four of the other, the answer among them", () => {
  const [noun] = LESSONS.hall;
  for (const format of ["meet", "pick", "name", "bend"]) {
    const shown = play.card(ask(format, noun), KNOWN, 7);
    assertEquals(shown.options.length, play.OPTIONS);
    assertEquals(new Set(shown.options).size, play.OPTIONS);
    assert(shown.options.includes(shown.answer));
    assertEquals(shown.prompt, KNOWN[noun][play.SHOWS[format].asks]);
    assertEquals(shown.answer, KNOWN[noun][play.SHOWS[format].answers]);
  }
  assertEquals(play.card(ask("pick", noun), KNOWN, 7), play.card(ask("pick", noun), KNOWN, 7));
});

Deno.test("a verb form is bent among verb forms first", () => {
  const [form] = LESSONS.charms;
  const shown = play.card(ask("bend", form), KNOWN, 11);
  assert(shown.options.every((option) => option.includes(".verb.")));
});

Deno.test("a pick is graded by identity, a written answer forgivingly", () => {
  const [noun] = LESSONS.hall;
  const picked = play.card(ask("pick", noun), KNOWN, 7);
  assertEquals(play.graded(picked, picked.answer), "SUCCESS");
  assertEquals(
    play.graded(
      picked,
      picked.options.find((option) => option !== picked.answer),
    ),
    "MISTAKE",
  );
  const written = {
    ...play.card(ask("write", noun), KNOWN, 7),
    answer: "Estoy aquí.",
  };
  assertEquals(written.options, []);
  assertEquals(play.graded(written, "estoy aqui"), "SUCCESS");
  assertEquals(play.graded(written, "estoy alli"), "MISTAKE");
});

Deno.test("a drag names a way once it leaves the slop, a path its strides", () => {
  assertEquals(play.dragged(3, 4), null);
  assertEquals(play.dragged(40, 4), "east");
  assertEquals(play.dragged(-40, 4), "west");
  assertEquals(play.dragged(4, 40), "south");
  assertEquals(play.dragged(4, -40), "north");
  const state = rules(Hall).create(HALL, 1);
  const lead = state.entities[state.world.lead];
  const path = route(state, lead.trait.POS, HALL.marks.P, lead.id);
  const ways = play.strides(lead.trait.POS, path);
  assertEquals(ways.length, path.length);
  assert(ways.every((way) => ["north", "south", "east", "west"].includes(way)));
});

Deno.test("a tick with nothing given is idle", () => {
  const nothing = {
    move: null,
    use: false,
    answers: [],
    owed: null,
    rites: [],
  };
  assert(play.idle(nothing));
  assert(!play.idle({ ...nothing, owed: {} }));
  assert(!play.idle({ ...nothing, use: true }));
});

Deno.test("a cell is glimpsed when it or a neighbour was seen", () => {
  const explored = new Set(["4,4"]);
  assert(play.glimpsed(explored, 4, 4));
  assert(play.glimpsed(explored, 5, 5));
  assert(!play.glimpsed(explored, 6, 4));
});
