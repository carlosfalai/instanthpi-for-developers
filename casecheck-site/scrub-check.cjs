#!/usr/bin/env node
'use strict';
// scrub-check.cjs — pre-publish guard. Scans every public HTML page for
// strings that must never be published (internal emails, phone-like and
// QC-NAM-like identifiers). Exits 1 with a report if anything is found.
//
// Run before every commit/deploy:  node scrub-check.cjs
// The ONLY allowed @centremedicalfont.ca address on public pages is the
// published contact cff@centremedicalfont.ca.
const fs = require('fs');
const path = require('path');

// 2026-07-03 policy: the ONLY publishable contacts are info@instanthpi.ai
// and noreply@instanthpi.ai. Clinic-domain and gmail addresses never appear
// on public pages.
const FORBIDDEN = [
  { name: 'clinic email (@centremedicalfont.ca)',
    re: /[A-Za-z0-9._%+-]+@centremedicalfont\.ca/g,
    allow: () => false },
  { name: 'gmail/personal address', re: /[A-Za-z0-9._%+-]+@gmail\.com/g, allow: () => false },
  { name: 'QC NAM-like id (AAAA00000000)', re: /\b[A-Z]{4}\d{8}\b/g, allow: () => false },
  { name: 'phone-like number', re: /\b(?:\+1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]\d{3}[ .-]\d{4}\b/g, allow: () => false },
];

const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.html'));
let bad = 0;
for (const f of files) {
  const text = fs.readFileSync(path.join(__dirname, f), 'utf8');
  for (const rule of FORBIDDEN) {
    for (const m of text.match(rule.re) || []) {
      if (rule.allow(m)) continue;
      console.error(`LEAK  ${f}: ${rule.name} -> ${m}`);
      bad++;
    }
  }
}
if (bad) {
  console.error(`\n${bad} forbidden string(s) found. DO NOT PUBLISH until clean.`);
  process.exit(1);
}
console.log(`clean: ${files.length} html files, 0 forbidden strings`);
