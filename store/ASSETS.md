# Store assets

## Status

`assets/` currently holds the **Expo default placeholders**. Both stores reject
a submission that ships the default icon, so these must be replaced before
`eas build --profile production`.

## Icon

| File | Size | Rules |
|---|---|---|
| `assets/icon.png` | 1024×1024 | PNG, **no alpha channel**, **no rounded corners** — Apple applies the mask. Flattened on an opaque background. |
| `assets/adaptive-icon.png` | 1024×1024 | Android foreground. Keep artwork inside the centre 66% — Android crops to circle/squircle depending on launcher. |
| `assets/favicon.png` | 48×48 | Web only. |

Background colour for the Android adaptive icon and the splash: brand navy
**`#1a2744`** (already set in `app.json`).

Suggested mark: the gold "R" roundel used in the admin console sidebar — gold
`#C9A84C` → `#e8c96b` gradient on navy. It already reads at 24px in the nav rail,
which is the hard case.

## Splash

`assets/splash-icon.png`, centred, `resizeMode: contain`, on `#1a2744`. Keep it
to the mark alone — the wordmark is unreadable at small device widths.

## Screenshots

Required by Apple (at least one set; 6.7" is the one that gets displayed):

| Device class | Portrait size |
|---|---|
| iPhone 6.7" (15/16 Pro Max) | 1290×2796 |
| iPhone 6.5" (11 Pro Max/XS Max) | 1242×2688 |

`app.json` sets `supportsTablet: false`, so **no iPad screenshots are needed** —
but that also means the app is iPhone-only in the store. If tablet support is
wanted later it needs 2048×2732 shots and a layout pass.

Google Play:

| Asset | Size |
|---|---|
| Phone screenshots (2–8) | 1080×1920 min |
| Feature graphic (required) | 1024×500 |

## The six shots, in order

Chosen to tell the story a buyer needs: *why this exists → what I get → proof
it's real → who's behind it*.

1. **Home — Premium Services.** The gold "Make Your New Home Move-In Ready"
    banner with the vendor grid and $50 badges visible.
    Caption: *Everything you need, before you get the keys.*
2. **Vendor detail.** SecureHome, showing the $50 closing-gift bar, rating and
    verified badge.
    Caption: *Vetted by your realtor. $50 off, always.*
3. **SMS confirmation.** The Y/N thread mid-flow.
    Caption: *One tap connects you. No phone tag.*
4. **Deals.** The $400 active-savings header with the claimable list.
    Caption: *Your savings, all in one place.*
5. **Updates.** Seasonal and closing tips from the realtor.
    Caption: *Timely advice from someone who knows your close date.*
6. **Profile.** Home info with the days-to-close counter and the realtor card.
    Caption: *Built around your closing date.*

Capture on a 6.7" simulator with `demoMode` on, so the fixtures give a full,
credible screen every time. Status bar should read a clean time — the simulator's
`xcrun simctl status_bar` override is the usual trick.

## What NOT to show

- Any admin console screen. It is operator tooling; showing it confuses the
  install audience and invites questions about data access at review.
- Any screen with a real person's name, phone number or address.
