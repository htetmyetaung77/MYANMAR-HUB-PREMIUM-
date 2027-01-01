'use strict';
/* Minify + content-hash the Mini App assets for fast, cacheable loads.
   Source stays readable: public/app.js + public/styles.css.
   Output: public/app.<hash>.min.js + public/styles.<hash>.min.css,
   and index.html references are rewritten to the hashed names so
   browsers/Telegram webview can cache them immutably for a year;
   any source change produces a new hash, so updates always reach users.
   Run after editing app.js/styles.css:  npm run build:assets
   (smoke test fails if index.html does not reference current hashes). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { minify } = require('terser');
const CleanCSS = require('clean-css');

const pub = path.join(__dirname, '..', 'public');
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);

async function main() {
  const jsSrc = fs.readFileSync(path.join(pub, 'app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(pub, 'styles.css'), 'utf8');

  const jsOut = await minify(jsSrc, { compress: true, mangle: true, format: { comments: false } });
  if (!jsOut.code) throw new Error('terser produced no output');
  const cssOut = new CleanCSS({ level: 2 }).minify(cssSrc);
  if (cssOut.errors && cssOut.errors.length) throw new Error('clean-css: ' + cssOut.errors.join('; '));

  const jsCode = `/*src:${hash(jsSrc)}*/` + jsOut.code;
  const cssCode = `/*src:${hash(cssSrc)}*/` + cssOut.styles;
  const jsName = `app.${hash(jsCode)}.min.js`;
  const cssName = `styles.${hash(cssCode)}.min.css`;

  // Remove stale hashed assets from previous builds.
  for (const f of fs.readdirSync(pub)) {
    if (/^(app|styles)\.[0-9a-f]{10}\.min\.(js|css)$/.test(f) && f !== jsName && f !== cssName) {
      fs.unlinkSync(path.join(pub, f));
    }
  }
  fs.writeFileSync(path.join(pub, jsName), jsCode);
  fs.writeFileSync(path.join(pub, cssName), cssCode);

  const indexPath = path.join(pub, 'index.html');
  let html = fs.readFileSync(indexPath, 'utf8');
  html = html
    .replace(/\/app(?:\.[0-9a-f]{10}\.min)?\.js/g, '/' + jsName)
    .replace(/\/styles(?:\.[0-9a-f]{10}\.min)?\.css/g, '/' + cssName);
  fs.writeFileSync(indexPath, html);

  const kb = (n) => (n / 1024).toFixed(1) + 'KB';
  console.log(`app.js    ${kb(Buffer.byteLength(jsSrc))} -> ${jsName} ${kb(Buffer.byteLength(jsCode))}`);
  console.log(`styles.css ${kb(Buffer.byteLength(cssSrc))} -> ${cssName} ${kb(Buffer.byteLength(cssCode))}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
