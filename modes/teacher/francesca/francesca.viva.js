import { mime, v } from "@vivalence/typology";

export { harness } from "./harness/harness.js";
export { primer } from "./primer.js";
export { tools } from "./tools/index.js";
export { conversation } from "./conversation/index.js";

export const manifest = {
	type: "teacher",
	slug: "francesca",
	name: "Francesca",
	description: "Italian conversation tutor.",
	traits: ["CONVERSATION", "HARNESS", "TOOLING", "PRIMER", "SURFACED"],
};

export const buffer = v
	.buffer({
		data: v.object({
			panes: v
				.array(v.enum(["thread", "actor", "director", "packets"]))
				.default(["thread", "actor", "director", "packets"])
				.desc(
					'The inspector\'s open panels, left to right; a closed one is absent. Example: ["director", "packets"]',
				),
			sizes: v
				.object({
					thread: v.number({ minimum: 0 }).default(1),
					actor: v.number({ minimum: 0 }).default(1),
					director: v.number({ minimum: 0 }).default(1),
					packets: v.number({ minimum: 0 }).default(1),
				})
				.default({})
				.desc(
					"Each panel's share of the width, as he dragged its edge. Example: { actor: 1.4 }",
				),
		}),
	})
	.desc(
		"One seat at a conversation with Francesca: how he arranged the inspector. Example: {}",
	);

export const surfaces = [
	{ slug: "francesca", mount: "surface/Francesca.jsx", mime: mime.dom.solid },
	{ slug: "inspector", mount: "surface/Inspector.jsx", mime: mime.dom.solid },
];
