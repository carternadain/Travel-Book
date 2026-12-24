// Writes out/sw.js with the list of every file the app needs to run offline.
// Fonts are left out (8 MB of mostly Japanese slices); the ones you see are saved as you go.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const OUT = "out";
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

const files = walk(OUT)
  .map((f) => relative(OUT, f).split(sep).join("/"))
  .filter((f) => !/^(sw\.js|404)|\.(map|woff2)$/.test(f))
  // The iPhone photo converter is 3 MB and only some people need it; it's saved the first time it's used.
  .filter((f) => statSync(join(OUT, f)).size < 1_500_000)
  .sort();
const hash = createHash("sha256");
for (const f of files) hash.update(f).update(readFileSync(join(OUT, f)));

const urls = files.map((f) => encodeURI(`${base}/${f.replace(/(^|\/)index\.html$/, "$1")}`));
const sw = readFileSync("scripts/sw.template.js", "utf8")
  .replace("__VERSION__", hash.digest("hex").slice(0, 12))
  .replace("__FILES__", JSON.stringify(urls));
writeFileSync(join(OUT, "sw.js"), sw);
console.log(`sw.js: ${files.length} files saved for offline use`);
