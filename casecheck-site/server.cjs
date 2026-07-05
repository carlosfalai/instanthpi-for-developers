// The AI Council — zero-storage, all-Bedrock.
// Flow:  pick product + pay (Stripe)  ->  upload story/records on /submit  ->  the AI Council
//   (entirely inside the AWS Bedrock BAA boundary) debates in memory  ->  PDF emailed to the
//   customer ONLY (no human receives the report) + a metadata-only payment record to ops  ->  every byte discarded. NOTHING is written to disk.
// No de-identification (all models are in-BAA). No card data touches this server (Stripe-hosted).

'use strict';
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { buildReport } = require('./generate.cjs');
const { sendReview } = require('./mailer.cjs');
const { htmlToPdf } = require('./pdf.cjs');
const { available: bedrockAvailable } = require('./bedrock.cjs');

// ---- env (file locally; process.env in production) ----
// TODO: point CASECHECK_ENV_FILE at your own local secrets file (or just export
// real env vars / use a process manager) — no real path or secret is baked in here.
const FILE_ENV = {};
try {
  fs.readFileSync(process.env.CASECHECK_ENV_FILE || './.env', 'utf8').split(/\r?\n/).forEach(l => {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) FILE_ENV[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
  });
} catch (_) {}
const E = k => process.env[k] || FILE_ENV[k] || '';

const PORT = process.env.PORT || 4200;
const SITE = E('CASECHECK_SITE_URL') || E('SITE_URL') || ('http://localhost:' + PORT);
const REVIEW_TO = E('CASECHECK_REVIEW_TO') || 'info@instanthpi.ai';
const SECRET = E('CASECHECK_STRIPE_SECRET_KEY') || E('STRIPE_SECRET_KEY') || '';
const WEBHOOK_SECRET = E('CASECHECK_STRIPE_WEBHOOK_SECRET') || '';
const ADMIN_TOKEN = E('CASECHECK_ADMIN_TOKEN') || '';
const LIVE = SECRET.startsWith('sk_live');
// Production flag: on EB (and anywhere real) set CASECHECK_PROD=1. When true,
// the DEV free-payment path is HARD-disabled even if Stripe fails to init, so a
// credential glitch can never re-open unpaid orders. RENDER kept for back-compat
// during the transition; a live Stripe key also implies production.
const PROD = process.env.CASECHECK_PROD === '1' || !!process.env.RENDER || LIVE;
let stripe = null;
if (SECRET) { try { stripe = require('stripe')(SECRET); } catch (e) { console.log('stripe init failed', e.message); } }
// FAIL-CLOSED delivery: if we cannot deliver the report securely via SES (in-BAA),
// we refund the customer rather than routing PHI out-of-boundary. Toggleable; ON by default.
const REFUND_ON_UNDELIVERABLE = String(E('REFUND_ON_UNDELIVERABLE') || 'on').toLowerCase() !== 'off';
// Paid checkout is PAUSED by default: SES is still in sandbox, so real (unverified)
// customers currently get fail-closed-refunded with no report delivered — i.e. real
// AWS/Stripe cost with zero product delivered. Set CASECHECK_CHECKOUT_PAUSED=false
// once SES production access clears to re-enable payment.
const CHECKOUT_PAUSED = String(E('CASECHECK_CHECKOUT_PAUSED') || 'true').toLowerCase() !== 'false';
// Idempotency guard so a session is never double-refunded (tied to the same single-use claim).
const refundedSessions = new Set();

// Refund a paid-but-undeliverable order. GUARD: only when a REAL payment exists —
// a live payment_intent AND amount>0. The admin/$0 test path (no payment_intent,
// amount 0) and dev tokens (no payment_intent) NEVER trigger a Stripe refund.
async function refundUndeliverable(rec) {
  const pi = rec && rec.proof && rec.proof.payment_intent;
  const amount = (rec && rec.proof && rec.proof.amount) || 0;
  const sess = (rec && rec.proof && rec.proof.session) || '';
  if (!REFUND_ON_UNDELIVERABLE) return { refunded: false, reason: 'REFUND_ON_UNDELIVERABLE=off' };
  if (!stripe) return { refunded: false, reason: 'no stripe client' };
  if (!pi || amount <= 0) return { refunded: false, reason: 'no real payment_intent or $0 (admin/dev) — nothing to refund' };
  if (refundedSessions.has(sess)) return { refunded: true, alreadyRefunded: true, reason: 'already refunded this session' };
  refundedSessions.add(sess);
  if (refundedSessions.size > 100000) refundedSessions.clear();
  try {
    // Stripe idempotency key ties the refund to the single-use session claim, so even
    // a retried background run cannot create a second refund.
    const r = await stripe.refunds.create({ payment_intent: pi }, { idempotencyKey: 'cc-refund-' + sess });
    return { refunded: true, id: r.id, amount };
  } catch (e) {
    refundedSessions.delete(sess); // transient failure — allow a later retry
    return { refunded: false, reason: e.message };
  }
}

