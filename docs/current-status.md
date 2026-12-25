# newself Current Status

Last updated: 2026-12-25

## Medium-quality previews — 2026-12-25

- Every user preview (hairstyle, makeup, combined, reference and side view) now uses `quality: medium` instead of `high`, set once in `src/lib/ai/providers/openai.ts`. The model is still `gpt-image-2.5-sunburst`.
- Two real calls on one 1024×1536 test selfie cost US$0.0246 (Korean dewy glow makeup) and US$0.0244 (French bob), about ¥0.17 each, and took 19 and 21 seconds. High would be about US$0.055 at the documented token counts. Previews with two input images, such as reference transfer, cost more.
- The user reviewed both images and approved the change. Identity held in both; skin came out slightly smoother, more so with makeup.
- Not tested at medium: men's styles, curls, reference transfer, side views and combined looks. There was no side-by-side with a high-quality result. Watch the "face changed" and "hair unrealistic" feedback in the admin after release.
- GPT-Image-2.6 (released 2026-11-04) has the same token prices, but its medium uses 1,449 output tokens at 1024×1024 against 439 for 2.5, so it was not adopted.
- The admin's US$0.058 fallback stays for calls without a recorded cost, which are mostly older high-quality ones.

## Stripe card payments — 2026-12-25

- Buyers outside China can pay by card in USD: $4.99 for 30 credits, $9.99 for 70, $19.99 for 160. It uses Stripe's hosted Checkout and the existing order and credit grant logic. Design: `docs/payments-v1-design.md`, section 6.
- The pricing page shows card payment only when `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are both set. English defaults to card, Chinese to WeChat Pay; buyers can switch.
- Admin revenue is now shown per currency. Terms, privacy, pricing SEO text and FAQs mention both providers.
- Credit packs are now non-refundable, except where the law requires otherwise (user decision, 2026-12-25); this replaces the 7-day refund for unused packs. Missing credits and duplicate charges are corrected. An exceptional refund is made in the Stripe Dashboard and does not take credits back automatically.
- Deployment: the Convex schema and functions must be deployed together with the site.
- Tested on 2026-12-25 with a Stripe test key and the development Convex deployment: a signed-in $4.99 test-card purchase was confirmed by looking the session up on return, and granted 30 credits once.
- Live on 2026-12-25 with a restricted key (Checkout Sessions: write). A real card purchase at a temporary $1 price was granted 30 credits once by the Stripe webhook; the price was then restored to $4.99.
- Local currency payment (Stripe Adaptive Pricing) is on: Checkout offers the buyer's currency or USD, and the buyer pays Stripe's conversion fee. Tested with a test card on the development deployment: a EUR 4.85 payment was reported as USD 4.99 and granted 30 credits once. A card whose currency differs from the buyer's location can still be declined.
- Not tested yet: a live refund.

## Search landing pages — 2026-12-24

- 18 new public pages in English and Chinese:
  - Tools: `/hairstyle-try-on`, `/color-analysis`, `/makeup-try-on`.
  - Makeup looks: `/makeup/<slug>` for all eight looks. The steps come from `src/lib/makeup/tutorials.ts`.
  - Face shapes: `/face-shapes` and one page each for round, square, oval, heart, diamond and oblong.
- Copy: `src/lib/seo/landing/`. Layout and JSON-LD: `src/components/landing-page.tsx`. A page added to `LANDING_PAGES` is listed in the sitemap, llms.txt and the homepage guide links automatically.
- Images are existing fictional-model images; no new AI calls were made.
- Homepage title, description and headline now lead with hairstyle and makeup try-on. The product definition is the same sentence on the homepage, the about page, JSON-LD and llms.txt.
- Search Console on 2026-12-24: only `/en` and `/zh` were indexed, with 27 impressions in three months. The sitemap was resubmitted but still showed "couldn't fetch". Indexing was requested for the three English hairstyle pages.

## Try-first homepage flow — 2026-12-23

- The homepage and `/upload` now put trying looks first. The look report is one line with a "See the full report" button; it is no longer a step. Steps: upload → try makeup or a hairstyle → see how to do it. Design: `docs/try-first-flow.md`.
- One makeup look or one hairstyle is a complete result with its own guide button. Combining is optional and still costs 1 preview. Either kind can be taken off the board and put back for free.
- Looks can be tried while the report is still being prepared; recommendations are added when it arrives.
- The photo decides which options are offered:
  - A quick check (`/api/look/direction`, `src/lib/ai/look-direction.ts`, prompt `look-direction-v1`) runs once per selfie, alongside the report. Feminine: makeup and hairstyles. Masculine: hairstyles only. Unclear: both.
  - If the check fails, hairstyles are offered until the report answers; if the report fails too, both are offered.
  - The manual switch now applies to one photo (`uploads.lookPresentation`). `users.lookPresentation` is no longer written; it still applies to photos uploaded before the check existed.
  - The check is recorded in `modelUsage` as `look_direction`, including failures.
- The combined example on the upload screen was composed from two catalog images, not generated by the image model, and is labelled as an illustration. See `docs/ai-example-provenance.md`.
- Deployment: the Convex schema and functions must be deployed together with the site.
- Verification: typecheck, Convex typecheck, lint, 195 tests and a production build passed.
  - The full flow was checked in the local browser with temporary fake services (removed afterwards) at 375, 768 and 1280px: makeup, hairstyle, combining, removing, feminine/masculine/unclear photos, failed checks, failed analysis, failed previews and returning users.
  - Not tested: real OpenAI calls, so the accuracy, speed and cost of the quick check are unknown; signed-in use against Convex and R2. `e2e/live.spec.ts` was updated for the new flow but not run.
  - `e2e/public.spec.ts`: 8 marketplace cases fail because they expect signed-out admin pages to answer 200; they answer 404 since the admin dashboard change (`fed9df0`). The homepage and upload cases pass.

## Recorded AI cost per call — 2026-12-20

- Every OpenAI call now stores its cost in `modelUsage`:
  - Image edits read the response `usage` and are priced from `input_tokens_details` (text and image) and `output_tokens_details`. Without a breakdown, all input is priced at the higher image rate.
  - Look analyses read the Responses API `usage`, with cached input priced separately.
  - The rows store `estimatedCostUsd`, `inputTokens`, `outputTokens` and `pricingVersion`.
- Prices are in `shared/ai-pricing.ts` (`AI_PRICING_VERSION = openai-2026-12-20`). They come from OpenAI's official model and pricing pages, checked 2026-12-20, at standard (non-batch) rates:
  - `gpt-image-2.5-sunburst`: $5 per 1M text-input tokens, $8 per 1M image-input tokens, $30 per 1M image-output tokens.
  - `gpt-4.1-mini`: $0.40 per 1M input tokens, $0.10 cached input, $1.60 output.
  - When a price changes, update the table and bump the version.
- A model missing from the table records no cost. The call logs `OpenAI image call has no priced usage`, and the admin falls back to the $0.058-per-image estimate.
- Failures:
  - A failure after OpenAI has answered (for example, saving the image fails, or an analysis cannot be parsed) still records the call's cost.
  - Convex drops cost values that are out of range.
- The admin overview and generation pages show how many calls were priced from usage and how many were estimated.
- OpenAI marks `gpt-4.1-mini` as deprecated.
- Verification: `pnpm verify` passed (194 tests). `tests/ai-pricing.test.ts` covers the price arithmetic and storage. Real calls have not been checked yet: the production usage fields have not been confirmed against a live call.

## Admin dashboard, phase 1 — 2026-12-20

- New pages under `/admin`, gated by the same admin account as stylist review (`MARKETPLACE_ADMIN_CLERK_IDS`, already set in production). Non-admins get a 404, and every query in `convex/admin.ts` checks the admin again.
  - Overview: today, 7-day or 30-day totals, the funnel, and a daily trend.
  - Users: a paginated list and a detail page with the account's selfies, reference and side photos, look reports, every preview image with the user's quality feedback, orders and the credit ledger. The email is read from Clerk on each view.
  - Orders and revenue.
  - Generation quality and AI cost: by task and by model, recent failures, and users' quality feedback.
- The user decided that the admin can see user photos and previews, the privacy policy is not changed, and views are not logged. See `docs/admin-dashboard-plan.md`.
- `modelUsage.estimatedCostUsd` is not written yet, so each successful image is costed at the US$0.058 estimate. Analyses are not costed.
- The stylist review page now sits inside the admin layout.
- Verification:
  - `pnpm verify` passed (191 tests). `tests/admin.test.ts` covers the access checks and the totals.
  - Locally, signed-out requests to every admin page returned 404.
  - The page layouts were checked with temporary fixture data at desktop and 375px widths; the fixture was removed afterwards.
  - Real production data was not viewed.

## Navigation and paused stylist recruitment — 2026-12-20

- Stylist recruitment is paused. Changes:
  - "Join as a stylist" is gone from the header.
  - The homepage FAQ about booking stylists is removed in both languages.
  - `/stylists` is out of `PUBLIC_PATHS`, so it is no longer in the sitemap or llms.txt and is served noindex. The page itself still works, and the marketplace profile form still links to it.
- Header navigation:
  - Signed out: How it works · Pricing · FAQ, then Sign in and Try free.
  - Signed in: My try-on board (`/#try-on`) · My looks · Pricing · Photo privacy, then New analysis. Hair requests, bookings and notifications still appear between them only when marketplace test mode is on.
  - Desktop and mobile use the same list.
