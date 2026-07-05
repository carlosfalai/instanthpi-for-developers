// CaseCheck — LOCAL chart sync (runs on Carlos's laptop, NOT on Render).
// Pulls every paid case from the live site into Documents/CaseCheck-Charts/<Name>__<id>/,
// mirroring the InstantHPI-Charts layout (_patient.json, _case-report.html, _case-snapshot.md, _attachments/).
// Idempotent: tracks .synced.json and only re-pulls cases whose status/files/report changed.
//
// Run once:   node sync-charts.cjs
// Watch:      node sync-charts.cjs --watch        (polls every 120s)
// Auto-run is registered via Windows Task Scheduler (see register-sync-task.ps1).

'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const env = {};
try { fs.readFileSync(path.join(os.homedir(), '.claude', '.env'), 'utf8').split(/\r?\n/).forEach(l => { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim(); }); } catch (_) {}
const E = k => process.env[k] || env[k] || '';

const BASE = (E('CASECHECK_SITE_URL') || 'https://casecheck-site.onrender.com').replace(/\/$/, '');
const TOKEN = E('CASECHECK_ADMIN_TOKEN');
const CHARTS = path.join(os.homedir(), 'Documents', 'CaseCheck-Charts');
const STATE = path.join(CHARTS, '.synced.json');

if (!TOKEN) { console.error('CASECHECK_ADMIN_TOKEN missing in ~/.claude/.env — cannot sync.'); process.exit(2); }
fs.mkdirSync(CHARTS, { recursive: true });

const ascii = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
function folderName(c) {
  const words = ascii(c.name || 'Client').trim().split(/\s+/).filter(Boolean);
  let label = 'Client';
  if (words.length === 1) label = words[0];
  else if (words.length > 1) { const surname = words[words.length - 1]; const given = words.slice(0, -1); label = [surname, ...given].join('-'); }
  label = label.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 60) || 'Client';
  return `${label}__${c.id}`;
}
const loadState = () => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (_) { return {}; } };
const saveState = s => fs.writeFileSync(STATE, JSON.stringify(s, null, 2));

async function api(pathPart, asBuffer) {
  const r = await fetch(BASE + pathPart, { headers: { 'x-admin-token': TOKEN } });
  if (!r.ok) throw new Error(`${pathPart} -> HTTP ${r.status}`);
  return asBuffer ? Buffer.from(await r.arrayBuffer()) : r.json();
}

function snapshotMd(c) {
  const money = c.proof ? ((c.proof.amount || 0) / 100).toFixed(2) + ' ' + String(c.proof.currency || 'cad').toUpperCase() : '—';
  return `# CaseCheck — ${c.name || 'Client'}

- **Case ID:** ${c.id}
- **Matter:** ${c.case_type || '—'}
- **Region:** ${c.region || '—'}
- **Package:** ${c.package || '—'}
- **Verdict:** ${c.verdict || '(pending)'}
- **Status:** ${c.status}
- **Submitted:** ${c.at || '—'}
- **Paid:** ${c.paid_at || '—'}  (${money})
- **Payment:** Stripe ${c.proof && c.proof.session || '—'}${c.proof && c.proof.receipt ? '\n- **Receipt:** ' + c.proof.receipt : ''}
- **Client email:** ${c.email || '—'}
- **Records:** ${(c.files || []).map(f => f.name).join(', ') || 'none'}

Open **_case-report.html** for the full physician-ready workup. Records are in **_attachments/**.
`;
}

async function syncCase(c, state) {
  const isPaid = c.status && c.status !== 'AWAITING_PAYMENT';
  if (!isPaid) return { skipped: 'unpaid' };
  const sig = `${c.status}|${(c.files || []).length}|${c.hasReport ? 1 : 0}`;
  if (state[c.id] === sig) return { skipped: 'unchanged' };

  const dir = path.join(CHARTS, folderName(c));
  fs.mkdirSync(path.join(dir, '_attachments'), { recursive: true });

  // identity / metadata — InstantHPI _patient.json flavor for CaseCheck
  const patient = {
    id: c.id, name: c.name, email: c.email, region: c.region, case_type: c.case_type, package: c.package,
    verdict: c.verdict || null, status: c.status,
    paidAmount: c.proof ? c.proof.amount : null, paidCurrency: c.proof ? c.proof.currency : null,
    stripeSession: c.proof ? c.proof.session : null, receipt: c.proof ? c.proof.receipt : null,
    submittedAt: c.at, paidAt: c.paid_at || null,
    folder: dir, lastSyncedAt: new Date().toISOString(),
    files: (c.files || []).map(f => ({ name: f.name, type: f.type, size: f.size })),
  };
  fs.writeFileSync(path.join(dir, '_patient.json'), JSON.stringify(patient, null, 2));
  fs.writeFileSync(path.join(dir, '_case-snapshot.md'), snapshotMd(c));

  if (c.hasReport) { try { const html = await api(`/api/cases/${c.id}/report`, true); fs.writeFileSync(path.join(dir, '_case-report.html'), html); } catch (e) { console.error('  report dl fail', e.message); } }
  for (const f of (c.files || [])) {
    try { const buf = await api(`/api/cases/${c.id}/files/${encodeURIComponent(f.stored)}`, true); fs.writeFileSync(path.join(dir, '_attachments', f.name), buf); }
    catch (e) { console.error('  file dl fail', f.name, e.message); }
  }
  state[c.id] = sig;
  return { written: dir };
}

async function runOnce() {
  const state = loadState();
  let list;
  try { list = await api(`/api/cases`); } catch (e) { console.error('list fail:', e.message); return; }
  const cases = (list && list.cases) || [];
  let n = 0, paid = 0;
  for (const c of cases) {
    const r = await syncCase(c, state);
    if (r.written) { n++; console.log('synced:', path.basename(r.written), '·', c.verdict || c.status); }
    if (c.status !== 'AWAITING_PAYMENT') paid++;
  }
  saveState(state);
  console.log(`[${new Date().toISOString().slice(0, 19)}] cases=${cases.length} paid=${paid} newly-synced=${n} -> ${CHARTS}`);
}

(async () => {
  await runOnce();
  if (process.argv.includes('--watch')) {
    const every = 120000;
    setInterval(() => runOnce().catch(e => console.error(e.message)), every);
    console.log(`watching — polling every ${every / 1000}s. Ctrl+C to stop.`);
  }
})();
