# Legal documents

| File | Where it must live before submission |
|---|---|
| `PRIVACY_POLICY.md` | A stable public URL. **Both** stores require it, and it must be reachable without signing in. Also paste the URL into `app.json` and the listing. |
| `TERMS_OF_SERVICE.md` | A public URL, linked from the app's professional signup screen. |
| `DATA_SAFETY.md` | Not published — it is the crib sheet for Apple's App Privacy questionnaire and Google's Data Safety form. |

## Placeholders to fill

- `{{EFFECTIVE_DATE}}` — the date you publish, in both documents.
- `{{GOVERNING_LAW}}` — the state whose law governs. RSC Technologies' state of
  incorporation is the usual choice.
- The support/privacy contact address, which currently reads as a placeholder.

## Please read this before publishing

These are **drafts written from the codebase**, not legal advice. They are
accurate about what the software actually does — every third party named is one
the code really calls, and the retention and sharing claims match the
implementation, including the awkward parts (a buyer's address and phone go to
the vendor they request a quote from; leads survive account deletion in
anonymised form because they are also the vendor's business record).

Accuracy is not the same as sufficiency. RSC handles home addresses, phone
numbers and a payment relationship with professionals, across US states with
different privacy statutes. **Have a lawyer review these before they go live.**
