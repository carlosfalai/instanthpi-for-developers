// CaseCheck — AWS Bedrock helper (runs inside the AWS BAA / HIPAA boundary).
// All PHI processing (de-identification) and the multi-AI panel run here under an
// IAM user scoped to bedrock:InvokeModel in your own AWS account (set AWS_ACCOUNT_ID
// in your env if you want to reference it in logs/comments), us-east-1 by default.

'use strict';
const fs = require('fs');
const { BedrockRuntimeClient, ConverseCommand } = require('@aws-sdk/client-bedrock-runtime');

function fileEnv() {
  // TODO: set your own real secrets via process.env (export/.env) — this file-fallback
  // path is just this project's local convention and is safe to delete or repoint.
  const env = {};
  try {
    fs.readFileSync(process.env.CASECHECK_ENV_FILE || './.env', 'utf8').split(/\r?\n/).forEach(l => {
      const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
    });
  } catch (_) {}
  return env;
}
const FE = fileEnv();
const E = k => process.env[k] || FE[k] || '';

const REGION = E('BEDROCK_REGION') || 'us-east-1';
const AK = E('BEDROCK_AWS_ACCESS_KEY_ID') || E('AWS_ACCESS_KEY_ID');
const SK = E('BEDROCK_AWS_SECRET_ACCESS_KEY') || E('AWS_SECRET_ACCESS_KEY');

let client = null;
function getClient() {
  if (client) return client;
  // In the AWS BAA account (Elastic Beanstalk), there is NO static key: the
  // SDK's default provider chain resolves the EC2 instance profile role, which
  // grants bedrock:InvokeModel. Locally / on non-AWS hosts, fall back to the
  // static key if one is present.
  const cfg = { region: REGION };
  if (AK && SK) cfg.credentials = { accessKeyId: AK, secretAccessKey: SK };
  client = new BedrockRuntimeClient(cfg);
  return client;
}

// Verified on-demand model IDs in this BAA account (us-east-1):
const MODELS = {
  DEID: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
  PANEL: [
    { name: 'Claude Sonnet 4.6', id: 'us.anthropic.claude-sonnet-4-6', vendor: 'Anthropic' },
    { name: 'DeepSeek V3.2', id: 'deepseek.v3.2', vendor: 'DeepSeek' },
    { name: 'Amazon Nova Pro', id: 'amazon.nova-pro-v1:0', vendor: 'Amazon' },
  ],
  SYNTH: 'us.anthropic.claude-sonnet-4-6',
};

// Converse wrapper. Returns the text output (string). Throws on failure.
async function converse(modelId, system, userText, opts = {}) {
  const c = getClient();
  if (!c) throw new Error('Bedrock credentials not configured (AWS_ACCESS_KEY_ID/SECRET)');
  const maxTokens = opts.maxTokens || 3000;
  // Some models (e.g. Claude Opus 4.8, Claude Sonnet 5) reject temperature
  // ("temperature is deprecated for this model"). When noTemperature is set,
  // omit the temperature key from inferenceConfig entirely.
  const inferenceConfig = opts.noTemperature
    ? { maxTokens }
    : { maxTokens, temperature: opts.temperature == null ? 0.4 : opts.temperature };
  const cmd = new ConverseCommand({
    modelId,
    system: system ? [{ text: system }] : undefined,
    messages: [{ role: 'user', content: [{ text: userText }] }],
    inferenceConfig,
  });
  const r = await c.send(cmd);
  return (r.output && r.output.message && r.output.message.content || []).map(x => x.text || '').join('');
}

function safeJson(txt) {
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (_) {}
  // strip ```json fences
  const fenced = txt.replace(/```(?:json)?/gi, '').trim();
  try { return JSON.parse(fenced); } catch (_) {}
  const m = txt.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (_) {} }
  return null;
}

// True whenever a client can be constructed: a static key, OR an AWS runtime
// (EB/EC2/Lambda) where the instance-role provider chain will supply creds at
// call time. Static-key absence no longer means "unavailable" now that the
// instance role is the production credential. Real auth failures surface at
// converse() and are caught + alerted by the caller.
const available = () => !!(getClient());

module.exports = { converse, safeJson, MODELS, available, REGION };
