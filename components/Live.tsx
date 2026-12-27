"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { KiteMark } from "./Kite";
import { toast } from "./Toaster";

type Run = { running: boolean; trigger: string | null; step: string | null; detail: string | null; done: string[]; finished_at: string | null; outcome: "ok" | "error" | "nothing" | null; message: string | null };
type Live = { run: Run | null; credits: number; fresh: number; postId?: string | null };
const Ctx = createContext<Live & { seen: () => void }>({ run: null, credits: 0, fresh: 0, seen: () => {} });
export const useLive = () => useContext(Ctx);

/** Something was started: look at once, and often for the next minute. */
export const poke = () => window.dispatchEvent(new Event("kite:poke"));
export function Poke() {
  useEffect(() => void poke(), []);
  return null;
}

/** Keeps the header, the progress strip and the messages up to date on every page. */
export function LiveProvider({ initial, children }: { initial: Live; children: React.ReactNode }) {
  const router = useRouter();
  const [live, setLive] = useState(initial);
  const ended = useRef(initial.run?.finished_at ?? null);
  // The page was drawn again on the server, so its numbers are the newest.
  useEffect(() => setLive((l) => ({ ...l, credits: initial.credits, fresh: initial.fresh })), [initial.credits, initial.fresh]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let fastUntil = 0;
    let running = !!initial.run?.running;
    let stopped = false;
    let turn = 0;
    const look = async () => {
      const mine = ++turn;
      if (document.visibilityState === "visible" || running) {
        try {
          const r = await fetch("/api/status", { cache: "no-store" });
          if (stopped || mine !== turn) return;
          if (r.ok) {
            const next = (await r.json()) as Live;
            setLive(next);
            running = !!next.run?.running;
            const at = next.run?.finished_at ?? null;
            if (!running && at && at !== ended.current) {
              ended.current = at;
              fastUntil = 0;
              if (next.run?.outcome === "error") toast({ tone: "bad", text: next.run.message ?? "The post could not be written. Your credits were returned." });
              else if (next.run?.outcome === "ok") {
                toast({ text: next.run.message ?? "Your post is ready", action: next.postId ? { label: "Open it", href: `/posts/${next.postId}` } : undefined });
                if (document.visibilityState === "hidden") {
                  const old = document.title;
                  document.title = "Your post is ready";
                  document.addEventListener("visibilitychange", () => (document.title = old), { once: true });
                }
              }
              router.refresh();
            }
          }
        } catch {}
      }
      if (!stopped) timer = setTimeout(look, running || Date.now() < fastUntil ? 1500 : 20_000);
    };
    const now = () => {
      fastUntil = Date.now() + 60_000;
      clearTimeout(timer);
      look();
    };
    const back = () => document.visibilityState === "visible" && now();
    timer = setTimeout(look, running ? 800 : 6000);
    window.addEventListener("kite:poke", now);
    document.addEventListener("visibilitychange", back);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("kite:poke", now);
      document.removeEventListener("visibilitychange", back);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  return (
    <Ctx value={{ ...live, seen: () => setLive((l) => ({ ...l, fresh: 0 })) }}>
      {children}
      <Progress run={live.run} />
    </Ctx>
  );
}

const STAGES = [["research", "Topic", "Choosing what to write about"], ["write", "Words", "Writing the post"], ["design", "Design", "Making the images"], ["schedule", "Time", "Choosing when to post"]] as const;

/** A strip at the bottom of every page while a post is being made: the kite flies from step to step. */
function Progress({ run }: { run: Run | null }) {
  if (!run?.running) return null;
  const at = Math.max(0, STAGES.findIndex(([id]) => id === run.step));
  return (
    <div className="making" role="status" aria-live="polite">
      <div className="making-text">
        <b>{run.step === "publish" ? "Publishing" : STAGES[at][2]}</b>
        <span>{run.detail ?? "This takes about a minute. You can keep working."}</span>
      </div>
      <div className="making-line" style={{ "--at": `${((at + 0.5) / STAGES.length) * 100}%` } as React.CSSProperties} aria-hidden="true">
        <i />
        <span className="making-kite">
          <KiteMark size={26} />
        </span>
        {STAGES.map(([id, name], i) => (
          <em key={id} className={i < at ? "done" : i === at ? "on" : ""}>
            {name}
          </em>
        ))}
      </div>
    </div>
  );
}
