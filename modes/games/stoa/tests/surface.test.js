import { specimen } from "@vivalence/typology";
import paladin from "@vivalence/paladin";
import esbuild from "esbuild";
import * as stoa from "../stoa.viva.js";

const SOURCE = new URL("../", import.meta.url).pathname;

specimen.describe("the screen", { sanitizeResources: false, sanitizeOps: false }, () => {
  let directory;

  specimen.beforeAll(async () => {
    directory = await Deno.makeTempDir({ prefix: "stoa-surface-" });
  });

  specimen.afterAll(async () => {
    await esbuild.stop();
    await Deno.remove(directory, { recursive: true });
  });

  specimen.it("every declared surface bundles from its mount, as the runtime does", async () => {
    for (const surface of stoa.surfaces) {
      const built = await paladin.bundle.directory(directory, SOURCE).bundle({
        mime: surface.mime,
        mount: surface.mount,
        name: `bundle/${surface.slug}.mjs`,
      });
      const [entry] = built.bundle.entries;
      specimen.expect(entry.mime).toBe(surface.mime);
      specimen.expect(entry.bytes > 0).toBe(true);
      const text = await Deno.readTextFile(`${directory}/bundle/${surface.slug}.mjs`);
      specimen.expect(text).toContain("as default");
      console.log(`${surface.mount}: ${entry.bytes} bytes`);
    }
  });
});
