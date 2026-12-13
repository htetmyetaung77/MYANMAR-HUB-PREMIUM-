'use strict';
/* Sets the bot menu button to open the Mini App.
   Usage: BOT_TOKEN=... WEBAPP_URL=https://your-domain npm run set-menu-button */
const fs = require('node:fs'); const path = require('node:path');
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
}
(async () => {
  const { BOT_TOKEN, WEBAPP_URL } = process.env;
  if (!BOT_TOKEN || !WEBAPP_URL) { console.error('Set BOT_TOKEN and WEBAPP_URL first (in .env or environment).'); process.exit(1); }
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setChatMenuButton`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ menu_button: { type: 'web_app', text: 'MYANMAR AI HUB', web_app: { url: WEBAPP_URL } } }),
  });
  console.log(await r.text());
})();
