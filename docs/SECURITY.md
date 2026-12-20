# Security

No outside security review has happened and no certification is claimed. Messages are encrypted in transit and at rest by the host, **not end to end**.

## Main threats and answers

| Threat                                      | Answer                                                                                                               | Tested                                    |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Reading another family's data               | Row-level security on every table; restrictive family policy; composite keys                                         | `isolation.test.ts` tries every table     |
| A relative seeing too much                  | Per-child, per-area grants with expiry; roles grant nothing                                                          | Yes                                       |
| A removed person or ended session           | Access is checked on every request, not stored in the token                                                          | Yes                                       |
| Guessing invitations or device codes        | 256-bit tokens kept only as hashes, tied to an email; child codes work once, expire, and allow 5 tries in 15 minutes | Yes                                       |
| Leaked file links                           | No direct reads; each opening is logged and the link lasts 60 seconds                                                | Yes                                       |
| Disguised uploads                           | Real type, size and checksum checked; only PDF, JPEG, PNG, WebP                                                      | Yes                                       |
| Malware inside a valid file                 | **Needs a scanner.** The hook exists; none is configured                                                             | No                                        |
| Faked payments                              | Signature checked on the raw body; sandbox ignored in production; each event once                                    | With test signatures, not a real provider |
| Instructions hidden in a document           | Fixed output schema, text marked as data, no tools, person confirms                                                  | Yes, with a fake provider                 |
| Curious staff                               | Totals only; role, second factor, reason and log                                                                     | Yes                                       |
| Secrets in an app                           | Lint rule, build check, and a search of the built files                                                              | Yes                                       |
| Asking for a whole table to slow the server | Family-first index, 8-second limit                                                                                   | Measured on 909,000 rows: under 1 ms      |

Websites send a content security policy, no framing, and strict referrer rules. Sessions on phones are stored in the system keychain; the offline copy uses SQLCipher.

## Known weaknesses

- Sign-up confirms addresses in hosted settings (`supabase/config.toml`), but that setting has only been run locally with confirmation **off**.
- Browser sessions live in local storage, so a script injection would be serious. The content policy is the main defence.
- `pnpm audit --prod` lists 5 moderate advisories in `css-what` and `minimatch`, pulled in by SVG and build tools. The app never gives them text from users. Nothing is rated high or critical. Update when the parents do.
- No CAPTCHA on public forms: a hidden field and rate limits only.

## If something goes wrong

1. Turn the feature off with a flag, or suspend the account, in the staff console.
2. Rotate the affected key in Supabase or the provider, then redeploy the functions.
3. Use `audit_logs`, `document_access_logs` and `admin_audit_logs` to see what was reached.
4. Ask the lawyer about notice periods before contacting families. A written incident plan is still to be made.
