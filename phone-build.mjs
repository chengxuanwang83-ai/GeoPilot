import { build } from "esbuild";
import { writeFileSync } from "node:fs";
const result = await build({
  entryPoints: ["phone-entry.js"],
  bundle: true,
  format: "iife",
  globalName: "GeoBridge",
  target: "es2020",
  write: false,
  minify: true,
});
writeFileSync(
  "GeoPilot.js",
  "// GeoPilot · Scriptable for iPhone · @noble/ciphers MIT\n" +
    result.outputFiles[0].text +
    "\nawait GeoBridge.report()\n",
);
