// Packs extension/ into public/toolbox-companion.zip so the dashboard can offer it for download.
// Runs before `next dev` and `next build` (see package.json), so the zip always matches the folder.
import { readdirSync, readFileSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import JSZip from "jszip";

const dir = "extension";
const zip = new JSZip();
const walk = (d, prefix = "") => {
  for (const name of readdirSync(join(dir, d))) {
    const rel = prefix + name;
    if (statSync(join(dir, d, name)).isDirectory()) walk(join(d, name), rel + "/");
    else zip.file(rel, readFileSync(join(dir, d, name)));
  }
};
walk("");
const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
mkdirSync("public", { recursive: true });
writeFileSync("public/toolbox-companion.zip", out);
console.log(`Packed the extension: ${(out.length / 1024).toFixed(0)} KB`);
