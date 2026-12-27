// Runs once when the server starts, before it handles requests.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.EMBEDDED_DB === "1") {
    const { startEmbeddedDb } = await import("./lib/embedded-db");
    await startEmbeddedDb();
  }
  if (process.env.INTERNAL_CLOCK !== "1") return;
  const { startClock } = await import("./lib/clock");
  startClock();
}
