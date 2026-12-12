import * as types from "../types.js";

const DAY = 86_400_000;

const BACK = { day: 0, week: 6, month: 29, quarter: 89 };

const RANK = Object.fromEntries(types.STATUSES.map((status, index) => [status, index]));

export const windowOf = (term) => term.window ?? "day";

export const opening = (window, since) => new Date(Date.parse(since) - (BACK[window] ?? 0) * DAY).toISOString();

export const scoped = (term) => types.SCOPED.includes(term.measure);

export const earliest = (terms, since) => {
  const openings = terms.filter(scoped).map((term) => opening(windowOf(term), since));
  return openings.length ? openings.sort()[0] : undefined;
};

const updated = (term, ledger) => {
  const start = Date.parse(opening(windowOf(term), ledger.since));
  return ledger.retained.filter((held) => held.lastAt && held.lastAt >= start).length;
};

const moved = (term, ledger) => {
  const start = opening(windowOf(term), ledger.since);
  const rose = term.to ? (before, after) => before < RANK[term.to] && after >= RANK[term.to] : (before, after) => after > before;
  let count = 0;
  for (const [id, traces] of ledger.byLiteral) {
    const inside = traces.filter((trace) => trace.at >= start);
    if (!inside.length) continue;
    const before = traces.filter((trace) => trace.at < start).at(-1)?.status ?? ledger.prior.get(id) ?? "UNTOUCHED";
    const after = inside.at(-1).status ?? before;
    if (rose(RANK[before], RANK[after])) count += 1;
  }
  return count;
};

const READ = {
  updated,
  moved,
  reviews: (term, ledger) => ledger.streak?.reviews ?? 0,
  streak: (term, ledger) => ledger.streak?.current ?? 0,
};

export const met = (term, value) => ((term.op ?? "gte") === "lte" ? value <= term.value : value >= term.value);

export const progress = (term, value) => {
  if (met(term, value)) return 1;
  if ((term.op ?? "gte") === "lte") return value > 0 ? Math.max(0, Math.min(1, term.value / value)) : 1;
  return term.value > 0 ? Math.max(0, Math.min(1, value / term.value)) : 1;
};

export const read = (term, ledger) => {
  const value = READ[term.measure]?.(term, ledger) ?? 0;
  return { ...term, reading: value, total: scoped(term) ? ledger.total : null, met: met(term, value), progress: progress(term, value) };
};

export const summary = (readings) => ({
  met: readings.length > 0 && readings.every((reading) => reading.met),
  progress: readings.length ? readings.reduce((sum, reading) => sum + reading.progress, 0) / readings.length : 0,
  terms: readings,
});

export const evaluate = (terms, ledger) => summary(terms.map((term) => read(term, ledger)));

export const keyOf = (where) => JSON.stringify(where ?? {});

const byAt = (left, right) => (left.at < right.at ? -1 : left.at > right.at ? 1 : 0);

export const ledgerOf = ({ total = null, retained = [], traced = [], prior = [], streak = null, since, now = Date.now() }) => {
  const byLiteral = new Map();
  for (const trace of [...traced].sort(byAt)) byLiteral.set(trace.literal, [...(byLiteral.get(trace.literal) ?? []), trace]);
  return {
    total,
    retained,
    byLiteral,
    prior: new Map(prior.map((entry) => [entry.literal, entry.status])),
    streak,
    since: since ?? new Date(now - DAY).toISOString(),
    now,
  };
};