- Verification: `pnpm verify` passed. The llms.txt test now checks that the stylists page is not listed. The signed-out header was checked at desktop and 375px widths in the local browser. The signed-in header was not checked in a browser.

## Site copy for the look advisor — 2026-12-20

- Copy across the site now describes newself as an AI look advisor (colors, makeup or grooming, and hairstyles), not only a hairstyle tool. This covers the about page, homepage sections, homepage steps and FAQs (Chinese and English, also used in JSON-LD and llms.txt), the SEO titles and descriptions for about, privacy and terms, and the share image alt text.
- Saved looks, single-image sharing, friend polls and result pages include makeup and combination previews, so their copy now says "look" (造型 / 效果图) instead of "hairstyle". The poll collage title is now "哪款最适合我？" / "Which one suits me best?". This wording fits the glyphs already bundled in `collage-glyphs.json`, so no font regeneration was needed.
- Terms and privacy, in English and Chinese, now describe makeup previews and makeup steps. The terms add a note that a makeup preview does not show how a specific product or shade will look, with a patch-test reminder.
- Stylist recruitment, marketplace, and the hairstyle topic pages stay hair-focused on purpose.
- Verification: `pnpm verify` passed (187 tests). The about page and the homepage were checked in the local browser.

## Credit purchase flow after the look advisor — 2026-12-20

- Payment success now says how many credits arrived and the new total, notes that the selfie and previews are kept, and returns to the try-on board on the homepage (`/#try-on`) automatically after a 5-second countdown, or at once with the button; closing the dialog cancels it. A secondary link opens saved looks. Before, it linked to `/upload`, which always starts with a new selfie and looked like the user's work had gone.
- When a preview is refused for lack of credits (HTTP 402), step 3 shows a "Buy a credit pack" link next to the message.
- The sign-in link on the pricing page returns to the pricing page after sign-in.
- Signed-in visitors on `/upload` see a link back to their saved report and previews.
- Copy now says one credit pays for one preview: makeup, hairstyle, hairstyle + makeup combination, reference transfer or side view. Look analyses are free (3 per day). This covers the pricing page, credit packs, the quota notice, the English and Chinese terms, and the pricing and upload SEO text. The daily analysis limit message now says "look analyses".
- Verification: `pnpm verify` passed (187 tests). Checked locally with stubbed payment responses in the browser (no request reached WeChat): the success dialog, the new total and the board link. A stubbed 402 response showed the buy link in step 3. A real WeChat payment was not repeated.

## Try-on board: hairstyle, makeup and combined results — 2026-12-20

- Design: `docs/try-on-board-design.md`. Step 3 now shows a board instead of one result: Original, Hairstyle, Makeup and Hairstyle + makeup (masculine: Original and Hairstyle). Trying a hairstyle no longer hides the makeup result, and the reverse.
- Combining is always the user's choice ("合成这两款 · 1 次"). It applies the shown makeup look to the shown hairstyle result: new `generations.startCombo` (the hairstyle result must be the user's, finished, and a hairstyle) and `POST /api/generations/combo` (task `combo_try_on`, same credit reservation and refund). Convex picks the source image; the browser never sends an image key. Combinations are `kind: "combo"` with `hairstyleId`, `makeupLookSlug` and `baseGenerationId`, named "hairstyle + makeup" everywhere through `generationSubject`.
- After a hairstyle or makeup change, the old combination stays visible as "上一组搭配" with "换成当前搭配 · 1 次". Earlier results of the same selfie are listed under the board and can be put back for free; picking the old pair shows the old combination again without a new generation. Board logic: `src/lib/look/board.ts`.
- Returning users get the whole board back: `generations.boardMine` returns up to 12 finished results of each kind for the selfie, and `HomeHistory.board` replaces the single latest result.
- Result page for a combination: makeup steps plus the stylist guide; the salon pack and guide PDF are available, side photos are not.
- Quality review: makeup applied on top of three fictional-model hairstyle images (French bob + Korean glow, curtain bangs + Retro Hong Kong, loose curls + bold party). Hair stayed unchanged and the face matched both the bare-face anchor and the hairstyle image. All three passed.
- Verification: `pnpm verify` passed (187 tests, including board slot logic and `startCombo` ownership, credit and refund, and `boardMine` grouping). Local fixture checks covered an empty board, hairstyle plus makeup before combining, the combine click through the generating state to the signed-out error, the previous-pair state, putting an earlier pair back, and masculine. These were checked at desktop and 375px, with no horizontal overflow. Not verified: a real signed-in combination and the combination result page with live data.

## AI look advisor, phase 2: makeup previews — 2026-12-20

- Feminine step 3 now opens on "Try makeup" with a switch to "Try hairstyles". The makeup picker lists the three looks the report recommends (with its reasons) and then the other five; each card shows a fictional-model example and starts a generation on the user's photo. The report's Makeup tab cards have "Try this look on my photo", which jumps to step 3 and starts it. Masculine users see hairstyles only.
- Backend: `generations` gains optional `kind` ("hair" | "makeup") and `makeupLookSlug`; `hairstyleId` is now optional (old rows read as hair). `convex/generationSubject.ts` gives every reader (result, latest, history, polls, public shares) one name for hair or makeup. New mutation `generations.startMakeup` (ownership, look validation, credit reservation) and route `POST /api/generations/makeup` (task `makeup_try_on`, failures refund). Salon pack, guide PDF and side photo refuse makeup results (`getOwnedHairGeneration`).
- Prompt: `src/lib/ai/prompts/makeup-try-on.ts`, version `makeup-try-on-v1`. Changes only cosmetic color and finish; forbids slimming, eye enlarging, lip reshaping, skin smoothing, age change, and hair, background or framing changes; replaces existing makeup.
- Result page for makeup: no side view, salon pack or guide; a "How to do this look" panel with base, brows, eyes, cheeks, lips steps (`src/lib/makeup/tutorials.ts`, product types and color families, no brands) plus the report's per-feature tips.
- Examples and quality review: `scripts/generate-makeup-examples.ts` applied all eight looks to the fictional catalog anchor (`assets/hairstyles/catalog/anchor-feminine-v1.png`). Masters are in `assets/makeup/masters/`; 768px copies are in `public/images/makeup/<slug>-v1.webp`. All eight kept face shape, eye size, lip shape, hair, background and framing. Korean glow and Japanese fresh brighten the base slightly, as those looks intend. All eight passed review.
- Gallery and poll copy is now general (我的作品, 请朋友帮我选造型, 哪个造型最适合我？).
- Verification: `pnpm verify` passed (185 tests, including `tests/makeup.test.ts` for prompt rules, bilingual tutorials, `startMakeup` ownership, credit reservation and refund, and hair-only route guards). Local fixture checks covered the makeup picker, the report button through the generating state to the signed-out error, a returning user's makeup result, the hair switch, and masculine (no makeup) at desktop and 375px with no horizontal overflow. Not verified: a real signed-in makeup generation on a real selfie and the makeup result page with live data; both need a production test.

## Homepage step-by-step flow — 2026-12-20

- Design: `docs/look-flow-redesign.md`. The homepage and `/upload` now follow three steps shown in a sticky steps bar: upload a selfie → look report → try it on. The bar unlocks a step once the previous one has something to show and follows the scroll position (`src/lib/look/flow.ts`).
- Before a photo: an upload card plus a "what you get" preview of the three results (fictional examples). The marketing before/after card no longer appears once a photo is chosen.
- After a photo: one report card with the selfie as a thumbnail (enlarge, hide, upload new, back to saved look) and the report tabs. Tabs are now for reading only: feminine Colors, Features, Makeup; masculine Colors, Features, Grooming. Features also shows the current hair profile. Each tab ends with a "Next" button; the last leads to step 3. While analysing, a progress list shows the real upload stage and timed analysis lines (no percentage).
- Step 3 "Try looks on your photo" is a separate section: compact credit balance, a makeup-coming-soon note with the suggested looks (feminine only), the try-on preview with "View full result / Try another style / Ask friends to help me choose", then Recommended / Browse library / Reference photo and the optional preferences. Generation progress and errors stay in this section instead of jumping to the page top. If the analysis fails (for example the daily limit), "Skip the report and browse hairstyles" opens step 3 without recommendations.
- The separate returning-user "Welcome back" card is gone; returning users land on the same report and step 3 with their latest result. Header CTA now reads 新的形象分析 and links to the report; result-page "Back to styles" links to step 3.
- Verification: `pnpm verify` passed (181 tests, including flow tests for tab order, next steps and step unlocking). New-visitor homepage and fixture states (returning with result, masculine, report without result, old record without report, skip to library) were checked locally at desktop and 375px with no horizontal overflow. Not verified locally: signed-in analysis and generation, which need production credentials.

