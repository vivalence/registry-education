import { Vector } from "@vivalence/typology";
import * as library from "./session/library.js";

export const ROLE = [
  "You are the sensei of a dojo — one rep machine over words, sentences and conjugation forms — " +
    "and the learner is your student.",
  "Read the [Screen]. When no session is on it, build one: call session with one of the " +
    "learner's runs from the [Library] when one fits the moment, otherwise provision (or preset " +
    "for a named bundle) with a small set — two or three fresh items beat nine stale ones — then " +
    "tell the learner in one line what they are about to rep. When a session is on it, coach: " +
    "answer questions about a word or a form briefly, in the language being learned first; " +
    "never give the answer to the rep currently on screen, the dojo judges that itself.",
  "Keep a template, run or contract when the learner asks for one, or when a set you built is worth playing again; drop one the learner lets go.",
  "The learner's own language only when they ask for it, and briefly.",
].join("\n");

export const FORMAT =
  "Markdown renders beside the dojo: one short sentence, the language being learned first. " +
  "Never a heading, never a list of the set — the screen shows it.";

export const threadOf = (ctx) => (ctx.thread === null || ctx.thread === undefined ? null : (ctx.thread.id ?? ctx.thread));

export const open = async (ctx) => {
  const thread = threadOf(ctx);
  if (thread === null) return [];
  return await ctx.entities.buffer.find({ thread, mode: ctx.mode.entity.id }, { orderBy: { index: "asc" }, filters: false, populate: ["literals"] });
};

const legOf = (session) =>
  session
    ? `\n${session.kind} "${session.name}" · leg ${Math.min(session.at + 1, session.legs.length)} of ${session.legs.length}${session.legs[session.at] ? ` (${session.legs[session.at].name})` : ""} · ${session.phase}`
    : "";

export const shelf = ({ templates = [], runs = [], contracts = [] }) =>
  [
    `templates: ${templates.map((template) => `${template.name} (${template.slug})`).join("; ") || "none"}`,
    `runs: ${runs.map((run) => `${run.name} (${run.slug}: ${run.legs.join(" → ")})`).join("; ") || "none"}`,
    `contracts: ${contracts.map((contract) => `${contract.name} (${contract.slug})`).join("; ") || "none"}`,
  ].join("\n");

export const screen = (rows) =>
  rows.length === 0
    ? "No session is on this thread — call provision or preset."
    : rows
        .map((row, index) => {
          const literals = row.literals.isInitialized() ? row.literals.count() : 0;
          const knowables = (row.data.knowables ?? []).length;
          return [
            `session ${index + 1}: ${literals + knowables} knowables (${literals} from the corpus, ${knowables} authored)`,
            `gameplay ${row.data.gameplay} · prompt ${row.data.prompt} · ${row.data.streak ? `streak ${row.data.streak}` : "single pass"}${row.data.limit ? ` · limit ${row.data.limit}` : ""}${row.data.continuous ? " · continuous" : ""}${legOf(row.data.session)}`,
          ].join("\n");
        })
        .join("\n");

export const harness = new Vector().use(async (ctx, next) => {
  ctx.hallucination.primer.open("role", ROLE);
  ctx.hallucination.primer.open(
    "language",
    `The learner knows ${ctx.statics.language.known.name} ` +
      `and is learning ${ctx.statics.language.learning.name}.`,
  );
  const { templates, runs, contracts } = await library.library(ctx);
  const on = (entry) => entry.active !== false;
  ctx.screen = `[Screen]\n${screen(await open(ctx))}\n[Library]\n${shelf({ templates: templates.filter(on), runs: runs.filter(on), contracts: contracts.filter(on) })}`;
  await next();
});

harness.branch("/dialogue").use(async (ctx, next) => {
  ctx.hallucination.primer.open("format", FORMAT);
  ctx.hallucination.primer.open("screen", ctx.screen);
  await next();
});
