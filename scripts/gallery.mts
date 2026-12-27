// Draws every layout for the sample brands with fixed words: npm run gallery -- <outDir> [picture.jpg]. No AI, no cost.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { LAYOUT_IDS } from "../lib/studio/catalog";
import { draw } from "../lib/studio";
import { CARDS, BRANDS } from "./samples.mjs";
const [out = "out", pic, only] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const data = pic ? `data:image/jpeg;base64,${(await readFile(pic)).toString("base64")}` : "data:image/svg+xml;base64," + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1100"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#caa98a"/><stop offset="1" stop-color="#40516b"/></linearGradient></defs><rect width="900" height="1100" fill="url(#g)"/><circle cx="450" cy="430" r="190" fill="#f0d9bf"/></svg>').toString("base64");
const names = Object.keys(BRANDS);
for (const [i, id] of LAYOUT_IDS.entries()) {
  if (only && !only.split(",").includes(id)) continue;
  const b = names[i % names.length];
  try { await writeFile(`${out}/${id}.jpg`, await draw(id, BRANDS[b], CARDS[b], data, i)); } catch (e) { console.log(id, "FAILED", (e as Error).message); }
}
process.exit(0);
