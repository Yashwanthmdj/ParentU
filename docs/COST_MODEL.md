# Cost model

Monthly figures in US dollars. **These are scenarios, not forecasts.** There are no users yet, so every usage and conversion number is an assumption. Founder time, salaries, legal work, marketing and income tax are excluded.

Recalculate with `node scripts/cost-model.mjs`; all assumptions sit at the top of that file.

<!-- tables -->

| Families  | Paying (4%) | Income after tax and store | Hosting               | AI                  | Email and support    | Tools                | Total cost | Left over             | Margin   |
| --------- | ----------- | -------------------------- | --------------------- | ------------------- | -------------------- | -------------------- | ---------- | --------------------- | -------- |
| 100       | 4           | <!-- /tables -->.97        | <!-- /tables -->5.00  | $0.15               | <!-- tables -->.30   | <!-- /tables -->5.00 | $51.45     | -$48.48               | -1630.0% |
| 1,000     | 40          | <!-- /tables -->9.74       | $30.00                | <!-- tables -->.50  | <!-- tables -->3.00  | $50.00               | $94.50     | -$64.76               | -217.7%  |
| 10,000    | 400         | <!-- /tables -->97         | <!-- /tables -->31    | <!-- tables -->4.96 | <!-- tables -->30    | <!-- tables -->50    | $526       | -<!-- /tables -->28   | -76.7%   |
| 100,000   | 4,000       | <!-- /tables -->,937       | <!-- /tables -->,695  | <!-- tables -->50   | <!-- tables -->,300  | $600                 | $4,745     | -<!-- tables -->,808  | -61.6%   |
| 1,000,000 | 40,000      | <!-- /tables -->9,366      | <!-- /tables -->9,742 | <!-- tables -->,496 | <!-- tables -->3,000 | $3,000               | $47,238    | -<!-- tables -->7,873 | -60.9%   |

| Families  | Left over at 2% | at 4%                 | at 8%   | Share that must pay to break even |
| --------- | --------------- | --------------------- | ------- | --------------------------------- |
| 100       | -$49.94         | -$48.48               | -$45.54 | 70.1%                             |
| 1,000     | -$79.43         | -$64.76               | -$35.43 | 12.9%                             |
| 10,000    | -$364           | -<!-- /tables -->28   | $42.63  | 7.4%                              |
| 100,000   | -$3,125         | -<!-- tables -->,808  | $862    | 6.7%                              |
| 1,000,000 | -$31,224        | -<!-- tables -->7,873 | $8,829  | 6.7%                              |

<!-- /tables -->

## What this says

**At ₹49 / $2.99 and these assumptions, ParentOS loses money at every size unless roughly 7% of families pay.** 4% would not cover costs. The levers, strongest first: raise the Indian price or sell mainly yearly plans through the web, reach more US families, cut photo egress with thumbnails, and cut support contacts. Treat conversion as the number to measure first in a pilot.

## Prices checked in December 2026

| Item                                             | Price                                                                                                | Source                                                                                                                               |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Supabase Pro                                     | $25 a month with $10 compute credit                                                                  | [supabase.com/pricing](https://supabase.com/pricing)                                                                                 |
| Database / file storage / egress beyond the plan | $0.125 / $0.0213 / $0.09 per GB, after 8 / 100 / 250 GB                                              | same                                                                                                                                 |
| Monthly active users beyond 100,000              | $0.00325 each                                                                                        | same                                                                                                                                 |
| Realtime                                         | 5 million messages and 500 peak connections included, then $2.50 per million and $10 per 1,000       | [Realtime pricing](https://supabase.com/docs/guides/realtime/pricing)                                                                |
| Edge Functions                                   | 2 million calls included, then $2 per million                                                        | [Functions pricing](https://supabase.com/docs/guides/functions/pricing)                                                              |
| Claude Haiku 5.5                                 | $0.10 in, $0.50 out per million tokens                                                               | [Model page](https://platform.claude.com/docs/en/models/haiku-5-5/overview)                                                          |
| App stores                                       | 15% of subscriptions. Apple needs Small Business Program enrolment for the first year; otherwise 30% | [RevenueCat summary](https://www.revenuecat.com/blog/engineering/app-store-fees) (secondary source; confirm in the store agreements) |
| RevenueCat                                       | Free to $2,500 a month tracked, then 1% of all of it                                                 | [revenuecat.com/pricing](https://www.revenuecat.com/pricing)                                                                         |

## Assumptions, not checked

- 80% of families in India, 20% in the US. 60% of payers choose the yearly plan. ₹90 to the dollar. 18% GST is inside the Indian price.
- 2.3 active people per family; 3% of them connected at the busiest moment.
- 4 MB of database per family. Files: 40 MB on Free, 800 MB on Premium.
- 2 AI requests a month on Free, 20 on Premium, each about 2,500 tokens in and 600 out.
- Larger database machines, email at $0.001 each, and support at $1 for 1% of families a month.
- **Maps are not priced.** No map provider is chosen, and street maps could be a material cost. Razorpay and Stripe fees were not checked either; the model uses the 15% store fee for every sale.

## What moves the result

1. **The share of US families.** A US payer brings in several times what an Indian payer does.
2. **Conversion.** Hosting a free family costs little, but free families outnumber payers heavily.
3. **Files and egress.** These grow with photos. There are no thumbnails yet, so galleries download full (compressed) images. Adding thumbnails is the cheapest saving available.
4. AI is a small cost because most parsing happens without it, results are cached, and each plan has a monthly limit.