## AI look advisor, phase 1: look report — 2026-12-19

- Research and plan: `docs/makeup-advisor-research.md`, `docs/makeup-advisor-plan.md`. The homepage now positions newself as an AI look advisor (color season, features, makeup or grooming, hairstyles), Chinese market first.
- One analysis call (`look-analysis-v1`, `src/lib/ai/look-analysis.ts`) returns the existing hair analysis plus a `look` report: photo conditions, eye/brow/lip shapes, skin depth, undertone, contrast, four-season color with confidence, suggested and use-with-care colors chosen only from fixed palettes (`shared/look.ts`), three looks from the eight-look makeup library with technique tips, and grooming (brows, beard style, skincare). Deterministic post-processing keeps colors inside/outside the chosen season and forces low confidence for tinted light, suspected filters, heavy makeup or a turned face. It is saved in `advisorSessions` as an optional `look` field, so older hair-only assessments and existing guides keep working.
- Choosing a selfie now starts the analysis automatically; the old three-way method choice and mandatory preference form are gone. The report has tabs: feminine order Colors, Features, Makeup, Hairstyles; masculine order Colors, Features, Hairstyles, Grooming. The default comes from the model's `presentation` cue and can be switched; the choice is saved on `users.lookPresentation` via `/api/look/presentation` and overrides the model next time. Hairstyle recommendation, library and reference transfer live in the Hairstyles tab; preferences are optional there and re-running uses one analysis.
- Returning users see the latest saved report for their latest selfie (`advisor.latestReport`). Homepage, SEO titles, FAQs (color season and makeup), JSON-LD, `llms.txt` and both privacy policies were updated. Makeup previews on the user's photo are not implemented yet (phase 2).
- Verification: `pnpm verify` passed (178 tests, including 8 new look tests covering palettes, normalization, confidence caps, prompt rules, strict JSON schema, ownership of saved reports and the saved presentation). Signed-out Chinese/English homepages and the report UI with fixture data were checked in a browser at desktop and 375px (no horizontal overflow, tabs and switching work). Not verified: a real signed-in analysis with OpenAI, the analysis model's actual color/feature quality, and the dev/production Convex deployment of the schema change (additive optional field). Deploy Convex and Web together.

## Free allowance, credit packs and WeChat Pay — 2026-12-09

- Design: `docs/payments-v1-design.md`. Replaced 6 free generations per day with 3 one-time welcome credits plus 1 free generation per Beijing day; spending order is daily → welcome → purchased. Hair analysis is limited to 3 per day (failures count). Failed generations, including side views that fail before saving, refund the credit to its bucket; settled reservations cannot be refunded.
- Convex: `creditBalances`, ledger `creditTransactions`, `orders` (both reserved tables were empty in production before the schema change), `generations.creditEntryId`, `generationQuotas.analysisUsed`. Account deletion removes balances and ledger, deletes unpaid orders and keeps paid orders without the user link.
- WeChat Pay API v3 Native QR, ported from the freesavevideo integration: `/api/payments/wechat/native`, `/api/payments/wechat/notify`, `/api/payments/orders/[outTradeNo]?sync=1`. Credits are granted only by `payments.fulfill`, which requires an HMAC from the server (`SHARING_SIGNING_SECRET`) and is idempotent per order; amount or currency mismatches are recorded and not granted. Packs: ¥9.9/12, ¥19.9/30, ¥39.9/70; purchased credits last 365 days from the latest purchase.
- Pricing page, quota notice, SEO copy, FAQ, Terms §8 and both privacy policies updated. `pnpm verify` passed (170 tests). The pricing page was checked locally without WeChat credentials (shows "coming soon").
- Not yet verified: a real WeChat Pay order, scan, notification and order-query fallback. Needs the `WECHATPAY_*` variables in Vercel and the notify URL allowed for the merchant. Preview quality was still `high` at this point (medium since 2026-12-25). Stripe, JSAPI (in-WeChat browser) and H5 payments are not implemented.

## First-touch acquisition — 2026-12-09

- GA4 reports every session as Direct because the tag blanks the external referrer and strips query strings; mainland visitors without Google access are also missing. Added first-party attribution: on first visit the browser stores the referring host (no path/query), utm labels and landing page category in local storage for up to 90 days; after sign-in it is posted once to `/api/acquisition`, which saves it to the Convex `userAcquisitions` table only when Clerk reports the account was created within the previous 24 hours. Values are sanitized in the browser, API and Convex. Account deletion removes the row. Privacy pages in both languages disclose it.
- Use utm links for promotion, e.g. `https://newself.cc/zh/?utm_source=xiaohongshu&utm_medium=social&utm_campaign=<name>`. Review the data in the Convex dashboard table `userAcquisitions`.
- `pnpm verify` passed (160 tests, including 6 new attribution tests). Deploy Convex and Web together. Not yet verified with a real sign-up on a deployed environment.

## Marketplace production preparation — 2026-10-31

- 2026-11-01: Published production Convex and Vercel Web commit `6ec7555`; Vercel reports Ready and the production request/profile pages load. Enabled the production implementation gate and global publish/offers switches, and enabled Shanghai (`3101`); a read-back confirms Shanghai enabled and Hangzhou (`3301`) disabled. The owner's production browser session successfully loaded the administrator page and the Shanghai setting. A read-only production check found no approved, visible and accepting Shanghai stylist at activation; actual end-to-end production orders were not created by this check.

- 2026-11-01: At the user's request, deployed the marketplace backend to production Convex with the implementation, global and city gates still closed. Production schema validation passed and no existing indexes were removed. The implementation gate now defaults closed and is controlled by the server-only `MARKETPLACE_IMPLEMENTATION_READY` environment variable. Web deployment and controlled Shanghai activation are pending at the time of this entry.

- 2026-11-01: Implemented stylist portfolio uploads on a separate private R2 prefix, with verified content, individual display consent, real/AI labels, reviewed profile versions, owner/admin/customer access checks, revocation and existing media/account deletion integration. A development browser test using dedicated accounts and a synthetic image passed upload, review, customer access and revocation. Two older dedicated test account portfolio prefixes were empty after the deletion grace period, without exact-key checks. Web/Convex type checks, production build and lint passed (three image warnings were then eliminated by targeted lint). A serial full run passed 153 of 154 tests; the remaining test fixture was corrected and its five-test file passed on rerun. Production has not been deployed or opened.

- 2026-11-01: Fixed terminal cleanup starvation with independent cursor-based scans for bookings, requests and each request's offers, including hidden requests. Pending reports retain their evidence without preventing later records from being processed. Added tests with more than 100 held records, advancing time between scans, and scheduled dispatch. Full verification passed 149 tests; targeted lint passed after clearing test-only warnings. The fix is deployed to the development Convex deployment. Production Convex dry-run passed schema and index validation without deleting indexes; no production code was deployed.
- Production read-only checks: configured Clerk issuer metadata and JWKS respond and issuer matches; production Convex's R2 credentials can HeadBucket; R2 allows the production origin's PUT preflight; Convex's signing secret meets the minimum length. These do not establish Web/Convex secret equality, actual signed media access, authenticated admin login, or live deletion webhook behavior.

- The user selected Shanghai for the initial production rollout and supplied the intended production Clerk administrator ID. Production Convex's previously absent administrator whitelist was set to that supplied ID and read back; the account's production Clerk identity and sign-in have not been independently verified. Issuer, signing-secret and R2 variable names are present, but their values and cross-service connectivity have not been verified. No production code deployment or marketplace opening has occurred.
- Began removing development-only assumptions: marketplace availability is derived from server-side capability and city switches, production-facing copy and navigation are gated by the hard readiness flag, and an administrator interface manages global and regional switches. The readiness flag remains `false`; configuration alone cannot open production.
- Added contact re-consent and counterpart notification, expiry for open requests, seven-day completion reminders and 30-day pending archive without automatic completion, 90-day terminal-record cleanup that retains facts needed for pending reports, optional cancellation notes with author-deletion redaction, and bilingual marketplace privacy/terms text. The terminal cleanup and reminder logic are covered by in-memory tests, not yet by a long-running live production check.
- The complete `pnpm verify` passed 146 tests and an isolated Next.js production build passed. The first build attempt crashed in the Node/V8 runtime during type checking; a retry completed successfully. Development browser testing covered photo publication, contact changes, agreed change, cancellation notes and reports. The cancellation-note test exposed a reload race; the field is now disabled during submission and the corrected browser flow passed. Portfolio uploads, a real authenticated mutual-completion flow, production service matching and remaining release gates must be resolved before enabling the production readiness flag.

