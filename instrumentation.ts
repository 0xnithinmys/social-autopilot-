// Runs once when the server starts, before it handles requests.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.INTERNAL_CLOCK !== "1") return;
  const { startClock } = await import("./lib/clock");
  startClock();
}
