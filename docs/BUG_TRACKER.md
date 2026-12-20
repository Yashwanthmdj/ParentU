# Bugs

## Fixed, each with the check that would catch it again

| Found                                                                  | Cause and fix                                                                                                 | Check                                    |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| A stranger's whole-table request ran over a minute on a large database | Permission was tested row by row. Added family-first policies and foreign-key indexes                         | `isolation.test.ts`, `scripts/perf.mjs`  |
| A removed person could briefly keep seeing saved family data           | Changes before the live connection started were missed. The app now asks again on connecting and every minute | Removed-member test, 15 of 15 under load |
| A form error was not announced to screen readers                       | Errors now have the alert role                                                                                | Several browser tests                    |
| The emergency button's spoken name differed from its label             | Names now match                                                                                               | Accessibility tests                      |
| Web dialogs hid their own error behind the dialog                      | Errors show inside the open dialog                                                                            | Two-people-editing test                  |
| Push to someone with no phone was reported as a failed push            | Reason is now "no device"                                                                                     | Found by lint                            |
| Announcements never reached families                                   | Shown on both home screens                                                                                    | Manual                                   |
| Website messages had no reply address for staff                        | Migration 600                                                                                                 | Security test                            |
| Arrivals announced twice at the edge of a place                        | Leaving needs a margin; repeats held for 10 minutes                                                           | Integration                              |
| Notice reader missed titles inside a sentence                          | Parser rule added                                                                                             | Unit                                     |
| A subject that had just improved was flagged for support               | Rule corrected                                                                                                | Unit                                     |
| Times shown as 17:00 in one place and 5:00 pm in another               | One shared function                                                                                           | Unit                                     |
| A long button squeezed its row to one word per line at 320 px          | The button now moves to the next line                                                                         | Screen-width tests, looked at by eye     |
| Build script hid failures when the folder name had a space             | Quoted, and it now fails loudly                                                                               | `pnpm verify`                            |

## Open

| Severity    | Issue                                                                                                                                              |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Medium      | No image thumbnails: photo lists download full compressed images                                                                                   |
| Medium      | Premium report limits on the website are checked in the page only. The data is the family's own, so nothing leaks, but the paywall can be bypassed |
| Low         | The website's sign-in page is English only                                                                                                         |
| Low         | On phones, exports are shared as text rather than a file                                                                                           |
| Low         | 42% of Hindi and Telugu text falls back to English                                                                                                 |
| Unexplained | The removed-member browser test failed once in a full run. The gap fixed above is the likely cause, but the failure was never reproduced           |
