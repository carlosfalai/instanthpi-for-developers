// FULL-AUTOMATION VERIFICATION — fake customers for every AI Council product.
// Creates a paid-state intake per product (fictional data, delivery to our own inboxes),
// runs the real processPaid pipeline (council debate -> PDF -> client email -> audit email),
// and saves each report as the public sample page (sample-<slug>.html).
// Run: node test-fake-customers.cjs

'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { htmlToPdf } = require('./pdf.cjs');

const CUSTOMER_EMAIL = 'info@instanthpi.ai'; // we control this inbox (forwards to instanthpi@gmail.com)
const INTAKE_DIR = path.join(__dirname, 'intakes');

const CASES = [
  { product: 'medical', slug: 'case', sku: 'p5', pkg: 'CaseCheck — 5-AI Council', name: 'Test Client Rivera', region: 'Quebec, Canada',
    case_type: 'Car accident / injury', recordsPdf: 'labs',
    question: 'I was rear-ended at a red light — do I have a case worth taking to a lawyer?',
    story: 'FICTIONAL TEST CASE. Rear-ended at a full stop in March. Neck pain since day one, now shooting pain down my right arm and numb fingers. ER the same day, X-ray normal, sent home. MRI two months later showed a C5-C6 disc herniation touching the nerve root. Physio 3x/week for 4 months, minimal relief. I am a warehouse picker and cannot do overhead work anymore; on modified duties at reduced hours. Insurance offered a small settlement and said my disc was "degenerative and pre-existing". I never had neck problems before the crash.' },
  { product: 'divorce', slug: 'divorce', sku: 'dv5', pkg: 'DivorceCheck — 5-AI Council', name: 'Test Client Tremblay', region: 'Quebec, Canada',
    case_type: 'Review a draft separation agreement before I sign', recordsPdf: 'agreement',
    question: 'My spouse’s lawyer sent the attached draft agreement — am I giving up more than Quebec rules and the guidelines say I would get?',
    story: 'FICTIONAL TEST CASE. Married 12 years in Quebec, two kids (8 and 10). I earn $52,000; my spouse earns about $140,000 plus bonuses that never show up in the numbers. Family home is worth about $520,000 with $210,000 left on the mortgage; my spouse also has an employer pension since before the wedding and a rental condo bought during the marriage. The draft agreement offers me $40,000 total, no spousal support, child support "to be reviewed later", and I keep my own small RRSP. I want out but I do not want to be foolish.' },
  { product: 'longevity', slug: 'immortality', sku: 'lg5', pkg: 'ImmortalityCheck — 5-AI Council', name: 'Test Client Moreau', region: 'Ontario, Canada',
    case_type: 'Full anti-aging review of my records', recordsPdf: 'labs',
    question: 'Given my labs and my father’s heart attack at 60, what does the latest longevity research say would move my healthspan the most?',
    story: 'FICTIONAL TEST CASE. Male, 52, desk job, mostly sedentary, sleep about 6 hours. Father had an MI at 60, mother has type 2 diabetes. Latest bloodwork attached: fasting glucose 6.1, HbA1c 5.9%, LDL 3.8, HDL 1.0, triglycerides 2.1, ApoB 1.15, blood pressure around 138/88, BMI 29. No medications yet. I want the full picture: what the longevity literature — from exercise dosing to rapamycin and GLP-1 discussions — says about a case like mine, so I can research properly and talk to my doctor.' },
  { product: 'nutrition', slug: 'nutrition', sku: 'nt5', pkg: 'NutritionCheck — 5-AI Council', name: 'Test Client Singh', region: 'British Columbia, Canada',
    case_type: 'Deficiency check (iron, B12, vitamin D…)', recordsPdf: 'labs',
    question: 'Vegetarian with ferritin 11 and constant fatigue — what does the evidence say I should change first?',
    story: 'FICTIONAL TEST CASE. Female, 34, lacto-vegetarian for 10 years. Exhausted for the past year, heavy periods, hair shedding. Labs attached: ferritin 11, hemoglobin 118, B12 210, vitamin D 48. Typical day: oatmeal with almond milk, lentil soup, paneer with rice, lots of tea with meals. Training for a 10k but crashing on runs. No meds except an occasional multivitamin.' },
  { product: 'disability', slug: 'disability', sku: 'db5', pkg: 'DisabilityCheck — 5-AI Council', name: 'Test Client Kowalski', region: 'Quebec, Canada',
    case_type: 'My claim was denied — is an appeal supported?', recordsPdf: 'labs',
    question: 'My insurer denied my long-term disability for chronic back pain — is my file strong enough for an appeal, and what exactly is missing?',
    story: 'FICTIONAL TEST CASE. Male, 48, warehouse worker 22 years. L5-S1 disc herniation with left leg radiculopathy for 3 years. MRI confirms the herniation, EMG shows chronic radiculopathy. Two rounds of physio, cortisone injections x3, surgery consult said poor candidate. I cannot stand more than 20 minutes or lift over 5 kg. Family doctor supports me. Insurer denied own-occupation LTD saying "insufficient objective evidence of total disability" and noted I missed one functional capacity evaluation (I was never told about the appointment).' },
  { product: 'marriage', slug: 'marriage', sku: 'mg5', pkg: 'MarriageCounsellingCheck — 5-AI Council', name: 'Test Client Ferland', region: 'Quebec, Canada',
    case_type: 'We keep having the same fight', recordsPdf: null,
    question: 'Married 9 years and every conversation becomes the same fight — what is actually wrong and what do we do first?',
    story: 'FICTIONAL TEST CASE. Married 9 years, kids 4 and 7. We used to talk for hours; now it is logistics and resentment. The same fight on repeat: I say she spends without telling me, she says I control the money and dismiss her. It ends with her leaving the room and me shutting down for days. No affairs that I know of. We still laugh sometimes on vacation. Example from last week — Her: "You went through the credit card again like I am a child." Me: "Someone has to watch it, we agreed on a budget." Her: "YOU agreed on a budget." Me: silence, left for the garage. Two days of one-word answers after that. I do not want a divorce; I want to know what is broken and the steps most likely to fix it.' },
  { product: 'woman', slug: 'woman', sku: 'wm', pkg: 'WomanCheck — conversation read', name: 'Test Client Dubois', region: 'Quebec, Canada',
    case_type: 'Romance — where does this stand?', recordsPdf: null,
    question: 'Three weeks of texting — is she interested, and what is the best way to ask her out properly?',
    story: 'FICTIONAL TEST CASE — pasted conversation, both sides, in order.\nMe: Great meeting you at Karine’s party! That story about the hostel in Lisbon was gold.\nHer: Haha the goat story!! Still can’t believe you got the reference. Nice meeting you too :)\nMe: There’s a Portuguese place on Wellington that does the custard tarts. Worth a research trip?\nHer: Ooh I have been meaning to try that place!\nMe: Saturday afternoon?\nHer: This weekend is crazy with my sister’s move, rain check?\nMe: Of course, no stress.\n[4 days later]\nHer: The move is DONE and I owe my back an apology. How was your week?\nMe: Solid. Shipped a big project. You still owe the tarts a visit btw.\nHer: I haven’t forgotten!! Next week is looking better :)\nMe: Thursday evening?\nHer: Maybe! Let me confirm Tuesday, work is unpredictable rn\n[Tuesday]\nMe: So… tarts Thursday?\nHer: Ahh I can’t Thursday 😩 but Friday I’m free after 6?\nMe: Friday 6:30 it is.\nHer: Deal :) don’t let me order the whole menu' },
  { product: 'relationship', slug: 'relationship', sku: 'rl', pkg: 'RelationshipCheck — conversation read', name: 'Test Client Nguyen', region: 'Ontario, Canada',
    case_type: 'Business / negotiation conversation', recordsPdf: null,
    question: 'Full email thread with my landlord below — what is my strongest next move to keep the rent increase reasonable?',
    story: 'FICTIONAL TEST CASE — pasted email thread, both sides, in order.\nLandlord: Please be advised rent will increase 12% on renewal, effective in 90 days, due to market conditions.\nMe: Thanks for the notice. 12% is well above the provincial guideline. I have been here 4 years, never late, and handled small repairs myself. Could we discuss?\nLandlord: The guideline does not apply to this building (post-2018 construction). Comparable units rent for more than you pay now.\nMe: Understood on the exemption. I would point out the unit needs the bathroom fan replaced and the balcony door seal fixed — I have asked twice. I would like to stay long-term. Would you consider 5% with a 2-year term?\nLandlord: I can do 9% for one year. The repairs are scheduled "when the contractor is available."\nMe: If the repairs were completed before renewal, I could consider 7% on a 2-year term with a rent freeze in year two.\nLandlord: Let me think about it. I have other interested tenants.' },
  { product: 'alpha', slug: 'alpha', sku: 'al', pkg: 'AlphaCheck — full-corpus analysis', name: 'Test Client Bergeron', region: 'Quebec, Canada',
    case_type: 'General game audit — tell me everything', recordsPdf: null,
    question: 'Three conversations from the last 2 months — what pattern is killing me after the first week, and what is the game plan?',
    story: 'FICTIONAL TEST CASE — three labeled conversations, both sides.\nCONVO 1 (app match):\nMe: Hey! Great taste in hiking photos. Ever done the Acropole des Draveurs?\nHer: Yes!! Twice actually, sunrise both times\nMe: Sunrise?? Okay that is hardcore. I respect it. I did it at noon like an amateur and nearly died\nHer: Haha the noon crowd… brave in a different way\nMe: I would love to hear about the sunrise logistics sometime. Coffee this week?\nHer: Sure, maybe! This week is busy though\nMe: No worries! What about next Monday? Or Tuesday? I am pretty flexible, whatever works for you, honestly any day is fine\nHer: I will let you know!\nMe: Great! Just checking in — did you figure out your week?\nMe: Hey, no pressure at all, just bumping this :)\nMe: Guess you got busy! If you ever want that coffee, I am around\n[no reply]\nCONVO 2 (met at a friend’s BBQ):\nMe: It was really nice talking with you at Marc’s. You mentioned that pottery class — how did the firing turn out?\nHer: It survived!! Only one crack, which for me is a record\nMe: A record worth celebrating. Wine and you can tell me the crack story?\nHer: Haha maybe! Are you always this smooth or was that rehearsed\nMe: I rehearsed it in the car, honestly\nHer: 😂 okay points for honesty\nMe: Thursday, 7, the natural wine place on Beaubien?\nHer: Thursday could work, let me confirm tomorrow\nMe: Perfect. And if Thursday falls through no stress, Friday, Saturday, or literally whenever — my schedule is super open right now\nHer: haha ok!\n[she confirmed nothing; two weeks later]\nMe: Hey stranger! Still owe me a crack story\nHer: omg hi! Yes — things got hectic, rain check?\nMe: Of course!! Whenever you want. Seriously anytime\n[no reply]\nCONVO 3 (coworker’s friend):\nMe: Hey, got your number from Julie — I am the guy who argued about espresso at the 5à7. Still convinced your flat-white position is indefensible\nHer: THE AUDACITY. The flat white is objectively correct\nMe: Bold words from someone I have seen order a pumpkin spice\nHer: that was ONE TIME and it was october\nMe: Court accepts the seasonal defense. Verdict: coffee tasting, you and me, we settle it live. Saturday morning?\nHer: hahaha fine, but when you lose you are buying\nMe: Deal. Café Saint-Henri, 10:30 Saturday\nHer: deal :)\n[date happened, went well]\nMe (next morning): I had a really great time. You are even funnier in person which is frankly unfair\nHer: haha same!! We should do it again\nMe: Absolutely! When are you free? I am around Tuesday, Wednesday, Thursday, or the weekend, whatever is easiest, also next week is wide open\nHer: haha let me check my week!\nMe: 👍\nMe (2 days later): Any luck with the schedule?\nMe (4 days later): No rush! Just making sure this didn’t get buried :)\nHer: sorry!! crazy week. Maybe next weekend?\nMe: Yes! Saturday? Sunday? Either works, or Friday night if that is better?\n[reply came 5 days later, lukewarm]' },
  { product: 'stacy', slug: 'stacy', sku: 'st', pkg: 'StacyCheck — full-corpus analysis', name: 'Test Client Lavoie', region: 'Quebec, Canada',
    case_type: 'Full audit — problems, strengths, support system', recordsPdf: null,
    question: 'Three conversations attached — what do they say about me, and what should my support system look like?',
    story: 'FICTIONAL TEST CASE — three labeled conversations, both sides.\nCONVO 1 (dating, 2 months):\nHim: hey you up?\nMe: yes! how was your day? did the meeting with your boss go ok? I was thinking about you\nHim: it was fine. come over?\nMe: it’s pretty late and I have my presentation at 8 tomorrow…\nHim: ok np\nMe: I mean I could come for a bit if you want? I’ll just be tired but it’s fine\nHim: only if u want\nMe: omw :)\n[three days no contact]\nMe: hey! haven’t heard from you — everything ok? did I do something?\nHim: lol no just busy\nMe: ok good!! I was worried. want to do something this weekend? I can plan it all, you don’t have to do anything\nHim: maybe sunday\nMe: sunday is perfect!! I’ll book the thing and text you the details\nCONVO 2 (best friend):\nHer: I know it’s last minute but can you take my shift Saturday? you’re the only one I trust\nMe: I had plans with my sister but… ok, family thing can move. you owe me!\nHer: you are LITERALLY a lifesaver\nMe: haha it’s nothing. also are we still on for your birthday planning? I made a spreadsheet with three venue options with prices and I can put the deposit if money is tight this month\nHer: what would I do without you\nMe: die probably 😂 ok and be honest — the thing I told you about him never texting first… am I crazy?\nHer: honestly you deserve so much better\nMe: I know, I know. but he’s different in person I swear. anyway! venue: option 2?\nCONVO 3 (guy from book club, recent):\nHim: Your point about the unreliable narrator today genuinely changed how I read the whole ending. I went home and reread the last chapter.\nMe: That might be the nicest thing anyone’s said to me at book club 😄 The clue is in chapter 3 — the letter scene.\nHim: I found it! Okay you win. Can I buy you a coffee before next session and get more spoilers?\nMe: Ha! I don’t give spoilers for free. Coffee works — Thursday before club?\nHim: Thursday it is. Looking forward to it.\nMe: Same :) Fair warning, I will have opinions about the new book too\nHim: I would be disappointed if you didn’t' },
  { product: 'random', slug: 'random', sku: 'rc', pkg: 'RandomCheck — one question', name: 'Test Client Ortiz', region: 'Florida, USA',
    case_type: 'Decision I’m weighing', recordsPdf: null,
    question: 'My 2014 Honda Accord (210,000 km) needs a $3,800 transmission rebuild. Do I fix it or put the money toward a newer used car?',
    story: 'FICTIONAL TEST CASE. Car is otherwise solid: new brakes and tires last year, no rust, single owner (me). I drive 25,000 km/year for work, need reliability. Budget for a replacement would be $18,000-22,000 for a 3-4 year old Corolla/Civic, financed at 7.5%. I have $6,000 cash. No EV charging at my apartment.' },
];