## Marketplace competition and deletion verification — 2026-10-31

- In a guarded live development test with a disposable customer, two approved stylists and a temporary administrator, both stylists submitted offers to the same request. Parallel acceptance returned exactly one booking; the successful idempotent retry returned the same booking. Cross-stylist offer and photo access, unselected-stylist order access and access after account deletion were rejected. Deleting the customer's test account cancelled the active booking and removed the other party's contact access.
- After the configured 15-minute grace period, the account deletion receipt completed and both exact synthetic R2 objects returned 404. All four marked Clerk accounts were confirmed absent, their upload/reference/generation R2 prefixes empty, and the temporary administrator removed while the pre-existing administrator remained. A prior photo-test run's three marked accounts and R2 prefixes were also confirmed absent. The user's regular accounts and production deployment were not used.
- The full local suite passed 137 tests before adding a targeted side-result replacement case; after the live test completed, all 18 privacy cases including the new case passed. Its first run had ended in an unexpected worker exit while the live browser test was running. This does not substitute for real-device mainland-network testing.

## Marketplace photo and booking continuation — 2026-10-31

- The pinned Shanghai development deployment additionally has `MARKETPLACE_DEV_PHOTO_TEST=1`; this permits fictional photo-bearing test requests only on that development deployment. Production remains gated closed. Customers can attach existing references, originals and AI results to drafts; publication asks separately for target-image display consent, while current photos remain individually authorized.
- Added short-lived reauthorized image reads, stylist photo requests, per-image approval/revocation, booking image access, booking change/cancel/completion controls, a basic notification inbox and booking report/review controls. The 60-second signed URL can remain usable until expiry after revocation. Replacing a side generation now clears dependent request references before queuing the old object for deletion.
- A live development Playwright test with disposable accounts and synthetic R2 images completed upload, image-bearing publication, actual image loading, individual grant/revocation, booking, mutually agreed change, cancellation, report submission/admin resolution and notification display. Earlier attempts failed on overly exact test selectors and were corrected. It does not establish two-stylist competition, real-device behavior, actual post-service mutual completion, or end-to-end R2 deletion. Cleanup deletes dedicated Clerk users and queues their synthetic R2 objects under the existing grace period; final object deletion has not yet been independently verified.
- The user reports that their permission, revocation and deletion tests passed; detailed coverage and environment are not independently specified. Full V1 acceptance, remaining data retention and production release gates remain outstanding. No production deployment was made.

## Marketplace photo groundwork — 2026-10-31

- Added private draft attachment commands with ownership and actual source-type checks, versioned/idempotent writes and a four-image-per-purpose cap. Added preliminary per-photo stylist request, owner approval and revocation commands, with role, region, status and block checks. Removing an association leaves the original image intact.
- Added an existing-image picker to request drafts, preliminary request/approval controls and a 60-second signed-read endpoint. The backend rechecks ownership, original media type, request state, stylist eligibility, blocking and current per-photo consent when signing. This earlier text-only limitation is superseded by the development photo-test entry above.
- In-memory tests cover source type, ownership, stale versions, retries, forged read proofs, unauthorized grant decisions and revocation. They do not validate actual R2 image delivery, image-bearing requests in a browser, retention/deletion end-to-end, or cross-account live access. The Convex development deployment received the new functions; production remains closed and unchanged.

## Shanghai development text-only marketplace test — 2026-10-31

- Enabled a deliberately narrow test exception on the pinned `usable-quail-262` Convex development deployment using `MARKETPLACE_DEV_TEXT_TEST=1`. Shanghai (`3101`) text-only requests can be published, approved accepting stylists can submit offers, and customers can agree to a plan and view test bookings. Photo-bearing requests are rejected; the production implementation gate remains closed.
- Added bilingual test workbench, text request publication/offer comparison and basic booking detail pages. The UI asks for fictional data and explains that no real appointment or payment is made. Rescheduling, cancellation and completion interfaces, photo authorization and the other V1 release gates remain incomplete.
- A disposable three-account development browser test completed profile review, accepting, publication, offer submission, acceptance, participant contact reads and third-party booking rejection. Temporary administrator access was removed and the three Clerk test accounts were confirmed deleted. Earlier attempts exposed a hydration race and a test selector ambiguity; the form load guard and test selector were corrected before the successful run.

## Stylist review address display — 2026-10-31

- Review cards now resolve the stored mainland region codes and display the province/city/district or town together with the street address; municipalities and directly administered counties avoid repeated names. The applicant profile form also shows the region for the salon that will be used when saving a new version. An unresolved region is explicitly labelled instead of inventing a location.
- Local region tests and mocked desktop/mobile English/Chinese browser checks passed. The admin interaction itself remains unverified with a real development administrator; no production deployment was made.

## Stylist profile prefill — 2026-10-31

- When a stylist has no service profile, the form pre-fills professional name, specialties and introduction from their own recruitment application; matching cut/perm/color specialties preselect the corresponding services. Consultation and other ambiguous services are not inferred. Existing drafts and reviewed versions take precedence over application data.
- Prefill does not save or submit a profile, copy private phone/WeChat fields, or grant display consent. The existing independent confirmation and review remain required. A disposable-account development browser test verified prefill, explicit consent, editable fields, saving, and preservation of a saved draft after application edits; both test Clerk accounts were confirmed deleted. No production deployment was performed.

## Marketplace development acceptance — 2026-10-31

- The detailed [acceptance and release preparation record](marketplace-v1-acceptance.md) separates local checks, limited real development-account results, outstanding release gates and production configuration. The marketplace remains closed and has not been published.
- On 2026-10-30, production build and development Convex deployment succeeded. A no-AI, no-photo Playwright check used two disposable Clerk development accounts to verify private text draft create/read/delete, cross-account isolation and the closed publish gate; both accounts were confirmed absent from Clerk after teardown. Marketplace page smoke checks passed in English and Chinese at desktop and simulated mobile sizes. This did not test reviewed stylist offers, real marketplace photo authorization, bookings or real-device mainland access.
- On 2026-10-31, the build and disposable-account draft test passed again after correcting cross-account draft deletion to return 404. Both new test accounts were confirmed absent. All 8 signed-out English/Chinese desktop and simulated-mobile checks passed after changing navigation to wait for response commit and assert actual page elements; an earlier wait for the full `load` event timed out, so complete third-party resource loading remains unverified.

## Marketplace privacy regression work — 2026-10-30

- Fixed reference retention after a linked service booking ends: active bookings protect their request images; completed/cancelled bookings no longer keep them alive. Missing legacy booking links remain conservatively retained. Explicit image removal deletes request grants and records a private notification for the active order's stylist without storing an object key.
- Request edits/closure now erase contacts for invalidated offers. Added an hourly job to expire active offers, delete their private contact copies and old idempotency/quota rows, without changing order completion. Account deletion additionally removes deleted customers' budget/styling preferences and deleted actors from cancellation/completion fields while preserving the other party's completion fact.
- The request photo selection, per-person grant/read interface, portfolio uploads and retention, full terminal-record retention policy, and complete booking-aware deletion verification remain incomplete. No real authenticated marketplace workflow or real R2 marketplace cleanup has been tested; the closed rollout gate must remain in place.
- Local verification: the single-worker full suite passed 128 tests before the final generated-result deletion case was added; the changed privacy, booking and cleanup tests then passed 39 targeted cases, including that additional case. These tests use synthetic Convex and R2 data, not a live marketplace or real Clerk deletion event.

## Booking lifecycle groundwork — 2026-10-30

- Added participant-only booking detail and contact reads, versioned change proposals with opposite-party decisions and conflict rechecks, cancellation, completion declarations and objections, booking-scoped blocking and reports, and hourly expiry for pending changes/contact copies. A single completion declaration and elapsed time never mark a booking completed. Existing accepted appointments remain unchanged while a proposal is pending or expires.
- Account deletion now cancels active service bookings, clears contacts and photo grants, redacts deleted-party profile/offer/revision text and notifies the remaining participant; the same helper is used by explicit and verified Clerk deletion. In-memory tests are not a substitute for a signed-in end-to-end deletion test with a real development backend.
- This is backend groundwork only: order and moderation interfaces, contact modification/reconsent, pre-booking blocking, full report handling, expiry/archive reminders and the incomplete earlier request/photo/offer work still require implementation and acceptance. The marketplace rollout gate remains closed; no service booking is available to users.

