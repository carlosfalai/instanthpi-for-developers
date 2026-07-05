# UsuryCheck — AI Council examination spec (prepared 2026-07-03, refocused same day)

**THE CORE QUESTION (Carlos, 2026-07-03): how much are you paying across ALL your loans and
business transactions — credit cards, car loans/leases, mortgage, LOCs, financing, bank fees —
and what are the BETTER OPTIONS for each cost (buy a cheap used car instead of the financed one,
consolidate the 19.99% balance, no-fee banking, cheaper equivalents) to cut costs.**

**Product**: statements in (credit card + chequing + loan/lease PDFs, any bank) → 10-AI council
debate → one brutal, sourced, plain-language **Wealth Audit PDF**. Sister check: CanadaCheck (should-I-leave-Canada).
Same engine as every other check: R1 independent openings → R2 cross-critique → R3 chaired consensus,
all inside the Bedrock BAA boundary, nothing stored.

**Preprocessing (deterministic, before any council seat sees anything)**
1. Extract every transaction: date · merchant · amount · card/account.
2. Build the compact digest the council debates (raw statements never fit a context window and
   models are bad at column arithmetic — we do the math, they do the judgment):
   - monthly cash-flow table (in / out / net, per account)
   - THE USURY LEDGER: every interest charge, annual fee, monthly fee, overdraft, late fee,
     cash-advance fee, FX markup — itemized and annualized
   - recurring-charge registry (subscriptions and anything that repeats ±3 days monthly, with
     first-seen date and price-creep history)
   - merchant frequency + spend ranking (top 40)
   - category rollup (housing, transport, food-in, food-out/delivery, health, business, subs,
     vice, transfers, cash)
   - anomaly list (duplicates, same-day double charges, gray charges, trial-to-paid flips)

**What every seat must examine (the 12 lenses)**
1. **Usury bleed** — what the banks took: total interest + fees, as % of spending and annualized;
   what killing it is worth in 1/5/10 years compounded.
2. **Spending habits** — behavioral patterns: impulse windows (time/day clusters), delivery-app
   dependence, small-leak analysis (death by $15s), lifestyle creep month-over-month.
3. **THINGS TO IMMEDIATELY STOP** — ranked stop-today list, each with $/month recovered.
   Zombie subscriptions, duplicate services, fee-generating behaviors, highest-bleed habits.
4. **GUARDS to install** — concrete guardrails: autopay-in-full to zero out interest, per-category
   caps + alerts, merchant blocks, sinking funds for the lumpy expenses that trigger card debt,
   one-card strategy, cooling-off rule for purchases > $X.
5. **Cash-flow anatomy** — income vs burn per month, volatility, structural-deficit months,
   payday-to-broke interval, float abuse.
6. **Category forensics** — spend by category vs income and vs Canadian household averages
   (StatCan), name the categories that are out of line.
7. **Real-inflation lens** — the person's PERSONAL inflation rate (same merchants/categories
   year-over-year) vs published CPI. This is the CanadaCheck bridge: what "2.x% CPI" actually
   cost THEM.
8. **Business/personal hygiene** — business spend mixed on personal cards: deductibility flags,
   likely-missed GST/QST input credits, what an accountant would reclass, clean-split plan.
9. **Debt structure** — balances, utilization, rate ladder, avalanche plan, consolidation or
   balance-transfer candidates, credit-score levers.
10. **Fraud & error sweep** — unrecognized merchants, duplicates, subscription price creep,
    charges that survived a cancellation.
11. **Wealth trajectory** — savings rate, runway in months, net-worth delta at current burn vs
    corrected burn, compounded to 1/5/10 years ("fixing the top 5 leaks = $X by 2036").
12. **The verdict** — financial-health grade (Strong/Moderate/Weak), the 3 systemic problems
    behind the leaks, and a stepwise 30/60/90-day plan.

**Debate rules**: numbers from the digest only — a seat may not invent a figure; every $ claim
must trace to a digest line. Honest over comfortable: if the person is bleeding, say it plainly.
Verdict "level" grades FINANCIAL HEALTH. Educational AI opinion — not financial, tax, or
investment advice; bring the plan to your own accountant/planner.

**Report sections (chair output, same JSON contract as other checks)**
impression = the one-paragraph brutal truth · analysis = the 12 lenses with numbers ·
prognosis = trajectory as-is vs corrected · future_care = STOP list, GUARDS list, 30/60/90 plan ·
chronology = monthly money timeline, sourced per statement.