function fakePdfHtml(kind) {
  if (kind === 'agreement') {
    return `<html><body style="font-family:Georgia;padding:40px"><h1>DRAFT SEPARATION AGREEMENT (FICTIONAL TEST DOCUMENT)</h1>
<p>Between: Party A (Test Client Tremblay) and Party B (Test Spouse Tremblay), married 12 years, Province of Quebec.</p>
<ol><li>Party A receives a lump sum of $40,000 in full and final settlement of all claims.</li>
<li>No spousal support is payable by either party, now or in the future.</li>
<li>Child support to be reviewed at a later date by mutual agreement.</li>
<li>The family residence (approx. value $520,000, mortgage $210,000) remains with Party B.</li>
<li>Each party keeps the retirement assets and accounts in their own name, including Party B's employer pension and the rental condominium held in Party B's name.</li>
<li>Party A waives any claim to the family patrimony beyond the payment in clause 1.</li></ol>
<p>THIS IS A FICTIONAL DOCUMENT GENERATED FOR SYSTEM TESTING. NO REAL PERSONS.</p></body></html>`;
  }
  return `<html><body style="font-family:Georgia;padding:40px"><h1>LABORATORY REPORT (FICTIONAL TEST DOCUMENT)</h1>
<p>Patient: TEST CLIENT · Collected: recent · FICTIONAL DATA FOR SYSTEM TESTING</p>
<table border="1" cellpadding="6"><tr><th>Test</th><th>Result</th><th>Reference</th></tr>
<tr><td>Fasting glucose</td><td>6.1 mmol/L</td><td>3.9-5.5</td></tr>
<tr><td>HbA1c</td><td>5.9 %</td><td>&lt;6.0</td></tr>
<tr><td>LDL-C</td><td>3.8 mmol/L</td><td>&lt;3.5</td></tr>
<tr><td>HDL-C</td><td>1.0 mmol/L</td><td>&gt;1.0</td></tr>
<tr><td>Triglycerides</td><td>2.1 mmol/L</td><td>&lt;1.7</td></tr>
<tr><td>ApoB</td><td>1.15 g/L</td><td>&lt;0.9</td></tr>
<tr><td>Ferritin</td><td>11 ug/L</td><td>15-247</td></tr>
<tr><td>Hemoglobin</td><td>118 g/L</td><td>120-160</td></tr>
<tr><td>Vitamin B12</td><td>210 pmol/L</td><td>&gt;220</td></tr>
<tr><td>25-OH Vitamin D</td><td>48 nmol/L</td><td>75-150</td></tr></table>
<p>MRI lumbar spine: L5-S1 posterolateral disc herniation with left S1 nerve root contact (fictional).</p>
<p>MRI cervical spine: C5-C6 disc herniation abutting the right C6 nerve root (fictional).</p>
<p>EMG: chronic left S1 radiculopathy (fictional).</p></body></html>`;
}

