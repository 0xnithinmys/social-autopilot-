"use client";

import { useState } from "react";
import type { Brand } from "@/lib/brand";
import { type Colors, fullColors, theme } from "@/lib/engine/theme";

type Five = ReturnType<typeof fullColors>;
const PICKS = [["colorAccent", "accent", "Main"], ["colorAccent2", "accent2", "Second"], ["colorAccent3", "accent3", "Third"], ["colorBackground", "background", "Dark background"], ["colorLight", "light", "Light background"]] as const;
/** Ready-made sets: main, second, third, dark, light. */
const SETS: [string, string, string, string, string, string][] = [
  ["Guava", "#d6294f", "#157a55", "#f7b5c4", "#3a0a18", "#fdf4f5"],
  ["Ocean", "#0b6bcb", "#13b5b1", "#ffc24b", "#071c3a", "#f1f7fd"],
  ["Marigold", "#f59e0b", "#c2321f", "#fde3a7", "#33150a", "#fffaef"],
  ["Forest", "#1f7a4d", "#e9b44c", "#b9dfc6", "#0c241a", "#f4f9f4"],
  ["Royal", "#5b3df5", "#ff7a59", "#cfc6ff", "#160d3d", "#f6f4ff"],
  ["Coral", "#ff5a4f", "#12355b", "#ffd0c2", "#0b1f36", "#fff6f3"],
  ["Mint", "#14b88a", "#19425a", "#c4f3e0", "#0a2330", "#f2fcf8"],
  ["Plum", "#8e2a8b", "#f2a93b", "#eec4ea", "#2b0a2c", "#fcf5fb"],
  ["Clay", "#c65d3b", "#3f6b5c", "#f0cdb4", "#2b1710", "#fbf6f0"],
  ["Sky", "#2f9be8", "#ff8fa3", "#cbe8fb", "#0c2340", "#f3faff"],
  ["Lime", "#a4d233", "#1d5c4a", "#e6f4b8", "#10261f", "#fafdf0"],
  ["Classic", "#111827", "#d9a441", "#9ca8b8", "#0b0f19", "#f7f7f5"],
];

/** The brand's colours, with small samples drawn by the same rules as the real images. */
export default function ColorFields({ brand, onTouch }: { brand: Brand; onTouch?: () => void }) {
  const [first] = useState<Five>(() => fullColors(brand.colors));
  const [c, setC] = useState<Five>(first);
  const change = (x: Partial<Five>) => {
    setC((o) => ({ ...o, ...x }));
    onTouch?.();
  };
  const sets: [string, Five][] = [["Yours", first], ...SETS.map(([n, accent, accent2, accent3, background, light]): [string, Five] => [n, { accent, accent2, accent3, background, light }])];
  const same = (x: Five) => PICKS.every(([, k]) => x[k].toLowerCase() === c[k].toLowerCase());
  // The customer's own colours may be one of the ready-made sets; only the first match is marked.
  const picked = sets.findIndex(([, x]) => same(x));
  return (
    <div className="palette">
      <Samples colors={{ ...brand.colors, ...c }} name={brand.companyName} />
      <div className="colors">
        {PICKS.map(([name, key, label]) => (
          <label className="swatch" key={name}>
            <input name={name} type="color" value={c[key]} onChange={(e) => change({ [key]: e.target.value })} />
            {label}
          </label>
        ))}
      </div>
      <div>
        <p className="quiet">Or start from a ready-made set, then change any colour.</p>
        <div className="sets" role="group" aria-label="Ready-made colour sets">
          {sets.map(([name, x], at) => (
            <button type="button" key={name} aria-pressed={at === picked} onClick={() => change(x)}>
              <span aria-hidden="true">
                {[x.background, x.accent, x.accent2, x.accent3, x.light].map((h, i) => (
                  <i key={i} style={{ background: h }} />
                ))}
              </span>
              {name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Samples({ colors, name }: { colors: Colors; name: string }) {
  const brand = { colors };
  const [bold, light, dark] = [theme(brand, "bold"), theme(brand, "light"), theme(brand, "dark")];
  return (
    <div className="samples" aria-hidden="true">
      {[bold, light, dark].map((t, i) => (
        <div key={i} style={{ background: t.bg, color: t.text }}>
          <small>{name || "Your business"}</small>
          <b>
            Your next post, <span style={{ color: t.accent }}>in your colours</span>
          </b>
          <i style={{ background: t.pops[0].bg }} />
          <i style={{ background: t.pops[1].bg }} />
        </div>
      ))}
    </div>
  );
}