// ---- products + catalog ----
const PRODUCTS = {
  medical: { prefix: 'p', brand: 'CaseCheck' },
  divorce: { prefix: 'dv', brand: 'DivorceCheck' },
  longevity: { prefix: 'lg', brand: 'ImmortalityCheck' },
  nutrition: { prefix: 'nt', brand: 'NutritionCheck' },
  disability: { prefix: 'db', brand: 'DisabilityCheck' },
  random: { prefix: 'rc', brand: 'RandomCheck' },
  woman: { prefix: 'wm', brand: 'WomanCheck' },
  relationship: { prefix: 'rl', brand: 'RelationshipCheck' },
  marriage: { prefix: 'mg', brand: 'MarriageCounsellingCheck' },
  alpha: { prefix: 'al', brand: 'AlphaCheck' },
  stacy: { prefix: 'st', brand: 'StacyCheck' },
  usury: { prefix: 'us', brand: 'UsuryCheck' },
  canada: { prefix: 'ca', brand: 'CanadaCheck' },
};
const FLAT_PRODUCTS = { random: 'rc', woman: 'wm', relationship: 'rl', alpha: 'al', stacy: 'st' };
// Products whose opinion is jurisdiction-bound: laws, property regimes,
// support tables, screening programs and benefit rules all differ by country
// and state/province. Location is REQUIRED for these — a Quebec-grounded
// divorce or disability opinion is useless in Texas, and vice versa.
const LOCATION_SENSITIVE = new Set(['medical', 'divorce', 'longevity', 'nutrition', 'disability', 'marriage', 'usury', 'canada']);
const PANEL_TIERS = { '2': { label: '2-model council', amount: 2500 }, '5': { label: '5-model council', amount: 4900 }, '10': { label: '10-model council', amount: 9900 }, '12': { label: '12-model council', amount: 24900 }, '15': { label: '15-model council', amount: 49900 }, '18': { label: '18-model Maximum Council', amount: 99900 } };
const CATALOG = {
  p2: { label: '2-model council', amount: 2500 }, p5: { label: '5-model council', amount: 4900 },
  p10: { label: '10-model council', amount: 9900 }, p12: { label: '12-model council', amount: 24900 },
  p15: { label: '15-model council', amount: 49900 }, p18: { label: '18-model Maximum Council', amount: 99900 },
  rc: { label: 'One question — AI Council debate', amount: 500 },
  wm: { label: 'Conversation read & approach — AI Council', amount: 500, currency: 'usd' },
  rl: { label: 'Conversation read & approach — AI Council', amount: 500, currency: 'usd' },
  al: { label: 'Full conversation-pattern analysis — AI Council', amount: 10000, currency: 'usd' },
  st: { label: 'Full conversation-pattern analysis — AI Council', amount: 10000, currency: 'usd' },
};
for (const [key, p] of Object.entries(PRODUCTS)) {
  if (key === 'medical' || FLAT_PRODUCTS[key]) continue;
  for (const [n, t] of Object.entries(PANEL_TIERS)) CATALOG[p.prefix + n] = { label: t.label, amount: t.amount };
}
function resolveSku(product, b) {
  if (FLAT_PRODUCTS[product]) return FLAT_PRODUCTS[product];
  const prefix = PRODUCTS[product].prefix;
  const n = String(b.panel || '').replace(/[^0-9]/g, '');
  if (n && CATALOG[prefix + n]) return prefix + n;
  return prefix + '5';
}
// Council size the SKU buys. Tiers now run 2..18 distinct models (p2/p5/p10/p12/p15/p18),
// so the parser caps at 18, not 12.
function panelSizeForSku(sku) {
  const m = String(sku).match(/(\d+)$/);
  if (m) return Math.min(18, Math.max(2, Number(m[1])));
  if (sku === 'al' || sku === 'st') return 8;
  return 3; // rc, wm, rl
}

const app = express();
// EB sits behind an ALB that terminates TLS and appends the real client IP /
// proto to the X-Forwarded-* headers. Trust the proxy so req.protocol and the
// rate limiter see the true values.
app.set('trust proxy', true);
const IS_PROD = process.env.NODE_ENV === 'production';

// ---- HTTPS redirect + security headers (ALB terminates TLS, forwards x-forwarded-proto) ----
// Content-Security-Policy is intentionally conservative but must not break the live pages:
// they use inline <style>/<script> blocks, Google Fonts (fonts.googleapis.com CSS +
// fonts.gstatic.com font files), and hand off to Stripe Checkout by top-level redirect.
const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  // inline scripts/styles are present in the served HTML (no nonce pipeline for static files)
  "script-src 'self' 'unsafe-inline' https://js.stripe.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self' https://api.stripe.com",
  "frame-src https://js.stripe.com https://checkout.stripe.com",
  "form-action 'self' https://checkout.stripe.com",
  "upgrade-insecure-requests",
].join('; ');