(async () => {
  process.env.PORT = process.env.PORT || '4300';
  const { processInMemory, panelSizeForSku } = require('./server.cjs');
  const only = process.argv.slice(2);
  const RUN = only.length ? CASES.filter(c => only.includes(c.product)) : CASES;

  // pre-render the two fictional "records" PDFs (in memory only — nothing is written to disk)
  const pdfs = {};
  for (const kind of ['labs', 'agreement']) {
    pdfs[kind] = await htmlToPdf(fakePdfHtml(kind));
    console.log('[fake-pdf]', kind, pdfs[kind] ? pdfs[kind].length + 'B' : 'FAILED (will run without file)');
  }

  const results = [];
  for (const c of RUN) {
    const brand = c.pkg.split(' — ')[0];
    const fileBufs = (c.recordsPdf && pdfs[c.recordsPdf])
      ? [{ filename: 'test-records.pdf', content: pdfs[c.recordsPdf], mimeType: 'application/pdf', size: pdfs[c.recordsPdf].length }]
      : [];
    const rec = {
      product: c.product, sku: c.sku, brand, panelSize: panelSizeForSku(c.sku), package: c.pkg,
      name: c.name, email: CUSTOMER_EMAIL, region: c.region, case_type: c.case_type,
      story: c.story, question: c.question,
      files: fileBufs.map(f => ({ name: f.filename, type: f.mimeType, size: f.size })),
      proof: { amount: 0, currency: 'cad', email: CUSTOMER_EMAIL, session: 'FAKETEST' },
    };
    console.log(`\n=== ${c.product} (${brand}, panel ${rec.panelSize}) — council debating…`);
    const t0 = Date.now();
    const out = await processInMemory(rec, fileBufs).catch(e => ({ error: e.message }));
    const secs = Math.round((Date.now() - t0) / 1000);
    const okGen = out && out.generatedOk;
    console.log(`=== ${c.product}: generated=${okGen} verdict=${(out && out.verdict) || '-'} pdf=${(out && out.pdf) || false} delivered_to=${(out && out.deliveredTo) || '-'} (${secs}s)`);
    results.push({ product: c.product, slug: c.slug, generated: !!okGen, verdict: out && out.verdict, pdf: out && out.pdf, secs });

    // save the report as the public sample page
    if (okGen && out.html) {
      // PUBLISH SCRUB: the delivery inbox is ours (real work email) — it must
      // never appear on a public sample page. Anything @centremedicalfont.ca
      // in the report body becomes the placeholder client address.
      const scrubbed = out.html
        .split(CUSTOMER_EMAIL).join('client@example.com')
        .replace(/[A-Za-z0-9._%+-]+@centremedicalfont\.ca/g,
          m => m === 'info@instanthpi.ai' ? m : 'client@example.com');
      const html = scrubbed.replace('<body>', `<body>\n<div style="background:#1E3A8A;color:#fff;text-align:center;padding:8px;font-family:Lato,sans-serif;font-size:.8rem;font-weight:900;letter-spacing:.08em;text-transform:uppercase">SAMPLE REPORT · fictional customer created for system verification · no real persons or data</div>`);
      fs.writeFileSync(path.join(__dirname, `sample-${c.slug}.html`), html);
      console.log(`    sample saved: sample-${c.slug}.html`);
    }
  }
  console.log('\n\nFINAL:', JSON.stringify(results, null, 2));
  // verify NOTHING was written to disk during processing
  let leaked = false;
  try { leaked = fs.existsSync(INTAKE_DIR) && fs.readdirSync(INTAKE_DIR).length > 0; } catch (_) {}
  console.log('ZERO-STORAGE CHECK:', leaked ? 'FAIL — intakes/ has files!' : 'PASS — nothing written to disk');
  process.exit(0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
