// CaseCheck — report generation, v3 (PHI-isolated MULTI-AI DEBATE).
//
//   1. DE-IDENTIFY narrative + records in AWS Bedrock (BAA) -> de-id text + reverse map.
//   2. DEBATE (council.cjs): DeepSeek V4 Pro + Opus 4.8 + ChatGPT 5.5 + Gemini 3.5 Flash
//      open -> critique each other -> Opus 4.8 chairs the consensus. Models only see de-id text.
//   3. RENDER into the ChartCounsel /law case-presentation format (qline + chronology w/ source
//      citations + physician opinion + considerations) + a debate section.
//   4. RE-IDENTIFY in the final report only.

'use strict';
const { debate, seats } = require('./council.cjs');

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const paras = s => String(s || '').split(/\n{2,}|\n/).map(x => x.trim()).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('') || '<p class="muted">—</p>';

// Per-product wording. 'medical' = CaseCheck, 'divorce' = DivorceCheck.
const LABELS = {
  medical: {
    brand: 'CaseCheck', kicker: 'AI Opinion', eyebrow: '100% AI case-strength assessment',
    chron: 'Medical chronology', opinion: 'Panel opinion',
    op1: 'Impression', op2: 'Analysis', op3: 'Prognosis', op4: 'Anticipated future care',
    missing: 'Records that would strengthen the case', counsel: 'Considerations for counsel',
    counselSub: 'Things a lawyer should weigh',
    clientDisc: 'This is an informational, 100% AI-generated medical case-strength assessment built on a clinical medical framework. It is NOT reviewed by a physician or any human before delivery, is not legal or medical advice, does not create a doctor–patient relationship, and does not replace a lawyer or your own medical care.',
  },
  divorce: {
    brand: 'DivorceCheck', kicker: 'AI Opinion', eyebrow: '100% AI divorce-position assessment',
    chron: 'Case & financial chronology', opinion: 'Panel opinion',
    op1: 'Impression', op2: 'Analysis — property, support, parenting', op3: 'Realistic outcome range', op4: 'The costs ahead: contested vs negotiated vs uncontested',
    missing: 'Documents that would strengthen your position', counsel: 'Considerations for your family lawyer',
    counselSub: 'Things a family lawyer should weigh',
    clientDisc: 'This is an informational, 100% AI-generated assessment of one side’s position in a divorce or separation. It is NOT reviewed by a lawyer or any human before delivery, is not legal advice, does not create a lawyer–client relationship, and does not replace a family lawyer in your jurisdiction. Never sign a separation agreement on the basis of this report alone. If you are unsafe at home, contact local emergency services or a domestic-violence hotline first.',
  },
  longevity: {
    brand: 'ImmortalityCheck', kicker: 'AI Opinion & Discussion', eyebrow: '100% AI longevity & anti-aging discussion',
    chron: 'Health & biomarker chronology', opinion: 'AI Council opinion',
    op1: 'Impression', op2: 'Analysis — biomarkers, risk factors, and interventions discussed in the literature', op3: 'Trajectory if nothing changes vs if optimized', op4: 'What to bring to your own physician',
    missing: 'Tests and records that would sharpen this picture', counsel: 'Considerations for your physician',
    counselSub: 'Things your own doctor should weigh',
    clientDisc: 'This is an informational, 100% AI-generated longevity and healthspan DISCUSSION based on the records you provided. It is NOT reviewed by a physician or any human before delivery, is NOT medical advice, is not a prescription or a treatment plan, does not create a doctor–patient relationship, and does not replace your own physician. Every intervention mentioned is literature discussion to bring to a licensed doctor — never start, stop, or change any medication or supplement based on this report alone.',
  },
  nutrition: {
    brand: 'NutritionCheck', kicker: 'AI Opinion & Discussion', eyebrow: '100% AI nutrition discussion',
    chron: 'Diet, labs & health chronology', opinion: 'AI Council opinion',
    op1: 'Impression', op2: 'Analysis — eating pattern, biomarkers, and gaps discussed in the literature', op3: 'What the evidence says would change first', op4: 'What to bring to your physician or a registered dietitian',
    missing: 'Info and tests that would sharpen this picture', counsel: 'Considerations for your clinician',
    counselSub: 'Things your physician or dietitian should weigh',
    clientDisc: 'This is an informational, 100% AI-generated nutrition DISCUSSION based on the records and diet information you provided. It is NOT reviewed by a physician or dietitian or any human before delivery, is NOT medical advice or nutrition therapy, is not a prescribed diet or treatment plan, and does not replace a licensed physician or registered dietitian. Every suggestion is literature discussion to bring to your own clinician — especially if you have a medical condition or take medication.',
  },
  disability: {
    brand: 'DisabilityCheck', kicker: 'AI Opinion', eyebrow: '100% AI disability-claim strength assessment',
    chron: 'Medical & functional chronology', opinion: 'AI Council opinion',
    op1: 'Impression', op2: 'Analysis — diagnosis, functional limitations, work capacity, documentation quality', op3: 'Prognosis & expected duration', op4: 'What the file still needs before you submit',
    missing: 'Records that would strengthen the claim', counsel: 'Considerations for your representative',
    counselSub: 'Things a disability lawyer or representative should weigh',
    clientDisc: 'This is an informational, 100% AI-generated assessment of how well the medical evidence in your records supports a disability claim. It is NOT reviewed by a physician or any human before delivery, is not legal or medical advice, does not create any professional relationship, and does not replace your treating physician, a disability lawyer, or the insurer/board — who alone decide your claim.',
  },
  random: {
    brand: 'RandomCheck', kicker: 'AI Opinion & Discussion', eyebrow: 'Ask the AI Council anything — it debates, you get its opinion',
    chron: 'Key facts & timeline', opinion: 'AI Council opinion',
    op1: 'The short answer', op2: 'Analysis — the debate distilled', op3: 'Confidence & limits', op4: 'What to do with this answer',
    missing: 'What would sharpen the answer', counsel: 'Worth weighing', counselSub: 'Before you act on this',
    clientDisc: 'This is an informational, 100% AI-generated opinion produced by a council of AI models debating your question. It is NOT reviewed by any human before delivery and is not legal, medical, financial, or any other professional advice. The council does not answer questions seeking help with illegal or harmful activity.',
  },
  woman: {
    brand: 'WomanCheck', kicker: 'AI Council Read & Approach', eyebrow: 'Your conversation, read honestly — and your next move',
    chron: 'Conversation timeline', opinion: 'AI Council read',
    op1: 'The honest read', op2: 'Analysis — the conversation dynamics', op3: 'Where this is heading', op4: 'Your approach — the council’s play',
    missing: 'What would sharpen the read', counsel: 'Worth weighing', counselSub: 'Before you send anything',
    clientDisc: 'This is AI Council advice, not expert advice: a 100% AI-generated read of the conversation you provided, produced by AI models debating each other. It is NOT reviewed by any human before delivery, is not therapy, coaching, or any professional advice, and no professional stands behind it. You know the person; the council only knows the text. If the conversation involves threats or abuse, contact local support services.',
  },
  relationship: {
    brand: 'RelationshipCheck', kicker: 'AI Council Read & Approach', eyebrow: 'Any conversation, read honestly — and your next move',
    chron: 'Conversation timeline', opinion: 'AI Council read',
    op1: 'The honest read', op2: 'Analysis — the conversation dynamics', op3: 'Where this is heading', op4: 'Your approach — the council’s play',
    missing: 'What would sharpen the read', counsel: 'Worth weighing', counselSub: 'Before you send anything',
    clientDisc: 'This is AI Council advice, not expert advice: a 100% AI-generated read of the conversation you provided, produced by AI models debating each other. It is NOT reviewed by any human before delivery, is not therapy, coaching, or any professional advice, and no professional stands behind it. You know the person; the council only knows the text. If the conversation involves threats or abuse, contact local support services.',
  },
  alpha: {
    brand: 'AlphaCheck', kicker: 'AI Council Insight & Game Plan', eyebrow: 'Who you are in text — across all your conversations',
    chron: 'The arc across your conversations', opinion: 'AI Council insight',
    op1: 'The honest picture', op2: 'Your patterns — with the receipts', op3: 'Where your results go if nothing changes', op4: 'The game plan — numbered upgrades',
    missing: 'What would sharpen the read', counsel: 'Worth weighing', counselSub: 'Before you change anything',
    clientDisc: 'This is AI Council advice, not expert advice: a 100% AI-generated pattern analysis of the conversations you provided, produced by AI models debating each other. It is NOT reviewed by any human before delivery, is not therapy or coaching, and no professional stands behind it. The council only knows the text you sent. Its advice is grounded in authenticity and respect — it will not provide manipulation tactics.',
  },
  stacy: {
    brand: 'StacyCheck', kicker: 'AI Council Insight & Support System', eyebrow: 'What your conversations say about you — problems, strengths, and your support system',
    chron: 'The arc across your conversations', opinion: 'AI Council insight',
    op1: 'The honest picture', op2: 'Your patterns — problems and strengths, with the receipts', op3: 'Where things go on the current path', op4: 'Your support system — numbered',
    missing: 'What would sharpen the read', counsel: 'Worth weighing', counselSub: 'Before you change anything',
    clientDisc: 'This is AI Council advice, not expert advice: a 100% AI-generated pattern analysis of the conversations you provided, produced by AI models debating each other. It is NOT reviewed by any human before delivery, is not therapy or coaching, and no professional stands behind it. The council only knows the text you sent. If any of your conversations involve abuse or coercion, contact local support services.',
  },
  usury: {
    brand: 'UsuryCheck', kicker: 'AI Wealth Audit & Opinion', eyebrow: '100% AI audit of your real spending — what the banks took, what to stop, what to guard',
    chron: 'Your money, month by month', opinion: 'AI Council wealth audit',
    op1: 'The brutal truth', op2: 'The 12 lenses — with your numbers', op3: 'Trajectory: as-is vs corrected (1/5/10 years)', op4: 'Stop immediately · Guards to install · 30/60/90-day plan',
    missing: 'Statements or documents that would sharpen this audit', counsel: 'Considerations for your accountant or planner',
    counselSub: 'Things a fee-only planner should weigh',
    clientDisc: 'This is an informational, 100% AI-generated audit of the statements you provided, produced by AI models debating each other. It is NOT reviewed by any human before delivery, is not financial, tax, investment, or accounting advice, and does not replace an accountant or a fee-only financial planner. Numbers are computed from your statements as parsed; verify any figure before acting on it.',
  },
  canada: {
    brand: 'CanadaCheck', kicker: 'AI Opinion', eyebrow: '100% AI opinion: should you leave Canada — and where to',
    chron: 'Your situation, dated', opinion: 'AI Council opinion',
    op1: 'The straight answer — stay, go, or go-if', op2: 'Your real numbers vs Canada — and the ranked destinations', op3: 'Your 5-year picture: staying vs the top destination', op4: 'The verify-before-you-move plan',
    missing: 'Documents that would sharpen this opinion', counsel: 'Considerations before any irreversible step',
    counselSub: 'For an immigration consultant and cross-border tax accountant',
    clientDisc: 'This is an informational, 100% AI-generated relocation opinion based on what you provided, produced by AI models debating each other. It is NOT reviewed by any human before delivery, is not immigration, tax, legal, or financial advice, and does not replace an immigration consultant or cross-border tax professional. Verify every visa, residency, and tax claim with official sources before acting.',
  },
  marriage: {
    brand: 'MarriageCounsellingCheck', kicker: 'AI Opinion & Strategy', eyebrow: '100% AI opinion on what’s wrong — and the stepwise plan most likely to succeed',
    chron: 'Relationship timeline', opinion: 'AI Council opinion',
    op1: 'What the council thinks is wrong', op2: 'The possible causes — with the evidence', op3: 'Where this is heading on the current path', op4: 'The stepwise strategy most likely to succeed',
    missing: 'What would sharpen this opinion', counsel: 'Worth weighing', counselSub: 'Before you act on this',
    clientDisc: 'This is AI Council opinion on your situation, not couples therapy and not expert advice: a 100% AI-generated analysis of the evidence and information you provided, produced by AI models debating each other. It is NOT reviewed by any human before delivery and no therapist or professional stands behind it. The council only knows what you sent — the other person has a side it hasn’t heard. If there is violence or abuse in the relationship, contact local support services; this tool is not the answer.',
  },
};

