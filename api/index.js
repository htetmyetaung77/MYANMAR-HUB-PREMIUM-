'use strict';
/* Vercel serverless entry for MYANMAR AI HUB.
   Render still runs `node server.js` unchanged; this file only adapts
   the same request handler for @vercel/node.
   - DB init + Telegram bot setup (setWebhook/menu/commands) start once
     per cold start in the background (non-blocking); DB routes are
     time-boxed fail-open inside server.js.
   - No setInterval here: the 30-min re-assert loop stays Render-only.
     QA-39: bot setup is DB-marker cached (24h / payload-hash), so cold
     starts normally skip the Telegram profile calls entirely.
   - AI Video background create-retry loops cannot outlive a frozen
     function instance; jobs stay queued in Postgres and the existing
     reconcile-on-poll path refunds/restarts them. VIDEO_MAINTENANCE_MODE
     is ON, so non-admins cannot start jobs meanwhile. */
const { requestHandler, initDb, ensureTelegramBotSetup } = require('../server.js');

let initPromise = null;
function initOnce() {
  if (!initPromise) {
    initPromise = (async () => {
      // Non-blocking cold start: DB init + bot setup run in the
      // background, in parallel. The request handler itself gates
      // DB-backed routes via a time-boxed ensureDb (fail-open), and the
      // webhook time-boxes registration, so static/home/config/health
      // and /start never wait on bot setup or a slow DB init here.
      // Setup is marker-claimed; if this instance freezes mid-setup,
      // the claim goes stale in 10m and a later cold start retries.
      await Promise.allSettled([
        initDb(),
        Promise.resolve().then(() => ensureTelegramBotSetup())
          .catch((e) => console.error('Telegram bot setup failed:', e.message)),
      ]);
    })().catch((e) => {
      console.error('Serverless init failed:', e.message);
      initPromise = null; // allow retry on the next request
    });
  }
  return initPromise;
}

module.exports = async (req, res) => {
  initOnce(); // fire-and-forget; handler time-boxes DB access itself
  return requestHandler(req, res);
};
