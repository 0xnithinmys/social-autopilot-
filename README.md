# Guava Kite (Kite for customers, SaaS)

Customers sign up, Kite learns their business from their website, and then writes, designs and posts on LinkedIn on the
plan they choose. They pay with credits.

This is a separate project. The live `social-autopilot` app and its two sites do not use this code or this database.

## What a customer does

1. Signs up and confirms the email address (40 free credits).
2. Gives a website address, or describes the business. Kite fills in services, facts, colours and logo.
3. Ticks topics and adds their own. Kite adds more when the list runs low.
4. Chooses how often (1 to 3 a day, chosen weekdays, or every 2 to 30 days), which post types, and the time.
5. Connects LinkedIn as a person or a company page. Instagram, Threads and X show "Coming soon" until they are opened.
6. Recharges, by hand or automatically by UPI Autopay or card.

## Where things are

| What | Where |
|---|---|
| Prices, packs, credits per post type | `lib/pricing.ts` |
| How often and which type comes next | `lib/plan.ts` |
| Writing, publishing, retries, all customers | `lib/pipeline.ts` |
| Making a post: topic, words, picture, layout, pages | `lib/engine`, `lib/studio` |
| Credits | `lib/credits.ts` |
| Razorpay and automatic recharge | `lib/billing.ts` |
| Sign-up, sign-in, sessions | `lib/auth.ts` |
| Reading a customer's website | `lib/onboard.ts` |
| The customer's own photos | `lib/photos.ts` |
| The customer's own PDFs | `lib/documents.ts`, `workers/read-pdf.mjs` |
| LinkedIn, Instagram, Threads, X | `lib/platforms`; length and link rules of X and Threads in `lib/xtext.ts` |
| Tables | `db/schema.sql` |

**One customer never sees another's data.** Every page and Server Function runs through `withUser`, which sets the workspace;
every query asks `wid()` for it, and that fails when none is set. `tests/rules.test.mts` checks all queries for it.

**Credits.** They are held before a post is made and given back if it fails. A payment counts only after Razorpay confirms it,
and only once.

**Automatic recharge.** Indian rules require a notice 24 hours before an automatic debit, and Razorpay takes the money 25 to
36 hours after it is asked. So Kite asks about 4 days before the credits run out. Two failures in a row switch it off.

**Pictures.** The customer's own photos first, then free photos; a generated picture only when none fits. Most layouts need no picture.

**Design.** 18 layouts, all drawn in code in the customer's five colours. Each cover is drawn in three layouts and one cheap AI look (about ₹0.15) picks the best, unless the customer fixed the layout. A layout rests for 8 posts, and a dark, light or full-colour card is not followed by the same. After changing a layout, run `npm run gallery` and save the images at 432x540 in `public/layouts`.

**Beta.** The badge beside the name is `Beta` in `components/Kite.tsx`; the page title and the email header say it too.

**The customer's photos.** Up to 60, added on the Brand or Create page. Each is described once by AI (a few paise) so Kite can match it to a
post. On the Create page they can choose photos themselves: 1 for a single image, up to 7 in a document or designed set, up to 10 when posted
as they are.

**The customer's PDFs.** Up to 10 MB and 100 pages. The file is read in its own thread with a time limit, so a broken one cannot stop the app.
Kite writes the text from what the PDF says, and LinkedIn gets the file unchanged. A server in front of the app must allow 11 MB uploads.

## Run it on your computer

```bash
npm install
cp .env.example .env.local     # fill in; APP_URL=http://localhost:3000, DATABASE_SSL=false
npm run db:local               # terminal 1, keep it running (data in ./.saasdb)
npm run db:migrate             # once
npm run dev                    # terminal 2
```

Without `SMTP_URL`, a development server prints the emails, codes included, in its terminal.

- `npm test`: all checks, free, nothing leaves the computer
- `npm run lint`, `npm run build`
- `npm run try -- out it,dental,ca poster,,bill single,poll,document`: real sample posts, about ₹1 to ₹4 each, nothing is posted
- `npm run gallery -- out`: every layout, free

## Put it online

1. A PostgreSQL database, then `DATABASE_URL=... npm run db:migrate`.
2. A host that runs Node all the time, with the settings from `.env.example`. With `INTERNAL_CLOCK=1` no other scheduler is needed;
   otherwise call `POST /api/cron/tick` every 10 minutes and `/api/cron/tick?due=1` every minute, with
   `Authorization: Bearer $CRON_SECRET`.
3. **Email:** any SMTP service, with the sending domain set up.
4. **Razorpay:** live keys, the webhook, and "recurring payments" switched on by Razorpay for UPI and cards. Test with test keys first.
5. **LinkedIn:** an app with *Share on LinkedIn* and *Sign In with LinkedIn using OpenID Connect* (personal profiles, instant).
   Company pages need the *Community Management API*, which LinkedIn reviews. They show "Coming soon" until you set `LINKEDIN_PAGES=1`.
   **Instagram, Threads and X** are built and tested against stand-ins, not yet against the real services. To open one, add it to `PLATFORMS` and follow `docs/INSTAGRAM_AND_X_SETUP.md`:
   - Instagram: a Meta app with *Instagram API with Unified Login*. Customers outside the app's own testers need Meta's App Review and Business Verification. The site must be public: Instagram fetches the pictures from `APP_URL`.
   - Threads: the same Meta app, with its own ID and secret.
   - X, free: leave its keys empty. Customers add their username, Kite writes, and they publish with one tap through X's own share page.
   - X, automatic: a *Web App* with OAuth 2.0. X charges the owner of the app about $0.015 per post and $0.20 per post with a link, so Kite writes X posts without links and does not collect their numbers.
6. Privacy policy, terms and refund pages: LinkedIn and Razorpay ask for them.
7. Check that the news sources in `lib/engine/feeds.ts` allow commercial use of their feeds.

LinkedIn Live is open only to LinkedIn's approved streaming partners, so Kite cannot offer it.
