// One-off: generate public sample pages for UsuryCheck + CanadaCheck.
// Fictional customers through the REAL council pipeline -> sample-usury.html / sample-canada.html
// Run: node make-samples-usury-canada.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const { buildReport } = require('./generate.cjs');

const FICTIONAL_DIGEST = `# UsuryCheck DIGEST — FICTIONAL TEST CLIENT (sample)
Coverage: 14 statements — Visa 4512 (Jan 2025→Feb 2026), personal chequing (2025). 1,912 transactions parsed.

## 1. USURY LEDGER (interest + fees actually paid)
TOTAL bleed: $2,341.77 (interest $1,684.21 + fees $657.56).
### INTEREST: 13x totaling $1,684.21
- 2025-02-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $96.40
- 2025-03-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $112.83
- 2025-04-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $128.55
- 2025-05-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $131.19
- 2025-06-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $135.42
- 2025-07-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $141.77
- 2025-08-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $138.20
- 2025-09-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $144.63
- 2025-10-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $151.08
- 2025-11-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $149.90
- 2025-12-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $158.34
- 2026-01-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $160.11
- 2026-02-15 · VISA-4512 · PURCHASE INTEREST 20.99% · $35.79
### NSF: 4x totaling $180.00
- 2025-04-22 · CHQ · NSF fee · $45.00
- 2025-07-03 · CHQ · NSF fee · $45.00
- 2025-09-11 · CHQ · NSF fee · $45.00
- 2025-11-28 · CHQ · NSF fee · $45.00
### ATM/INTERAC FEES: 61x totaling $187.50
### ACCOUNT/TRANSFER FEES: 26x totaling $290.06

## 2. MONTHLY CASH-FLOW (chequing)
2025 average: in $5,480 · out $5,655 · net -$175/month (negative 8 of 12 months)

## 3. RECURRING CHARGES (>=3 months)
- STREAMING x5 services · 12 months · total $1,178 (Netflix, Crave, Disney, Spotify, YouTube Premium)
- MEAL KIT BOX · 9 months · $1,930 (12 deliveries skipped-not-cancelled)
- GYM CHAIN A · 12 months · $588 · last check-in per app: none visible
- GYM CHAIN B · 7 months · $322 (joined, never cancelled A)
- CLOUD STORAGE x3 overlapping · $214
- DATING APP PREMIUM · 6 months · $480
## 4. TOP MERCHANTS BY SPEND
- UBER EATS · 142x · $4,388
- AMAZON · 96x · $3,912
- STARBUCKS · 187x · $1,401
- LCBO/SAQ · 44x · $1,246
## 5. CATEGORY ROLLUP 2025
- food:delivery $5,721 · food:restaurants $4,110 · groceries $4,882 · subscriptions $3,204 · rideshare $2,206 · shopping:amazon $3,912
## 6. ANOMALIES
- DUPE? 2025-08-14 STREAMING SVC charged twice $16.99
- CREEP MEAL KIT BOX $139 → $189/delivery over 9 months
- CREEP GYM CHAIN A $39 → $54/month`;

const CASES = [
  {
    product: 'usury', slug: 'usury',
    intake: {
      product: 'usury', package: 'UsuryCheck — 5-AI Council (sample)', panelSize: 5,
      case_type: 'Full wealth audit (cards + accounts)', region: 'Ontario, Canada',
      story: 'FICTIONAL TEST CASE for the public sample. Salaried project manager, 31, $78,000/year, renting. Feels broke every month despite a decent salary, carrying a Visa balance for over a year, wants the full treatment: what the banks took, what to stop immediately, what guards to install, and what fixing it is worth by 40.',
      question: 'I make $78k and I am always broke — what is actually eating my money, what do I stop today, and what is fixing it worth in 5 years?',
      email: 'info@instanthpi.ai',
    },
    records: FICTIONAL_DIGEST,
  },
  {
    product: 'canada', slug: 'canada',
    intake: {
      product: 'canada', package: 'CanadaCheck — 5-AI Council (sample)', panelSize: 5,
      case_type: 'Should I leave Canada — full assessment', region: 'Ontario, Canada',
      story: 'FICTIONAL TEST CASE for the public sample. Registered nurse, 38, spouse is a software developer working remotely, two kids (6 and 9). Household income $195,000 before tax in Toronto; rent $3,400 and daycare/after-school $1,700 monthly. She holds Canadian + Irish (EU) passports; spouse Canadian only. They love warm weather, ocean, and outdoor life; parents in Portugal-adjacent time zones would be a bonus. Budget goal: same lifestyle for less, or better lifestyle for the same. Willing to consider Portugal, Spain, Australia, New Zealand, UAE, or staying and moving to a cheaper Canadian city.',
      question: 'Toronto is eating our income — with my EU passport and my husband’s remote job, should we leave Canada, and where would our family actually be better off?',
      email: 'info@instanthpi.ai',
    },
    records: '',
  },
];

(async () => {
  for (const c of CASES) {
    console.log('[sample]', c.slug, '— convening council…');
    const t0 = Date.now();
    const r = await buildReport(c.intake, c.records);
    console.log('[sample]', c.slug, 'done in', Math.round((Date.now() - t0) / 1000) + 's ok:', r.generatedOk, 'verdict:', r.verdict);
    if (!r.generatedOk) { console.error('[sample]', c.slug, 'FAILED — not writing'); continue; }
    const banner = '<div style="background:#FEF3C7;border-bottom:2px solid #F0C99A;text-align:center;padding:.6rem 1rem;font-weight:900;font-size:.8rem;letter-spacing:.08em;text-transform:uppercase;color:#92400E">Sample report — fictional test case, real council pipeline</div>';
    fs.writeFileSync(path.join(__dirname, 'sample-' + c.slug + '.html'), String(r.html).replace(/(<body[^>]*>)/i, '$1' + banner));
    console.log('[sample] wrote sample-' + c.slug + '.html');
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
