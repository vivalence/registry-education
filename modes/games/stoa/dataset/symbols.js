const set = (slug, name, description) => ({
  slug,
  traits: ["STRUCTURAL", "LABELED"],
  trait: {
    STRUCTURAL: {},
    LABELED: {
      name,
      description,
    },
  },
});

export default [
  set(
    "trail",
    "Trail",
    "The trails of 100 Stoic Sentences: a dungeon or a way, walked in stretches.",
  ),
  set("trail.buried-hall", "Trail > The Buried Hall", "Every literal the Buried Hall teaches."),
  set(
    "trail.buried-hall.names-1",
    "The Buried Hall > Names I",
    "Greeting a stranger in the dark: hello, I, you, yes, no, I am, you are.",
  ),
  set(
    "trail.buried-hall.names-2",
    "The Buried Hall > Names II",
    "Asking who and what: who, what, name, I know, you know, you have, light.",
  ),
  set(
    "trail.buried-hall.hall",
    "The Buried Hall > The Hall",
    "Finding the way: door, water, up, down, there, here, where, it is.",
  ),
  set(
    "trail.buried-hall.charms",
    "The Buried Hall > Charms",
    "The forms that bind: I am, you are, I can, you can, I have, it has, it knows, it is.",
  ),
  set(
    "trail.buried-hall.joints",
    "The Buried Hall > Joints",
    "Whole questions and answers of a first meeting.",
  ),
  set(
    "trail.buried-hall.seven",
    "The Buried Hall > The Seven",
    "The seven words of the first sentence.",
  ),
  set(
    "trail.buried-hall.stele",
    "The Buried Hall > The Stele",
    "The first of the 100 sentences, read at the stele.",
  ),
];
