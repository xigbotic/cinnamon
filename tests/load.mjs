import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { buildSync } = createRequire(import.meta.url)("esbuild");

/** Loads a TypeScript module from the app, with everything it imports. */
export function load(path) {
  const { outputFiles } = buildSync({
    entryPoints: [fileURLToPath(new URL(`../${path}`, import.meta.url))],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`);
}
