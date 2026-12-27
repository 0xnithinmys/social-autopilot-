/** The sky follows the customer's own clock. */
export type Phase = "dawn" | "day" | "dusk" | "night";
export const phaseOf = (h: number): Phase => (h >= 5 && h < 8 ? "dawn" : h >= 8 && h < 16 ? "day" : h >= 16 && h < 19 ? "dusk" : "night");

/** Rooftops with water tanks along the bottom of the sky. */
export const Roofs = () => (
  <svg className="roofs" width="100%" height="92" aria-hidden="true">
    <defs>
      <pattern id="roofs" width="640" height="92" patternUnits="userSpaceOnUse">
        <path d="M0 92V52h70V30h96v22h34v-8h88v48Zm288 0V60h60V38h110v22h48V24h74v68Zm292 0V56h60v36Z" />
        <path d="M92 30V16q13-6 26 0v14Zm-6 0h38v3H86ZM524 24V9q14-6 28 0v15ZM390 38V14m-10 4h20m-17 7h14M230 44V26m-8 3h16" stroke="currentColor" strokeWidth="1.6" />
        <path className="lamp" d="M20 64h9v11h-9zM40 64h9v11h-9zM96 44h9v12h-9zM130 62h9v12h-9zM222 58h9v12h-9zM250 58h9v12h-9zM366 50h9v12h-9zM420 50h9v12h-9zM396 70h9v11h-9zM522 38h9v12h-9zM548 60h9v12h-9zM600 66h9v11h-9z" />
      </pattern>
    </defs>
    <rect width="100%" height="92" fill="url(#roofs)" />
  </svg>
);
