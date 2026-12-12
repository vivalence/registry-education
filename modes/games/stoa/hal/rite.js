export const rite = {
  round: ({ expected, answer }) => ({
    system: {
      expected,
      answer,
    },
    questions: {
      same: {
        type: "choice",
        ask: "Does `answer` mean `expected`?",
        options: {
          yes: null,
          partly: "a part is missing or wrong",
          no: null,
        },
      },
    },
  }),

  took: (verdict) => verdict.same.yes >= 0.5,
};
