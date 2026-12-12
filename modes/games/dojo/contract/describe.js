const lower = (name) => String(name).toLowerCase();

const SUBJECT = {
  updated: (term) => `updated · ${term.window ?? "day"}`,
  moved: (term) => `${term.to ? `moved → ${lower(term.to)}` : "moved up"} · ${term.window ?? "day"}`,
  reviews: () => "reviews today",
  streak: () => "streak",
};

export const subject = (term) => SUBJECT[term.measure]?.(term) ?? term.measure;

export const bound = (term, value = term.value) => `${Math.round(value)}${term.measure === "streak" ? " d" : ""}`;

export const describe = (term) => `${subject(term)} ${(term.op ?? "gte") === "lte" ? "≤" : "≥"} ${bound(term)}`;

export const terms = (list = []) => list.map(describe).join(" ∧ ");

export const vocabulary = (term, read) => {
  const parts = read({ pick: "all", where: term.where ?? {} }).split(" · ").slice(1);
  return parts.length ? parts.join(" · ") : "every literal";
};