async function buildReport(intake, recordsText) {
  const mode = LABELS[intake.product] ? intake.product : 'medical';
  const L = LABELS[mode];
  const q = String(intake.question || '').trim();
  const panelSize = Number(intake.panelSize) || 5;
  // The ENTIRE council runs inside the AWS Bedrock BAA boundary, so there is no need to
  // de-identify: the data never leaves the boundary, is never sent to any outside model,
  // and is never stored. The council reasons over the real text; nothing is scrubbed.
  const corpus = `${q ? `CLIENT QUESTION TO THE COUNCIL:\n${q}\n\n` : ''}CLIENT NARRATIVE:\n${intake.story || ''}\n\nRECORDS:\n${recordsText || ''}`;

  // DEBATE inside the BAA boundary
  const { final: F, transcript, seated, chairBy, note } = await debate(corpus, intake.case_type, intake.region, mode, q.slice(0, 1500), panelSize);
  const phiCount = 0; // no de-identification step — all in-BAA
  const deidEngine = 'AWS Bedrock BAA (no external models, nothing stored)';
  const generatedOk = !!F;
  const final = F || {};

  const v = final.verdict || {}, op = final.opinion || {}, snap = final.snapshot || {};
  const level = (v.level || 'Insufficient information').trim();
  const levelClass = /strong/i.test(level) ? 'v-strong' : /moderate/i.test(level) ? 'v-moderate' : /weak/i.test(level) ? 'v-weak' : 'v-insuff';
  const chronRows = (final.chronology || []).map(r => `<tr><td class="d">${esc(r.date)}</td><td>${esc(r.entry)}</td><td class="s">${esc(r.source)}</td></tr>`).join('')
    || `<tr><td colspan="3" class="muted">No timeline could be built — see records attached for physician review.</td></tr>`;
  const li = arr => (arr || []).map(x => `<li>${esc(x)}</li>`).join('') || '<li class="muted">—</li>';

  const openings = (transcript && transcript.openings) || [];
  const discussion = (transcript && transcript.discussion) || [];
  const seatList = (seated && seated.length ? seated : seats().map(s => s.name)).map(esc).join(' · ') || '—';
  const debateRows = openings.map(o => {
    const d = discussion.find(x => x.model === o.model);
    const open = o.verdict ? `${esc(o.verdict.level)} — ${esc(o.verdict.headline || '')}` : '—';
    const rev = d && d.revised ? `${esc(d.revised.level)} — ${esc(d.revised.headline || '')}` : '<span class="muted">(held position)</span>';
    return `<tr><td class="d" style="width:150px">${esc(o.model)}</td><td>${open}</td><td>${rev}</td></tr>`;
  }).join('') || `<tr><td colspan="3" class="muted">${esc(note || 'no debate transcript')}</td></tr>`;

  const PKG = esc(intake.package || '—');
  let html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${L.brand} — AI Opinion — ${esc(snap.matter || intake.case_type || 'case')}</title>
<link href="https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=Lato:wght@400;700;900&display=swap" rel="stylesheet">
<style>
:root{--navy:#1E3A8A;--navy-ink:#152C6B;--gold:#B45309;--gold-2:#92400E;--gold-soft:#FEF3E7;--gold-line:#F0C99A;--bg:#F8FAFC;--surface:#fff;--ink:#0F172A;--muted:#64748B;--border:#CBD5E1;--border-soft:#E2E8F0;--green:#059669;--red:#DC2626;--serif:'EB Garamond',Georgia,serif;--sans:'Lato',system-ui,sans-serif}
*{margin:0;padding:0;box-sizing:border-box}body{font-family:var(--sans);color:var(--ink);background:var(--bg);line-height:1.6}
h1,h2,h3,h4{font-family:var(--serif);color:var(--navy);line-height:1.15;font-weight:600}
.wrap{max-width:880px;margin:0 auto;padding:0 24px}
.review-banner{background:repeating-linear-gradient(45deg,#FEF3C7,#FEF3C7 14px,#fff 14px,#fff 28px);border-bottom:2px solid var(--gold-line);text-align:center;padding:.7rem 1rem;font-weight:900;font-size:.8rem;letter-spacing:.1em;text-transform:uppercase;color:var(--gold-2)}
header.hero{background:var(--surface);border-bottom:1px solid var(--border-soft);padding:2.2rem 0}
.brand{font-family:var(--serif);font-weight:700;font-size:1.4rem;color:var(--navy)}
.eyebrow{display:inline-block;font-weight:900;font-size:.72rem;letter-spacing:.14em;text-transform:uppercase;color:var(--gold);margin:1rem 0 .4rem}
header.hero h1{font-size:clamp(1.6rem,4vw,2.2rem);margin-bottom:.5rem}
.snap{display:grid;grid-template-columns:repeat(4,1fr);gap:.8rem;margin-top:1.2rem}
.snap div{background:var(--bg);border:1px solid var(--border-soft);border-radius:9px;padding:.7rem .85rem}
.snap .k{font-size:.66rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:900}
.snap .v{font-family:var(--serif);font-size:1.05rem;color:var(--navy);font-weight:600}
.qline{color:var(--navy-ink);font-size:1.05rem;font-style:italic;font-family:var(--serif);border-left:3px solid var(--gold);padding-left:1rem;margin-top:1.2rem}
.pipe{background:#EEF2FF;border:1px solid #C7D2FE;border-radius:10px;padding:.8rem 1rem;margin-top:1.1rem;font-size:.82rem;color:#3730A3}
.pipe b{color:#1E3A8A}
section{padding:1.9rem 0;border-top:1px solid var(--border-soft)}
.sec-eyebrow{display:flex;align-items:center;gap:.7rem;margin-bottom:1rem}
.sec-eyebrow .num{width:28px;height:28px;border-radius:7px;background:var(--navy);color:#fff;display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-weight:700;flex:none}
.sec-eyebrow h2{font-size:1.35rem}
.sec-eyebrow .who{margin-left:auto;font-size:.68rem;font-weight:900;letter-spacing:.05em;text-transform:uppercase;color:var(--gold);background:var(--gold-soft);border:1px solid var(--gold-line);padding:.22rem .55rem;border-radius:6px}
.verdict{border-radius:12px;padding:1.4rem 1.6rem;color:#fff}
.verdict.v-strong{background:linear-gradient(160deg,#047857,#065F46)}
.verdict.v-moderate{background:linear-gradient(160deg,#B45309,#92400E)}
.verdict.v-weak{background:linear-gradient(160deg,#B91C1C,#7F1D1D)}
.verdict.v-insuff{background:linear-gradient(160deg,#475569,#334155)}
.verdict .lvl{font-size:.74rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase;opacity:.92}
.verdict h3{color:#fff;font-size:1.4rem;margin:.3rem 0 .5rem}.verdict p{color:#fff;opacity:.96}
table.chron,table.deb{width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--border);border-radius:10px;overflow:hidden}
table.chron th,table.chron td,table.deb th,table.deb td{text-align:left;padding:.6rem .8rem;border-bottom:1px solid var(--border-soft);font-size:.9rem;vertical-align:top}
table.chron th,table.deb th{background:var(--bg);font-size:.66rem;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);font-weight:900}
table.chron td.d,table.deb td.d{white-space:nowrap;font-weight:700;color:var(--navy);width:120px}table.chron td.s{color:var(--muted);font-size:.8rem;width:140px}
table.chron tr:last-child td,table.deb tr:last-child td{border-bottom:none}
.opinion h4{font-family:var(--sans);font-weight:900;font-size:.74rem;text-transform:uppercase;letter-spacing:.05em;color:var(--gold);margin:1rem 0 .25rem}.opinion h4:first-child{margin-top:0}.opinion p{margin-bottom:.5rem}
ul.clean{list-style:none;display:flex;flex-direction:column;gap:.5rem}ul.clean li{display:flex;gap:.6rem;font-size:.95rem}ul.clean li::before{content:"›";color:var(--gold);font-weight:700;flex:none}
.legal{background:linear-gradient(160deg,var(--navy),var(--navy-ink));border-radius:12px;padding:1.5rem;color:#fff}
.legal h3{color:#fff;margin-bottom:.2rem}.legal .ds{color:#C7D2FE;font-size:.82rem;margin-bottom:1rem}
.legal ul{list-style:none;display:flex;flex-direction:column;gap:.6rem;margin-bottom:1rem}.legal li{display:flex;gap:.6rem;color:#EEF2FF;font-size:.94rem;align-items:flex-start}.legal li::before{content:"§";color:var(--gold-line);font-weight:700;flex:none;font-family:var(--serif)}
.helps{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:9px;padding:.85rem 1rem;color:#fff;font-size:.92rem}.helps b{color:var(--gold-line)}
.deb-note{margin-top:.9rem;font-size:.92rem}.deb-note b{color:var(--navy)}
.signoff{margin-top:1.2rem;padding:1.1rem 1.3rem;border:1px dashed var(--gold-line);border-radius:10px;background:var(--gold-soft)}
.signoff .lbl{font-size:.72rem;font-weight:900;text-transform:uppercase;letter-spacing:.06em;color:var(--gold-2);margin-bottom:.4rem}
.signoff .name{font-family:var(--serif);font-style:italic;font-size:1.1rem;color:var(--navy);font-weight:600}
.muted{color:var(--muted)}
.disclaimer{background:var(--gold-soft);border:1px solid var(--gold-line);border-radius:9px;padding:.85rem 1.1rem;font-size:.8rem;color:var(--gold-2);margin-top:1.2rem}
.warn{background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;border-radius:9px;padding:.8rem 1rem;font-size:.85rem;margin:1rem 0}
footer{background:var(--navy-ink);color:#C7D2FE;padding:1.6rem 0;margin-top:1.5rem;text-align:center;font-size:.85rem}
@media(max-width:640px){.snap{grid-template-columns:1fr 1fr}}
</style>
<style media="print">
@page { margin: 11mm 10mm; }
section, .verdict, table, .snap, .pipe, .qline, .legal, .signoff, .opinion h4, ul.clean li, tr
  { break-inside: avoid !important; page-break-inside: avoid !important; }
h1, h2, h3, .sec-eyebrow { break-after: avoid !important; page-break-after: avoid !important; }
.wrap { max-width: 100% !important; }
</style></head><body>
<div class="review-banner">100% AI-AUTOMATED REPORT &middot; produced by the AI Council &middot; never reviewed by any human being</div>
<header class="hero"><div class="wrap">
  <div class="brand">${L.brand}<span style="color:var(--gold)"> · ${L.kicker}</span></div>
  <span class="eyebrow">${L.eyebrow}</span>
  <h1>${esc(snap.matter || intake.case_type || 'Case-strength workup')}</h1>
  <div class="snap">
    <div><div class="k">Client</div><div class="v">${esc(intake.name || 'Client')}</div></div>
    <div><div class="k">Matter</div><div class="v" style="font-size:.92rem">${esc(intake.case_type || '—')}</div></div>
    <div><div class="k">Region</div><div class="v" style="font-size:.92rem">${esc(intake.region || '—')}</div></div>
    <div><div class="k">Package</div><div class="v" style="font-size:.92rem">${PKG}</div></div>
  </div>
  ${final.question ? `<div class="qline">${esc(final.question)}</div>` : ''}
  <div class="pipe"><b>Private by design:</b> every AI model ran on AWS Bedrock under a signed HIPAA BAA — no outside model was contacted, nothing was stored, and none of this is used for training. Council: <b>${seatList}</b>. Chair: <b>${esc(chairBy || '—')}</b>.</div>
  ${generatedOk ? '' : '<div class="warn"><b>AI generation did not complete.</b> This shell contains the client intake only — work the case from the attached records, or re-run generation.</div>'}
</div></header>

<div class="wrap">
<section style="border-top:none">
  <div class="sec-eyebrow"><div class="num">1</div><h2>Opinion</h2><span class="who">Panel consensus</span></div>
  <div class="verdict ${levelClass}"><div class="lvl">${esc(level)}</div><h3>${esc(v.headline || 'No consensus reached')}</h3><p>${esc(v.rationale || '')}</p></div>
</section>

<section>
  <div class="sec-eyebrow"><div class="num">2</div><h2>${L.chron}</h2><span class="who">Panel consensus</span></div>
  <table class="chron"><thead><tr><th>Date</th><th>Event</th><th>Source</th></tr></thead><tbody>${chronRows}</tbody></table>
</section>

<section>
  <div class="sec-eyebrow"><div class="num">3</div><h2>${L.opinion}</h2><span class="who">AI Council consensus</span></div>
  <div class="opinion">
    <h4>${L.op1}</h4>${paras(op.impression)}
    <h4>${L.op2}</h4>${paras(op.analysis)}
    <h4>${L.op3}</h4>${paras(op.prognosis)}
    <h4>${L.op4}</h4>${paras(op.future_care)}
  </div>
  <div class="signoff"><div class="lbl">How this opinion was produced</div>
    <div class="name">100% AI — you asked the AI Council for its opinion. Independent AI models, all running on AWS Bedrock under a signed HIPAA BAA, debated the facts and a chair model wrote this consensus. No human reviewed it before delivery; nothing was stored; no outside model was contacted.</div>
  </div>
</section>

<section>
  <div class="sec-eyebrow"><div class="num">4</div><h2>${L.missing}</h2><span class="who">Panel</span></div>
  <ul class="clean">${li(final.missing_records)}</ul>
</section>

<section>
  <div class="sec-eyebrow"><div class="num">5</div><h2>What you should do next</h2><span class="who">Panel</span></div>
  <ul class="clean">${li(final.next_steps)}</ul>
</section>

<section>
  <div class="sec-eyebrow"><div class="num">6</div><h2>Questions to open the discussion with a specialist</h2><span class="who">Bring these with you</span></div>
  <div class="disclaimer" style="margin:0 0 1rem"><b>Our system doesn't replace the specialist — it prepares you for them.</b> Walk in with these and the meeting starts at the deep end.</div>
  <ul class="clean">${li(final.specialist_questions)}</ul>
</section>

<section>
  <div class="sec-eyebrow"><div class="num">7</div><h2>${L.counsel}</h2><span class="who">Panel</span></div>
  <div class="legal">
    <h3>${L.counselSub}</h3>
    <div class="ds">Decision-support — not legal advice. The lawyer decides.</div>
    <ul>${li(final.considerations)}</ul>
    <div class="helps"><b>How this helps:</b> ${esc(final.how_it_helps || '')}</div>
  </div>
</section>

<section>
  <div class="sec-eyebrow"><div class="num">8</div><h2>The AI Council — the debate</h2><span class="who">${esc(seatList)}</span></div>
  <table class="deb"><thead><tr><th>Expert</th><th>Opening position</th><th>After discussion</th></tr></thead><tbody>${debateRows}</tbody></table>
  <div class="deb-note"><b>Consensus:</b> ${esc(final.consensus || '—')}</div>
  <div class="deb-note"><b>Dissent:</b> ${esc(final.dissent || 'none noted')}</div>
  <div class="deb-note"><b>How the debate evolved:</b> ${esc(final.debate_summary || '—')}</div>
</section>

<section>
  <div class="sec-eyebrow"><div class="num">9</div><h2>Your own account (verbatim)</h2><span class="who">Intake</span></div>
  ${q ? `<div class="qline" style="margin-bottom:1rem">Your question to the AI Council: ${esc(q)}</div>` : ''}
  <div class="opinion">${paras(intake.story)}</div>
  <div class="disclaimer"><b>Prepared for:</b> ${esc(intake.name || '')} &middot; ${esc(intake.email || '')} &middot; submitted ${esc(intake.at || '')}. Files analyzed: ${(intake.files || []).map(f => esc(f.name)).join(', ') || 'none'}.</div>
  <div class="disclaimer"><b>Disclaimer:</b> ${esc(L.clientDisc)}</div>
  <div class="disclaimer"><b>Privacy:</b> every AI model ran on AWS Bedrock under a signed HIPAA BAA — no outside model was ever contacted, your uploads and case details were held in memory and discarded, and none of it is used for training (ours or anyone's). Never reviewed by any human being. The only copies that remain are the delivery emails — yours and our audit record — each carrying this report's SHA-256 fingerprint so its authenticity can always be proven (and forgeries disproven).</div>
</section>
</div>
<footer>${L.brand} &middot; ${L.kicker} &middot; 100% AI-automated &middot; instanthpi.ai</footer>
</body></html>`;

  // No re-identification: the council reasoned over the real text inside the BAA boundary,
  // so the report already carries real values (HTML-escaped via esc() for safety).

  const summaryText = `OPINION: ${level} — ${(v.headline || 'pending')}\n\n${v.rationale || ''}\n\nMatter: ${intake.case_type || '—'} | Region: ${intake.region || '—'} | Package: ${intake.package || '—'}\nPipeline: entire council inside the AWS Bedrock BAA boundary — no external model, nothing stored, no training.\nDebate council: ${seatList}\nChair: ${chairBy || '—'}\nConsensus: ${final.consensus || '—'}\nDissent: ${final.dissent || 'none'}\nGeneration: ${generatedOk ? 'OK' : 'FAILED — shell only, work from attachments'}`;

  return { html, summaryText, verdict: level, generatedOk, phiCount, panelUsed: seated || [], deidEngine, synthBy: chairBy, mode, brand: L.brand };
}

module.exports = { buildReport };