// ---- HTTPS redirect + security headers ----
app.use((req, res, next) => {
  // Redirect only idempotent navigations so a stray http POST body is never dropped.
  if (req.headers['x-forwarded-proto'] === 'http' && (req.method === 'GET' || req.method === 'HEAD')) {
    return res.redirect(301, 'https://' + req.headers.host + req.originalUrl);
  }
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  res.set('Content-Security-Policy', CSP);
  next();
});

// ---- tiny in-memory per-IP rate limiter ----
const rlBuckets = new Map();
function rateLimit(name, max, windowMs) {
  return (req, res, next) => {
    // Rightmost XFF hop: Render's proxy APPENDS the true client IP, while any
    // leading entries are client-supplied and spoofable.
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
    const key = name + '|' + (xff[xff.length - 1] || req.socket.remoteAddress || '?');
    const now = Date.now();
    const hits = (rlBuckets.get(key) || []).filter(t => now - t < windowMs);
    if (hits.length >= max) return res.status(429).json({ ok: false, error: 'too many requests — slow down' });
    hits.push(now); rlBuckets.set(key, hits);
    if (rlBuckets.size > 50000) rlBuckets.clear();
    next();
  };
}

// ---- Stripe webhook. With pay-first, payment alone does NOT trigger processing (there is no
// ---- data yet — the customer uploads afterward on /submit). So the webhook is a benign ack. ----
app.post('/api/stripe/webhook', rateLimit('wh', 120, 60 * 1000), express.raw({ type: 'application/json' }), (req, res) => {
  // Signature-verify even though the ack is a no-op, so any logic added here
  // later is born behind verification instead of trusting unsigned POSTs.
  if (WEBHOOK_SECRET && stripe) {
    try {
      stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'] || '', WEBHOOK_SECRET);
    } catch (e) {
      return res.status(400).json({ ok: false, error: 'bad signature' });
    }
  }
  res.json({ received: true });
});

app.use(express.json());
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 10 } });

// ---- 1) CHECKOUT (pay first). No files, no story yet — nothing is stored. ----
app.post('/api/checkout', rateLimit('checkout', 12, 10 * 60 * 1000), async (req, res) => {
  try {
    if (CHECKOUT_PAUSED) {
      return res.status(503).json({ ok: false, paused: true, error: 'Paid reports are temporarily paused while we complete a verification step with AWS — see /status for what\'s available right now. No charge was made.' });
    }
    const b = req.body || {};
    const product = PRODUCTS[b.product] ? b.product : 'medical';
    const brand = PRODUCTS[product].brand;
    const email = String(b.email || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ ok: false, error: 'a valid email is required — your report is sent there' });
    const sku = resolveSku(product, b);
    const item = CATALOG[sku];
    if (!stripe) {
      if (PROD) return res.status(503).json({ ok: false, error: 'billing unavailable — try again shortly' });
      // dev: skip payment, go straight to the upload step with a fake paid token
      return res.json({ ok: true, url: SITE + '/submit?session_id=DEV-' + sku + '-' + Buffer.from(email).toString('hex').slice(0, 12) });
    }
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: email,
      line_items: [{ price_data: { currency: item.currency || 'cad', product_data: { name: brand + ' — ' + item.label }, unit_amount: item.amount }, quantity: 1 }],
      metadata: { product, sku, brand },
      success_url: SITE + '/submit?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: SITE + '/' + (product === 'medical' ? '' : product) + '?canceled=1#start',
    });
    res.json({ ok: true, url: session.url });
  } catch (e) {
    console.error('[checkout] error', e.message);
    res.status(500).json({ ok: false, error: PROD ? 'internal error' : e.message });
  }
});

