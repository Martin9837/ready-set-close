# Ready Set Close — submission checklist

Ordered so nothing waits on something later in the list. Items in the first
section can only be done by the client; everything else is code or console work.

---

## 1. Blocking on the client (nobody else can do these)

- [ ] **Rotate the exposed Twilio credentials.** The Account SID and Auth Token
      were hard-coded in `src/config/constants.ts` and used to call Twilio
      directly from the device, so they shipped inside every HomeHub build ever
      distributed. Treat them as public: rotate in the Twilio console, then set
      the new values with
      `firebase functions:config:set twilio.account_sid="…" twilio.auth_token="…" twilio.verify_sid="…" twilio.phone_number="…"`.
- [ ] **Rotate the ATTOM API key** — same story, it was sent from the client.
      `firebase functions:config:set attom.api_key="…"`
- [ ] Apple Developer Program membership, active ($99/yr).
- [ ] Google Play Developer account, active ($25 one-off).
- [ ] Stripe account with **live** keys, plus a Price object per plan
      (`premium`, `basic`, `tier1`, `page1`, `page2`).
      `firebase functions:config:set stripe.secret_key="sk_live_…" stripe.webhook_secret="whsec_…" stripe.price_tier1="price_…"` (and so on)
- [ ] Host the three legal documents in `legal/` at stable public URLs, and fill
      their `{{EFFECTIVE_DATE}}` / `{{GOVERNING_LAW}}` placeholders.
- [ ] **Have a lawyer review the legal documents.** They are drafted from the
      codebase and are accurate about what the app does, but RSC handles home
      addresses and money — this is not a formality.
- [ ] Decide the support email address that appears in the listing and the
      privacy policy.

## 2. Blocking in code

- [x] In-app account deletion — App Store Guideline **5.1.1(v)** requires it for
      any app with account creation. Implemented: `requestAccountDeletion` in
      `functions/src/account.ts`, reachable from Profile → **Account & Data**.
- [x] Data export for GDPR/CCPA portability — `exportMyData`.
- [x] Subscription lifecycle — `stripeWebhook` keeps Firestore in step with
      renewals, cancellations, failed payments and plan changes. Without it a
      subscription was created once and never updated again.
- [x] Firestore rules locked down, with 33 passing assertions in `test/emulator/`.
- [x] EAS build profiles, with `production` forcing `EXPO_PUBLIC_DEMO_MODE=false`
      so a store build cannot ship on fixtures.
- [ ] **Replace the placeholder app icons.** `assets/` still holds Expo defaults.
      See `store/ASSETS.md`.
- [ ] Add the hosted privacy-policy URL to the listing (both stores require it).
- [ ] Crash reporting. Nothing is wired; a v1 with no crash visibility is very
      hard to support. `expo-insights` or Sentry.
- [ ] Point the Stripe webhook at the deployed function URL and paste the signing
      secret into functions config. Until then, **no subscription event reaches
      the app.**
- [ ] Deploy: `firebase deploy --only firestore:rules,functions`

## 3. Store setup

- [ ] Create the app record in App Store Connect (bundle id
      `com.appypie.readysetclose`) and in Play Console (same package name).
- [ ] Fill `eas.json` → `submit.production` with the real `appleId`,
      `ascAppId`, `appleTeamId`, and upload the Play service-account JSON via
      `eas secret:create` rather than committing it.
- [ ] Complete Apple's **App Privacy** questionnaire and Google's **Data Safety**
      form using `legal/DATA_SAFETY.md`.
- [ ] Age rating: 4+ / Everyone. No objectionable content, no UGC.
- [ ] Category: Lifestyle (primary), Business (secondary).

## 4. Build, test, submit

- [ ] `eas build --profile preview --platform all` → distribute to TestFlight and
      Play internal testing. This profile runs on fixtures, which is what you
      want in a tester's hands.
- [ ] Walk every role end to end on a real device: buyer invite → profile →
      quote → SMS confirm; realtor and vendor dashboards; admin approvals
      including a territory collision; and **account deletion**.
- [ ] `eas build --profile production --platform all`
- [ ] `eas submit --profile production --platform ios` / `--platform android`

---

## One review risk worth knowing about

RSC sells subscriptions to **professionals** (realtors, vendors) for business
services — lead generation and territory placement — not digital content consumed
inside the app by the buyer. That is the usual basis for using an external
payment processor rather than Apple's in-app purchase, under Guideline
**3.1.3(e)** (enterprise/business services).

It is still the single most likely reason for a rejection, because reviewers
scrutinise any external payment flow. Two things reduce the risk:

- Buyers — the people who install the app from the store — never pay anything.
- The subscription screens are for professional accounts, which are approved by
  an operator before they can transact.

If a reviewer pushes back, the fallback is to move professional subscription
purchase out of the iOS app entirely (web-only checkout, no in-app link), which
is the standard remedy. Worth deciding the position before submitting rather
than after.
