// make-pdf.cjs — render a report HTML file to PDF in the sample.html template
// usage: node make-pdf.cjs <report.html> <out.pdf>
// Uses Edge headless (present on every Windows box; on Render use puppeteer).
const { execFileSync } = require('child_process');
const fs = require('fs');
const [html, out] = process.argv.slice(2);
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
              'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
execFileSync(EDGE, ['--headless','--disable-gpu','--no-pdf-header-footer',
  '--print-to-pdf=' + out, 'file:///' + html.replace(/\\/g,'/')]);
console.log('PDF ->', out);
