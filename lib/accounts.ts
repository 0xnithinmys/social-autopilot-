import "server-only";
import { decrypt, encrypt, randomToken } from "./crypto";
import { q, q1 } from "./db";
import { wid } from "./tenant";
import type { Platform } from "./types";

export type Account = {
  platform: Platform;
  accountId: string;
  accountName: string;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  refreshExpiresAt: Date | null;
  meta: Record<string, unknown>;
};

type Row = {
  platform: Platform;
  account_id: string;
  account_name: string;
  access_token_enc: string;
  refresh_token_enc: string | null;
  expires_at: Date | null;
  refresh_expires_at: Date | null;
  meta: Record<string, unknown>;
};

export async function getAccount(platform: Platform): Promise<Account | null> {
  const r = await q1<Row>("SELECT * FROM accounts WHERE workspace_id = $1 AND platform = $2", [wid(), platform]);
  if (!r) return null;
  return {
    platform: r.platform,
    accountId: r.account_id,
    accountName: r.account_name,
    accessToken: decrypt(r.access_token_enc),
    refreshToken: r.refresh_token_enc ? decrypt(r.refresh_token_enc) : null,
    expiresAt: r.expires_at,
    refreshExpiresAt: r.refresh_expires_at,
    meta: r.meta ?? {},
  };
}

/** Connection status for the dashboard: never returns tokens. */
export async function listConnections() {
  return q<{ platform: Platform; account_name: string; account_id: string; expires_at: Date | null; refresh_expires_at: Date | null; has_refresh: boolean; meta: Record<string, unknown>; updated_at: Date }>(
    "SELECT platform, account_name, account_id, expires_at, refresh_expires_at, refresh_token_enc IS NOT NULL AS has_refresh, meta, updated_at FROM accounts WHERE workspace_id = $1",
    [wid()],
  );
}

export async function saveAccount(a: Account): Promise<void> {
  await q(
    `INSERT INTO accounts (workspace_id, platform, account_id, account_name, access_token_enc, refresh_token_enc, expires_at, refresh_expires_at, meta, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now())
     ON CONFLICT (workspace_id, platform) DO UPDATE SET account_id = EXCLUDED.account_id, account_name = EXCLUDED.account_name,
       access_token_enc = EXCLUDED.access_token_enc, refresh_token_enc = EXCLUDED.refresh_token_enc,
       expires_at = EXCLUDED.expires_at, refresh_expires_at = EXCLUDED.refresh_expires_at, meta = EXCLUDED.meta, updated_at = now()`,
    [
      wid(), a.platform, a.accountId, a.accountName, encrypt(a.accessToken), a.refreshToken ? encrypt(a.refreshToken) : null,
      a.expiresAt, a.refreshExpiresAt, JSON.stringify(a.meta),
    ],
  );
}

/** X without its paid API: only the username is known. Kite writes the post and the customer publishes it with one tap. */
export const byHand = (a: { meta?: Record<string, unknown> | null } | null | undefined) => a?.meta?.byHand === true;
export const saveXHandle = (name: string) =>
  saveAccount({ platform: "x", accountId: name.toLowerCase(), accountName: `@${name}`, accessToken: "none", refreshToken: null, expiresAt: null, refreshExpiresAt: null, meta: { byHand: true } });

export async function deleteAccount(platform: Platform): Promise<void> {
  await q("DELETE FROM accounts WHERE workspace_id = $1 AND platform = $2", [wid(), platform]);
}

/** mode: LinkedIn "page" or "person", or the PKCE secret of an X sign-in. */
export async function newOAuthState(platform: Platform, mode: string | null = null): Promise<string> {
  const state = randomToken();
  await q("DELETE FROM oauth_states WHERE created_at < now() - interval '1 hour'");
  await q("INSERT INTO oauth_states (state, workspace_id, platform, mode) VALUES ($1, $2, $3, $4)", [state, wid(), platform, mode]);
  return state;
}

/** Valid once, for a state this app issued to this workspace in the last 15 minutes for this platform. Returns null if invalid. */
export async function consumeOAuthState(platform: Platform, state: string | null): Promise<{ mode: string | null } | null> {
  if (!state) return null;
  return q1<{ mode: string | null }>(
    "DELETE FROM oauth_states WHERE state = $1 AND platform = $2 AND workspace_id = $3 AND created_at > now() - interval '15 minutes' RETURNING mode",
    [state, platform, wid()],
  );
}

export const secondsFromNow = (s: number | undefined | null) => (s ? new Date(Date.now() + s * 1000) : null);
