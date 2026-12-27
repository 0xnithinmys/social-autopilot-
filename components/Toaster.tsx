"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconAlert, IconCheck, IconClose } from "./icons";

export type Toast = { text: string; tone?: "ok" | "bad" | "plain"; action?: { label: string; href?: string; run?: () => void } };
type Shown = Toast & { id: number; out?: boolean };
let last = 0;

/** Shows a short message in the corner, from anywhere in the browser code. */
export const toast = (t: Toast) => window.dispatchEvent(new CustomEvent("kite:toast", { detail: t }));

/** The messages themselves. They wait while the pointer or the keyboard is on them. */
export default function Toaster() {
  const [list, setList] = useState<Shown[]>([]);
  useEffect(() => {
    const add = (e: Event) => setList((l) => [...l.slice(-2), { ...(e as CustomEvent<Toast>).detail, id: ++last }]);
    window.addEventListener("kite:toast", add);
    return () => window.removeEventListener("kite:toast", add);
  }, []);
  const drop = (id: number) => {
    setList((l) => l.map((t) => (t.id === id ? { ...t, out: true } : t)));
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 220);
  };
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <Note key={t.id} t={t} drop={() => drop(t.id)} />
      ))}
    </div>
  );
}

function Note({ t, drop }: { t: Shown; drop: () => void }) {
  const [held, hold] = useState(false);
  useEffect(() => {
    if (held || t.out) return;
    const timer = setTimeout(drop, t.tone === "bad" || t.action ? 9000 : 4500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held, t.out]);
  return (
    <div className={`toast ${t.tone ?? "ok"}${t.out ? " out" : ""}`} onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
      <span className="toast-mark">{t.tone === "bad" ? <IconAlert size={15} /> : <IconCheck size={15} />}</span>
      <p>{t.text}</p>
      {t.action &&
        (t.action.href ? (
          <Link href={t.action.href} onClick={drop}>
            {t.action.label}
          </Link>
        ) : (
          <button type="button" onClick={() => (t.action!.run?.(), drop())}>
            {t.action.label}
          </button>
        ))}
      <button type="button" className="toast-x" aria-label="Close" onClick={drop}>
        <IconClose size={14} />
      </button>
    </div>
  );
}
