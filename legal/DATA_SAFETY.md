# Ready Set Close — store data-disclosure worksheet

Answers for **Google Play → Data safety** and **App Store Connect → App
Privacy**, derived from the code, not from guesswork. Copy these into the two
consoles.

Sources this was built from: `src/data/types.ts`, `src/services/*.ts`,
`functions/src/index.ts`, `firestore.rules`, `app.json`, `package.json`.

---

## 0. Read this first

Items 1 and 2 of this section previously listed unused location, camera and
photo-library permissions as blockers. **Both are resolved** — the unused
dependencies (`expo-image-picker`, `expo-document-picker`, `expo-notifications`,
`expo-secure-store`, `@stripe/stripe-react-native`) were removed, and the
shipping release manifest now grants only `INTERNET`, with zero
`NS*UsageDescription` keys in the iOS binary. Verified against the merged release
manifest, not just `app.json`.

One item still stands:

1. **No crash or analytics SDK is installed.** There is no Sentry, no
   Crashlytics, and `getAnalytics()` is never called (the `measurementId` in
   `src/config/firebase.ts` is inert in React Native). So Crash logs and
   Diagnostics are declared **No** below. If you add one before submission, flip
   those rows.

---

## 1. Google Play — Data safety mapping

`Optional` in the last column means the user can use the app without providing
it.

| Data type | Collected | Shared | Purpose | Required? | Notes |
|---|---|---|---|---|---|
| **Name** | Yes | **Yes** | App functionality; Account management | Required | Shared with the vendor a buyer requests a quote from, and with the realtor who invited them. Buyer first/last name; professional's name or company name. |
| **Email address** | Yes | No | App functionality; Account management | Required | Sign-in identifier. Sent to Stripe for professionals only, as a processor. |
| **Phone number** | Yes | **Yes** | App functionality; Account management | Required | Shared with the requested vendor. Sent to Twilio for OTP verification and SMS confirmations. |
| **Physical address** | Yes | **Yes** | App functionality | Required for buyers | The buyer's new home address. Shared with the requested vendor — it is the core function. Address + ZIP only are sent to ATTOM for a property-record lookup. |
| **Approximate location** | **No** | No | — | — | Never requested. Metro is derived from the typed address, not from the device. |
| **Precise location** | **No** | No | — | — | No `expo-location` usage; no background location. Resolved: the release manifest grants only INTERNET. |
| **Payment info** | **No** | No | — | — | The app never touches card data. `@stripe/stripe-react-native` was removed; checkout is Stripe's **hosted page**, opened with `Linking`, so card details are entered on Stripe's own site and never pass through the app. RSC stores only a Stripe customer reference and subscription status — those are declared under *Purchase history*, not payment info. Answer **No** on both store forms. |
| **Purchase history** | Yes | No | App functionality; Account management | Required for professionals | Subscription plan, tier, status and renewal date; conversion-fee records. |
| **User IDs** | Yes | No | App functionality; Account management; Fraud prevention | Required | Firebase Auth UID, plus role-scoped ids (realtorId / vendorId). |
| **App interactions** | Yes | No | App functionality; Analytics | Required | Which vendor listings were opened, which quote requests were sent, lead status changes. Powers the professional dashboards' counts. No third-party analytics SDK. |
| **Other user-generated content** | Yes | Partly | App functionality | Optional | Tips authored by professionals (shown to all signed-in users); notes on a lead (visible to the parties to that lead only); walk-through and closing dates. |
| **Other personal info** | Yes | No | App functionality; Fraud prevention | Required for professionals | Licence number, insurance details, company/brokerage, service category and metro — used for the pre-activation review. |
| **Crash logs** | **No** | No | — | — | No crash-reporting SDK. See §0.3. |
| **Diagnostics** | **No** | No | — | — | Server-side Cloud Functions logs only (account ids and error codes, 30-day retention). Nothing is collected from the device. |
| **Device or other IDs** | **No** | No | — | — | No advertising ID, no device fingerprinting. |

