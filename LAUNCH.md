# Ready Set Close — launch runbook

Demo mode and all fixture data have been removed. The app now runs only against
Firebase project **`homehub-49c95`**. Nothing in the app can render invented
data any more: the fixture files are deleted, not merely switched off.

Everything below needs your Firebase/Apple/Google credentials, so these are the
steps only you can run.

---

## 1. Deploy the backend (required before anyone can sign in)

The app is already pointed at the right project. What it needs is the rules,
indexes and functions deployed.

> **Prerequisite: the project must be on the Blaze plan.**
> As of 2026-10-01 `homehub-49c95` is on the free **Spark** plan, and Cloud
> Functions cannot be deployed on Spark at all — the `functions` half of the
> command below will fail. That is the entire reason every callable returns
> HTTP 404 in production today: `claimFirstAdmin`, `approveUser`,
> `createInvite`, `redeemInvite` and `requestQuote` do not exist, so no admin
> can be bootstrapped, nobody can be approved, and no buyer account can be
> created. Blaze keeps the free allowances (2M invocations/month), so at launch
> volume the bill is effectively nothing — it just needs a card on file.
> https://console.firebase.google.com/project/homehub-49c95/usage/details
>
> `firestore:rules` and `firestore:indexes` **do** deploy on Spark, and both
> were deployed on 2026-10-01.

```bash
cd HomeHubApp
npx firebase-tools login
npx firebase-tools use homehub-49c95
npx firebase-tools deploy --only firestore:rules,firestore:indexes,functions
```

Until `firestore.rules` is deployed, **signup will fail** — the client writes its
own `users/{uid}` document on signup and the rules are what permit it. The
indexes matter too: the buyer's Updates tab queries `tips` with an equality
filter plus an `orderBy`, which needs the composite index in
`firestore.indexes.json` or the tab shows an error instead of an empty state.

### Indexes: use `--force`, or the file is not the source of truth

A plain index deploy only ever **adds**. Indexes that exist in the project but
have been removed from `firestore.indexes.json` are left in place, with a notice
that is easy to scroll past:

```
i  firestore: there are 4 indexes defined in your project that are not present
   in your firestore indexes file. To delete them, run this command with the
   --force flag.
```

So deletions need the flag:

```bash
npx firebase-tools deploy --only firestore:indexes --project homehub-49c95 --force
```

`--force` here deletes indexes absent from the file. It does **not** touch
documents — no data is at risk — but it is irreversible in the sense that a
deleted index has to be rebuilt, which on a large collection takes time.

Re-run the deploy *without* `--force` afterwards as a check: if it prints no
"indexes defined in your project" notice, the file and the project match.

This matters because drift is silent and accumulates in one direction. Five
stale indexes built on HomeHub-era field names (`clientPhone`,
`clientPhoneDigits`, `inspectorId` composites) survived in the project long
after the queries that used them were gone, while the one index the live
`requestQuote` de-duplication query needs — `leads (buyerUid, vendorId,
status)` — was missing from the file entirely. Both conditions were invisible
to a normal deploy. Cleaned up 2026-10-01; the file now holds exactly two
composite indexes, and everything else the app queries is single-field
equality, which Firestore indexes automatically.

Deploy functions through the package script, not a bare `firebase deploy`:

```bash
cd functions && npm run deploy
```

`main` is `lib/index.js`, so a bare deploy ships whatever was last compiled.
`npm run deploy` runs `tsc` first.

### If the deploy is refused on the runtime

`functions/package.json` was pinned to Node 18, which is past end-of-life and no
longer an accepted Cloud Functions runtime; it is now `22`. If your CLI wants
something else, change `engines.node` to match what
`npx firebase-tools functions:runtimes:list` offers.

### Config: env vars, not `functions.config()`

Every secret is read as `functions.config().x?.y || process.env.X_Y`, so either
works. `functions.config()` is the legacy v1 runtime config and is being retired
— prefer environment variables or secrets:

```bash
# Secrets (never printed, never in source control)
npx firebase-tools functions:secrets:set STRIPE_SECRET_KEY
npx firebase-tools functions:secrets:set STRIPE_WEBHOOK_SECRET
npx firebase-tools functions:secrets:set TWILIO_AUTH_TOKEN
npx firebase-tools functions:secrets:set ADMIN_BOOTSTRAP_TOKEN
```

Non-secret values (`STRIPE_PRICE_*`, `TWILIO_PHONE_NUMBER`, `APP_URL`) can go in
`functions/.env`. If `functions:config:set` fails on your CLI version, that is
expected — use the above and the `process.env` fallbacks pick them up.

## 2. Turn on Email/Password auth

Firebase console → Authentication → Sign-in method → enable **Email/Password**.
Without it every sign-in returns `auth/operation-not-allowed`.

## 3. Create your first admin

This is the one step that is easy to miss and blocks everything else: approvals
require an admin, professional signups all land in the approval queue, and admin
cannot be self-assigned (the rules forbid it). So a fresh project has nobody who
can approve anyone.

```bash
# 1. Generate a token and note it down — you will paste it into the app
openssl rand -hex 24

# 2. Set it as a secret and redeploy
npx firebase-tools functions:secrets:set ADMIN_BOOTSTRAP_TOKEN   # paste it when prompted
cd functions && npm run deploy
```

