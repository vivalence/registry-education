import { Queue } from "@vivalence/typology";

export const begin = (buffer) => buffer.mode.connection.call("/begin", { buffer: buffer.id });

export const lessons = (begun) =>
  Object.fromEntries(
    Object.entries(begun.lessons).map(([stretch, literals]) => [
      stretch,
      literals.map((literal) => literal.slug),
    ]),
  );

export const tally = (buffer) =>
  buffer.mode.connection.call("/owed", { buffer: buffer.id }).then((counted) => counted.owed);

export const seats = () => ({
  answered: new Queue(),
  tallied: new Queue(),
  judged: new Queue(),
});

export const ports = (buffer, queues) => ({
  "/review": async (event) => {
    await buffer.mode.daemon.connection.call("/review/literal", {
      signal: event.signal,
      scope: { literal: event.literal },
    });
    queues.tallied.enqueue(await tally(buffer));
  },
  "/tally": async () => {
    queues.tallied.enqueue(await tally(buffer));
  },
  "/arrive": (event) =>
    buffer.mode.connection.call("/arrive", {
      buffer: buffer.id,
      waypoint: event.waypoint,
    }),
});

export const sent = async (held, event) => {
  if (event.nature in held) await held[event.nature](event);
};

export const read = (buffer, queues, translated) =>
  buffer.mode.connection
    .call(
      "/rite",
      {
        buffer: buffer.id,
        translated,
      },
      { timeout: 30000 },
    )
    .then((judged) => {
      queues.judged.enqueue({ took: judged.took });
      return judged;
    });

export const drained = (queues) => {
  const given = {
    answers: queues.answered.backlog,
    owed: queues.tallied.backlog.reduce((merged, counts) => ({ ...merged, ...counts }), null),
    rites: queues.judged.backlog,
  };
  Object.values(queues).forEach((queue) => queue.flush());
  return given;
};

export const voice = () => {
  const element = new Audio();
  return (file) => {
    element.src = file.url;
    element.play().catch((error) => console.warn("[stoa] audio did not play", file.path, error));
  };
};
