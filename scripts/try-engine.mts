// Makes sample posts without a database and without posting anywhere: npm run try -- <outDir> [brand,...] [layout,...] [kind,...]
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { isLayout } from "../lib/studio/catalog";
import { isKind } from "../lib/pricing";
import { BRANDS } from "./samples.mjs";
import { makePost } from "../lib/engine";

const [out = "out", which = "it", want = "", kinds = ""] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
await Promise.all(
  which.split(",").map(async (name, i) => {
    const layout = want.split(",")[i];
    const k = kinds.split(",")[i];
    const kind = isKind(k) ? k : "single";
    const n = `${name}-${kind}-${layout || i}`;
    const t0 = Date.now();
    try {
      const m = await makePost({ brand: BRANDS[name], today, past: [], designs: [], topics: [], kind, platforms: ["linkedin"], linkedinPersonal: false, layout: isLayout(layout) ? layout : undefined });
      for (const [j, b] of [...(m.design ? [m.design.jpeg] : []), ...m.slides].entries()) await writeFile(path.join(out, `${n}${j ? `-p${j + 1}` : ""}.jpg`), b);
      const { research, ...content } = m.content;
      await writeFile(path.join(out, `${n}.json`), JSON.stringify({ pick: { ...m.pick, format: m.pick.format.name }, ...content, cost: m.cost }, null, 1));
      console.log(`${n}: ₹${m.cost.totalInr} in ${Math.round((Date.now() - t0) / 1000)}s | ${m.design?.layout ?? "-"}/${m.design?.picture ?? "-"} | ${m.slides.length} pages | ${m.pick.story?.title ?? "timeless"} | ${m.cost.lines.map((l) => `${l.step} ₹${l.inr}`).join(", ")} | repaired: ${m.content.repaired.join(" | ") || "nothing"}`);
    } catch (e) {
      console.log(`${n}: FAILED after ${Math.round((Date.now() - t0) / 1000)}s: ${e instanceof Error ? e.message : e}`);
    }
  }),
);
process.exit(0);
