import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Which customer the running code works for. Every query on customer data asks wid(), and wid() throws when no
 * customer was set, so a forgotten check fails loudly instead of showing one customer another's data.
 */
const g = globalThis as unknown as { __kiteTenant?: AsyncLocalStorage<string> };
const store = (g.__kiteTenant ??= new AsyncLocalStorage<string>());

export const inWorkspace = <T,>(id: string, fn: () => Promise<T>): Promise<T> => store.run(id, fn);
export const maybeWid = () => store.getStore() ?? null;
export function wid(): string {
  const id = store.getStore();
  if (!id) throw new Error("No workspace is set for this work.");
  return id;
}
