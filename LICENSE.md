# License

> **Plain-English summary — not legal advice.** This page describes the
> license terms in plain language so you know where you stand. It is **not**
> formal legal advice and creates no attorney-client relationship. If you
> need enforceable commercial-licensing language for your jurisdiction,
> consult a lawyer.

## The short version

- **Free for personal / non-commercial use.** Anyone may use, fork, modify,
  study, and learn from everything in this repository — for yourself, for
  fun, for a class, for your own non-commercial project, or (if you're a
  physician) to run in your own practice for your own patients without
  reselling it as a service.
- **Commercial use requires an active InstantHPI Developer subscription
  ($50/month).** "Commercial use" means anything like: building paid client
  work with this code, customizing or deploying it for a physician or
  clinic as a paid engagement, reselling deployments or customizations, or
  running it as a paid service on someone else's behalf.
- The **same $50/month subscription** that grants the commercial-use license
  also grants **Verified / Supporter status** (badge + featured placement)
  in the [InstantHPI Developers directory](https://instanthpi.ai/developers/).
  It is one subscription, two things at once.
- Your commercial rights track your subscription status: **active
  subscription = active commercial rights.** If the subscription lapses or
  is cancelled, the commercial-use grant ends; personal/non-commercial use
  remains free and unaffected. Verification is checked against InstantHPI's
  system (a webhook-driven flag), not on the honor system.
- Subscribe / manage your subscription:
  https://instanthpi.ai/developers/ ·
  signup + billing: https://forms.instanthpi.ai/developers/signup

## What's in this repository

1. **`casecheck-site/`** — a full, sanitized copy of the InstantHPI AI
   Council product suite (CaseCheck and its sibling `.check` products):
   Express server, PDF/report generation, mailer, the multi-model AI council
   pipeline, and every product landing page. Secrets, API keys, and PHI are
   never included — every credential is read from environment variables you
   supply yourself. Read `casecheck-site/README` equivalents (inline
   comments in `server.cjs`) and `render.yaml` for what environment
   variables a real deployment needs.
2. **`instanthpi-for-doctors/`** — the physician-automation prompts and
   docs: `BUILD-PROMPTS.json` (copy-paste Claude Code prompts to stand up
   the automation pipeline for a practice), plus the architecture notes and
   lessons learned running it for real.

Both are meant to be genuinely cloneable and runnable on their own — give
either one to Claude Code (or any coding agent) and it should be able to
reproduce the setup, not just read a fragment.

## No warranty

This code is provided "as is," without warranty of any kind. You are
responsible for your own security review, your own compliance obligations
(HIPAA/PHIPA/Loi 25/whatever applies in your jurisdiction), and your own
testing before using any of this with real patient data.

## Questions

Directory, signup, and the developer chat live at
https://forms.instanthpi.ai/developers. General contact:
cff@centremedicalfont.ca.
