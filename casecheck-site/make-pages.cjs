// Generates the AI Council product pages (divorce, longevity, nutrition, disability, random)
// from one template so they stay consistent. Run: node make-pages.cjs   (outputs committed)

'use strict';
const fs = require('fs');
const path = require('path');

// The live council — all Bedrock, all inside the BAA boundary, 4 Western vendors.
// Scores = independent published evals of the EXACT model version (vals.ai /
// Stanford HELM), adversarially re-verified against each source 2026-07-03.
// null = no published score for that exact model. `sib` = closest published
// sibling, always labeled as such on the page — no score is ever invented.
const VALS_MEDQA = 'https://www.vals.ai/benchmarks/medqa';
const VALS_LEGAL = 'https://www.vals.ai/benchmarks/legal_bench';
const HELM_LITE = 'https://crfm.stanford.edu/helm/lite/latest/#/leaderboard';
const MODELS = [
  { name: 'Claude Opus 4.1', vendor: 'Anthropic', role: 'chairs the consensus',
    med: { pct: 92.5, url: VALS_MEDQA, src: 'vals.ai' },
    law: { pct: 83.5, url: VALS_LEGAL, src: 'vals.ai' } },
  { name: 'Claude Sonnet 4.6', vendor: 'Anthropic', role: 'senior seat',
    med: { pct: 92.1, url: VALS_MEDQA, src: 'vals.ai' },
    law: { pct: 82.1, url: VALS_LEGAL, src: 'vals.ai' } },
  { name: 'Claude Haiku 4.5', vendor: 'Anthropic', role: 'fast seat',
    med: { pct: 79.6, url: VALS_MEDQA, src: 'vals.ai' },
    law: { pct: 81.2, url: VALS_LEGAL, src: 'vals.ai' } },
  { name: 'Amazon Nova Pro', vendor: 'Amazon', role: 'document analysis',
    med: { pct: 81.1, url: HELM_LITE, src: 'Stanford HELM' },
    law: { pct: 73.6, url: HELM_LITE, src: 'Stanford HELM' } },
  { name: 'Amazon Nova Lite', vendor: 'Amazon', role: 'fast cross-check seat — cross-checks, never chairs',
    med: null, law: null },
  { name: 'Llama 4 Maverick', vendor: 'Meta', role: 'open-weight diversity',
    med: { pct: 43.3, url: VALS_MEDQA, src: 'vals.ai', warn: 'anomalously low vs its own model family on this harness — its legal score is 77.8%' },
    law: { pct: 77.8, url: VALS_LEGAL, src: 'vals.ai' } },
  { name: 'Llama 3.3 70B', vendor: 'Meta', role: 'independent reasoning seat',
    med: { sib: 'closest published sibling (Llama 3.1 70B): 84.8%', url: VALS_MEDQA, src: 'vals.ai' },
    law: { pct: 77.2, url: 'https://www.vals.ai/models/together_meta-llama_Llama-3.3-70B-Instruct-Turbo', src: 'vals.ai' } },
  { name: 'Mistral Pixtral Large', vendor: 'Mistral (EU)', role: 'European lab · vision seat',
    med: { sib: 'its text backbone (Mistral Large 24.11): 76.2%', url: VALS_MEDQA, src: 'vals.ai' },
    law: null },
];
// The FULL council roster shown to customers: up to 18 DISTINCT production models spanning 10
// AI labs, in the order the engine seats them (strongest + most vendor-diverse first). This is
// display copy only — MODELS above holds the subset with independently published MedQA/LegalBench
// scores that get charted; models here without a published score are named but never charted with
// an invented number. A 19th seat (Amazon Nova Micro) is held as a spare, mentioned in prose.
const ROSTER = [
  { name: 'Claude Opus 4.1', vendor: 'Anthropic', reasoning: false },
  { name: 'Claude Sonnet 4.6', vendor: 'Anthropic', reasoning: false },
  { name: 'Amazon Nova Pro', vendor: 'Amazon', reasoning: false },
  { name: 'Llama 4 Maverick', vendor: 'Meta', reasoning: false },
  { name: 'Mistral Pixtral Large', vendor: 'Mistral', reasoning: false },
  { name: 'DeepSeek R1', vendor: 'DeepSeek', reasoning: true },
  { name: 'Qwen3 32B', vendor: 'Qwen', reasoning: false },
  { name: 'Google Gemma 3 27B', vendor: 'Google', reasoning: false },
  { name: 'Claude Haiku 4.5', vendor: 'Anthropic', reasoning: false },
  { name: 'OpenAI gpt-oss 120B', vendor: 'OpenAI', reasoning: true },
  { name: 'Z.AI GLM-4.7', vendor: 'Z.AI', reasoning: false },
  { name: 'Writer Palmyra X5', vendor: 'Writer', reasoning: false },
  { name: 'Llama 4 Scout', vendor: 'Meta', reasoning: false },
  { name: 'Amazon Nova Lite', vendor: 'Amazon', reasoning: false },
  { name: 'Claude Opus 4.8', vendor: 'Anthropic', reasoning: false },
  { name: 'Claude Sonnet 5', vendor: 'Anthropic', reasoning: false },
  { name: 'Mistral Large', vendor: 'Mistral', reasoning: false },
  { name: 'Llama 3.3 70B', vendor: 'Meta', reasoning: false },
];
// Human reference points — same sourced-link treatment as the models.
const HUMANS = {
  med: [
    { label: 'Expert physicians, same questions', pct: 87, disp: '87%', url: 'https://arxiv.org/abs/2207.08143', src: 'Liévin et al.' },
    { label: 'Human passing threshold (USMLE-style)', pct: 60, disp: '≈60%', url: 'https://journals.plos.org/digitalhealth/article?id=10.1371/journal.pdig.0000198', src: 'PLOS Digit. Health' },
  ],
  law: [
    { label: 'Passing-lawyer threshold (bar exam MBE — a different test, shown for context)', pct: 60, disp: '≈60%', url: 'https://www.ncbex.org/exams/mbe', src: 'NCBE' },
  ],
};

const NAV = [
  ['/', 'CaseCheck'], ['/divorce', 'DivorceCheck'], ['/immortality', 'ImmortalityCheck'],
  ['/nutrition', 'NutritionCheck'], ['/disability', 'DisabilityCheck'], ['/marriage', 'MarriageCounsellingCheck'],
  ['/usury', 'UsuryCheck'], ['/canada', 'CanadaCheck'],
  ['/woman', 'WomanCheck $5'], ['/relationship', 'RelationshipCheck $5'], ['/random', 'RandomCheck $5'],
  ['/alpha', 'AlphaCheck $100'], ['/stacy', 'StacyCheck $100'],
];

