import * as stage from "../session/stage.js";

export const session = async (ctx) => {
  const planned = await stage.plan(ctx, ctx.input);
  if (!planned) return [];
  const settled = await stage.settle(ctx, { ...planned, at: 0, results: [], phase: "playing" });
  if (!settled.data) return [];
  return ctx.mode.buffer({ data: settled.data, symbols: settled.symbols, literals: settled.literals });
};
