import "server-only";
import type { Platform } from "../types";
import * as instagram from "./instagram";
import * as linkedin from "./linkedin";
import * as threads from "./threads";
import * as x from "./x";

/** `kept` is what was stored with the state: how to post on LinkedIn, or the PKCE secret of X. */
export const authorizeUrl = (p: Platform, state: string, kept: string | null) =>
  p === "linkedin" ? linkedin.authorizeUrl(state, linkedin.parseMode(kept) ?? undefined) : p === "x" ? x.authorizeUrl(state, kept ?? "") : p === "threads" ? threads.authorizeUrl(state) : instagram.authorizeUrl(state);
