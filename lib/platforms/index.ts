import "server-only";
import type { Platform } from "../types";
import * as instagram from "./instagram";
import * as linkedin from "./linkedin";

export const authorizeUrl = (p: Platform, state: string, mode?: linkedin.LinkedInMode) =>
  p === "linkedin" ? linkedin.authorizeUrl(state, mode) : instagram.authorizeUrl(state);
