import { raw } from "@mikro-orm/core";
import { object } from "@vivalence/typology";
import * as fold from "../fold.js";
import * as types from "../types.js";
import { compile } from "./where.js";

const RETENTION = ["notes"];
const RANK = raw("coalesce(json_extract(l0.trait, '$.RANKED.rank'), 999999)");

const resolved = (repository, where) =>
  repository.resolveTraits(repository.resolveSearch(repository.resolveSymbols(where)));

export const count = (ctx, where) => {
  const repository = ctx.entities.literal;
  return repository.count(resolved(repository, compile(where)));
};

export const vocabulary = async (ctx, where) =>
  (
    await ctx.entities.literal.find(compile(where), { fields: ["id"] })
  ).map((literal) => literal.id);

const stream = (method) => async (ctx, clause, { blacklist, limit }) => ({
  literals: await ctx.entities.literal[method](compile(clause.where), {
    limit,
    blacklist: { literals: blacklist },
    populate: RETENTION,
  }),
});

export const picks = {
  all: async (ctx, clause, { blacklist, limit }) => {
    const repository = ctx.entities.literal;
    const where = compile(clause.where);
    const [total, literals] = await Promise.all([
      repository.count(resolved(repository, where)),
      repository.find(object.merge(where, { id: { $nin: blacklist } }), {
        limit,
        orderBy: { [RANK]: "ASC" },
        populate: RETENTION,
      }),
    ]);
    return { literals, count: total };
  },

  feed: stream("feed"),
  due: stream("due"),
  novel: stream("novel"),
  byStrength: stream("byStrength"),

  byLastSignal: async (ctx, clause, { blacklist, limit }) => ({
    literals: await ctx.entities.literal.byLastSignal(
      clause.signals?.length ? clause.signals : types.MISSED,
      compile(clause.where),
      { limit, blacklist: { literals: blacklist }, populate: RETENTION },
    ),
  }),

  sample: async (ctx, clause, { blacklist, limit }) => ({
    literals: await ctx.entities.literal.sample(compile(clause.where), {
      status: clause.status?.length ? clause.status : undefined,
      limit,
      blacklist: { literals: blacklist },
      populate: RETENTION,
    }),
  }),

  literals: async (ctx, clause) => ({
    literals: clause.literals?.length
      ? await ctx.entities.literal.findByIdentifiers(clause.literals, { populate: RETENTION })
      : [],
  }),

  authored: async (ctx, clause) => ({
    literals: [],
    knowables: (clause.knowables ?? []).map(fold.authored),
  }),
};

export const cap = (clause) => clause.limit ?? types.CAP;
