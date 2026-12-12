import { soma } from "@vivalence/typology";

export const poured = (transcript, packet) => {
  const next = soma.transcript(transcript, packet);
  if (next.open === null) return next;
  return { ...next, open: { ...next.open, parts: next.open.parts.map((part) => ({ ...part })) } };
};

export const shown = (transcript) => {
  if (transcript === null) return [];
  if (transcript.open === null) return transcript.turns;
  return [...transcript.turns, transcript.open];
};