const PRODUCTS = [
  {
    slug: 'divorce', product: 'divorce', brand: 'DivorceCheck',
    title: 'DivorceCheck — should you fight, negotiate, or settle? | AI Council Opinion',
    h1: 'Before you spend lawyer money on your divorce — ask the AI Council.',
    lead: 'Upload your documents (financials, draft agreements, anything) and ask your question. Independent AI models debate your position — property division, support ranges by your jurisdiction’s guidelines, parenting — and the consensus <b>AI Opinion PDF lands in your inbox automatically</b>. Fully automated: pay, the council debates, the PDF arrives. That’s the whole process.',
    safety: 'If you are unsafe at home, this tool waits. Contact local emergency services or a domestic-violence hotline first.',
    bench: 'law', benchLine: 'Family-law triage runs on models independently scored on LegalBench — Stanford’s legal-reasoning benchmark — where the lead seats score 82–84%. For context, a passing lawyer needs ≈58–62% on the bar exam’s MBE (a different test; every number below links to its source). These are still AI <b>opinions</b>, which is exactly why this stays triage-only, never legal advice.',
    compareTitle: 'What the same questions cost per side, with humans',
    compareRows: [
      ['Contested divorce, lawyer fees', '$15,000 – $50,000+ <b>per side</b>'],
      ['Human-led expert panel (family lawyer + forensic accountant + mediator)', '$10,000 – $30,000+'],
      ['Family-lawyer retainer, just to start', '$3,000 – $10,000'],
      ['One consultation hour', '$300 – $500'],
      ['DivorceCheck AI Opinion', '<b>$25 – $999</b>'],
    ],
    comparePunch: 'Each side pays its own lawyers — and each side can order its own DivorceCheck. The council argues <i>your</i> position honestly, including where it’s weak, before a retainer ever gets signed.',
    caseTypes: ['Asset / property division', 'Spousal support', 'Child support & parenting', 'Review a draft separation agreement before I sign', 'Fight vs settle — is contesting worth it?', 'Other'],
    storyLabel: 'Your situation — marriage length, incomes, assets & debts, kids, what’s in dispute',
    questionPh: 'e.g. "My ex’s lawyer sent the attached agreement — am I giving up more than the guidelines say I’d get?"',
    uploadLabel: 'Upload documents — financial disclosures, draft agreements, pay stubs (multiple PDFs welcome)',
    tiers: true,
    faq: [
      ['Is this legal advice?', 'No. It is a 100% AI-generated, informational opinion on one side’s position — triage to help you decide whether and how to spend on a family lawyer. Never sign an agreement based on this report alone. Family law is jurisdiction-specific; only a licensed lawyer in your jurisdiction can advise you.'],
      ['What does the council actually check?', 'Your jurisdiction’s property regime (community property, equitable distribution, family patrimony — wherever you are), its spousal-support guidelines, child-support tables, realistic parenting outcomes, and the economics of contesting vs settling. Works internationally: name your country/state and the council grounds itself there.'],
      ['Can both spouses use it?', 'Yes — independently. Each side gets its own honest assessment of its own position.'],
    ],
  },
  {
    slug: 'immortality', product: 'longevity', brand: 'ImmortalityCheck',
    title: 'ImmortalityCheck — anti-aging AI Opinion & Discussion on your own records | AI Council',
    h1: 'Your anti-aging picture, debated by an AI Council — from your own medical records.',
    lead: 'Send your records and labs. Independent AI models debate <b>all aspects of anti-aging</b> — biomarkers vs optimal (not just “normal”), exercise, nutrition, sleep, screening, and the longevity agents discussed in the literature — and converge on what best suits <i>your</i> case scenario. The consensus <b>AI Opinion &amp; Discussion PDF lands in your inbox automatically</b>. Everything in it is literature discussion to bring to your own doctor.',
    safety: '',
    bench: 'med', benchLine: 'Longevity discussion runs on models benchmarked against the US medical licensing exam (MedQA). Human pass ≈ 60%, expert physicians ≈ 87% — the lead models on this council score ~92%. These are still AI <b>opinions</b>, which is why every intervention stays a literature citation for your own physician, never a prescription.',
    compareTitle: 'What this costs with humans',
    compareRows: [
      ['Human-led longevity expert panel (MD + specialists, concierge)', '$10,000 – $100,000 / year'],
      ['Longevity-clinic membership', '$2,500 – $15,000+ / year'],
      ['Executive health assessment', '$2,000 – $5,000'],
      ['One functional-medicine consult', '$300 – $600'],
      ['ImmortalityCheck AI Opinion &amp; Discussion', '<b>$25 – $999</b>'],
    ],
    comparePunch: 'Re-run it after every yearly blood panel and watch the trajectory move — for less than one clinic visit.',
    caseTypes: ['Full anti-aging review of my records', 'Interpret my latest blood panel vs optimal', 'Cardio / metabolic risk optimization', 'Exercise, sleep & recovery focus', 'Longevity agents discussed in the literature', 'Other'],
    storyLabel: 'Your health picture — age, lifestyle, training, sleep, meds/supplements, goals',
    questionPh: 'e.g. "Given my labs, what would move my healthspan the most in the next 5 years?"',
    uploadLabel: 'Upload your records — blood panels, physicals, imaging (multiple PDFs welcome)',
    tiers: true,
    faq: [
      ['Is this medical advice or a treatment plan?', 'No. It is a 100% AI-generated educational DISCUSSION of the longevity literature applied to your records. Nothing in it is a prescription or dosing instruction. Bring the PDF to your own physician — that’s literally what the final section is for.'],
      ['What do the AIs debate?', 'Biomarkers vs optimal ranges, modifiable risks, and interventions with published evidence — including where the evidence is weak or overhyped. Disagreements between the models are shown, not hidden.'],
      ['Privacy?', 'Every AI model runs on AWS Bedrock under a signed HIPAA Business Associate Agreement (BAA) — no outside model is ever contacted — and nothing you send is stored: it is held in memory only while the council debates, then discarded once your PDF is sent. Never used for training.'],
    ],
  },
  {
    slug: 'nutrition', product: 'nutrition', brand: 'NutritionCheck',
    title: 'NutritionCheck — your diet & labs, debated by an AI Council | AI Opinion & Discussion',
    h1: 'What should someone with YOUR labs actually eat? Ask the AI Council.',
    lead: 'Describe how you eat and upload your labs. Independent AI models debate your nutrition picture — eating pattern vs evidence, deficiencies your bloodwork hints at, what the literature says would change first — and the consensus <b>AI Opinion &amp; Discussion PDF lands in your inbox automatically</b>. Literature discussion to bring to your physician or a registered dietitian, not a prescribed diet.',
    safety: '',
    bench: 'med', benchLine: 'Nutrition discussion runs on models benchmarked against the US medical licensing exam (MedQA). Human pass ≈ 60%, expert physicians ≈ 87% — the lead models here score ~92%. These are AI <b>opinions</b> grounded in cited literature — fad claims get called out in the debate.',
    compareTitle: 'What this costs with humans',
    compareRows: [
      ['Human-led expert panel (MD + dietitian + endocrinologist)', '$1,500 – $5,000'],
      ['Registered dietitian, per visit', '$100 – $200'],
      ['Functional-nutrition package', '$500 – $2,000'],
      ['Generic meal-plan apps (no labs read)', '$10 – $50 / month'],
      ['NutritionCheck AI Opinion &amp; Discussion', '<b>$25 – $999</b>'],
    ],
    comparePunch: 'The council reads your actual bloodwork and your actual diet — then argues about it so you don’t have to guess between fads.',
    caseTypes: ['Full diet review vs my labs', 'Deficiency check (iron, B12, vitamin D…)', 'Weight / metabolic goals', 'Sports & performance nutrition', 'Diet for a condition (bring it to your doctor too)', 'Other'],
    storyLabel: 'How you eat — typical days, restrictions, supplements, goals, conditions & meds',
    questionPh: 'e.g. "Vegetarian, ferritin 18, always tired — what does the evidence say I should change first?"',
    uploadLabel: 'Upload labs & records — blood panels, clinic notes (multiple PDFs welcome)',
    tiers: true,
    faq: [
      ['Is this nutrition therapy?', 'No. It is a 100% AI-generated educational discussion of the nutrition literature applied to your information. It is not medical advice, not a treatment diet, and does not replace a physician or registered dietitian — especially if you have a condition or take medication.'],
      ['Why multiple AIs?', 'Nutrition is where single sources are most fad-prone. The council format forces models to challenge each other and cite evidence, and the report shows where they disagreed.'],
    ],
  },
  {
    slug: 'disability', product: 'disability', brand: 'DisabilityCheck',
    title: 'DisabilityCheck — will your medical file hold up? | AI Council Opinion',
    h1: 'Before the insurer says no — ask the AI Council if your file holds up.',
    lead: 'Upload your medical records and name the program — private insurer, SSDI (USA), CPP disability (Canada), or your country’s scheme. Independent AI models debate your file the way an adjudicator will read it: diagnoses, objective findings, functional limitations, work capacity, and <b>what’s missing before you submit</b>. The consensus <b>AI Opinion PDF lands in your inbox automatically</b>.',
    safety: '',
    bench: 'med', benchLine: 'Disability-file analysis runs on models benchmarked against the US medical licensing exam (MedQA ~85–93% for the lead models, vs ~60% human pass) with a claims-adjudication framework layered on. These are AI <b>opinions</b> about documentation strength — the insurer or board alone decides your claim.',
    compareTitle: 'What the same look costs with humans',
    compareRows: [
      ['Human-led expert file review (physician panel + legal opinion)', '$5,000 – $15,000'],
      ['Disability lawyer (contingency)', '25 – 33% of your back-pay'],
      ['Disability lawyer / representative, flat', '$2,000 – $5,000'],
      ['Independent medical exam (what insurers pay)', '$1,500 – $3,000+'],
      ['DisabilityCheck AI Opinion', '<b>$25 – $999</b>'],
    ],
    comparePunch: 'Claims die on documentation, not on truth. Find the holes in your file before the adjudicator does.',
    caseTypes: ['Private insurer — short/long-term disability', 'CPP disability (Canada)', 'SAAQ / CNESST (Quebec)', 'SSDI / SSI (USA)', 'My claim was denied — is an appeal supported?', 'Other'],
    storyLabel: 'Your situation — condition, job & duties, since when you can’t work, treatments tried, program you’re applying to',
    questionPh: 'e.g. "Attached is everything my insurer has. Is my file strong enough for own-occupation LTD, and what’s missing?"',
    uploadLabel: 'Upload your medical file — physician statements, consults, imaging, denial letters (multiple PDFs welcome)',
    tiers: true,
    faq: [
      ['Does this decide or guarantee my claim?', 'No. The insurer or board decides. This is a 100% AI-generated, informational read of how strong the medical documentation is against the program’s criteria — so you and your representative can fix the gaps first.'],
      ['Is this legal or medical advice?', 'Neither. It doesn’t replace your treating physician (who fills the official forms) or a disability lawyer. It tells you what the file shows, what it doesn’t, and what to gather.'],
    ],
  },
  {
    slug: 'marriage', product: 'marriage', brand: 'MarriageCounsellingCheck',
    title: 'MarriageCounsellingCheck — what’s wrong, the causes, and the stepwise plan | AI Council Opinion',
    h1: 'What’s actually wrong in your relationship? Put the evidence to the AI Council.',
    lead: 'Upload all the evidence and information you want — conversations, incidents, the history as you see it. Independent AI models discuss it against the couples-research literature, debate each other, and send you their opinion: <b>what they think is wrong, the possible causes, and the stepwise strategies most likely to succeed</b> — numbered, in order. The consensus <b>PDF lands in your inbox automatically</b>. This is AI Council opinion on your situation — not couples therapy.',
    safety: 'If there is violence, abuse, or coercive control in your relationship, this tool is not the answer — contact local support services first.',
    bench: 'both', benchLine: 'The same council that runs our medical and legal checks — models scoring ~92% on medical licensing (MedQA) and 82–84% on legal reasoning (LegalBench) — applied to the couples-research literature (Gottman, attachment, demand-withdraw). These are AI <b>opinions</b> anchored to named research concepts, and the report says plainly: the council heard your side only.',
    compareTitle: 'What this costs with humans',
    compareRows: [
      ['Couples-therapy course (12–20 sessions)', '$2,400 – $5,000'],
      ['Marriage counsellor, per session', '$150 – $300'],
      ['Couples retreat / intensive', '$3,500 – $10,000'],
      ['MarriageCounsellingCheck AI Opinion &amp; Strategy', '<b>$25 – $999</b>'],
    ],
    comparePunch: 'The council names the pattern, the likely cause, and step 1 — before you decide whether therapy, a conversation, or a change of your own comes first.',
    caseTypes: ['We keep having the same fight', 'Distance / roommate phase', 'Trust was broken — can this be rebuilt?', 'Communication is the problem', 'Considering separation — is this saveable?', 'Other'],
    storyLabel: 'Your situation — the history, what changed, the recurring fights, what you’ve tried (paste conversation excerpts freely)',
    questionPh: 'e.g. "Married 9 years, two kids, we’ve become roommates and every talk turns into a fight — what’s actually wrong and what do we do first?"',
    uploadLabel: 'Upload evidence — chat exports, emails, timelines, anything (multiple PDFs welcome)',
    tiers: true,
    faq: [
      ['Is this couples therapy?', 'No. It is a 100% AI-generated opinion on your situation — AI models debating the evidence you provided against published couples research. No therapist reviews it. Many people bring the PDF to a counsellor as a starting map.'],
      ['It only hears my side — isn’t that biased?', 'Yes, and the council is instructed to say so and to name destructive patterns on BOTH sides, including yours. Honest over comfortable is the standing instruction.'],
      ['What do I actually get?', 'A PDF: what the council thinks is wrong, the possible causes with the research concept behind each, where it heads if nothing changes, and a numbered stepwise plan — each step with what success looks like.'],
    ],
  },
  {
    slug: 'woman', product: 'woman', brand: 'WomanCheck',
    title: 'WomanCheck — paste your conversation, the AI Council reads it and gives you the approach | $5',
    h1: 'Paste the conversation. The AI Council reads it honestly — and gives you your next move.',
    lead: 'Romance first — <i>“what’s the best way to approach this relationship?”</i> — but it works for business or any exchange. Paste your <b>full conversation</b> with the other person. Independent AI models debate the honest read — interest, reciprocity, pacing, red flags (including romance-scam patterns) — and converge on a <b>position-based approach: what to do and say next</b>. Your PDF lands in your inbox automatically. <b>$5 USD.</b> It’s not expert advice — it’s AI Council advice.',
    safety: 'If the conversation involves threats or abuse, this tool is not the answer — contact local support services first.',
    bench: 'both', benchLine: 'The same council that runs our medical and legal checks — models scoring ~92% on medical licensing (MedQA) and 82–84% on legal reasoning (LegalBench) — pointed at your conversation. Still AI <b>opinions</b>: no therapist, coach, or professional stands behind it. Honest over flattering is the standing instruction.',
    compareTitle: 'What an honest read costs with humans',
    compareRows: [
      ['Matchmaker / dating-coach package', '$2,000 – $10,000'],
      ['Relationship therapist, per session', '$150 – $250'],
      ['Dating coach, per session', '$100 – $300'],
      ['Your group chat', 'free — and biased in your favor'],
      ['WomanCheck AI Council Read &amp; Approach', '<b>$5 USD</b>'],
    ],
    comparePunch: 'Your friends tell you what you want to hear. The council is instructed to tell you what the text actually says — including “the interest isn’t there” and “this is a scam pattern.”',
    caseTypes: ['Romance — where does this stand?', 'Romance — how do I approach the next step?', 'Is this a scam / am I being played?', 'Ex situation — reconnect or let go?', 'Business / negotiation conversation', 'Other'],
    storyLabel: 'Paste the FULL conversation here — both sides, in order (pasted text reads best)',
    questionPh: 'e.g. "We’ve been texting 3 weeks — full convo below. Is she interested, and what’s the best way to ask her out?"',
    uploadLabel: 'Or attach exports — PDF chat exports read best; screenshots are stored for reference',
    tiers: false,
    faq: [
      ['Why “WomanCheck”?', 'Because the #1 question people bring is a romance conversation. The council reads any exchange — men, women, business partners, family. Paste it, get the read.'],
      ['Is this expert advice?', 'No — that’s the point of the name on the tin. It’s AI Council advice: multiple AI models debating the text you pasted, no human review before delivery, not therapy or professional coaching. You know the person; the council only knows the text.'],
      ['Will it just tell me what I want to hear?', 'It’s instructed to do the opposite: honest over flattering. If the interest isn’t there, it says so. If the pattern looks like a romance scam — money asks, never meeting, inconsistencies — it says that bluntly.'],
      ['What exactly do I get?', 'A PDF: the honest read, the conversation dynamics with the specific lines that prove it, where it’s heading, and a concrete approach — what to say next, what to avoid, and what response to watch for.'],
    ],
  },
  {
    slug: 'relationship', product: 'relationship', brand: 'RelationshipCheck',
    title: 'RelationshipCheck — paste any conversation, get the AI Council’s honest read | $5',
    h1: 'Any conversation — love, business, family. The AI Council reads it and gives you the approach.',
    lead: 'Paste your <b>full conversation</b> with the other person — a date, a partner, a client, a boss, a friend. Independent AI models debate the honest read — interest and investment both ways, tone, reciprocity, red flags — and converge on a <b>position-based approach: what to do and say next</b>. Your PDF lands in your inbox automatically. <b>$5 USD.</b> Not expert advice — AI Council advice.',
    safety: 'If the conversation involves threats or abuse, this tool is not the answer — contact local support services first.',
    bench: 'both', benchLine: 'The same council that runs our medical and legal checks — models scoring ~92% on medical licensing (MedQA) and 82–84% on legal reasoning (LegalBench) — pointed at your conversation. Still AI <b>opinions</b>: no professional stands behind it. Honest over flattering is the standing instruction.',
    compareTitle: 'What an honest read costs with humans',
    compareRows: [
      ['Communication coach / consultant, per session', '$100 – $400'],
      ['Negotiation advisor, per hour', '$200 – $500'],
      ['Your group chat', 'free — and biased in your favor'],
      ['RelationshipCheck AI Council Read &amp; Approach', '<b>$5 USD</b>'],
    ],
    comparePunch: 'People closest to you tell you what you want to hear. The council is instructed to tell you what the text actually says.',
    caseTypes: ['Romance — where does this stand?', 'Business / negotiation conversation', 'Boss or coworker exchange', 'Friend or family tension', 'Is this a scam / am I being played?', 'Other'],
    storyLabel: 'Paste the FULL conversation here — both sides, in order (pasted text reads best)',
    questionPh: 'e.g. "Full email thread with my landlord below — what’s my strongest next move?"',
    uploadLabel: 'Or attach exports — PDF chat exports read best; screenshots are stored for reference',
    tiers: false,
    faq: [
      ['How is this different from WomanCheck?', 'Same council, same $5, same honest read. WomanCheck is the romance-first door; RelationshipCheck is the door for everything — business, family, friends, and romance too.'],
      ['Is this expert advice?', 'No. It’s AI Council advice: multiple AI models debating the text you pasted, no human review before delivery, not therapy, coaching, or professional consulting.'],
      ['What do I get?', 'A PDF: the honest read, the dynamics with the specific lines that prove it, where it’s heading, and a concrete approach — what to say next and what to avoid.'],
    ],
  },
  {
    slug: 'alpha', product: 'alpha', brand: 'AlphaCheck',
    title: 'AlphaCheck — upload ALL your conversations with women; the AI Council shows you who you are | $100',
    h1: 'Who are you in text? Upload all your conversations — the AI Council will tell you straight.',
    lead: 'For men. Upload your conversations with <b>multiple women</b> — all of them, the wins and the ghostings. Independent AI models debate the <b>patterns in how you express yourself and carry yourself</b>: confidence vs neediness, pacing, reading interest, how you handle silence. Then the council hands you the honest picture and a <b>numbered game plan to up your dating game</b> — grounded in authenticity and respect, never scripts. Your PDF lands in your inbox automatically. <b>$100 USD.</b>',
    safety: '',
    bench: 'both', benchLine: 'The same council that runs our medical and legal checks — models scoring ~92% on medical licensing (MedQA) and 82–84% on legal reasoning (LegalBench) — running pattern analysis across your whole dating corpus. Still AI <b>opinions</b>: honest over flattering is the standing instruction, and it will not hand you manipulation tactics.',
    compareTitle: 'What this level of self-insight costs with humans',
    compareRows: [
      ['Dating coach program (multi-week)', '$1,500 – $8,000'],
      ['Image / communication consultant', '$500 – $2,500'],
      ['Therapist working through your patterns (10 sessions)', '$1,500 – $2,500'],
      ['Your friends’ analysis', 'free — and they haven’t read the texts'],
      ['AlphaCheck full-corpus pattern analysis', '<b>$100 USD</b>'],
    ],
    comparePunch: 'Nobody has ever read ALL your conversations side by side — including you. The patterns are only visible across the whole corpus.',
    caseTypes: ['Why do conversations die after a week?', 'Why do I get ghosted after the first date ask?', 'Am I coming on too strong / too weak?', 'General game audit — tell me everything', 'Other'],
    storyLabel: 'Paste your conversations with multiple women — label each one (e.g. "CONVO 1:", "CONVO 2:"), both sides, in order',
    questionPh: 'e.g. "8 conversations from the last 6 months attached — what pattern is killing me after the 2nd week?"',
    uploadLabel: 'Or upload chat exports — PDF exports read best (multiple files welcome)',
    tiers: false,
    faq: [
      ['Is this pickup-artist stuff?', 'No. The council is explicitly instructed to refuse manipulation scripts. What you get is pattern truth — how you actually come across in text — and upgrades grounded in confidence, authenticity, and respect. That IS the game.'],
      ['How honest is it?', 'The standing instruction is honest over flattering. If you come across needy, it says needy — with the quotes that prove it. That’s what you’re paying for.'],
      ['What about the women’s privacy?', 'Every model runs on AWS Bedrock under a signed HIPAA BAA, no outside model is contacted, and nothing you send is stored — it is handled in memory while the council reads YOUR patterns, then discarded. Never used for training.'],
    ],
  },
  {
    slug: 'stacy', product: 'stacy', brand: 'StacyCheck',
    title: 'StacyCheck — what your conversations say about you: problems, strengths, and your support system | $100',
    h1: 'What do your conversations say about you? The AI Council reads them all — and builds your support system.',
    lead: 'For women. Upload your conversations — <b>all the ones that matter</b>. Independent AI models each form their own view of <b>what the text says about you</b>, then debate each other to surface the <b>biggest relevant problems AND the genuinely good things</b> — with the quotes that prove both. From that, the council formulates <b>your support system: the reminders, boundaries, and habits that strengthen your weaknesses and support your positives</b>. Your PDF lands in your inbox automatically. <b>$100 USD.</b>',
    safety: 'If any of your conversations involve abuse, threats, or coercion, contact local support services — the council will flag it, but it is not the answer.',
    bench: 'both', benchLine: 'The same council that runs our medical and legal checks — models scoring ~92% on medical licensing (MedQA) and 82–84% on legal reasoning (LegalBench) — running pattern analysis across your conversations. Still AI <b>opinions</b>: the standing instruction is honest over flattering AND fair over harsh — your strengths get equal weight.',
    compareTitle: 'What this level of self-insight costs with humans',
    compareRows: [
      ['Therapist working through your patterns (10 sessions)', '$1,500 – $2,500'],
      ['Life / relationship coach program', '$1,000 – $5,000'],
      ['Your group chat’s take', 'free — and biased in your favor'],
      ['StacyCheck full-corpus pattern analysis', '<b>$100 USD</b>'],
    ],
    comparePunch: 'The patterns — what you tolerate, what you give, what you deserve — only show up when someone reads everything side by side. The council reads everything.',
    caseTypes: ['Why do I keep attracting the same type?', 'Am I giving too much / settling?', 'What are my actual strengths in how I connect?', 'Full audit — problems, strengths, support system', 'Other'],
    storyLabel: 'Paste your conversations — label each one (e.g. "CONVO 1:", "CONVO 2:"), both sides, in order',
    questionPh: 'e.g. "6 conversations attached — what do they say about me, and what should my support system look like?"',
    uploadLabel: 'Or upload chat exports — PDF exports read best (multiple files welcome)',
    tiers: false,
    faq: [
      ['Will it just criticize me?', 'No — by instruction, the good things get equal weight. You get the biggest relevant problems AND your genuine strengths, each with quotes, and a support system built from both.'],
      ['What is a “support system” here?', 'A numbered list you keep: the reminders that protect your weak spots (e.g. boundaries you drop under charm), and the habits that amplify what you already do well.'],
      ['Privacy?', 'Every model runs on AWS Bedrock under a signed HIPAA BAA, no outside model is contacted, and nothing you send is stored — handled in memory, then discarded once your PDF is sent. Never reviewed by a human, never used for training.'],
    ],
  },
  {
    slug: 'usury', product: 'usury', brand: 'UsuryCheck',
    title: 'UsuryCheck — how much are your loans, cards, and financing really costing you? | AI Wealth Audit & Opinion',
    h1: 'How much are you REALLY paying to borrow? Upload your statements — the AI Council finds every dollar, then names the cheaper option.',
    lead: 'Send your credit-card, bank, loan, and lease statement PDFs (12+ months is best). Every transaction is parsed and totaled deterministically — then independent AI models debate your money: the <b>borrowing ledger</b> (what ALL your loans, cards, leases, financing, and bank fees actually cost you per year), and for each cost the <b>better option</b> — the cheap reliable used car instead of the financed one, consolidation instead of 19.99% revolving, no-fee banking, cheaper equivalents for what you overpay. Plus your spending habits, the <b>things to immediately stop</b> (each with $/month recovered), the <b>guards to install</b>, and what fixing it is worth compounded over 1/5/10 years. The consensus <b>AI Wealth Audit PDF lands in your inbox automatically</b>.',
    safety: '',
    bench: 'both', benchLine: 'The same council that runs our medical and legal checks — models scoring ~92% on medical licensing (MedQA) and 82–84% on legal reasoning (LegalBench) — pointed at your money. Every dollar figure is computed deterministically from your statements before any AI sees them: the council debates the judgment, never the arithmetic. Still AI <b>opinions</b> — not financial, tax, or investment advice.',
    compareTitle: 'What the same look costs with humans',
    compareRows: [
      ['Fee-only financial planner, comprehensive plan', '$2,500 – $7,500'],
      ['Accountant engagement to review a year of spending', '$500 – $2,000'],
      ['Wealth management', '~1% of your assets, every year, forever'],
      ['Budgeting apps (read your balance, debate nothing)', '$0 – $20 / month'],
      ['An up-to-18-model debated wealth audit of every transaction', '<b>from $25</b>'],
    ],
    comparePunch: 'The bank charged you interest to lend you your own money back. Find out exactly how much.',
    caseTypes: ['Full borrowing audit — all loans, cards, leases, financing', 'Credit-card bleed only', 'Car: lease/financing vs a cheap used one', 'Business + personal mixed spending', 'Subscriptions & recurring purge', 'Debt exit plan'],
    storyLabel: 'Context the council should know — income, loans and their rates, car situation, goals (optional)',
    questionPh: 'e.g. "Between my car loan, two cards, and the line of credit — what am I really paying to borrow, and what are my cheaper options?"',
    uploadLabel: 'Attach statement PDFs — credit cards, bank accounts, loans, leases, as many months as you have',
    tiers: true,
    faq: [
      ['How do you read my statements?', 'Every transaction is extracted and totaled deterministically before any AI opines — the borrowing ledger, recurring charges, category rollups, and anomalies are computed, not guessed. The council then debates what it means and what the cheaper options are. No AI is allowed to invent a number from your life; market-rate alternatives are labeled estimates.'],
      ['What are "better options"?', 'For each major cost the council names the concrete cheaper substitute with its estimated saving: a cheap reliable used car bought cash instead of the financed or leased one, moving a 19.99% revolving balance to a consolidation loan at posted rates, a no-fee bank account, re-shopped insurance, cheaper equivalents for services you overpay. Real substitutions, not "spend less" platitudes.'],
      ['Is my banking data safe?', 'Same as every AI Council product: your case is sent only to AWS Bedrock models under a signed HIPAA BAA, held in memory, no outside model contacted, nothing stored, never used for training. Once your PDF is delivered, every copy of your data is discarded.'],
      ['Is this financial advice?', 'No. 100% AI, no human review before delivery, informational only. Bring the audit to your accountant or a fee-only planner — it makes their hour cheaper too.'],
    ],
  },
  {
    slug: 'canada', product: 'canada', brand: 'CanadaCheck',
    title: 'CanadaCheck — should you leave Canada, and where to? | AI Council Opinion',
    h1: 'Before you rage-quit Canada — ask the AI Council where you’d actually be better off.',
    lead: 'Tell the council your real situation: what you like, your budget, profession, citizenships, languages, family — and optionally attach payslips or statements so it works from <b>your real numbers, not the published averages</b>. Independent AI models debate your case: your personal inflation vs the official CPI, your net purchasing power here vs realistic destinations, the <b>ranked shortlist of where YOU could actually go</b> (visa paths open to your passports and profession, healthcare, taxes, lifestyle), what leaving costs you — and the honest stay-and-optimize counterfactual. The consensus <b>AI Opinion PDF lands in your inbox automatically</b>: stay, go, or go-if.',
    safety: '',
    bench: 'both', benchLine: 'The same council that runs our medical and legal checks — models scoring ~92% on medical licensing (MedQA) and 82–84% on legal reasoning (LegalBench) — pointed at the biggest financial decision you’ll ever make: which country to live in. Cost, tax, visa, and healthcare claims are grounded in named published sources, and approximations are labeled. Still AI <b>opinions</b> — not immigration, tax, or financial advice.',
    compareTitle: 'What the same answer costs with humans',
    compareRows: [
      ['Immigration consultant, initial assessment (one country)', '$150 – $500'],
      ['Cross-border tax planning engagement', '$2,500 – $10,000'],
      ['Relocation consultant, full service', '$5,000+'],
      ['Finding out the hard way (one exploratory move)', '$10,000 – $50,000'],
      ['An up-to-18-model debated stay-or-go opinion with ranked destinations', '<b>from $25</b>'],
    ],
    comparePunch: 'Cheaper than one month of the rent increase you’re complaining about.',
    caseTypes: ['Should I leave Canada — full assessment', 'Where to — destination shortlist for my profile', 'My real inflation vs the published numbers', 'Taking my job or practice abroad', 'Family relocation (kids, schools, healthcare)', 'Stay and optimize instead'],
    storyLabel: 'Your situation — what you like, budget, profession, citizenships, languages, family (the more, the sharper)',
    questionPh: 'e.g. "Nurse, 2 kids, $95k household, hate winters, EU passport through my mother — should we leave Ontario, and where?"',
    uploadLabel: 'Attach anything useful — payslips, statements, rent/mortgage docs (optional)',
    tiers: true,
    faq: [
      ['Is this immigration advice?', 'No — it is a debated, evidence-grounded opinion with a verify-before-you-move plan that names exactly what to confirm with official sources, an immigration consultant, and a cross-border tax accountant before any irreversible step.'],
      ['How does it know what countries cost?', 'The council grounds cost, tax, visa, and healthcare claims in named published data (official immigration pages, cost-of-living datasets, tax tables) and labels every approximation as one. If you attach your real statements, it audits YOUR numbers instead of averages.'],
      ['Can it tell me to stay?', 'Yes — the opinion honestly grades the case for leaving, and "stay and optimize" is a real outcome: sometimes fixing your Canadian setup beats every destination on your own facts.'],
      ['What do I get?', 'The straight answer (stay, go, or go-if), your real numbers vs Canada, the ranked destination shortlist with visa path and cost evidence per option, your 5-year picture both ways, and the numbered verify-first plan — as one plain-language PDF.'],
    ],
  },
  {
    slug: 'random', product: 'random', brand: 'RandomCheck',
    title: 'RandomCheck — ask the AI Council anything, $5 | AI Opinion & Discussion',
    h1: 'Any question. $5. The AI Council debates it and sends you its opinion.',
    lead: 'Ask the council <b>any question — any topic, kept legal</b>. Independent AI models take positions, critique each other, and a chair writes the consensus: the short answer, the analysis, where they disagreed, and how confident they are. Your <b>AI Opinion PDF lands in your inbox automatically</b>. Attach documents if your question has them.',
    safety: '',
    bench: 'both', benchLine: 'The same council that runs our medical and legal checks — models scoring ~92% on medical licensing (MedQA) and 82–84% on legal reasoning (LegalBench) — pointed at <b>your</b> question. Still an AI <b>opinion</b>: not legal, medical, financial, or any professional advice. Illegal or harmful asks are refused.',
    compareTitle: 'What an hour of “just asking someone” costs',
    compareRows: [
      ['A human expert panel convened on one question (consulting)', '$5,000 – $50,000'],
      ['A professional’s hour (lawyer, MD, consultant)', '$150 – $500'],
      ['A debated, written, multi-AI opinion with citations', '<b>$5</b>'],
    ],
    comparePunch: 'Five dollars, one question, a real debate — not one chatbot’s first guess.',
    caseTypes: ['Decision I’m weighing', 'Interpret a document (attached)', 'Health / lifestyle (educational)', 'Money / purchase / negotiation', 'Settle an argument', 'Anything else (legal topics only)'],
    storyLabel: 'Context the council should know (optional)',
    questionPh: 'Ask the council anything — e.g. "Should I fix my 2008 car’s transmission for $3,800 or put it toward a newer one? Details attached."',
    uploadLabel: 'Attach documents if useful (multiple PDFs welcome — optional)',
    tiers: false,
    faq: [
      ['Really anything?', 'Any legal topic, yes. Questions seeking help with illegal or harmful activity are refused — that part of the answer will say so plainly.'],
      ['What do I get for $5?', 'The full council treatment: independent openings, a debate round where the models critique each other, and a chaired consensus PDF — short answer, analysis, confidence, and what would sharpen the answer.'],
      ['Is this professional advice?', 'No. 100% AI, no human review before delivery, informational only.'],
    ],
  },
];

