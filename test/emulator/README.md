# Firestore security-rules tests

Behavioural tests for `firestore.rules`. They assert what the rules actually
deny, rather than only that the file compiles — an earlier ruleset was
`allow read, write: if true`, which compiled fine and exposed every document.

## Run

Two terminals. First the emulator, from the app root:

```bash
npx firebase-tools emulators:start --only firestore --project demo-rsc-rules
```

Then the tests:

```bash
cd test/rules && npm install && npm test
```

Expected: `25 passed, 0 failed`.

## Why this lives in its own package

`@firebase/rules-unit-testing@4` peers on `firebase@^11`, while the app is on
`firebase@^12`. Installing it at the app root fails `npm install` with an
`ERESOLVE` conflict, so it gets an isolated `package.json` instead.

## What is covered

- Unauthenticated reads/writes are denied across every collection
- `otps` is unreadable by clients (a readable OTP is an auth bypass)
- `rateLimits` counters cannot be reset by the caller they throttle
- No self-service privilege escalation (`role`, `approved`, `inspectorId`, `vendorId`)
- Leads are visible only to the inspector, assigned vendor, buyer, or an admin
- An unfiltered `leads` query is rejected; a party-scoped one is allowed
- `leadFee` / `inspectorEarning` cannot be written from a device
- Admin paths that the business depends on still work (approving vendors, listing users)

## Note on "evaluation error" lines in the output

Denied writes print lines like:

```
evaluation error at L85:24 for 'update' @ L85, false for 'update' @ L85, ...
```

This is expected and not a defect. The rules engine evaluates in two phases: the
first pass cannot resolve `get()` / `exists()` document lookups yet and records an
evaluation error, then it re-evaluates with the documents fetched and produces the
real `false`. Both outcomes appear in the verbose deny message, so any rule that
calls `get()` prints this whenever it denies.

Confirmed by isolation: a rule with no `get()` prints nothing when it denies, and
the identical `get()`-based rule prints nothing when it *allows* — only the
deny path surfaces the intermediate. Note the position it reports is the start of
the whole condition, not the sub-expression that failed, so it is not a reliable
pointer to a specific clause.
