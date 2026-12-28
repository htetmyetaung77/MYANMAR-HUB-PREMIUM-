'use strict';
/* Vercel serverless entry for MYANMAR AI HUB.
   Render still runs `node server.js` unchanged; this file only adapts
   the same request handler for @vercel/node.
   - DB init + Telegram bot setup (setWebhook/menu/commands) run once
     per cold start, cached in a module-level promise.
   - No setInterval here: the 30-min re-assert loop stays Render-only;
     on Vercel the setup re-runs on every cold start instead.
   - AI Video background create-retry loops cannot outlive a frozen
     function instance; jobs stay queued in Postgres and the existing
     reconcile-on-poll path refunds/restarts them. VIDEO_MAINTENANCE_MODE
     is ON, so non-admins cannot start jobs meanwhile. */
const { requestHandler, initDb, ensureTelegramBotSetup } = require('../server.js');

let initPromise = null;
function initOnce() {
  if (!initPromise) {
    initPromise = (async () => {
      // Bot setup is idempotent; cap the wait so a slow Telegram API
      // cannot eat the whole first request. If it does not finish, the
      // next cold start retries it.
      const botSetup = Promise.resolve()
        .then(() => ensureTelegramBotSetup())
        .catch((e) => console.error('Telegram bot setup failed:', e.message));
      const capped = Promise.race([
        botSetup,
        new Promise((r) => setTimeout(r, 10000)),
      ]);
      await Promise.allSettled([initDb(), capped]);
    })().catch((e) => {
      console.error('Serverless init failed:', e.message);
      initPromise = null; // allow retry on the next request
    });
  }
  return initPromise;
}

module.exports = async (req, res) => {
  await initOnce();
  return requestHandler(req, res);
};
