# InstantHPI for Developers

The code repository behind **InstantHPI Developers** — the directory that
connects physicians running InstantHPI automation with developers who
already know this codebase.

- **Directory / signup / chat (the real, functional app):**
  https://forms.instanthpi.ai/developers
- **What the program is (marketing/explainer page):**
  https://instanthpi.ai/developers/
- **License:** free for personal/non-commercial use; commercial use
  requires an active $50/month InstantHPI Developer subscription (the same
  subscription that grants Verified/featured status in the directory) — see
  [LICENSE.md](./LICENSE.md).

## What's here

| Folder | What it is |
|---|---|
| [`casecheck-site/`](./casecheck-site) | Full, sanitized copy of the InstantHPI AI Council product suite — the Express server, the multi-model council pipeline, PDF/report generation, mailer, and every product landing page (13 products). No secrets or API keys are included; everything sensitive is read from environment variables you provide. |
| [`instanthpi-for-doctors/`](./instanthpi-for-doctors) | The physician-side automation prompts: `BUILD-PROMPTS.json` (copy-paste Claude Code prompts), the architecture writeup, and lessons from running it in a real solo practice. |

Both folders are meant to be cloned and run on their own — hand either one
to Claude Code (or any coding agent) and it should be able to reproduce the
working setup end to end, not just read a fragment.

### Not in here yet

This repo currently covers the AI Council product suite and the physician
automation prompts only. Additional bot projects (a fitness Telegram bot, a
grocery/épicerie bot, and language-learning bots) are planned additions,
pending sync from another machine — they are not included yet, so don't
assume they're here until this README says otherwise.

## Quick start

```bash
git clone https://github.com/carlosfalai/instanthpi-for-developers.git
cd instanthpi-for-developers/casecheck-site
npm install
cp render.yaml .render.yaml.reference   # see which env vars a real deploy needs
node server.cjs                          # runs locally; AI features need your own AWS Bedrock BAA + Stripe keys via env vars
```

For the physician-automation prompts:

```bash
cd instanthpi-for-developers/instanthpi-for-doctors
# Feed BUILD-PROMPTS.json to Claude Code (or any coding agent) to stand up
# the automation pipeline described in README.md, for your own practice.
```

## Want to get hired to build this for a physician?

1. Fork/clone this repo, get familiar with it.
2. List yourself for free at https://forms.instanthpi.ai/developers/signup.
3. Optional: subscribe ($50/month) to get **Verified** status (badge +
   featured placement at the top of the directory) and the
   **commercial-use license** for this code — one subscription grants both.
4. Physicians message you directly through a login-gated, unmoderated chat.
   InstantHPI is not a party to your agreement and takes no fee on whatever
   you and the physician agree to pay each other.

## Contact

cff@centremedicalfont.ca · https://instanthpi.ai
