# Ready Set Close — development

## Two modes

The app runs either on fixtures or on Firebase, decided by `expo.extra` in
`app.json` and read through `src/config/env.ts`:

| `demoMode` | `useEmulator` | What runs |
|---|---|---|
| `true` (default) | ignored | Fixtures in `src/data/rscData.ts`, with a fixed signed-in buyer. No backend needed — this is the mode to demo in. |
| `false` | `true` | Real Firebase Auth + Firestore against the local emulator suite. |
| `false` | `false` | Real Firebase Auth + Firestore against the live project. |

Every screen reads through `src/data/repos/`, so nothing else has to know which
mode is active. `useEmulator` is additionally gated on `__DEV__`, so a production
build can never point at localhost.

## Demo mode

```bash
npx expo start
```

Starts signed out at Splash, like the original web demo. The Welcome screen's role
rows then enter each experience directly — buyer, inspector, realtor or vendor —
with no password. The header back button on a dashboard returns to the picker.

In a real build those same rows open sign-in instead, and a dashboard is only
mounted for a signed-in, approved account.

## Against the emulator

The emulator partitions data by project id, and callable Cloud Functions are
addressed as `/<projectId>/us-central1/<name>`. **Start the emulator with the same
project id the app is configured for** (`homehub-49c95` in
`src/config/firebase.ts`) or every callable 404s behind a confusing CORS error.

```bash
cd functions && npm install && npm run build && cd ..
```

```bash
npx firebase-tools emulators:start --only firestore,auth,functions --project homehub-49c95
```

Seed the catalogue and the dashboard data — 12 vendors, 3 professionals, 5 buyers,
3 colleague inspectors, 5 leads, 5 tips, and the unredeemed invite code
`RSC-DEMO1`:

```bash
GCLOUD_PROJECT=homehub-49c95 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/seed.js
```

With `FIREBASE_AUTH_EMULATOR_HOST` set it also creates sign-in accounts, all with
password `secret123`:

| Email | Role |
|---|---|
| `mike@proinspector.example` | inspector |
| `sarah@kw.example` | realtor |
| `ops@securehome.example` | vendor (Tier 1) |

That gating is deliberate — these are fixed, published passwords, so the accounts
are never created against a real project.

Then set `demoMode: false` and `useEmulator: true` in `app.json` and restart Expo
with `--clear`.

The seed refuses to run unless you either set `FIRESTORE_EMULATOR_HOST` or pass
`--project <id>` explicitly, so it cannot hit production by accident.

## Tests

```bash
cd test/emulator && npm install && npm test
```

56 assertions over the security rules, the auth/data flow, and the derived
dashboard stats. Needs the emulator running and the seed applied to the same
project id. See `test/emulator/README.md`.

## Deploying rules and functions

Rules are the only thing protecting buyer PII — run the tests before deploying.

```bash
npx firebase-tools deploy --only firestore:rules
```

```bash
cd functions && npm run deploy
```

Cloud Functions need their secrets configured once. **None of these belong in the
client** — see the note at the top of `src/config/constants.ts`:

```bash
npx firebase-tools functions:config:set twilio.account_sid="…" twilio.auth_token="…" twilio.phone_number="…" twilio.verify_sid="…" stripe.secret_key="…" attom.api_key="…"
```

## Roles

- **buyer** — joins by redeeming an invite code from an inspector or realtor.
  Auto-approved (the role carries no privileges beyond their own record), but the
  profile is written by the `redeemInvite` function, never the device.
- **inspector / realtor / vendor** — self-signup, then `approved: false` until an
  admin clears them. Vendors especially: the exclusive-territory model needs a
  human to confirm the metro is still open.
- **admin** — set `role: 'admin'` directly in Firestore; there is no admin signup.

## Native builds

```bash
npx expo run:ios
```

```bash
npx expo run:android
```

`ios/` and `android/` are generated (both are gitignored). Regenerate with
`npx expo prebuild --clean` after changing `app.json`. If CocoaPods fails with a
Ruby `Unicode Normalization` error, the shell locale is unset:

```bash
cd ios && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 pod install
```
