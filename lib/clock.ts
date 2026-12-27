// Built-in clock: asks the app to do whatever is due every 10 minutes, so no outside scheduler (and no GitHub
// Actions minutes) is needed. Needs an always-on host (App Service "Always On"). Enabled with INTERNAL_CLOCK=1.
const g = globalThis as unknown as { __kiteClock?: boolean };

export function startClock() {
  if (g.__kiteClock) return;
  g.__kiteClock = true;
  const secret = process.env.CRON_SECRET;
  if (!secret) return console.error("[clock] CRON_SECRET is not set; the built-in clock is off.");
  const port = process.env.PORT || "3000";
  // The standalone server listens on HOSTNAME (or all interfaces); call it the same way.
  const local = `http://${process.env.HOSTNAME || "127.0.0.1"}:${port}/api/cron/tick`;
  const publicUrl = process.env.APP_URL ? `${process.env.APP_URL.replace(/\/$/, "")}/api/cron/tick` : null;
  const call = (url: string) =>
    fetch(url, { method: "POST", headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(60_000) }).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    });
  const tick = async () => {
    try {
      await call(local);
    } catch (e) {
      if (!publicUrl) return console.error(`[clock] tick failed: ${e instanceof Error ? e.message : String(e)}`);
      await call(publicUrl).catch((e2) => console.error(`[clock] tick failed: ${e2 instanceof Error ? e2.message : String(e2)}`));
    }
  };
  setTimeout(tick, 60_000);
  setInterval(tick, 10 * 60_000);
  // Once a minute, a cheap check that publishes a post as soon as its time comes (not up to 10 minutes late).
  setInterval(() => {
    call(`${local}?due=1`).catch((e) => console.error(`[clock] due check failed: ${e instanceof Error ? e.message : String(e)}`));
  }, 60_000);
  console.log("[clock] built-in clock on: full run every 10 minutes, publishing check every minute");
}
