// CaseCheck — outbound mailer. FAIL-CLOSED, SES-ONLY.
//   The ONLY delivery channel is AWS SES (SendEmail/Raw) from noreply@instanthpi.ai.
//   On Elastic Beanstalk this uses the EC2 instance role (ses:SendRawEmail), so a
//   PHI-bearing PDF never leaves the AWS BAA boundary. DKIM-signed for instanthpi.ai.
//
//   There is DELIBERATELY no Gmail SMTP / Gmail-API fallback. A prior "never lose a
//   customer PDF" fallback shipped PHI out-of-BAA into a consumer Google 'Sent'
//   folder when SES (sandbox) rejected an unverified recipient — making the
//   "never stored / in-boundary / no human copy" promise FALSE. We now FAIL CLOSED:
//   if SES cannot deliver, sendReview returns { delivered:false, reason } and the
//   caller refunds the customer instead of routing PHI through Gmail.
//
//   The SES domain instanthpi.ai IS verified, so ops alerts to info@instanthpi.ai
//   (and any verified @instanthpi.ai address) send fine even in the SES sandbox.
// Public/inbound contact is info@instanthpi.ai (Cloudflare routing).

'use strict';
let SESv2 = null;
try { SESv2 = require('@aws-sdk/client-sesv2'); } catch (_) {}

const E = k => process.env[k] || '';

const FROM_ADDR = 'noreply@instanthpi.ai';
const FROM_NAME = 'The AI Council — InstantHPI';
const REPLY_TO = 'info@instanthpi.ai';
const DEFAULT_TO = 'info@instanthpi.ai';

const wrap76 = b64 => b64.replace(/(.{76})/g, '$1\r\n');

function buildMime({ fromHeader, to, subject, bodyText, attachments, included }) {
  const boundary = '=_cc_' + Buffer.from(String(subject)).toString('hex').slice(0, 10) + '_b';
  const subjEnc = '=?UTF-8?B?' + Buffer.from(String(subject), 'utf8').toString('base64') + '?=';
  let mime = [`From: ${fromHeader}`, `To: ${to}`, `Reply-To: ${REPLY_TO}`, `Subject: ${subjEnc}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${boundary}"`].join('\r\n') + '\r\n\r\n';
  mime += `--${boundary}\r\nContent-Type: text/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n` + wrap76(Buffer.from(bodyText || '', 'utf8').toString('base64')) + '\r\n';
  for (const a of (attachments || [])) {
    if (!a || !a.content) continue;
    const nm = (a.filename || 'attachment').replace(/[\r\n"]/g, '_');
    const ct = a.mimeType || 'application/octet-stream';
    mime += `--${boundary}\r\nContent-Type: ${ct}; name="${nm}"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="${nm}"\r\n\r\n` + wrap76(Buffer.from(a.content).toString('base64')) + '\r\n';
    included.push(`${nm} (${Buffer.from(a.content).length}B)`);
  }
  mime += `--${boundary}--\r\n`;
  return mime;
}

// ---- the ONLY channel: AWS SES (in-BAA) as noreply@instanthpi.ai ----
let _sesClient = null;
function sesClient() {
  if (!SESv2) return null;
  if (_sesClient) return _sesClient;
  // Default provider chain: EB instance role in prod, local profile in dev.
  _sesClient = new SESv2.SESv2Client({ region: E('SES_REGION') || E('BEDROCK_REGION') || 'us-east-1' });
  return _sesClient;
}
async function sesSend({ to, mime }) {
  const c = sesClient();
  if (!c) throw new Error('SES SDK not available');
  await c.send(new SESv2.SendEmailCommand({
    FromEmailAddress: FROM_ADDR,
    Destination: { ToAddresses: [to] },
    Content: { Raw: { Data: Buffer.from(mime, 'utf8') } },
  }));
}

// attachments: [{ filename, content: Buffer, mimeType }]
// SES-ONLY. Never falls back to any other channel. Returns:
//   success -> { delivered:true, id, to, from, attachments }
//   failure -> { delivered:false, reason, to }   (caller decides: refund, alert, etc.)
async function sendReview({ to, subject, bodyText, attachments }) {
  const TO = to || DEFAULT_TO;
  const included = [];
  if (!SESv2) {
    console.error('[mailer] FAIL-CLOSED: SES SDK not available — refusing to deliver via any other channel');
    return { delivered: false, reason: 'SES SDK not available', to: TO };
  }
  try {
    const mime = buildMime({ fromHeader: `"${FROM_NAME}" <${FROM_ADDR}>`, to: TO, subject, bodyText, attachments, included });
    await sesSend({ to: TO, mime });
    return { delivered: true, id: 'ses-' + Date.now().toString(36), to: TO, from: FROM_ADDR + ' (SES, in-BAA)', attachments: included };
  } catch (e) {
    // Sandbox (unverified recipient / MessageRejected) or perms. FAIL CLOSED —
    // do NOT route the PHI-bearing report through Gmail. Report the failure up.
    const reason = String(e && e.message || e).slice(0, 200);
    console.error('[mailer] FAIL-CLOSED: SES send failed (' + reason + ') — NO Gmail fallback; caller must fail closed');
    return { delivered: false, reason, to: TO };
  }
}

module.exports = { sendReview };