// ---- 2) after payment: confirm the session so the /submit page can show the right form ----
async function loadPaidSession(sessionId) {
  const id = String(sessionId || '');
  if (id.startsWith('DEV-') && !stripe) {
    // production must never have a free path: if the Stripe key ever fails to
    // In production, fail closed instead of honoring dev tokens (mirrors the
    // guard in /api/checkout) — a Stripe-init glitch must never re-open the
    // free DEV path.
    if (PROD) return null;
    const sku = id.split('-')[1] || 'p5';
    const product = Object.keys(PRODUCTS).find(k => resolveSku(k, {}) === sku) ||
      Object.entries(PRODUCTS).find(([, p]) => sku.startsWith(p.prefix))?.[0] || 'medical';
    return { paid: true, product, brand: PRODUCTS[product].brand, sku, email: 'dev@localhost', session: id };
  }
  if (!stripe) return null;
  const s = await stripe.checkout.sessions.retrieve(id, { expand: ['payment_intent', 'payment_intent.latest_charge'] });
  if (!s || s.payment_status !== 'paid') return null;
  const meta = s.metadata || {};
  const product = PRODUCTS[meta.product] ? meta.product : 'medical';
  const ch = s.payment_intent && s.payment_intent.latest_charge;
  return {
    paid: true, product, brand: PRODUCTS[product].brand, sku: meta.sku || resolveSku(product, {}),
    email: (s.customer_details && s.customer_details.email) || '',
    session: s.id, amount: s.amount_total, currency: s.currency,
    receipt: ch ? (ch.receipt_url || '') : '', charge: ch ? ch.id : '',
    payment_intent: (s.payment_intent && s.payment_intent.id) || '',
  };
}

app.get('/api/session/:id', rateLimit('sess', 40, 10 * 60 * 1000), async (req, res) => {
  try {
    const p = await loadPaidSession(req.params.id);
    if (!p) return res.status(402).json({ ok: false, error: 'not a paid session' });
    res.json({ ok: true, product: p.product, brand: p.brand, panelSize: panelSizeForSku(p.sku) });
  } catch (e) { res.status(400).json({ ok: false, error: 'invalid session' }); }
});

