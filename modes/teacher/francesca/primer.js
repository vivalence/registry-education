import { Path, Vector, v } from "@vivalence/typology";
import paladin from "@vivalence/paladin";

export const primer = await paladin.find.primer(
	new Path(import.meta.resolve("./primer")),
);
