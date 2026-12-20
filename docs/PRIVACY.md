# Privacy

This describes what the software does. It is **not a legal opinion, and no compliance is claimed.** The privacy, children's privacy and terms pages on the website are drafts marked as such.

## Principles in the code

- Nothing about a child is visible to another person without a grant someone made.
- Location: off at first; shared with named people, for a chosen time; the sharer always sees who can see them; stopping erases the position. No covert mode exists.
- Location from a child's device needs a region switched on, a guardian's recorded consent and permission. The region switch is off everywhere.
- Location history is off and has no screen.
- AI is off until the family turns it on and an administrator enables it. Only the text chosen is sent.
- Notifications on a lock screen never contain health details, positions, document contents or message text.
- No advertising or analytics trackers. Crash reports are a source and a short code, with no personal data.
- Everyone can export what they may see and delete their account. Children are deleted only when no other parent remains.
- Staff see totals. They can look up whether an account exists, with a reason, and it is logged.

## Where the data would live

Supabase (choose the region before launch; Mumbai is the likely choice for India), and the providers in DEPLOYMENT.md once enabled. Each needs a data-processing agreement.

## For the lawyer

| Question                                                                                                                     | Why                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| India, DPDP Rules 2025: verifiable parental consent (Rule 10), and the exemption for a child's real-time location for safety | The rules were notified 13 November 2025 and children's duties are reported to apply from 13 May 2027. How consent must be verified is unresolved here: the app records consent but does **not** verify that the adult is the parent. [Schedule 4](https://dpdpa.com/schedule/schedule4.html) |
| US, amended COPPA rule                                                                                                       | Compliance was due by 22 April 2026. Read 16 CFR 312 on precise location, separate consent for disclosure, retention and a written security programme. [Federal Register](https://www.federalregister.gov/documents/2025/04/22/2025-05904)                                                    |
| Separated parents                                                                                                            | The app lets access be removed per parent. What must it do with a court order?                                                                                                                                                                                                                |
| Health records                                                                                                               | Which state and Indian health-data rules apply                                                                                                                                                                                                                                                |
| Schools' notices and report cards                                                                                            | Copyright and confidentiality of uploaded material                                                                                                                                                                                                                                            |