// ---- 3) PROCESS: upload story/records for a PAID session, run the council in memory, email the
// ----    PDF, discard everything. Single-use per session. NOTHING is written to disk. ----
const consumed = new Set();
app.post('/api/process', rateLimit('process', 8, 10 * 60 * 1000), upload.array('records', 10), async (req, res) => {
  let claimedSession = null; // set once we atomically own this session; released only on a definitively-failed claim
  try {
    const b = req.body || {};
    const sessionId = String(b.session_id || '');
    // ATOMIC single-use claim: check-and-add happens synchronously BEFORE the first
    // `await` (loadPaidSession), so two concurrent requests can never both pass. The
    // JS event loop is single-threaded — nothing interleaves between has() and add().
    // We release the claim ONLY when it definitively fails (unpaid / bad input), so a
    // legitimate retry can proceed; a claim that reaches processing is never released.
    if (consumed.has(sessionId)) return res.status(409).json({ ok: false, error: 'this order was already submitted — check your email (and spam)' });
    if (consumed.size > 100000) consumed.clear();
    consumed.add(sessionId);
    claimedSession = sessionId;

    const paid = await loadPaidSession(sessionId).catch(() => null);
    if (!paid) { consumed.delete(claimedSession); claimedSession = null; return res.status(402).json({ ok: false, error: 'payment not confirmed for this session' }); }

    const product = paid.product;
    const story = String(b.story || '').trim();
    const question = String(b.question || '').trim();
    if (!story && !question) { consumed.delete(claimedSession); claimedSession = null; return res.status(400).json({ ok: false, error: 'tell the council your situation or your question' }); }
    const region = String(b.region || '').trim();
    if (LOCATION_SENSITIVE.has(product) && !region) {
      consumed.delete(claimedSession); claimedSession = null;
      return res.status(400).json({ ok: false, error: 'your location (country + state/province) is required — laws, guidelines and screening rules differ by jurisdiction, and the council grounds its opinion in YOURS' });
    }
    // Past this point the claim is permanent: the order is going to processing.
    claimedSession = null;

    // Everything below lives ONLY in memory.
    const fileBufs = (req.files || []).map(f => ({
      filename: (f.originalname || 'file').replace(/[\r\n"]/g, '_').slice(0, 120),
      content: f.buffer, mimeType: f.mimetype || 'application/octet-stream', size: f.size,
    }));
    const rec = {
      product, sku: paid.sku, brand: paid.brand,
      panelSize: panelSizeForSku(paid.sku),
      name: String(b.name || 'Client').slice(0, 120),
      email: paid.email, region: region.slice(0, 120),
      case_type: String(b.case_type || '').slice(0, 200),
      package: paid.brand + ' — ' + (CATALOG[paid.sku] || {}).label,
      story, question,
      files: fileBufs.map(f => ({ name: f.filename, type: f.mimeType, size: f.size })),
      proof: { amount: paid.amount, currency: paid.currency, email: paid.email, session: paid.session, receipt: paid.receipt, charge: paid.charge, payment_intent: paid.payment_intent },
    };

    // Respond immediately; process in the background (data held in this closure, never on disk).
    res.json({ ok: true, message: 'Paid and received. The AI Council is debating now — your PDF will arrive by email in minutes.' });
    processInMemory(rec, fileBufs).catch(e => console.error('[process] background error', e.message));
  } catch (e) {
    // If we still hold an un-finalized claim, release it so a retry can proceed
    // (the order never reached background processing).
    if (claimedSession) { consumed.delete(claimedSession); claimedSession = null; }
    console.error('[process] error', e.message);
    if (!res.headersSent) res.status(500).json({ ok: false, error: PROD ? 'internal error' : e.message });
  }
});

// ---- core: the AI Council debates IN MEMORY (all Bedrock, no de-id), emails the PDF to the
// ---- customer ONLY. Ops gets a metadata-only payment record: no report, no case content,
// ---- no attachments — no human receives or can read what the customer received. ----
async function processInMemory(rec, fileBufs) {
  const brand = rec.brand || 'CaseCheck';
  const money = ((rec.proof.amount || 0) / 100).toFixed(2) + ' ' + String(rec.proof.currency || 'cad').toUpperCase();
  const clientEmail = rec.proof.email || rec.email;
  try {
    // read text out of uploaded PDFs (in memory)
    let recordsText = '';
    let pdfParse = null;
    try { pdfParse = require('pdf-parse'); } catch (_) {}
    for (const fb of fileBufs) {
      if (pdfParse && /pdf/i.test(fb.mimeType || fb.filename)) {
        try { const d = await pdfParse(fb.content); if (d && d.text) recordsText += `\n\n[${fb.filename}]\n` + d.text; } catch (_) {}
      }
    }

    const report = await buildReport(rec, recordsText);

    let pdfBuf = null;
    if (report.generatedOk) { try { pdfBuf = await htmlToPdf(report.html); } catch (e) { console.error('[process] pdf', e.message); } }
    const reportAttachment = pdfBuf
      ? { filename: `${brand}-AI-Opinion.pdf`, content: pdfBuf, mimeType: 'application/pdf' }
      : { filename: `${brand}-AI-Opinion.html`, content: Buffer.from(report.html, 'utf8'), mimeType: 'text/html' };
    // Tamper-evidence: fingerprint of the exact delivered artifact, recorded in BOTH emails.
    // The DKIM-signed, Google-timestamped audit email in cff@ is the authenticity record —
    // any document someone claims "the AI Council sent" can be hashed and compared.
    const fingerprint = crypto.createHash('sha256').update(reportAttachment.content).digest('hex');

    // 1) DELIVER TO THE CUSTOMER — SES-ONLY (in-BAA). If SES cannot deliver we FAIL
    //    CLOSED: no other channel, refund the customer, alert ops (metadata only).
    if (report.generatedOk && clientEmail) {
      const clientBody = `Hello ${rec.name},

Your ${brand} AI Opinion is attached${pdfBuf ? ' as a PDF' : ''}.

How it was made: you asked the AI Council for its opinion. Independent AI models — all running on AWS Bedrock under a signed HIPAA BAA — debated what you sent, and a chair model wrote the consensus you're holding. 100% AI: no human reviewed it, and no human received a copy — this report is delivered to you alone. Nothing you sent was stored: when this email left, every copy of your data was gone.

It is informational only — not legal, medical, financial, or any professional advice, and does not replace a licensed professional in your region.

Authenticity: this report's SHA-256 fingerprint is ${fingerprint}. Any document claimed to be from the AI Council can be verified against this fingerprint — if the hash doesn't match, it isn't what we sent.

Thank you for using ${brand}.
${brand} · instanthpi.ai
Questions: info@instanthpi.ai`;
      const sentClient = await sendReview({ to: clientEmail, subject: `Your ${brand} AI Opinion is ready`, bodyText: clientBody, attachments: [reportAttachment] });
      if (!sentClient.delivered) {
        // FAIL CLOSED. SES could not deliver (e.g. sandbox MessageRejected for an
        // unverified recipient). We do NOT route the PHI-bearing report anywhere else.
        console.error(`[process] FAIL-CLOSED: could not deliver ${brand} to ${clientEmail} via SES (${sentClient.reason}) — refunding, no fallback channel`);
        const refund = await refundUndeliverable(rec);
        console.error(`[process] refund result: ${JSON.stringify(refund)}`);
        // Metadata-ONLY ops alert: name, email, product, amount, refund id. NO case
        // content, NO report, NO attachment leaves the boundary.
        const alertBody = `PAID ${brand.toUpperCase()} — COULD NOT DELIVER SECURELY — CUSTOMER REFUNDED
=================================================
The report was generated but SES (in-BAA) could not deliver it. Per the fail-closed
policy the report was NOT routed through any other channel and NOTHING was retained.

  Customer:  ${rec.name} <${clientEmail}>
  Product:   ${brand} · ${rec.package}
  Amount:    ${money}
  Stripe:    session ${rec.proof.session || '(dev)'}${rec.proof.payment_intent ? ' | pi ' + rec.proof.payment_intent : ''}
  Delivery:  FAILED via SES — ${sentClient.reason}
  Refund:    ${refund.refunded ? (refund.alreadyRefunded ? 'already refunded (' + refund.reason + ')' : 'ISSUED · refund ' + (refund.id || '(idempotent)') ) : 'NOT issued — ' + refund.reason}

No case content, no report and no attachment are included in this alert.`;
        await sendReview({
          to: REVIEW_TO,
          subject: `${brand} · ${money} PAID · UNDELIVERABLE · ${refund.refunded ? 'REFUNDED' : 'REFUND FAILED — NEEDS YOU'}`,
          bodyText: alertBody, attachments: [],
        }).catch(e => console.error('[process] undeliverable ops alert failed', e.message));
        return { generatedOk: true, delivered: false, refunded: refund.refunded, refundId: refund.id || null, brand, deliveredTo: null };
      }
      console.log(`[process] DELIVERED ${brand} to ${sentClient.to} (${pdfBuf ? 'PDF' : 'HTML'})`);
    }

    // Generation failed -> fail closed like an undeliverable send: refund the customer too,
    // so nobody ever pays for a report they didn't receive. (No-op on admin/$0/dev.)
    let genRefund = null;
    if (!report.generatedOk) genRefund = await refundUndeliverable(rec);

    // 2) PAYMENT RECORD to ops — metadata ONLY. No report, no case content, no attachments:
    // no human receives or can read what the customer received. The SHA-256 fingerprint is
    // kept solely so a document someone claims "the AI Council sent" can be verified.
    const body = `${report.generatedOk ? `PAID ${brand.toUpperCase()} — DELIVERED TO CUSTOMER AUTOMATICALLY` : `PAID ${brand.toUpperCase()} — GENERATION FAILED — ${genRefund && genRefund.refunded ? 'customer auto-REFUNDED (' + genRefund.id + ')' : 'refund: ' + ((genRefund && genRefund.reason) || 'n/a') + ' — check on the customer'}`}
=================================================

PAYMENT — CONFIRMED
  Amount:   ${money}
  Customer: ${rec.name} <${clientEmail}>
  Product:  ${brand} · ${rec.package}
  Stripe:   session ${rec.proof.session || '(dev)'}${rec.proof.payment_intent ? ' | pi ' + rec.proof.payment_intent : ''}${rec.proof.charge ? ' | charge ' + rec.proof.charge : ''}
  Receipt:  ${rec.proof.receipt || '(open Stripe dashboard)'}
  Delivery: ${report.generatedOk ? `sent to ${clientEmail}` : `NOT SENT${genRefund && genRefund.refunded ? ' — auto-refunded ' + genRefund.id : ''}`}
  SHA-256:  ${fingerprint}   <- fingerprint of the delivered artifact (dispute defense; the report itself is NOT attached — no human receives it)
`;
    await sendReview({
      to: REVIEW_TO,
      subject: `${brand} · ${money} PAID${report.generatedOk ? ' · auto-delivered' : ' · GENERATION FAILED · NEEDS YOU'}`,
      bodyText: body, attachments: [],
    }).catch(e => console.error('[process] payment record failed', e.message));
    return { generatedOk: report.generatedOk, verdict: report.verdict, brand, html: report.html, pdf: !!pdfBuf, deliveredTo: clientEmail, refunded: genRefund ? genRefund.refunded : false };
  } catch (e) {
    console.error('[process] FAILED', e.message);
    // best-effort alert so a paid customer is never silently dropped
    try {
      await sendReview({
        to: REVIEW_TO,
        subject: `${brand} · PIPELINE ERROR · ${money} PAID · NEEDS YOU`,
        bodyText: `A paid ${brand} order errored before delivery.\nCustomer: ${rec.name} <${clientEmail}>\nStripe session: ${rec.proof.session}\nError: ${e.message}\n\nReach out to the customer and re-run manually.`,
        attachments: [],
      });
    } catch (_) {}
  }
}

// ---- friendly post-payment page: the upload step ----
app.get('/submit', (req, res) => res.type('html').send(submitPage()));

// ---- status page: what's live, what's paused, and why ----
app.get('/status', (req, res) => {
  try { res.type('html').send(fs.readFileSync(path.join(__dirname, 'status.html'), 'utf8')); }
  catch (e) { res.status(500).send('status page unavailable'); }
});

// ---- health ----
app.get('/healthz', (req, res) => res.json({
  ok: true,
  stripe: stripe ? (LIVE ? 'LIVE' : 'TEST') : 'disabled',
  bedrock: bedrockAvailable() ? 'BAA council (all in-boundary, no external models)' : 'UNAVAILABLE (set AWS creds)',
  storage: 'NONE — zero retention',
  site: SITE, review_to: REVIEW_TO,
}));

// ---- admin token (header only, constant-time) ----
function adminOk(req) {
  if (!ADMIN_TOKEN) return false;
  const given = String(req.headers['x-admin-token'] || '');
  const a = Buffer.from(given), b = Buffer.from(ADMIN_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---- admin: fictional end-to-end verification run (in memory, delivered to our own inbox) ----
const TEST_RUN_RECIPIENTS = new Set(['info@instanthpi.ai', 'instanthpi@gmail.com']);
app.post('/api/admin/test-run', rateLimit('testrun', 5, 10 * 60 * 1000), async (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  const product = PRODUCTS[(req.body || {}).product] ? req.body.product : 'random';
  const sku = FLAT_PRODUCTS[product] || PRODUCTS[product].prefix + '5';
  const reqEmail = String((req.body || {}).email || '');
  const rec = {
    product, sku, brand: PRODUCTS[product].brand, panelSize: panelSizeForSku(sku),
    name: 'Admin Verification Run', email: TEST_RUN_RECIPIENTS.has(reqEmail) ? reqEmail : 'info@instanthpi.ai',
    region: 'International', case_type: 'system verification',
    package: PRODUCTS[product].brand + ' — admin verification',
    question: 'ADMIN TEST: give a brief opinion confirming the pipeline works end to end.',
    story: 'FICTIONAL ADMIN VERIFICATION RUN — no real client, no real data.',
    files: [], proof: { amount: 0, currency: 'cad', email: TEST_RUN_RECIPIENTS.has(reqEmail) ? reqEmail : 'info@instanthpi.ai', session: 'ADMIN-TEST' },
  };
  processInMemory(rec, []).catch(e => console.error('[admin-test]', e.message));
  res.json({ ok: true, note: 'verification run started; delivery to ' + rec.email });
});

// ---- alias routes ----
app.get(['/longevity', '/antiaging', '/anti-aging'], (req, res) => res.redirect(301, '/immortality'));
app.get('/womancheck', (req, res) => res.redirect(301, '/woman'));

// ---- static site LAST — STRICT ALLOW-LIST (no folder is ever served; there is no PHI on disk). ----
const STATIC_PAGES = new Set(fs.readdirSync(__dirname).filter(f => /^[a-z0-9-]+\.html$/i.test(f)));
app.get(/^\/([a-z0-9-]*)(\.html)?$/i, (req, res, next) => {
  const name = req.params[0] || 'index';
  const file = name + '.html';
  if (!STATIC_PAGES.has(file)) return next();
  res.type('html').send(fs.readFileSync(path.join(__dirname, file)));
});
app.use((req, res) => res.status(404).send('Not found'));

// ---- generic error handler (LAST). Logs the full error internally; the client only ever
// ---- gets a plain JSON message — never a stack trace, in production or dev. This also
// ---- overrides Express's built-in dev error page (which leaks stacks when NODE_ENV!=production).
app.use((err, req, res, next) => {
  console.error('[error]', req.method, req.originalUrl, '-', err && err.stack ? err.stack : err);
  if (res.headersSent) return next(err);
  res.status(err && err.status && Number.isInteger(err.status) ? err.status : 500)
     .json({ ok: false, error: IS_PROD ? 'internal error' : String((err && err.message) || 'internal error') });
});

// ---- the /submit upload page (loads product from the paid session, posts to /api/process) ----
function submitPage() {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your order — upload &amp; go · The AI Council</title>
<link href="https://fonts.googleapis.com/css2?family=EB+Garamond:wght@600;700&family=Lato:wght@400;700;900&display=swap" rel="stylesheet">
<style>:root{--navy:#1E3A8A;--gold:#B45309;--ink:#0F172A;--muted:#64748B;--bg:#F8FAFC;--border:#CBD5E1;--green:#059669}
*{box-sizing:border-box;margin:0}body{font-family:Lato,system-ui,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6;padding:2rem 1rem;max-width:680px;margin:0 auto}
.bar{background:#7F1D1D;color:#FEF2F2;text-align:center;padding:.5rem;border-radius:8px;font-size:.72rem;font-weight:900;letter-spacing:.05em;text-transform:uppercase;margin-bottom:1rem}
.card{background:#fff;border:1px solid var(--border);border-radius:16px;padding:1.8rem;box-shadow:0 12px 24px -8px rgba(15,23,42,.12)}
h1{font-family:'EB Garamond',serif;color:var(--navy);font-size:1.7rem;margin:.2rem 0 .5rem}
.ok{color:var(--green);font-weight:900;font-size:.8rem;letter-spacing:.04em;text-transform:uppercase}
label{display:block;font-weight:900;font-size:.72rem;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin:.9rem 0 .3rem}
input,textarea{width:100%;border:1px solid var(--border);border-radius:9px;padding:.65rem .8rem;font:inherit;background:var(--bg)}
.btn{margin-top:1.1rem;background:var(--green);color:#fff;border:none;border-radius:10px;padding:.9rem 1.6rem;font:inherit;font-weight:900;cursor:pointer;font-size:1rem;width:100%}
.sub{color:var(--muted);font-size:.85rem}.err{color:#B91C1C;font-weight:700;margin-top:.6rem}
.done{text-align:center;padding:1rem}
a{color:var(--navy)}</style></head><body>
<div class="bar">Paid &middot; nothing you upload here is ever stored &middot; the AI Council’s models run on AWS Bedrock under a signed HIPAA BAA</div>
<div class="card" id="card"><p class="sub">Confirming your payment…</p></div>
<script>
var qs=new URLSearchParams(location.search), sid=qs.get('session_id'), card=document.getElementById('card');
function esc(s){return String(s||'').replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
(async function(){
  if(!sid){card.innerHTML='<p class="err">Missing order reference. Please start again from the product page.</p>';return}
  var r,j;
  try{ r=await fetch('/api/session/'+encodeURIComponent(sid)); j=await r.json(); }catch(e){ j={ok:false}; }
  if(!j.ok){card.innerHTML='<p class="err">We couldn\\'t confirm this payment yet. If you just paid, refresh in a few seconds.</p>';return}
  var brand=esc(j.brand);
  var SENS=['medical','divorce','longevity','nutrition','disability','marriage','usury','canada'].indexOf(j.product)>=0;
  card.innerHTML='<span class="ok">✓ Payment received</span>'+
    '<h1>'+brand+' — tell the council</h1>'+
    '<p class="sub">Give the council your question and your situation, and attach any documents. It debates, then emails your AI Opinion PDF — usually within a few minutes. When it arrives, you\\'re done. <b>Nothing you enter here is stored.</b></p>'+
    '<form id="f">'+
    '<label>Your name (for the report)</label><input name="name" required>'+
    (SENS
      ? '<label>Your location — country + state/province (required)</label><input name="region" required placeholder="e.g. Texas, USA · Ontario, Canada · Lagos, Nigeria">'+
        '<p class="sub" style="margin:.2rem 0 .6rem">Laws, guidelines and screening rules differ by jurisdiction — the council grounds its opinion in <b>your</b> location, never a default.</p>'
      : '<label>Your location (optional)</label><input name="region" placeholder="e.g. Texas, USA · anywhere">')+
    '<label>Your question to the AI Council</label><textarea name="question" rows="2" placeholder="What do you want the council to answer?"></textarea>'+
    '<label>Your situation / paste your conversation / describe the case</label><textarea name="story" rows="6"></textarea>'+
    '<label>Attach documents (optional — multiple PDFs welcome)</label><input type="file" name="records" multiple>'+
    '<button class="btn" type="submit">Send to the AI Council</button>'+
    '<p class="sub" style="margin-top:.7rem">100% AI · never reviewed by any human · never used for training · sent only to AWS Bedrock models under a signed HIPAA BAA, held in memory, then discarded.</p>'+
    '<div class="err" id="e"></div></form>';
  document.getElementById('f').addEventListener('submit',async function(ev){
    ev.preventDefault();
    var f=ev.target, btn=f.querySelector('.btn'), e=document.getElementById('e');
    e.textContent=''; btn.disabled=true; btn.textContent='Sending to the council…';
    var fd=new FormData(f); fd.append('session_id',sid);
    try{
      var rr=await fetch('/api/process',{method:'POST',body:fd}); var jj=await rr.json();
      if(jj.ok){ card.innerHTML='<div class="done"><span class="ok">✓ In the council\\'s hands</span><h1>'+brand+' is debating now.</h1><p class="sub">'+esc(jj.message)+'</p><p class="sub">Check spam if it\\'s not there within a few minutes. Questions: <a href="mailto:info@instanthpi.ai">info@instanthpi.ai</a></p></div>'; }
      else { e.textContent=jj.error||'Something went wrong.'; btn.disabled=false; btn.textContent='Send to the AI Council'; }
    }catch(err){ e.textContent='Network error — try again.'; btn.disabled=false; btn.textContent='Send to the AI Council'; }
  });
})();
</script></body></html>`;
}

app.listen(PORT, () => {
  console.log(`The AI Council on ${SITE} (port ${PORT})`);
  console.log(`  billing: ${stripe ? (LIVE ? 'Stripe LIVE ⚠' : 'Stripe TEST') : 'DISABLED (dev)'} | storage: NONE | council: ${bedrockAvailable() ? 'Bedrock BAA' : 'NO AWS CREDS'}`);
});

module.exports = { app, processInMemory, loadPaidSession, panelSizeForSku };
