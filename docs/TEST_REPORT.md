# Test report

20 December 2026, on one Mac, against the local backend with fictional families. Run it again with `pnpm verify`.

| Check                                                                      | Result                                                                                           |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Format, lint, types, translation keys                                      | PASS                                                                                             |
| Unit tests                                                                 | PASS, 39                                                                                         |
| Integration and security tests                                             | PASS, 52                                                                                         |
| Browser tests on production builds                                         | PASS, 40                                                                                         |
| Production builds: website, staff console, phone app's web version         | PASS                                                                                             |
| Download sizes                                                             | PASS                                                                                             |
| Clean copy of the final code: install, backend, seed and every check above | PASS. The type check first failed on a test file, was fixed and passed on a re-run               |
| Reads with 20,000 families and 909,000 expenses                            | PASS, slowest p95 3 ms. One person at a time, on this Mac; **not** a test of many people at once |
| iPhone and Android builds, Maestro phone flow                              | BLOCKED: no Xcode, Android SDK or device                                                         |
| Hosted Supabase                                                            | BLOCKED: no project                                                                              |
| Real push, AI, payments, email                                             | BLOCKED: no accounts                                                                             |
| CI workflow                                                                | NOT RUN: nothing has been pushed                                                                 |
| Screen reader used by a person; outside security review                    | NOT RUN                                                                                          |

## The 45 scenarios

"Database" means the integration or security tests; "screen" means a browser test. All 45 pass at the level shown.

| #     | Scenario                                            | Proved by                                              |
| ----- | --------------------------------------------------- | ------------------------------------------------------ |
| 1–3   | Account, family, several children                   | Database, screen                                       |
| 4     | Second parent joins by invitation                   | Database, screen (app and web)                         |
| 5     | Expired invitation                                  | Database, screen                                       |
| 6     | Unrelated family blocked                            | Database, every table                                  |
| 7     | Removed member                                      | Database, screen                                       |
| 8     | Child linked                                        | Database, screen                                       |
| 9–10  | Document stored, opened, refused                    | Database, screen                                       |
| 11–12 | Report card read and corrected                      | Database, screen                                       |
| 13–14 | Notice confirmed into reminders; duplicates         | Database, screen                                       |
| 15–16 | Message sent and received live                      | Database, screen                                       |
| 17    | Offline messages sent once                          | Database, screen                                       |
| 18–19 | Pickup accepted, declined                           | Database, screen                                       |
| 20    | Conflicting pickups                                 | Database                                               |
| 21    | Caregiver access expires                            | Database                                               |
| 22–25 | Location allowed, refused, stopped, old             | Database, screen. Browser positions, **not a phone's** |
| 26–27 | Arrival, and repeats held back                      | Database, with made-up positions                       |
| 28–29 | Practice alert; failed delivery shown               | Database, screen. Push is **simulated**                |
| 30–31 | Expense and exact totals                            | Database, screen                                       |
| 32    | Repeating events across clock changes               | Unit                                                   |
| 33–34 | Languages, dark and light                           | Screen                                                 |
| 35–36 | AI respects permission; hidden instructions ignored | Database, with a **fake AI provider**                  |
| 37–38 | Premium from a verified event; repeats ignored      | Database, with **locally signed test events**          |
| 39    | Expiry keeps records                                | Database, screen                                       |
| 40    | Export and deletion                                 | Database, screen                                       |
| 41    | Lost connection corrupts nothing                    | Database, screen                                       |
| 42    | Ended session recovers                              | Database, screen                                       |
| 43    | Empty family                                        | Screen                                                 |
| 44    | Two people editing at once                          | Database, screen                                       |
| 45    | Staff can't browse children's data                  | Database, screen                                       |

## Looked at by eye

Phone app at 320, 390, 430, 820 and 1280 px; website and dashboard at 320, 375, 390, 1280, 1440 and 1920. Light and dark, English, Hindi and Telugu, and very long names. Automatic accessibility checks run on the main screens in both themes, but they catch only part of what matters.