const esc = s => String(s).replace(/&(?![a-z#]+;)/g, '&amp;');

function benchSection(p) {
  const cols = p.bench === 'med' ? ['med'] : p.bench === 'law' ? ['law'] : ['med', 'law'];
  const head = { med: 'Medicine — MedQA (USMLE-style)', law: 'Law — LegalBench (legal reasoning)' };
  const srcLink = (s) => `<a class="src" href="${s.url}" target="_blank" rel="noopener">${s.src} &#8599;</a>`;
  // Vertical bars, humans and AI side by side in one ranking — human reference bars in amber.
  const charts = cols.map(c => {
    const entries = [
      ...HUMANS[c].map(h => ({ human: true, name: h.label, sub: 'human reference', pct: h.pct, disp: h.disp, url: h.url, src: h.src })),
      ...MODELS.filter(m => m[c] && typeof m[c].pct === 'number')
        .map(m => ({ human: false, name: m.name, sub: `${m.vendor}${m.role ? ' · ' + m.role : ''}`, pct: m[c].pct, disp: m[c].pct + '%', url: m[c].url, src: m[c].src, warn: m[c].warn })),
    ].sort((a, b) => b.pct - a.pct);
    const colsHtml = entries.map(e => `
      <div class="vcol${e.human ? ' human' : ''}">
        <div class="varea"><span class="vval">${e.disp}</span><i class="vbar" style="height:${Math.max(3, Math.min(100, e.pct))}%"></i></div>
        <div class="vname"><b>${e.name}</b><span>${e.sub}</span>${e.warn ? `<span class="vwarn">${e.warn}</span>` : ''}${srcLink(e)}</div>
      </div>`).join('');
    const missing = MODELS.filter(m => !m[c] || typeof m[c].pct !== 'number').map(m => {
      const s = m[c];
      return `<b>${m.name}</b> (${m.vendor}) — ${s && s.sib ? `${s.sib} ${srcLink(s)}` : 'no published score for this exact model'}`;
    }).join(' &middot; ');
    return `
    <h3 class="vhead">${head[c]} <span class="vkey"><i class="k hum"></i> human &nbsp;&nbsp; <i class="k ai"></i> AI</span></h3>
    <div class="benchwrap"><div class="vchart">${colsHtml}</div></div>
    ${missing ? `<p class="vmiss">Not charted: ${missing}</p>` : ''}`;
  }).join('');
  return `
<section class="dark" id="bench">
  <div class="wrap">
    <span class="eyebrow" style="color:#F0C99A">These are opinions — here are the scores behind them</span>
    <h2 style="color:#fff">The AI Council vs humans, benchmarked — every number links to its source</h2>
    <p class="benchline">${p.benchLine}</p>
    ${charts}
    ${p.tiers ? `<p class="benchprice">2 models — $25 &nbsp;·&nbsp; 5 — $49 &nbsp;·&nbsp; 10 — $99 &nbsp;·&nbsp; 12 — $249 &nbsp;·&nbsp; 15 — $499 &nbsp;·&nbsp; 18 (Maximum Council) — $999. Pick the council size below.</p>` : `<p class="benchprice">RandomCheck runs the live council seats on every $5 question.</p>`}
    <div class="panelnote"><b>What "2 / 5 / 10 / 12 / 15 / 18" means.</b> Each number is that many <b>distinct AI models</b> debating your case — different models from different vendors, never one model re-run. Councils are seated from a roster of <b>18 production AI models spanning 10 labs</b>: a smaller council takes the strongest, most vendor-diverse seats; the <b>18-model Maximum Council seats them all</b>. Every seat opens independently, the models critique each other, and <b>Claude Opus 4.1 chairs</b> the consensus.
      <div class="roster">${ROSTER.map(m => `<span class="chip"><b>${m.name}</b> · ${m.vendor}${m.reasoning ? ' · reasoning' : ''}</span>`).join('')}</div>
      <span class="rostfoot">10 vendors — Anthropic · Amazon · Meta · Mistral · DeepSeek · Qwen · Google · OpenAI · Z.AI · Writer (plus a 19th spare seat, Amazon Nova Micro). Only models with an independently published MedQA/LegalBench score are charted above — no score is invented for the rest.</span>
    </div>
    <p class="benchsrc">Independent published evals of the exact model versions where available — siblings labeled as such, no score invented, re-verified 2026-07-03. Official benchmarks: <a href="https://arxiv.org/abs/2009.13081" target="_blank" rel="noopener">MedQA paper</a> &middot; <a href="https://github.com/jind11/MedQA" target="_blank" rel="noopener">MedQA data</a> &middot; <a href="https://hazyresearch.stanford.edu/legalbench/" target="_blank" rel="noopener">LegalBench</a> &middot; <a href="https://arxiv.org/abs/2308.11462" target="_blank" rel="noopener">LegalBench paper</a>. Independent leaderboards: <a href="${VALS_MEDQA}" target="_blank" rel="noopener">vals.ai MedQA</a> &middot; <a href="${VALS_LEGAL}" target="_blank" rel="noopener">vals.ai LegalBench</a> &middot; <a href="${HELM_LITE}" target="_blank" rel="noopener">Stanford HELM</a> &middot; <a href="https://www.ncbex.org/exams/mbe" target="_blank" rel="noopener">NCBE MBE</a>. Scores move as models ship.</p>
  </div>
</section>`;
}

function compareSection(p) {
  const rows = p.compareRows.map(r => `<tr><td>${r[0]}</td><td class="amt">${r[1]}</td></tr>`).join('');
  return `
<section>
  <div class="wrap">
    <span class="eyebrow">${p.compareTitle}</span>
    <table class="cmp"><tbody>${rows}</tbody></table>
    <p class="punch">${p.comparePunch}</p>
    <p class="punch" style="font-style:normal;font-size:.92rem;color:var(--muted)">Our system doesn't replace any of them — but it sure helps to educate you before you pay them.</p>
  </div>
</section>`;
}

function formSection(p) {
  const price = p.tiers ? 'from $25' : (p.product === 'alpha' || p.product === 'stacy') ? '$100 flat' : '$5 flat';
  const panel = p.tiers ? `
      <div class="fld"><label>Council size — distinct AI models</label>
        <select name="panel">
          <option value="2">2-model council — $25</option>
          <option value="5" selected>5-model council — $49</option>
          <option value="10">10-model council — $99</option>
          <option value="12">12-model council — $249</option>
          <option value="15">15-model council — $499</option>
          <option value="18">18-model Maximum Council — $999</option>
        </select>
      </div>` : '';
  return `
<section id="start">
  <div class="wrap">
    <span class="eyebrow">Start — ${price}</span>
    <h2>Put it to the council.</h2>
    <p class="lead" style="margin-bottom:1rem">Pay first, then you'll describe your situation, <b>tell the council your country and state/province</b>, and upload documents on the next page — because <b>we store nothing</b>, your details are only ever handled in memory while the council debates, then discarded. The opinion is grounded in <b>your</b> jurisdiction's laws and guidelines, never a default. <a href="/sample-${p.slug}.html" style="color:var(--navy);font-weight:700">See a sample report first &rarr;</a></p>
    <form id="intake">
      <input type="hidden" name="product" value="${p.product}">
      <div class="fld"><label>Email — your AI Opinion PDF arrives here</label><input type="email" name="email" required placeholder="you@email.com"></div>
      ${panel}
      <button class="btn" type="submit">Pay &amp; continue &rarr;</button>
      <p class="disc"><b>Fully automated:</b> pay &rarr; upload &rarr; the AI Council’s models run on AWS Bedrock under a signed HIPAA BAA &rarr; your PDF arrives by email, usually within the hour. 100% AI, never reviewed by any human being, never used for training, and <b>never stored</b> — every copy of what you send is discarded once the PDF is delivered. Informational only — not professional advice.</p>
    </form>
  </div>
</section>`;
}

function page(p) {
  const nav = NAV.map(n => `<a href="${n[0]}"${n[0] === '/' + p.slug ? ' class="on"' : ''}>${n[1]}</a>`).join('');
  const faq = p.faq.map(f => `<details><summary>${f[0]}</summary><p>${f[1]}</p></details>`).join('');
  const safety = p.safety ? `<div class="safety">${p.safety}</div>` : '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${p.title}</title>
<meta name="description" content="${p.h1} 100% AI-automated — the AI Council debates, your PDF arrives by email.">
<link href="https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=Lato:wght@400;700;900&display=swap" rel="stylesheet">
<style>
:root{--navy:#1E3A8A;--navy-ink:#152C6B;--gold:#B45309;--gold-2:#92400E;--gold-soft:#FEF3E7;--gold-line:#F0C99A;--bg:#F8FAFC;--ink:#0F172A;--muted:#64748B;--border:#CBD5E1;--border-soft:#E2E8F0;--green:#059669;--serif:'EB Garamond',Georgia,serif;--sans:'Lato',system-ui,sans-serif}
*{margin:0;padding:0;box-sizing:border-box}body{font-family:var(--sans);color:var(--ink);background:var(--bg);line-height:1.65}
h1,h2,h3{font-family:var(--serif);color:var(--navy);line-height:1.15;font-weight:600}
.wrap{max-width:880px;margin:0 auto;padding:0 24px}
.disclaimer-bar{background:#7F1D1D;color:#FEF2F2;text-align:center;padding:.55rem 1rem;font-size:.78rem;font-weight:900;letter-spacing:.06em;text-transform:uppercase}
nav.master{background:#0b0e12;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:2px 4px;padding:.6rem .8rem;font-size:.82rem;font-weight:700;font-family:'Courier New',monospace;letter-spacing:.02em}
nav.master a{color:#C7D2FE;text-decoration:none;padding:.35rem .7rem;border-radius:7px}
nav.master a:hover{color:#fff}
nav.master a.brand{color:#F0C99A;font-weight:900;letter-spacing:.1em}
nav.master a.hub{color:#fff;background:rgba(255,255,255,.12)}
nav.top{background:#fff;border-bottom:1px solid var(--border-soft);display:flex;flex-wrap:wrap;justify-content:center;gap:2px;padding:.6rem .8rem;font-size:.85rem;font-weight:700}
nav.top a{color:var(--muted);text-decoration:none;padding:.35rem .7rem;border-radius:7px}
nav.top a.on{color:var(--navy);background:var(--gold-soft)}
nav.top a.home{color:var(--gold-2)}
header.hero{background:#fff;border-bottom:1px solid var(--border-soft);padding:3rem 0 2.6rem}
.eyebrow{display:inline-block;font-weight:900;font-size:.72rem;letter-spacing:.14em;text-transform:uppercase;color:var(--gold);margin-bottom:.6rem}
header.hero h1{font-size:clamp(1.7rem,4.4vw,2.5rem);margin-bottom:.9rem;max-width:800px}
.lead{color:#334155;font-size:1.05rem;max-width:760px}
.cta{display:inline-block;margin-top:1.4rem;background:var(--navy);color:#fff;border-radius:10px;padding:.9rem 1.6rem;font-weight:900;text-decoration:none}
.safety{margin-top:1.2rem;background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;border-radius:10px;padding:.8rem 1.1rem;font-size:.9rem;max-width:760px}
section{padding:2.6rem 0;border-top:1px solid var(--border-soft)}
section.dark{background:linear-gradient(160deg,var(--navy),var(--navy-ink));color:#EEF2FF;border:none}
h2{font-size:1.6rem;margin-bottom:1rem}
.steps{display:grid;grid-template-columns:repeat(4,1fr);gap:.9rem;margin-top:1.2rem}
.step{background:#fff;border:1px solid var(--border-soft);border-radius:11px;padding:1rem}
.step .n{width:26px;height:26px;border-radius:7px;background:var(--navy);color:#fff;display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-weight:700;margin-bottom:.5rem}
.step h3{font-size:1rem;margin-bottom:.25rem}.step p{font-size:.85rem;color:var(--muted)}
.benchline{max-width:760px;font-size:.95rem;color:#C7D2FE;margin-bottom:1.1rem}
.benchwrap{overflow-x:auto;margin:.4rem 0 1rem}
.benchtbl{width:100%;min-width:640px;border-collapse:collapse;font-size:.9rem}
.benchtbl th{text-align:left;padding:.5rem .7rem;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:#F0C99A;border-bottom:1px solid rgba(255,255,255,.3)}
.benchtbl td{padding:.55rem .7rem;border-bottom:1px solid rgba(255,255,255,.12);vertical-align:top}
.benchtbl td b{font-size:.98rem}
.benchtbl td.na{color:#8B9CD9}
.vhead{color:#fff;margin:1.7rem 0 .5rem;font-size:1.02rem}
.vkey{font-size:.7rem;font-weight:600;color:#C7D2FE;margin-left:.8rem;letter-spacing:.04em}
.vkey .k{display:inline-block;width:10px;height:10px;border-radius:2px;vertical-align:-1px}
.vkey .k.hum{background:#F59E0B}.vkey .k.ai{background:#60A5FA}
.vchart{display:flex;gap:10px;align-items:stretch;min-width:720px;padding-top:6px}
.vcol{flex:1;min-width:76px;text-align:center}
.varea{height:180px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;border-bottom:1px solid rgba(255,255,255,.28)}
.vval{font-size:.8rem;font-weight:800;color:#fff;margin-bottom:4px}
.vbar{display:block;width:68%;max-width:44px;background:linear-gradient(180deg,#60A5FA,#2563EB);border-radius:6px 6px 0 0}
.vcol.human .vbar{background:linear-gradient(180deg,#FBBF24,#D97706)}
.vname{margin-top:8px;font-size:.66rem;line-height:1.3;color:#C7D2FE}
.vname b{display:block;color:#fff;font-size:.72rem}
.vname .src{display:block;margin-top:3px}
.vwarn{display:block;color:#FCA5A5;font-size:.62rem;margin-top:2px}
.vmiss{font-size:.72rem;color:#94A3B8;margin:.5rem 0 0}
.benchtbl .why{display:block;font-size:.74rem;color:#A5B4FC;font-weight:400;max-width:340px;line-height:1.4}
.benchtbl a.src{font-size:.74rem;color:#F0C99A;text-decoration:none;white-space:nowrap;margin-left:.35rem}
.benchtbl a.src:hover{text-decoration:underline}
.benchtbl tr.human td{background:rgba(240,201,154,.10)}
.benchtbl tr.human .why{color:#F0C99A}
.bmeter{height:6px;border-radius:4px;background:rgba(255,255,255,.14);margin-bottom:.3rem;max-width:220px}
.bmeter i{display:block;height:100%;border-radius:4px;background:#7FB0E9}
.bmeter i.hum{background:#F0C99A}
.benchprice{font-weight:900;color:#F0C99A}.benchsrc{font-size:.78rem;opacity:.75;margin-top:.8rem;max-width:860px}
.panelnote{margin-top:1rem;background:rgba(240,201,154,.10);border:1px solid rgba(240,201,154,.35);border-radius:10px;padding:.9rem 1.1rem;font-size:.85rem;line-height:1.55;color:#E6ECFF;max-width:860px}.panelnote b{color:#F0C99A}
.roster{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.85rem}
.chip{display:inline-block;font-size:.72rem;line-height:1.3;background:rgba(255,255,255,.06);border:1px solid rgba(240,201,154,.28);border-radius:999px;padding:.28rem .6rem;color:#DCE4FA}
.chip b{color:#fff;font-weight:800}
.rostfoot{display:block;margin-top:.7rem;font-size:.74rem;color:#C7D2FE}
.benchsrc a{color:#F0C99A}
table.cmp{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--border);border-radius:11px;overflow:hidden;margin-top:1rem}
table.cmp td{padding:.75rem 1rem;border-bottom:1px solid var(--border-soft);font-size:.95rem}
table.cmp tr:last-child td{border-bottom:none;background:var(--gold-soft);font-weight:700}
table.cmp td.amt{text-align:right;white-space:nowrap;font-weight:700;color:var(--navy)}
.punch{margin-top:.9rem;color:var(--gold-2);font-family:var(--serif);font-style:italic;font-size:1.08rem}
form#intake{background:#fff;border:1px solid var(--border);border-radius:14px;padding:1.6rem;margin-top:1.2rem}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:.9rem}
.fld{margin-bottom:.9rem}.fld label{display:block;font-weight:900;font-size:.74rem;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin-bottom:.3rem}
.fld input,.fld select,.fld textarea{width:100%;border:1px solid var(--border);border-radius:9px;padding:.65rem .8rem;font:inherit;background:var(--bg)}
.btn{background:var(--green);color:#fff;border:none;border-radius:10px;padding:.95rem 1.7rem;font:inherit;font-weight:900;cursor:pointer;font-size:1.02rem}
.disc{margin-top:1rem;font-size:.8rem;color:var(--muted)}
details{background:#fff;border:1px solid var(--border-soft);border-radius:10px;padding:.9rem 1.1rem;margin-bottom:.7rem}
summary{font-weight:700;cursor:pointer;color:var(--navy)}details p{margin-top:.6rem;color:#334155;font-size:.93rem}
footer{background:var(--navy-ink);color:#C7D2FE;padding:1.8rem 0;text-align:center;font-size:.85rem}
footer a{color:#F0C99A}
@media(max-width:720px){.steps{grid-template-columns:1fr 1fr}.grid2{grid-template-columns:1fr}}
</style></head><body>

<div class="disclaimer-bar">100% AI-automated service &middot; never reviewed by any human being &middot; never stored &middot; never used for training &middot; not professional advice</div>
<div style="background:#92400E;color:#FEF3E7;text-align:center;padding:.55rem 1rem;font-size:.82rem;font-weight:700;line-height:1.5">We're building this in the open, one piece at a time. <b>Paid reports are paused right now</b> while we finish a verification step with AWS &mdash; nothing is being charged. Sample reports and info are fully available. <a href="/status" style="color:#fff;text-decoration:underline;font-weight:900">See full status &amp; a note from the founder &rarr;</a></div>

<nav class="master">
  <a class="brand" href="https://instanthpi.ai">&#9666; INSTANTHPI</a>
  <a href="https://instanthpi.ai/network/">Healthcare Blockchain</a>
  <a class="hub" href="/">AI Council</a>
  <a href="https://instanthpi.ai/donations/">Donations</a>
  <a href="https://instanthpi.ai/courses/">Courses</a>
  <a href="https://instanthpi.ai/physicians/">For Physicians</a>
  <a href="https://instanthpi.ai/developers/">Developers</a>
  <a href="https://github.com/carlosfalai/free-universal-healthcare-ai">GitHub</a>
</nav>
<nav class="top">${nav}</nav>

<header class="hero"><div class="wrap">
  <span class="eyebrow">${p.brand} &middot; an AI Council product</span>
  <h1>${p.h1}</h1>
  <p class="lead">${p.lead}</p>
  ${safety}
  <a class="cta" href="#start">${p.tiers ? 'Ask the council — from $25' : (p.slug === 'alpha' || p.slug === 'stacy') ? 'Ask the council — $100' : 'Ask the council — $5'}</a>
  <a class="cta" style="background:transparent;color:var(--navy);border:2px solid var(--navy)" href="/sample-${p.slug}.html">See a sample report</a>
</div></header>

<section style="border-top:none">
  <div class="wrap">
    <span class="eyebrow">Fully automated — payment in, PDF out</span>
    <h2>How it works</h2>
    <div class="steps">
      <div class="step"><div class="n">1</div><h3>Pay</h3><p>Stripe checkout. ${p.tiers ? 'Pick your council size — $25 to $999.' : (p.product === 'alpha' || p.product === 'stacy') ? '$100 flat.' : '$5 flat.'}</p></div>
      <div class="step"><div class="n">2</div><h3>Ask &amp; upload</h3><p>On the next page: your question, your situation, and any PDFs. Held only in memory — never stored.</p></div>
      <div class="step"><div class="n">3</div><h3>The council debates</h3><p>On AWS Bedrock under a signed HIPAA BAA — no outside model is ever contacted. Independent AIs open, critique each other, a chair writes the consensus.</p></div>
      <div class="step"><div class="n">4</div><h3>Your PDF arrives</h3><p>The AI Opinion lands in your inbox automatically — usually within the hour. Then every copy of your data is gone.</p></div>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <span class="eyebrow">Security on this check</span>
    <h2>How ${p.brand} protects you</h2>
    <div class="steps" style="grid-template-columns:repeat(3,1fr)">
      <div class="step"><h3>Nothing is stored</h3><p>Your documents and details are handled only in memory while the council debates, then discarded the moment your PDF is sent. No database, no folder, nothing to leak. The only record kept is the delivery email itself — fingerprinted (SHA-256) so the report's authenticity can always be proven and forgeries disproven.</p></div>
      <div class="step"><h3>AI runs under a signed BAA</h3><p>Every AI model runs on AWS Bedrock under a signed Business Associate Agreement (BAA). No outside model is ever contacted; your case is sent only to those in-BAA models and is never stored.</p></div>
      <div class="step"><h3>Never used for training</h3><p>Your material produces your report and nothing else — it is never used to train models, ours or anyone's.</p></div>
      <div class="step"><h3>No human eyes</h3><p>100% automated end to end — never reviewed by any human being.</p></div>
      <div class="step"><h3>Payments by Stripe</h3><p>Card data goes to Stripe's hosted checkout and never touches our servers.</p></div>
      <div class="step"><h3>Encrypted in transit</h3><p>Everything you send travels over TLS-encrypted connections.</p></div>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <span class="eyebrow">Our brand is security</span>
    <h2>Access to anonymity, security, and AI Councils.</h2>
    <p class="lead" style="font-size:.98rem">The purpose of the AI Council is to throw complex topics and discussions into <b>debate between independent, integrated AI models and LLMs</b> — positions, critique, consensus — and hand you the result, while protecting your <b>security, confidentiality, and anonymity</b>: every AI model runs on AWS Bedrock under a signed HIPAA Business Associate Agreement (BAA), no outside model is ever contacted, and <b>nothing you send is ever stored</b> — it is held in memory only while the council debates, then discarded. Every AI Council product is 100% automated, <b>never reviewed by any human being</b>, and <b>never used for training</b>, ours or anyone's.</p>
  </div>
</section>

${benchSection(p)}
${compareSection(p)}
${formSection(p)}

<section>
  <div class="wrap">
    <span class="eyebrow">Straight answers</span>
    <h2>FAQ</h2>
    ${faq}
  </div>
</section>

<footer><div class="wrap">
  ${p.brand} &middot; an AI Council product by <a href="https://instanthpi.ai">InstantHPI</a> &middot; every purchase finances the <a href="https://instanthpi.ai/network/">Healthcare Blockchain</a> — free, verified healthcare AI for everyone &middot; <b>your case never enters the blockchain and is never seen by a physician — only the purchase price finances it</b> &middot; the only remnant is a SHA-256 fingerprint of the delivery email, kept so authenticity can always be proven &middot; 100% AI-automated, never reviewed by any human being — your report is delivered to you alone and no human receives a copy &middot; not professional advice &middot; questions: <a href="mailto:info@instanthpi.ai">info@instanthpi.ai</a> &middot; processing runs on AWS servers in the United States; nothing is stored &middot; Privacy Officer / Responsable de la protection des renseignements personnels (Loi 25): Carlos Faviel Font — <a href="mailto:info@instanthpi.ai">info@instanthpi.ai</a>
</div></footer>

<script>
(function(){
  var f=document.getElementById('intake');
  f.addEventListener('submit',async function(e){
    e.preventDefault();
    var btn=f.querySelector('.btn');btn.disabled=true;btn.textContent='Preparing checkout…';
    var fd=new FormData(f),body={};fd.forEach(function(v,k){body[k]=v;});
    try{
      var r=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      var j=await r.json();
      if(j.ok&&j.url){location.href=j.url;return;}
      alert(j.error||'Something went wrong — try again.');
    }catch(err){alert('Network error — try again.');}
    btn.disabled=false;btn.textContent='Pay & continue →';
  });
})();
</script>
</body></html>`;
}

for (const p of PRODUCTS) {
  const out = path.join(__dirname, p.slug + '.html');
  fs.writeFileSync(out, page(p));
  console.log('wrote', out);
}
console.log('done — pages:', PRODUCTS.map(p => '/' + p.slug).join(' '));
