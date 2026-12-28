# Connecting Instagram, Threads and X to Guava Kite

Checked against the official pages and the real Meta dashboard on 28 December 2026. Menu names at Meta change now and then.

| | How the customer connects | Who publishes | Cost |
|---|---|---|---|
| Instagram | Signs in with Instagram or Facebook, chooses their business and Instagram account | Kite, on schedule | No charge is listed for the API |
| Threads | Signs in at Threads, presses Allow | Kite, on schedule | No charge is listed for the API |
| X, free | Types their X username in Settings | The customer, one tap per post | Free |
| X, automatic | Signs in at X and allows | Kite, on schedule | $0.015 a post, $0.20 with a link |

There is one Meta app for all customers. They never create one themselves. A username alone never lets an app post, and X forbids asking for a customer's password [8].

## The Meta app (created 28 December 2026)

| | |
|---|---|
| App | Guava Kite, owned by the business portfolio Whiteguava.ai |
| Meta app ID | 1155904044108476 |
| Instagram login configuration ID | 1208483968394077 |
| Threads app ID | 1944049123432186 |

These IDs are not secret. The two secrets are, and belong only in `.env.local` or the settings of the live app.

New apps can no longer use "API setup with Instagram login". They use **Unified login** [1]. The customer needs a Business or Creator account and a Meta business portfolio, but no Facebook Page.

Done: both use cases, the login configuration, the Threads permissions (basic, publish, delete, insights) and the live return addresses.

The Instagram configuration comes from Meta's template, which has an optional ad account. Because of that, the two ads permissions cannot be taken out of it. Customers can skip the ad account. Try a configuration without ads before App Review, because reviewers refuse permissions an app does not use [6].

## Part A: test with your own accounts (no approval needed)

1. **Instagram:** switch the account to Business or Creator. **Threads:** the profile should be public.
2. **Add the accounts as testers.** Instagram: *Use cases > Instagram > API setup with Unified login > 2. Generate access tokens > Add account*. Threads: *Use cases > Threads > Settings > Add or Remove Threads Testers*. Accept the invitations on the web, in Instagram under *Settings > Website permissions > Apps and websites > Tester invites* [2], and in the same place in the Threads settings.
3. **Put the secrets in `.env.local`:**
   - `META_APP_SECRET`: *App settings > Basic > App secret > Show*
   - `THREADS_APP_SECRET`: *Use cases > Threads > Settings > Threads app secret > Show*
   - `OPENAI_API_KEY`: Kite needs it to write a post
4. **Get a public test address.** Meta downloads the pictures from Kite, so `localhost` does not work. Run `cloudflared tunnel --url http://localhost:3000` (on this computer: `D:\Claude-Antigravity\Tools\cloudflared\cloudflared.exe`). It prints an address like `https://some-words.trycloudflare.com`, which changes every time [7]. Anyone with the address can open your test app while it runs, so close it afterwards.
5. **Add the return addresses** at Meta, exactly:
   - Instagram, *Redirect URL*: `https://some-words.trycloudflare.com/api/auth/instagram/callback`
   - Threads, *Redirect Callback URLs*: `https://some-words.trycloudflare.com/api/auth/threads/callback`
6. Set `APP_URL` to the tunnel address, restart Kite, open that address, sign up, then connect both in *Settings*.
7. Publish one picture, then one with several pictures.

## Part B: open it to customers

Other people's accounts need Advanced Access through App Review, and the app must be live [2][4].

1. **Business Verification** of WhiteGuava. Have the LLP incorporation certificate, PAN and address proof ready, with the same name and address everywhere. Meta decides which papers it accepts.
2. **App details:** icon 1024 x 1024, category, business email, privacy policy address.
3. **Data deletion:** built for Threads (`/api/meta/threads/uninstall` and `/delete`). Instagram needs its own; not built yet.
4. **App Review** of every permission in use, each with a reason and a screen recording. Meta's dashboard also asks for *Become a Tech Provider* first.
5. **Go live:** put this version of Kite online, set the keys there, and add the platforms to `PLATFORMS`.

## Part C: X for free

1. Add `x` to `PLATFORMS` and leave `X_CLIENT_ID` and `X_CLIENT_SECRET` empty.
2. The customer enters their username in *Settings > X*.
3. Kite writes the X post with the others and keeps it under *Waiting for your yes*.
4. The customer saves the picture, presses *Post on X*, adds the picture, posts, and presses *I posted it*.

This uses X's official share page, which needs no app or keys [9]. Its documentation covers text, not pictures or polls, so pictures are added by hand and poll answers are written as a list.

New X developer accounts can get one-time credits ($20 after the first purchase, expiring after 3 months) [10]. That lowers the first cost; it is not a free plan.

## Sources

1. https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login
2. https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started
3. https://developers.facebook.com/documentation/threads/get-started/get-access-tokens-and-permissions
4. https://developers.facebook.com/documentation/threads/posts
5. https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
6. https://developers.facebook.com/docs/instagram-platform/app-review
7. https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/
8. https://docs.x.com/developer-terms/policy
9. https://docs.x.com/x-for-websites/post-button/guides/web-intent
10. https://docs.x.com/x-api/getting-started/pricing and https://docs.x.com/x-api/getting-started/free-credits.md