### Additional Play questions

| Question | Answer |
|---|---|
| Is all collected data encrypted in transit? | **Yes** — HTTPS/TLS to Firebase, Twilio, ATTOM and Stripe throughout. |
| Do you provide a way for users to request data deletion? | **Yes** — in-app (Settings → Account & Data) and by email to {{PRIVACY_EMAIL}}. |
| Is any of this data collected for advertising or marketing? | **No.** |
| Is data sold to third parties? | **No.** |
| Do you use data for tracking across apps or websites? | **No.** |
| Has your app undergone an independent security review? | **No** (do not claim one). |
| Does your app target children? | **No** — 18+, see Privacy Policy §9. |
| Privacy policy URL | {{POLICY_URL}} |

### "Shared" — the one entry reviewers will ask about

Play distinguishes a **processor** (does not count as sharing) from a **transfer
to another company for its own use** (does). Firebase, Twilio, ATTOM and Stripe
are processors and are *not* declared as sharing.

**Vendors are not processors.** When a buyer requests a quote, their name, phone
number, property address and walk-through/closing dates go to an independent
business that then contacts them directly. That is genuine third-party sharing
and is declared as such on the Name, Phone number and Physical address rows. Do
not soften it — the in-app copy already tells buyers this
(`ProfileSetupScreen.tsx`, Privacy Policy §5).

---

## 2. Apple App Store — App Privacy answers

### Data Used to Track You

**None.** Answer *no* to tracking for every category. There is no advertising
SDK, no IDFA request, no `AppTrackingTransparency` prompt, no data broker, and no
cross-app or cross-site profiling anywhere in the codebase. Do not add an ATT
prompt.

### Data Linked to You

Everything below is tied to an account, so it all goes here.

| Category | Data type | Purposes |
|---|---|---|
| Contact Info | Name | App Functionality |
| Contact Info | Email Address | App Functionality |
| Contact Info | Phone Number | App Functionality |
| Contact Info | Physical Address | App Functionality |
| Financial Info | Payment Info | App Functionality |
| Financial Info | Purchase History | App Functionality |
| Identifiers | User ID | App Functionality |
| User Content | Other User Content | App Functionality |
| Usage Data | Product Interaction | App Functionality, Analytics |
| Other Data | Other Data Types *(licence / insurance / service category)* | App Functionality |

For every row: **used for tracking = No**, and the only non-App-Functionality
purpose anywhere is *Analytics* on Product Interaction (the aggregate counts shown
on professional dashboards).

### Data Not Linked to You

**None** at present. If a crash-reporting SDK is added and configured without
user identifiers, add *Diagnostics → Crash Data* here.

### Not collected — answer No

Health & Fitness, Location (Precise **and** Coarse), Sensitive Info, Contacts,
Search History, Browsing History, Identifiers → Device ID, Diagnostics, Financial
Info → Credit Info, Audio Data, Photos or Videos, Gameplay Content, Emails or
Text Messages *(RSC sends SMS through Twilio but does not read the user's
messages)*.

### Account deletion

Apple requires an in-app account-deletion path for any app that supports account
creation. It must be reachable in the app, not only by emailing support — see
`legal/README.md`.

---

## 3. Third-party processors, for the reviewer questionnaire

| Processor | Data it receives | Role |
|---|---|---|
| Google Firebase (Auth, Firestore, Storage, Cloud Functions, Hosting) | All app data | Processor / infrastructure |
| Twilio (Verify + Messaging) | Phone number, message body | Processor — OTP and SMS confirmations |
| ATTOM Data Solutions | Street address + ZIP only | Processor — property-record lookup |
| Stripe | Professional's name, email, card details | Processor — subscription billing; card data never touches RSC |
| **Vendors on the platform** | Buyer name, phone, property address, dates | **Independent third party — declared as sharing** |

Every third-party credential lives in Cloud Functions config
(`functions.config()` / `process.env`), never in the app bundle.