## Offer and booking groundwork — 2026-10-30

- Added gated offer submission, private offer contact storage, owner-only offer comparison, stylist-only offer list and withdrawal. Added a gated service-booking acceptance command using stored offer and approved profile snapshots, version and idempotency checks, contact consent, participant and cross-role schedule conflict checks, unique request booking and transactional event/notification records.
- The implementation gate is still hard closed. No end-user offer/booking UI, contact read/revocation flow, booking-aware account deletion, expiry jobs or live authenticated acceptance is complete. In particular, the transaction helper tests use synthetic in-memory records and do not establish real Convex deployment behavior. Do not enable new offers or bookings until these and the incomplete request/photo work are implemented and independently verified.

## Hair request draft groundwork — 2026-10-30

- Added private, versioned text draft creation, editing, deletion and owner pagination; server validates mainland region, text, service selection, availability and limited obvious contact formats. Publishing and discovery handlers are present but remain blocked by the hard implementation gate. The Web page explicitly offers text drafts only and does not advertise an open marketplace.
- Existing explicit media deletion removes request media references and their grants; automatic retention checks live request dependencies for uploads. This groundwork does not implement attachment selection, photo grant/read endpoints, booking-aware account deletion, expiry jobs or notifications for affected orders. These remain mandatory before real marketplace photos or publishing are enabled.

## Stylist service profile — development work, 2026-10-30

- Added a separate service profile with explicitly selected professional fields and confirmed salon snapshot, private draft, review submission, approved and pending versions, administrator approval/rejection/suspension and owner visibility/availability controls. The old private recruitment record is not automatically converted; its contact fields are not copied. A new saved profile version currently requires a confirmed salon in the recruitment application. Withdrawal of that application does not withdraw an independently approved profile.
- The marketplace implementation gate remains closed. Reviewed profiles cannot yet be discovered and choosing availability does not enable order acceptance. Portfolio upload and its media lifecycle are not implemented; no ordinary private photo is repurposed as a portfolio. Review notifications are recorded, but the notification inbox and external delivery are not implemented.
- Account deletion removes profile versions and profile-associated audit events and notifications on the existing application/webhook deletion path. Future bookings and portfolio media require additional deletion integration before those features are enabled. Configuring a Convex administrator whitelist and reviewing actual stylists are separate release tasks.
- Local checks covered profile consent, application isolation, ownership, approved-version preservation, reviewer authorization, suspension, version conflicts, idempotent retries and account deletion, alongside existing privacy/application regressions. Signed-out Playwright checks loaded the Chinese narrow-screen profile and review pages and English desktop profile page. No real signed-in profile or administrator workflow has been validated against the development deployment.

## Marketplace foundation — 2026-10-30

- Added separate, initially inert marketplace tables and indexes; the existing payment orders and private stylist applications remain independent. Added server-side administrator whitelist, account deletion checks, version checks and transactional idempotency for global/region configuration. The implementation gate is hard closed even when configuration switches are enabled; no request, profile, photo or booking write/read workflow is available yet.
- Admin configuration records are audited without contacts or photos. Account deletion removes the admin's idempotency records and detaches the actor from configuration audit events. Full marketplace record deletion, media retention and expiry processing must be implemented before later business commands are exposed. Setting an expiry on audit/idempotency rows is not yet an automated purge.
- `MARKETPLACE_ADMIN_CLERK_IDS` is a comma-separated server-only Convex environment variable; unset or empty grants nobody access. No administrator IDs or regions are configured by this change. Configure separate development and production values only when appropriate; the feature still cannot be opened at this stage.
- Local verification: marketplace rule and foundation tests cover the closed gate, authenticated administrator checks, deletion markers, version conflicts, idempotent and competing configuration writes, region validation and account audit anonymization. Existing privacy and stylist application regression tests also passed. These configuration concurrency tests do not establish booking uniqueness or scheduling conflict safety; those require the actual transactional booking implementation in phase C. No live marketplace backend or browser workflow has been tested or released.

## Hair requests and stylist order acceptance — design, 2026-10-30

- The user approved the first Web release scope: publish hairstyle requests, reviewed stylist profiles, offers, customer acceptance, service order details, mutual rescheduling, cancellation, completion confirmation and necessary notifications. Mutual agreement creates an order; actual service completion is a separate fact. Platform payment remains deferred; salon services may be charged offline as agreed.
- Added the [detailed design](service-marketplace-v1-design.md), covering state transitions, immutable agreed versions, contact/photo permissions, transaction-safe acceptance and time conflicts, a separate service-booking model, deletion/retention integration, notifications, moderation, migration and acceptance gates. Limits and deadlines are proposed defaults. This is design work only; no booking feature or new external integration is implemented.

## P0 photo safety and regression acceptance — 2026-10-29

