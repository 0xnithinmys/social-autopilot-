import type { Kind } from "@/lib/pricing";

/** A patang: two paper halves, a bamboo bow and spine, a small tail. */
export const KiteShape = () => (
  <>
    <path d="M0-50 0 52-46-4Z" fill="var(--pink)" />
    <path d="M0-50 46-4 0 52Z" fill="var(--saffron)" />
    <path d="M0-50 46-4 0-4Z" fill="var(--pink)" opacity=".18" />
    <path d="M-46-4Q0-46 46-4M0-50V52" fill="none" stroke="var(--kite-bow, #111b2e)" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M0 46 13 64H-13Z" fill="var(--pink)" />
  </>
);
export const KiteMark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="-60 -60 120 130" aria-hidden="true">
    <g transform="rotate(14)">
      <KiteShape />
    </g>
  </svg>
);
/** Shown beside the name until the first release. */
export const Beta = () => <em className="beta">Beta</em>;
export const Logo = ({ size = 28 }: { size?: number }) => (
  <span className="logo">
    <KiteMark size={size} />
    Guava Kite
    <Beta />
  </span>
);

/** A reel of kite string. The more credits, the fuller the reel. */
export function Spool({ fill, size = 56 }: { fill: number; size?: number }) {
  const r = 6 + 17 * Math.min(1, Math.max(0, fill));
  return (
    <svg className="spool" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M2 32h60" stroke="#8a5a2b" strokeWidth="5" strokeLinecap="round" />
      <rect x="17" y={32 - r} width="30" height={r * 2} rx="2.5" fill="var(--pink)" style={{ transition: "y .5s, height .5s" }} />
      {[21, 25.5, 30, 34.5, 39, 43.5].map((x) => (
        <path key={x} d={`M${x} ${32 - r + 1}l2.4 ${r * 2 - 2}`} stroke="#fff" strokeOpacity=".38" strokeWidth="1.3" />
      ))}
      <rect x="11" y="6" width="6" height="52" rx="3" fill="#c98b4b" />
      <rect x="47" y="6" width="6" height="52" rx="3" fill="#c98b4b" />
    </svg>
  );
}

/** What each type of post looks like, drawn small. */
export function KindArt({ kind }: { kind: Kind }) {
  const page = (x: number, y: number, fill: string, k = 0) => <rect key={k} x={x} y={y} width="30" height="38" rx="3" fill={fill} stroke="var(--ink)" strokeWidth="1.6" />;
  return (
    <svg className="kind-art" viewBox="0 0 84 56" aria-hidden="true">
      {kind === "document" && (
        <>
          {page(40, 5, "var(--sky)")}
          {page(33, 9, "var(--saffron)", 1)}
          {page(25, 13, "#fff", 2)}
          <path d="M31 22h18M31 28h18M31 34h11" stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {kind === "carousel" && (
        <>
          {page(5, 9, "var(--sky)")}
          {page(27, 9, "var(--pink)", 1)}
          {page(49, 9, "var(--saffron)", 2)}
        </>
      )}
      {kind === "single" && (
        <>
          <rect x="22" y="7" width="40" height="42" rx="3" fill="var(--sky)" stroke="var(--ink)" strokeWidth="1.6" />
          <path d="M23 39l11-12 9 9 6-6 12 12v5a2 2 0 0 1-2 2H25a2 2 0 0 1-2-2Z" fill="var(--pink)" />
          <circle cx="51" cy="18" r="4.5" fill="var(--saffron)" />
        </>
      )}
      {kind === "poll" &&
        ([[46, "var(--pink)"], [30, "var(--saffron)"], [16, "var(--sky)"]] as const).map(([w, c], i) => (
          <g key={i}>
            <rect x="14" y={9 + i * 14} width="56" height="10" rx="3" fill="#fff" stroke="var(--ink)" strokeWidth="1.6" />
            <rect x="15" y={10 + i * 14} width={w} height="8" rx="2" fill={c} />
          </g>
        ))}
      {kind === "text" && <path d="M18 14h34M18 23h48M18 32h42M18 41h26" stroke="var(--ink)" strokeWidth="3.4" strokeLinecap="round" />}
    </svg>
  );
}
