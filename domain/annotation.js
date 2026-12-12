export const UPOS = {
  ADJ: "adjective",
  ADP: "adposition",
  ADV: "adverb",
  AUX: "verb",
  CCONJ: "coordinating-conjunction",
  DET: "determiner",
  INTJ: "interjection",
  NOUN: "noun",
  NUM: "numeral",
  PART: "particle",
  PRON: "pronoun",
  PROPN: "proper-noun",
  PUNCT: "punctuation",
  SCONJ: "subordinating-conjunction",
  SYM: "symbol",
  VERB: "verb",
  X: "other",
};

export const PARSED = [
  ([, kind], token) => kind === UPOS[token.upos],
  ([lemma], token) => lemma === token.lemma.toLowerCase(),
];

export const HELD = [
  [(kept) => kept.length === 1, (kept) => ({ literal: kept[0].slug })],
  [(kept) => kept.length > 1, (kept) => ({ candidates: kept.map((literal) => literal.slug) })],
  [() => true, () => ({})],
];

export const plain = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .trim()
    .replace(/\s+/g, " ");

export const split = (text) =>
  text
    .split(/(?<=[.?!])\s+/)
    .map((sentence) => [...sentence.matchAll(/\p{L}+/gu)].map(([token]) => ({ token })))
    .filter((tokens) => tokens.length > 0);

export const annotate = (sentences, literals) => {
  const formed = Map.groupBy(literals, (literal) => plain(literal.trait.TRANSLATED.learning));
  const held = (form, token) => {
    const candidates = formed.get(plain(form)) ?? [];
    const kept = PARSED.reduce((kept, holds) => {
      const fewer = kept.filter(
        (literal) => "lemma" in token && holds(literal.slug.split("."), token),
      );
      return fewer.length > 0 ? fewer : kept;
    }, candidates);
    return HELD.find(([holds]) => holds(kept))[1](kept);
  };
  return sentences.map((tokens) => {
    const form = tokens.map((token) => token.token).join(" ");
    return {
      form,
      ...held(form, {}),
      tokens: tokens.map((token, index) => ({
        index,
        form: token.token,
        ...held(token.token, token),
      })),
    };
  });
};