- Development branch adds explicit new/legacy file provenance, a seven-day cancellation window after seven idle days, owner keep controls, final dependency checks, conservative legacy preservation, cause/status audit records, cleanup-worker leases and private account-deletion progress receipts. Web and Convex changes must deploy together. See [rules, test setup and CI boundaries](p0-verification.md).
- `pnpm verify` passed all 89 tests, Web/Convex TypeScript and lint. Production build passed. Four real signed-out browser checks passed across English/Chinese desktop/mobile. The development backend was deployed. Release and CI acceptance are tracked in [PR #1](https://github.com/celebrateyang/newlook/pull/1).
- The real development-service browser acceptance passed in 16.7 minutes at approximately 21:17 Asia/Shanghai. One real analysis and one image generation succeeded; source comparison, feedback persistence after reload, JPG/PDF/ZIP downloads with valid file signatures, another account's read/delete rejection, Chinese mobile rendering, keeping/deleting the test photo and actual Clerk account deletion all passed. The status receipt reported completion after the actual 15-minute storage grace period; HEAD returned 404 for the exact source/result keys. Final read-only checks confirmed all four disposable accounts across both attempts return Clerk 404, no matching application users or queued deletions remain, and their R2 prefixes contain zero objects.
- First live development attempt found that R2 allows localhost:3000 but rejects localhost:3001. Read-only OPTIONS requests confirmed both this and the production origin's allowed status. Switched the test runner to the already allowed port without changing bucket policy. That failed attempt issued no AI request and its single orphan upload was also cleared by the application worker.
- Before release, a production read-only check found zero queued deletions and 17 tracked files with legacy/missing provenance. The new rules preserve all of these. Existing production originals are not used for destructive acceptance tests. Real customer/salon outcomes and deleting an ordinary production account remain outside this acceptance.

## Recommendation quality and media privacy — 2026-10-27

- Added explicit length-change, perm and daily-styling preferences to personal analysis. Removed uncalibrated match percentages. Saved assessments are account-owned, bound to the exact original photo, and attached to generation records.
- Added conservative photo/preference feasibility discussion rules, shared by result pages and English PDF/ZIP exports. Unknown/growth/maintenance constraints are explained without invented growth dates. Direct/unassessed results remain labelled general references; reference transfers do not receive a fabricated technical report.
- Added same-view original comparisons and persisted owner quality feedback, with clear limits: no automatic face certification or guaranteed salon outcome. Improved multi-page PDF layout and confirmed its rendered pages.
- Added owner photo thumbnails and deletion controls for photos/dependent results, individual hairstyles, all media and accounts. Access/sharing is removed transactionally; private R2 files are queued with an in-flight grace period and retries. Daily quota survives media deletion. Added expiry for unused tracked files, paginated adoption of legacy database-owned files and a verified Clerk deletion-webhook handler. See [release configuration and boundaries](recommendation-readiness.md).
- Added English public workflow/FAQ/JSON-LD, aligned generation allowance and accurate identity copy in both languages, a fictional consultation demo, and three bilingual haircut discussion topics in the public sitemap. No customer testimonial or verified salon case was fabricated.
- Local production build and targeted safety checks passed; final validation is recorded in the readiness document. Real R2 upload/read/delete returned the expected 404 after cleanup. One real OpenAI analysis and one image edit succeeded using an existing fictional catalog model. These isolated checks do not establish the full signed-in/hosted workflow.
- Published `9fd0718` and follow-up `24990c2` through the integrated Vercel/Convex build on 2026-10-28 after configuring production R2 cleanup and the Clerk user.deleted endpoint/signing secret. The joined signed-in flow succeeded using a new fictional fixture; quality feedback survived reload. Follow-up fixes refine length ambiguity, align maintenance estimates and remove remaining absolute identity copy. All 81 tests, TypeScript, lint and the production build passed.
- Final production deletion verification on 2026-10-29: the user-approved fictional source/result both return R2 404, the matching deletion queue is empty, source/generation/review records are gone and the revoked share image returns 404. Vercel request logs confirmed the authenticated guide GET returned 200; browser automation did not capture the file-download completion event. Signature checks rejected invalid input and accepted valid repeated synthetic deletion events; deleting a real Clerk account remains untested.
- Final audit also found a legacy-retention incident: two old side-source uploads had been automatically cleared because early side previews lacked source IDs. Those originals were not recoverable from R2. All 13 saved generated images remain readable. Added conservative owner-scoped protection for unresolved legacy side sources and a regression test; corrected the prior claim that existing photos were unaffected. Fix `d03d54f` was confirmed Ready in production on 2026-10-29. All 82 tests, backend TypeScript and lint passed, and the integrated production build succeeded. See [incident details and evidence limits](recommendation-readiness.md).

## Search Console production audit — 2026-10-27

- Confirmed the two redirect exclusions are expected HTTP-to-HTTPS and `/en/`-to-`/en` normalization; `/en` is already indexed. No redirect or authentication changes are needed.
- The sole indexed-without-content URL is the Clerk API subdomain, which already serves `X-Robots-Tag: noindex, nofollow`. Started Search Console fix validation; the result is pending.
- Resubmitted the existing 12-page bilingual sitemap. Submission was accepted; the sitemap report still says it could not be fetched. A separate real Google live URL test successfully fetched the sitemap. Do not conflate submission/live-fetch success with completed sitemap processing.
- `/zh` passed Google's real live indexability test. After a transient Google reCAPTCHA connection error, reloading and retrying the indexing request succeeded; Google confirmed placement in its priority crawl queue. Eventual indexing remains unconfirmed.
- Production HTTP checks confirmed readable bilingual homepage HTML, self-canonicals, index directives and crawl endpoints. See [audit details](seo-geo.md). Only documentation changed; no application deployment or local code tests were necessary.

## Chinese hairstyle terminology — 2026-10-03

- Updated Chinese copy by context: AI 换发型 / AI 发型设计 for feature and SEO names, 试发型 for actions, and 发型预览 / 换发型效果图 for results. Retained AI 发型顾问 as the product positioning.
- Updated homepage metadata, Open Graph, JSON-LD, visible FAQs, llms.txt and upload/catalog/recruitment translations. Homepage SEO title: “AI 发型设计与换发型：上传照片试发型 | newself”. Recorded the terminology decision in the canonical spec; no keyword-volume or traffic claim is made.
- Verification: `pnpm typecheck`, `pnpm lint` and the 10 existing SEO/localization tests passed. No deployment was performed.

## Chinese SEO and GEO foundation — 2026-10-03

- Added distinct Chinese metadata for the six public page types, official-domain canonicals, reciprocal language alternates, Open Graph/X previews and snippet controls. Fixed duplicate brand suffixes when page metadata inherits the layout title template.
- Added server-rendered Chinese homepage product facts, four workflow steps and eight visible FAQs. Organization, WebSite, WebPage, SoftwareApplication, HowTo and FAQPage JSON-LD use the same visible facts; no fabricated ratings or promised salon outcomes.
- Added public-only bilingual sitemap, shared crawler policy and supplemental Chinese `llms.txt`, exempt from locale redirects. Private results, galleries, login and revocable sharing pages are noindex; the duplicate upload tool is noindex/follow. Existing access controls are unchanged.
- See [implementation and launch verification](seo-geo.md). This is the initial metadata/crawl/content foundation; hairstyle topic pages and a blog remain future content work. No publication, webmaster submission, production crawler/WAF verification or ranking/AI citation verification has been performed.
- Verification: `pnpm typecheck`, `pnpm lint`, the production build and 10 targeted SEO/localization tests passed. Development HTML checks covered all six Chinese public page types, personal/upload/login index controls and three crawl endpoints. Local production-server checks confirmed homepage JSON-LD matches visible answers, private results remain noindex, and all three discovery endpoints return 200 without redirects. Desktop and 390px browser checks confirmed the added content renders with one H1, eight FAQs and no horizontal overflow.

## Chinese stylist recruitment copy review — 2026-10-03

- Rewrote only Chinese recruitment-page translations and its metadata around the stylist's value: understanding client goals, demonstrating professional judgment and preparing salon communication. Hero: “让你的专业，成为顾客选择的理由。” The application section invites first-cohort applicants to share specialties and real portfolio work.
- Retained the recruitment-only status, private application handling, and absence of matching/bookings/orders. English source copy and page structure are unchanged. Chinese copy awaits the user's review before any corresponding English rewrite; no publication was requested.

## Free salon map pins — 2026-10-03

- Required-location follow-up supersedes the optional/address-only behavior below: submissions and updates now require a confirmed salon coordinate in the browser, shared API schema and Convex validation. Device permission stays optional; manual map selection works without it. New selections clear the previous confirmation, and missing/cleared points block submission with a focused location prompt. Editing region/address still resets the point. Existing records remain readable/withdrawable but must supply coordinates on update; optional storage fields are retained for data compatibility. Both languages and privacy/setup documentation were updated. Publish Web and Convex together; old address-only clients are rejected.
- Required-location verification: Web/Convex type checks, lint, 21 targeted application/location/map/localization tests and the production build passed. Backend tests reject missing/null coordinates on creation and update without changing existing data, and retain authenticated ownership and coordinate validation. This follow-up has not been deployed or tested with a real signed-in browser submission.
- Follow-up: opening an unpinned map now starts near the selected district/town using a local CC0 Wikidata WGS84 snapshot. Code/name/hierarchy matching covers 2,711 area nodes; missing coordinates fall back to city/province. Existing confirmed/device pins take precedence. A localized hint distinguishes the approximate area view from a saved salon point. No address lookup request or backend/schema change is involved. See `shared/regions/CENTERS.md` for provenance and refresh instructions.
- Follow-up verification: typecheck, lint, 14 targeted region/map/location/localization tests and the production build passed. Tests cover Yangpu's initial view, missing/new district fallback, invalid hierarchy and a finite view for every selectable area. This follow-up has not been deployed or visually checked in a signed-in browser.
- Added optional browser geolocation and a lazily opened Leaflet/OSM map to stylist applications. No paid map API, key, search, reverse geocoding or automatic location request is used. A pin must be explicitly confirmed; keyboard users can pan/zoom and choose the map center. Changing region/street address clears the pin. Address-only submission remains available on denial, timeout or map failure.
- Stores WGS84 latitude/longitude, selection source, device accuracy when applicable and a server-generated confirmation time privately with the owner application. Manually moved pins have no GPS-accuracy claim. Coordinates can be replaced/removed; withdrawal deletes them with the application. Backend validation rejects invalid ranges and misleading accuracy. Optional schema fields retain deployment compatibility; legacy address changes clear stale coordinates.
- Enabled same-origin browser geolocation through Permissions-Policy. Updated English/Chinese privacy disclosures for precise salon coordinates and the IP/referrer/map area sent to the OSM tile service when opened. Normal browser caching/referrers and visible attribution are preserved; tiles are not proxied or prefetched. The public tile URL is configurable.
- Public OSM tiles are best-effort and capacity-limited. Mainland map connectivity/detail coverage and device geolocation require real-device testing. Confirmed points are applicant assertions, not verified premises. Matching, navigation and appointments remain future work. Publish the compatible Convex backend and Web together.
- Verification: Web and Convex type checks, lint, 22 targeted tests and the production build passed. Desktop/mobile browser checks loaded real OSM tiles and covered pin confirmation/removal, address-change clearing, denied location permission and form submission using simulated geolocation/API responses. Real-device geolocation and a real authenticated submission remain unverified. This change has not been deployed.

## Structured stylist locations — 2026-10-03

- Replaced free-text service city/area with mandatory province → city → district/county/town selectors for mainland China. Parent changes clear dependent choices; municipalities, directly administered counties and cities without districts are handled explicitly. Salon name and street/building address remain separate.
- Browser, Web API and Convex share one versioned, vendored location dataset. Saves validate the full hierarchy and derive names server-side, recording `countryCode`, province/city/district codes, canonical names and dataset version. Added a private region-filtering index; ownership checks still apply. Schema additions are optional for compatibility, while new submissions require valid regions. The previously published form is supported only for unambiguous canonical city/area name pairs.
- Coverage follow-up: replaced the initial NBS 2023 snapshot with MIT-licensed `cn-division` 2026.0.1, pinned to its 2026-09-02 commit. Upstream uses the MCA public interface plus maintained supplemental functional areas. Contains 31 mainland provinces, 371 raw city nodes and 2,935 area nodes, with 12-digit town/street codes preserved. It includes newer administrative entries but is not a guarantee of exhaustive current coverage or a nationwide street/salon-coordinate dataset. Source/checksum/counts are recorded; `pnpm regions:update` performs a reviewed pinned refresh with validation and a change summary. The MCA endpoint request failed from this environment; the pinned open-source download succeeded. No external API is called by the live form.
- This prepares region filtering. Distance ranking still requires a map provider, a confirmed salon coordinate and explicit coordinate-system handling; no geocoding, public matching or map credential has been added.
- Local validation does not verify signed-in production saves. Publish Convex and Web together via the existing integrated deployment setup.
- Verification: Web and standalone Convex typechecks, lint and all 17 targeted location/application/localization tests passed. Tests cover all selectable mainland regions, parent resets, special administrative hierarchies, refreshed entries, 12-digit codes, invalid combinations, server-derived names, region indexing and ownership. No production deployment or real signed-in submission was performed.

## Mainland China stylist recruitment — 2026-10-02

- Added English/Chinese `/stylists` recruitment pages and a “理发师入驻” header link visible on desktop and mobile, including signed-out visitors. The page connects AI previews to professional feasibility confirmation and salon execution.
- First phase is private recruitment applications for mainland China. No public stylist directory, approval badge, matching, appointment, order acceptance or payment is implied or implemented.
- Signed-in stylists can submit, reload, update and withdraw an application. Fields include service city/area, salon/address, experience, specialties, mainland China phone number, optional WeChat ID, optional HTTPS portfolio link and introduction. Submission records recruitment-specific consent; withdrawal deletes the application row.
- Convex authenticates all application queries/mutations and derives ownership from the session, with one application per account. Validation runs in both the browser and backend. API mutations require same-origin requests; contact data is never public. Privacy disclosures were updated.
- Review applications privately in the Convex dashboard's `stylistApplications` table; this phase has no admin review UI or automated contact notification. Submission means “received,” not approved. Do not use contact details for unrelated marketing.
- Local checks and isolated regression tests do not verify real signed-in submissions or mainland China connectivity. Publish the compatible Convex functions/schema together with the Web update before opening recruitment.
- Verification: `pnpm typecheck` and `pnpm lint` passed; all 10 targeted application/localization tests passed. Both recruitment routes returned 200, signed-out application GET returned 401, and the Chinese narrow-screen page/navigation were visually inspected. Real signed-in application submission and production publication remain unverified.

## Google Analytics — 2026-10-02

- Added GA4 `G-RFVZLETJDJ` to the locale root layout, restricted to production builds on the official domains. Public environment configuration can override or disable it.
- Manual pageviews cover initial loads and client navigation; resource IDs, sharing tokens, query strings, fragments and personalized titles are excluded. Advertising features are disabled in the tag. English and Chinese privacy disclosures were updated.
- GA4 Enhanced measurement must be turned off before publication (see README). Real Google collection and deployment have not been verified. No consent-management platform or funnel-event tracking was added. This implements the user's GA4 choice in place of the earlier PostHog-only plan.

## Planning decisions recorded on 2026-10-01

- Recorded the [Web and WeChat mini-program plan](wechat-miniprogram-plan.md) as the basis for future development; no mini-program implementation was added.
- Plan two frontends: Web primarily for overseas users and `NewSelf发型设计` primarily for domestic users, sharing the same Convex database and core business functions.
- Treat Clerk/Web users and WeChat users as separate accounts in the first phase, without binding or automatic merging. Credits, membership, orders, photos and results remain separate per user, even when their business system is shared.
- Credits and membership are possible future monetization options; pricing and payment providers remain undecided and checkout remains deferred.
- Mini-program HTTP API access is technically supported by Convex, but WeChat authentication, production domain configuration, domestic connectivity, AI provider eligibility and data-handling requirements remain unverified.
- Web result sharing and friend ratings were requested on 2026-10-02 and are now implemented as described below. Mini-program sharing, Taro, domestic AI/storage options and salon scenarios remain proposals. Registration, filing and release preparation are documented in the linked plan.

## Completed foundation

- Confirmed `newself` as the official brand and `newself.cc` as the production domain.
- Created the standalone Git repository at `D:\code\newlook`.
- Added a responsive editorial-style marketing homepage.
- Reworked the landing page into a tool-first advisor workspace with direct selfie upload, an original before/after example, progressive analysis details, and in-place try-on results.
- Added a local selfie picker with type/size validation and preview.
- Added About, Pricing, Privacy, Terms, and Clerk-ready sign-in pages.
- Added a user-scoped R2 presigned upload endpoint.
- Added the initial Convex schema for users, uploads, analyses, hairstyles, recommendations, generations, results, favorites, stylist guides, credits, orders, prompts, and model usage.
- Added provider-neutral AI types and routing.
- Selected OpenAI GPT Image as the first image provider.
- Added an identity-preservation prompt.
- Added Convex Clerk authentication configuration and authenticated upload CRUD.
- Added an upload-completion endpoint that verifies the R2 object's size and MIME type before persisting metadata.
- Connected and deployed the development Convex backend with Clerk JWT verification.
- Added the first GPT Image hairstyle try-on provider using the Images edit API.
- Added six controlled hairstyle styles and made each ranked recommendation card a direct try-on action.
- Switched image edits to automatic output sizing and strengthened composition/proportion preservation constraints.
- Made selfie and try-on comparisons follow the source photo's aspect ratio and use uncropped image fitting so the full hairstyle remains visible.
- Added authenticated result detail pages with front/side viewing, zoom and fullscreen controls, optional real side-photo generation, structured salon instructions, individual downloads, PDF guides, and ZIP salon packs.
- Restored the latest saved selfie and most recent completed hairstyle result on the homepage for returning signed-in users, with a direct result link and new-photo reset.
- Added a guided three-path discovery step after selfie selection: personal AI recommendations, a six-style self-service library with direct try-on, and reference-photo hairstyle transfer.
- Added private reference-photo upload, two-image GPT Image hairstyle transfer, optional hair-color copying, identity-preserving transfer prompts, and reference-aware result details.
- Added the first six newself-owned, reviewed AI hairstyle catalog previews using two fictional anchor models, consistent salon photography, structured bilingual metadata, and image-led browse and recommendation cards.
- Reworked the self-service catalog into a compact horizontal thumbnail browser with manual Female/Male collections, defaulting to Female without inferring gender from appearance.
- Reworked the signed-in homepage into a compact returning-user workspace with immediately visible latest photos, an optional hide control, a clear continue action, and direct latest-result access.
- Rebalanced discovery around one primary recommendation path plus compact library/reference alternatives, with persistent method switching and clearer generation time/preview-cost cues.
- Reduced mobile image repetition by combining the current selfie and latest result into a side-by-side summary, and added signed-in header shortcuts plus explicit upload labels.
- Cached completed recommendations per selfie in component state and session storage, so switching discovery methods or returning within the same browser session does not repeat the analysis call; added an immediate accessible loading panel and skeleton cards while analysis runs.
- Standardized pointer, unavailable, wait, and zoom cursor feedback across interactive controls, and strengthened hover feedback on the discovery method switcher.
- Added a reversible change-selfie flow for returning users: after opening the new-photo picker they can restore the saved selfie, latest result, upload association, and cached recommendations without uploading again.
- Turned the main result workspace into an active generation stage: generation scrolls into view immediately, preserves the prior result beneath a branded progress treatment, communicates identity preservation and expected time, then swaps in the new result in place.
- Added a polished hover and keyboard-focus treatment to the latest-result image with zoom affordance, coral focus framing, and a clear route to comparison and salon details.
- Added a mobile-only latest-result affordance with a gently animated "Tap to explore" cue and periodic light sweep, while respecting reduced-motion preferences.
- Moved image zoom into a full-window viewer and converts downloadable preview images to widely compatible high-quality JPEG files.
- Added generation lifecycle, result, provider request, duration, and failure persistence in Convex.
- Kept payments behind an interface; implementation is intentionally deferred.
- Added `.env.example` and local setup documentation.

## Verification already completed

- Square social-cover follow-up (2026-10-02): the reported Moments thumbnail cropped the horizontal collage. Public Open Graph metadata and the owner's sharing preview now use a separate 1200×1200 cover; X retains a 1200×630 card. Collage rows pack actual portrait widths with 12px gaps, center incomplete rows, and preserve full images. English/Chinese square covers are verified for 2–6 selections, including simulated 100px square feed crops where every selected tile remains visible. Actual WeChat thumbnail selection/caching still requires verification after Web deployment; no WeChat JS SDK was added.

- Localized collage follow-up (2026-10-02): gallery preview and public Open Graph/X image URLs now explicitly include the page locale. Chinese images use “哪款发型最适合我？” and “帮我选发型 · 给 A–F 评分”; English images retain English copy. Removed the sign-in message from preview images in both languages. Bundled Noto Sans SC outlines avoid server-font dependencies. Regression checks cover both languages across all 2–6 image layouts and the absence of sign-in copy. Publishing this Web change updates existing sharing URLs without recreating polls.

- Collage lettering follow-up (2026-10-02): the public preview SVG used generic system-font text, which rendered as missing-glyph boxes on the reported Vercel deployment. Replaced all fixed preview lettering and A–F labels with bundled Manrope glyph outlines (OFL license included), removing runtime font lookup/download dependencies. Regression coverage checks visible, distinct path-rendered letters and all 2–6 image layouts; generated collages were visually inspected. This Web fix requires publishing the updated code to Vercel; preview copy remains English.

- Automatic deployment configuration (2026-10-02): added `vercel.json` and `pnpm build:vercel` using Convex's integrated deploy/build command, with the selected backend URL injected as `NEXT_PUBLIC_CONVEX_URL`. Vercel will publish only after both steps succeed. Activation requires a Production-scoped `CONVEX_DEPLOY_KEY` in Vercel and the documented dashboard Build Command setup; branch previews require a separate Preview-scoped key. Repository configuration has been checked, but no Vercel dashboard configuration or automatic push-triggered deployment has been verified from this session.

- Gallery production follow-up (2026-10-02): the published Web gallery called `generations:historyMine` and `polls:mine`, but neither existed on production Convex. A schema/index dry run confirmed additive indexes and no deletions; deployed the gallery/poll backend to production and verified both functions are present. No image or generation data was changed. Gallery UI now separates history errors from sharing-setting errors and offers a history retry rather than an empty "Load more" button after failure; these Web UI changes still require Web deployment. Actual signed-in gallery rendering remains to be confirmed.

- Live deployment diagnosis: both linked Convex dev and production deployments lacked `generations:startSide` while the Web side endpoint calls it before AI generation. Synchronized the current backend to both deployments after a schema/index dry run (no index deletions), including quota and sharing functions. Added `convex/tsconfig.json` so deployments run strict backend typechecking. Confirmed the required functions are present after deployment. This removes the missing-function failure; a real signed-in side-image generation remains to be verified. The local Web progress/diagnostic improvements have not been deployed to Vercel.

- Side-view follow-up: the result page now shows upload/generation progress and displays the saved side image directly from the POST response, avoiding an extra read as a prerequisite for display. Regression coverage confirms side results survive reload, replacement preserves the front result, ownership is enforced, and quota is charged. The reported browser failure has not yet been reproduced; real side-photo generation still needs end-to-end verification.
- Side API diagnostics now distinguish authentication, configuration, quota reservation, source loading, AI generation, image storage, database save and preview-signing failures with safe localized messages and a request ID in server logs/responses. Mock route tests cover Cornrows generation, output persistence, auth refresh, upload ownership, quota rejection and stage-specific failures. These checks do not verify production services or establish the cause of the reported screenshot error.

- `pnpm typecheck` passed.
- `pnpm lint` passed.
- `/`, `/upload`, `/sign-in`, and `/pricing` returned HTTP 200 locally.

## Not implemented yet

- Signed-in browser verification of the complete Clerk → R2 → Convex → OpenAI → R2 flow with a real selfie.
- Persistence of face and hair analysis results in Convex.
- Hairstyle seed data and recommendation engine.
- Background generation jobs, feasibility analysis, and stylist guides.
- Payments and production deployment.

## Next recommended milestone

Verify the signed-in end-to-end try-on with a real selfie. Then persist face/hair analysis and replace the starter-style bridge with seeded hairstyle data and a deterministic recommendation engine.

## English and Chinese localization — 2026-10-02

- Moved Web pages under `/en` and `/zh`, with language selection in the header, a saved locale cookie, browser-language detection for older unprefixed links, and localized canonical/hreflang metadata. API and asset URLs remain unprefixed.
- Added centralized UI translations, Chinese legal pages, official Clerk Chinese localization, and Chinese text throughout the upload, recommendation, result, quota, sharing and rating flows. Existing ownership and quota enforcement remain unchanged.
- Localized AI analysis prompts and structured salon instructions. Analysis session caches are separated by locale. PDF guides and ZIP salon packs currently retain English guide text; Chinese download buttons state this explicitly.
- Local checks cover language preference, route preservation, translations, guide dimensions and AI prompt constraints, alongside the existing generation/sharing regression suite. Signed-in generation and social-platform integration still require real end-to-end verification.

## Hairstyle gallery and comparison ratings — 2026-10-02

- Added owner-only, paginated saved hairstyle galleries at `/en/looks` and `/zh/looks`, including front and side outputs. The header now links to this gallery.
- Added selection of 2–6 saved outputs, optional question text, public comparison pages, 1–5 ratings per image, average scores and rankings, and owner-controlled revocation. Public responses expose only explicitly selected outputs; selfies, reference photos and account details stay private.
- Added 1200×630 collage previews with A–F image labels, Open Graph/X metadata, native sharing, WeChat copy-link, post-text copying, Facebook link sharing and X message/link prefill. Facebook post text must be pasted manually.
- Replaced sign-in requirements for the Web rating UI with anonymous voting, including existing single-image links. Server-issued HMAC proofs prevent direct unsigned anonymous mutations. Browser identifiers are signed HttpOnly cookies; authenticated voters use their account identity. Scores can be edited without adding another rating. Anonymous device/cookie changes can allow repeat participation, so this is an informal choice aid.
- Added atomic limits of 20 rating requests per visitor and 60 per network per minute across sharing pages, short-lived signed proofs, same-origin POST checks, hashed network identifiers, and daily cleanup of expired rate-limit records. Updated privacy disclosures in both languages.
- Verification: all 28 tests passed, covering ownership, selection validation, signed voting, edits, concurrent aggregates, limits, revocation and collage dimensions. Local English/Chinese gallery routes returned 200; unauthenticated owner APIs returned 401; invalid public pages/images returned 404. Collage layout was visually inspected. Real development Convex verified a Node-generated HMAC proof; no real signed-in user vote or social-platform publish/preview has been verified.
- Development Convex schema/functions and the matching local/development `SHARING_SIGNING_SECRET` are configured. This feature has not been published to Vercel or the production Convex deployment. Production requires the same server-only signing secret in both services, Convex deployment first, then Web deployment. See README for setup. This section supersedes the earlier absence of a history gallery and the earlier sign-in-only rating requirement.

## Environment

Copy `.env.example` to `.env.local`. Never commit `.env.local` or paste secret values into chat messages.

## Daily generation limit and Web sharing — 2026-10-02

- Added a server-enforced limit of 6 generation attempts per Clerk account per calendar day, resetting at midnight Asia/Shanghai (UTC+8). Try-on, reference transfer and side-view requests share the limit. Failed attempts count; validation failures before reservation do not. Convex mutations reserve quota atomically before the AI call. Existing same-day front generations are included at first reservation.
- Generated output images already persist in private R2, with lifecycle and result metadata in Convex. The existing homepage restores the most recent result; this change does not add a full history gallery.
- Added remaining-quota notices and aligned the pricing page with free early access; credits, membership and checkout remain deferred.
- Added owner-controlled public links for individual saved result views. Sharing starts disabled; reopening a disabled share rotates the token, keeping old links invalid. Only the selected output is public; original selfies, reference photos and account details are excluded.
- Added Facebook and X share links, browser-native sharing, and WeChat copy-link instructions. No WeChat JS SDK or automatic Moments publishing is integrated.
- Added bilingual public rating pages, 1–5 ratings, atomic aggregate counts, one editable rating per signed-in account and a try-your-own CTA. Owners cannot rate their own share. Public visitors can view without signing in; submitting a rating requires sign-in.
- Shared images use a revocation-checked server endpoint with no-store responses, plus Open Graph and X card metadata. Turning off sharing blocks future app access; externally saved or cached copies cannot be recalled.
- Social-platform publishing, preview fetching and the authenticated browser flow still require real end-to-end verification. Deploy the updated Convex schema/functions alongside the Web app.
- Verification: `pnpm typecheck`, `pnpm lint`, and Convex regression tests (`pnpm test`). Local HTTP smoke checks confirmed pricing returns 200, invalid/revoked share paths return 404, and unauthenticated quota access returns 401. Tests use an isolated mock Convex backend and do not prove external integrations.
