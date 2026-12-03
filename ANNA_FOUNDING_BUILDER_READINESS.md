# Anna Founding Builder Program: readiness check for AI Notes

Date: 3 December 2026

> **No funding is guaranteed.** Grants depend on real users. Anna decides who qualifies, after its own checks for artificial traffic. This document compares the app with the published rules. It does not predict any payment.

## Sources

These were read on 3 December 2026:

* Forum topic 205, *Founding Builder Program*: the rules and their later updates (deadline extension; anti-cheat update, 1 Dec).
* Forum topic 351: Anna staff answer (28 Sep 2026) on whether bundle-only apps (no Executa) count.
* Forum topic 318: how review works (a Content review plus a Security review).
* Anna developer docs: <https://anna.partners/developers/overview/welcome>.

If the forum and this document disagree, the forum wins. Re-check before each month you count on.

## The rules in plain words

| Rule | Detail |
|---|---|
| Window | Until **31 March 2027**. This was extended from 30 November 2026. |
| What counts | **Qualified App MAU**: unique signed-in users who complete at least one **Qualified App Run** in one calendar month (UTC). |
| Qualified App Run | The app's main function runs and returns a meaningful, non-trivial result. Free credits, paid credits and BYOK all count. |
| Does not count | <ul><li>Only opening or installing the app.</li><li>Failed, cancelled or incomplete runs.</li><li>Bots and scripts.</li><li>The developer's own, team or internal QA accounts.</li></ul> |
| Bundle-only apps | They count when a signed-in user's `llm.complete` call produces the meaningful result (topic 351). A plain storage write alone does not count. |
| App status | The app must be **approved and published** in the Marketplace. |
| Tiers (one month, highest tier only) | 200 MAU → $50 · 500 → $100 · 1,000 → $200 · 4,000 → $1,000 · 10,000 → $2,500 · 20,000 → $5,000 |
| Builder Portfolio | From October 2026, all of a builder's apps are added together and users are de-duplicated. At most one grant per builder per month. |
| Ongoing duties | At least one meaningful improvement per month. The app must stay available. |
| Anti-cheat (1 Dec update) | Artificial traffic is removed from the count and the grant is withheld. |
| Joining | Self-serve developer access: email verification and the Developer Terms. No separate application form. |
| Payment | Needs identity verification and payment compliance. Paid by bank wire, PayPal or Stripe, within 30 days after the month ends. Monthly pool: $80,000. |

The tier table and the deadline in the owner's brief match the forum (checked 3 Dec 2026).

## Where AI Notes stands

| Requirement | Status | Notes |
|---|---|---|
| Developer access and Developer Terms | **Met** | The developer account exists and has submitted an app. |
| App built on Anna with a real main function | **Met** | Summarise, Suggest organisation, Study materials and Translate each use `anna.llm.complete` and return a result the user reviews and saves. |
| Main function is a Qualified App Run for a bundle-only app | **Likely met** | Each feature is an `llm.complete` call by the signed-in user with a meaningful result (topic 351). Only opening the app, or adding example notes, does **not** count. |
| Approved | **Not yet** | 1.0.1 is pending review (submitted 3 Dec 2026; it replaced 1.0.0). Reviews take up to 5 business days; results are sent on Mondays and Thursdays. |
| Published in the Marketplace | **Not yet** | After approval, the developer must publish (`anna-app apps release <version>` or Console → Versions → Publish). |
| Publishing with zero Executas | **Uncertain** | The Console shows "At least one required Executa is needed before publishing". Validate and the submit precheck accept the app, and topic 351 says bundle-only apps count. This will only be confirmed at publish time. |
| 200 Qualified MAU in one calendar month before 31 Mar 2027 | **Not met** | **0 today.** The Console Analytics page shows zeros. All runs so far were by the developer account, which does not count. |
| Monthly improvement | **To do** | Needs at least one real improvement per month once published. Ideas: a mobile layout, a cover image, export. |
| Availability | **Met so far** | The bundle runs entirely on Anna, with no developer server to go down. |
| Identity and payment verification | **Not started** | Needed only when a grant is earned; follow Anna's instructions at that time (the Console has an Earnings page). |
| No artificial traffic | **Met** | No fake users, scripts or bought traffic were used, and none should be. Developer test runs are excluded by the rules anyway. |
| Builder Portfolio | Note | The stray empty draft "anna-app" (id 1113) has no users and does not hurt. Archiving it keeps the Console clean. |

## Timeline (if review passes)

Version 1.0.1 was submitted on Thursday 3 December 2026. Up to 5 business days, with results sent on Mondays and Thursdays, means a result by about 10–14 December 2026 (not guaranteed). That leaves at most **3½ calendar months** to reach 200 Qualified MAU in a single month:

* December (partly)
* January
* February
* March

## What the owner can do (honest options)

1. **Get approved and published first.** Nothing counts before that.
2. **Share the app with real people** who take notes: your own channels, the Anna community forum, study groups. Show what it does: summarise, study cards, translation.
3. **Ask for feedback and ship a small improvement every month.** This is required anyway.
4. **Watch Console → Analytics** with "Include dev traffic" switched **off**. That is the closest view of what may count.
5. **Do not** create extra accounts, ask friends to click without using the app, or automate runs. These are excluded, and the grant can be withheld.

## Bottom line

AI Notes looks **technically eligible** once it is approved and published. One question remains open: publishing with zero Executas.

It is **not yet earning**. It has 0 qualifying users, and reaching the first tier needs 200 real users in one calendar month by 31 March 2027. Whether that happens depends on promotion and real usage, not on the code.