Then in the app:

1. **Sign up as an inspector** (Welcome → Inspector Login → Create one). You land
   on the "Application Received" screen, which is correct — you have no admin to
   approve you yet.
2. On that screen tap **Platform setup** at the bottom.
3. Paste the token and tap **Claim admin**. The app switches straight to the
   admin console.

Do *not* try to sign up through "Admin Login" — admin accounts are never
self-created, and that route no longer offers signup.

```bash
# 3. Destroy the token — it has done its job
npx firebase-tools functions:secrets:destroy ADMIN_BOOTSTRAP_TOKEN
cd functions && npm run deploy
```

`claimFirstAdmin` refuses to run once any admin exists, so it cannot be replayed
to mint a second admin. Later admins are promoted by an existing admin through
the `setUserRole` callable.

## 4. Add your vendors

The buyer-facing catalogue reads the `vendors` collection, and only documents
with `approved: true` are shown. It starts empty, so buyers see the empty state
until you approve someone.

A vendor signs up choosing a **service category** (one of the 12 in
`src/data/serviceCategories.ts`), a **market/metro**, and the **tier** they are
applying for. All three are required: together the category and metro form the
exclusive-territory key, and approval is what claims it.

You then approve them in the admin console's Approvals tab, which atomically
claims the territory and publishes their listing. The `vendorId` is minted
server-side at that moment — a client is not allowed to choose its own role id,
because those ids are what authorise lead reads.

One thing to know about listings: approval writes a minimal `vendors` document
(`uid`, `approved`, `tier`). Fields buyers see — company name, phone, rating,
description — have no editor yet, so a newly approved vendor shows as a sparse
card. Populate those in the Firestore console for now, or tell me and I'll build
the vendor profile editor.

## 5. Rotate the leaked Twilio credentials

A previous version of `src/config/constants.ts` shipped a live Twilio Account SID
and Auth Token in client code. Treat them as compromised.

```bash
# Rotate in the Twilio console first, then:
npx firebase-tools functions:config:set \
  twilio.account_sid="AC..." twilio.auth_token="..." \
  twilio.phone_number="+1..." twilio.verify_sid="VA..."
```

SMS also needs **A2P 10DLC** registration to send to US numbers reliably.

---

## Stripe — the one thing still pending

Nothing else waits on this. The app is fully usable without billing.

Checkout runs on Stripe's **hosted page** (opened with `Linking`), so no native
Stripe SDK is bundled and no card details ever touch the app.

While Stripe is unconfigured, `createCheckoutSession` refuses with a friendly
*"Payments are not set up yet. Please check back shortly."* rather than leaking a
raw Stripe error. When your client sends the details:

```bash
npx firebase-tools functions:config:set \
  stripe.secret_key="sk_live_..." \
  stripe.webhook_secret="whsec_..." \
  stripe.price_basic="price_..." \
  stripe.price_premium="price_..." \
  stripe.price_tier1="price_..." \
  stripe.price_page1="price_..." \
  stripe.price_page2="price_..." \
  app.url="https://readysetclose.app"

npx firebase-tools deploy --only functions
```

Then point a Stripe webhook at the deployed `stripeWebhook` URL, subscribing to
`checkout.session.completed`, `customer.subscription.updated`,
`customer.subscription.deleted` and `invoice.payment_failed`. The webhook
verifies signatures and is idempotent per event id, so redelivery is safe.

The five price ids must match the plan keys in `functions/src/stripe.ts`
(`basic` $19.99, `premium` $29.99, `tier1` $149, `page1` $99, `page2` $49). The
client only ever sends a plan key — the amount is looked up server-side, so a
tampered client cannot buy Tier 1 at the Page 2 price.

Also set the publishable key in `app.json → expo.extra.stripePublishableKey` if
you later add any in-app Stripe UI. It is not needed for hosted checkout.

---

## Store submission

Still outstanding, and all of it needs your accounts:

- `app.json → extra.eas.projectId` — run `npx eas init` to have it written.
- `eas.json → submit.production` — replace the three `REPLACE_WITH_*` Apple
  placeholders and add `google-play-service-account.json`.
- Host the deep-link association files on `readysetclose.app`, or universal
  links stay inert and invite links open the browser instead of the app:
  - `https://readysetclose.app/.well-known/assetlinks.json` (Android)
  - `https://readysetclose.app/.well-known/apple-app-site-association` (iOS)
- Privacy policy + support URL for both stores.

---

## Verifying locally

```bash
# Terminal 1 — emulators
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
npx firebase-tools emulators:start --project homehub-49c95 --only auth,firestore,functions

# Terminal 2 — the full suite (108 assertions)
cd test/emulator && npm test
```

`npm test` runs `launch-readiness.test.js` first against an empty emulator (it
walks the real signup → bootstrap admin → approve → invite → buyer path, and
attacks each privilege-escalation hole that was closed), then seeds and runs the
four pre-existing suites.

To run the app against the emulator, set `app.json → extra.useEmulator: true`.
It is `__DEV__`-gated, so a production build ignores it — but set it back to
`false` when you are done to keep the repo honest.

Note: local Android Gradle builds need Android Studio's bundled JDK 21; the
system JDK 25 fails. `export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"`.
