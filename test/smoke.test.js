'use strict';
/* End-to-end smoke test: mock AI provider + real app server + real
   embedded PostgreSQL (devDependency `embedded-postgres`).
   Covers Telegram initData validation, auth, AI generation + credit
   deduction + idempotency, daily claim, payment submit (with screenshot
   stored in Postgres) + admin approval, referral reward, admin-only
   access, exact payment account details, and restart persistence:
   the app server is killed and restarted against the same database and
   user/credits/history/screenshot must still be there. */
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');

const BOT_TOKEN = '123456:test-bot-token';
// QA-39 unit checks: load server.js in-process with no DB/token so only
// the pure setup-decision/hash helpers run (spawnApp sets real test env).
delete process.env.DATABASE_URL; delete process.env.BOT_TOKEN;
const { botSetupDecision, botSetupHash } = require('../server.js');
const ADMIN_ID = 111111;
let failures = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? '✅' : '❌'} ${name} ${extra}`); if (!cond) failures++; };

function makeInitData(user, startParam) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: 'test-query',
    user: JSON.stringify(user),
    ...(startParam ? { start_param: startParam } : {}),
  });
  const pairs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`);
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  params.set('hash', crypto.createHmac('sha256', secret).update(pairs.join('\n')).digest('hex'));
  return params.toString();
}

async function main() {
  // --- QA-39: bot-setup marker decision (cached / claimed / backoff) ---
  const now0 = 1700000000000, H = 'hash-a';
  check('QA-39 setup runs with no marker', botSetupDecision(null, H, now0).run === true);
  check('QA-39 setup skipped while success marker fresh (<24h)',
    botSetupDecision({ hash: H, at: now0 - 3600000, state: 'ok' }, H, now0).run === false);
  check('QA-39 setup re-runs after 24h success TTL',
    botSetupDecision({ hash: H, at: now0 - 25 * 3600000, state: 'ok' }, H, now0).run === true);
  check('QA-39 setup re-runs immediately when payload hash changes',
    botSetupDecision({ hash: H, at: now0, state: 'ok' }, 'hash-b', now0).run === true);
  check('QA-39 setup skipped while another instance claim is fresh (<10m)',
    botSetupDecision({ hash: H, at: now0 - 60000, state: 'running' }, H, now0).run === false);
  check('QA-39 stale running claim is reclaimed (>10m)',
    botSetupDecision({ hash: H, at: now0 - 11 * 60000, state: 'running' }, H, now0).run === true);
  check('QA-39 failure backoff: no retry storm (<30m), retry after',
    botSetupDecision({ hash: H, at: now0 - 60000, state: 'failed' }, H, now0).run === false
    && botSetupDecision({ hash: H, at: now0 - 31 * 60000, state: 'failed' }, H, now0).run === true);
  check('QA-39 setup hash ignores webhook secret value',
    botSetupHash([['setWebhook', { url: 'https://x.example/api/telegram/webhook', secret_token: 'aaa' }]])
    === botSetupHash([['setWebhook', { url: 'https://x.example/api/telegram/webhook', secret_token: 'bbb' }]]));

  // mock OpenAI-compatible provider; aiMode 'text-ok' simulates a retired
  // provider endpoint returning 200 text/plain "OK" instead of JSON
  let aiMode = 'json';
  const ai = http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c);
    req.on('end', () => {
      if (aiMode === 'provider-error') {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: { message: 'quota exceeded for org SECRET-DETAIL-XYZ' } }));
      }
      if (aiMode === 'text-ok') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        return res.end('OK');
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'စမ်းသပ် AI ရလဒ် ✨' } }] }));
    });
  });
  await new Promise(r => ai.listen(0, r));
  const aiPort = ai.address().port;

  // mock Telegram Bot API: records every call; chat 333333 has blocked the bot
  const tgCalls = [];
  const tgMock = http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c);
    req.on('end', () => {
      const method = req.url.split('/').pop();
      const payload = JSON.parse(body || '{}');
      tgCalls.push({ method, payload });
      if (method === 'sendMessage' && String(payload.chat_id) === '333333') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, description: 'Forbidden: bot was blocked by the user' }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, result: true }));
    });
  });
  await new Promise(r => tgMock.listen(0, r));
  const tgPort = tgMock.address().port;
  const tgSentTo = chatId => tgCalls.filter(c => c.method === 'sendMessage' && String(c.payload.chat_id) === String(chatId));

  // mock MiniMax official video API
  let videoCreateMode = 'ok';
  let failTerminalQueries = 0;
  const videoCreates = [];
  const minimaxMock = http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c);
    req.on('end', () => {
      const payload = JSON.parse(body || '{}');
      if (req.method === 'POST' && req.url === '/v2/video_generation') {
        videoCreates.push({ payload, auth: req.headers.authorization });
        if (videoCreateMode === 'fail') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: { message: 'mock provider failure with secret-looking detail' } }));
        }
        const prompt = payload.content?.[0]?.text || '';
        const taskId = prompt.includes('fail-terminal') ? 'task-fail-terminal' : `task-ok-${videoCreates.length}`;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ task_id: taskId, status: 'queued' }));
      }
      const q = req.url.match(/^\/v2\/query\/video_generation\/(.+)$/);
      if (req.method === 'GET' && q) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        if (decodeURIComponent(q[1]) === 'task-fail-terminal') {
          // first query (immediate post-create refresh) still running,
          // later polls terminal-fail so the poll-refund path is exercised
          failTerminalQueries++;
          return res.end(JSON.stringify({ task: { status: failTerminalQueries === 1 ? 'running' : 'failed' } }));
        }
        return res.end(JSON.stringify({ task: { status: 'succeeded', content: { url: 'https://example.com/video.mp4' } } }));
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'not found' }));
    });
  });
  await new Promise(r => minimaxMock.listen(0, r));
  const minimaxPort = minimaxMock.address().port;

  // mock Agnes video API (create + retrieve)
  let agnesCreateMode = 'ok';
  let agnesQueueFullRemaining = 0;
  const agnesCreates = [];
  const agnesQueries = [];
  const agnesQueryCounts = {};
  const agnesMock = http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c);
    req.on('end', () => {
      const payload = JSON.parse(body || '{}');
      if (req.method === 'POST' && req.url === '/v1/videos') {
        agnesCreates.push({ payload, auth: req.headers.authorization });
        if (agnesCreateMode === 'fail') {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: { message: 'mock agnes failure with secret-looking detail' } }));
        }
        if (agnesCreateMode === 'bad-request') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: { message: 'mock agnes bad request with secret-looking detail' } }));
        }
        if (agnesCreateMode === 'queue-full-always'
          || (agnesCreateMode === 'queue-full-then-ok' && agnesQueueFullRemaining > 0)) {
          if (agnesQueueFullRemaining > 0) agnesQueueFullRemaining--;
          res.writeHead(503, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: { message: 'video queue is full, please retry later' } }));
        }
        const prompt = payload.prompt || '';
        const videoId = prompt.includes('fail-terminal') ? 'agnes-fail-terminal'
          : prompt.includes('agnes-stuck') ? 'agnes-stuck-1'
          : prompt.includes('agnes-list-slow') ? 'agnes-list-slow-1'
          : prompt.includes('agnes-slow') ? 'agnes-slow-1'
          : `agnes-ok-${agnesCreates.length}`;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ video_id: videoId, status: 'queued' }));
      }
      if (req.method === 'GET' && req.url.startsWith('/agnesapi?')) {
        const u = new URL(req.url, 'http://localhost');
        const videoId = u.searchParams.get('video_id');
        agnesQueries.push({ videoId, modelName: u.searchParams.get('model_name'), auth: req.headers.authorization });
        agnesQueryCounts[videoId] = (agnesQueryCounts[videoId] || 0) + 1;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        if (videoId === 'agnes-fail-terminal') {
          // first query (immediate post-create refresh) still running,
          // later polls terminal-fail so the poll-refund path is exercised
          return res.end(JSON.stringify({ status: agnesQueryCounts[videoId] === 1 ? 'running' : 'failed' }));
        }
        if (videoId === 'agnes-stuck-1') {
          // never finishes: only the stuck-job timeout can free it
          return res.end(JSON.stringify({ status: 'running' }));
        }
        if (videoId === 'agnes-list-slow-1' && agnesQueryCounts[videoId] === 1) {
          return res.end(JSON.stringify({ status: 'running' }));
        }
        if (videoId === 'agnes-slow-1' && agnesQueryCounts[videoId] <= 2) {
          // create-refresh + one busy-check reconcile stay running;
          // the next reconcile sees it completed
          return res.end(JSON.stringify({ status: 'running' }));
        }
        return res.end(JSON.stringify({ status: 'completed', url: 'https://example.com/agnes-video.mp4' }));
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'not found' }));
    });
  });
  await new Promise(r => agnesMock.listen(0, r));
  const agnesPort = agnesMock.address().port;

  // mock CLōD video API (create + poll; base URL includes /v1)
  let clodCreateMode = 'ok';
  let clodCapacityRemaining = 0;
  const clodCreates = [];
  const clodQueries = [];
  const clodQueryCounts = {};
  const clodMock = http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c);
    req.on('end', () => {
      const payload = JSON.parse(body || '{}');
      if (req.method === 'POST' && req.url === '/v1/videos') {
        clodCreates.push({ payload, auth: req.headers.authorization,
          idempotencyKey: req.headers['idempotency-key'] });
        if (clodCreateMode === 'balance-fail') {
          res.writeHead(402, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: { code: 'insufficient_balance',
            message: 'mock clod insufficient balance with secret-looking detail' } }));
        }
        if (clodCreateMode === 'capacity-then-ok' && clodCapacityRemaining > 0) {
          clodCapacityRemaining--;
          res.writeHead(503, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: { code: 'model_at_capacity',
            message: 'model_at_capacity, please retry later' } }));
        }
        const videoId = `clod-ok-${clodCreates.length}`;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ id: videoId, status: 'queued' }));
      }
      const q = req.url.match(/^\/v1\/videos\/(.+)$/);
      if (req.method === 'GET' && q) {
        const videoId = decodeURIComponent(q[1]);
        clodQueries.push({ videoId, auth: req.headers.authorization });
        clodQueryCounts[videoId] = (clodQueryCounts[videoId] || 0) + 1;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        // first query (immediate post-create refresh) still in progress,
        // later polls completed with a signed download_url
        if (clodQueryCounts[videoId] === 1) {
          return res.end(JSON.stringify({ id: videoId, status: 'in_progress' }));
        }
        return res.end(JSON.stringify({ id: videoId, status: 'completed',
          download_url: 'https://example.com/clod-video.mp4?sig=test' }));
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'not found' }));
    });
  });
  await new Promise(r => clodMock.listen(0, r));
  const clodPort = clodMock.address().port;

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mah-test-'));
  const port = 18765;
  const pgPort = 20000 + Math.floor(Math.random() * 20000);

  // Start a real embedded PostgreSQL. Postgres refuses to run as root, so
  // when tests run as root (this VM), copy the embedded-postgres binaries to
  // a world-readable temp dir and run the helper as `nobody`.
  let pgProc;
  const helperArgs = [path.join(__dirname, 'pg-helper.js'), String(pgPort), path.join(tmp, 'pgdata')];
  if (process.getuid && process.getuid() === 0) {
    const stage = path.join(tmp, 'stage');
    fs.mkdirSync(path.join(stage, 'node_modules', '@embedded-postgres'), { recursive: true, verbatimSymlinks: true });
    const nm = path.join(__dirname, '..', 'node_modules');
    for (const d of fs.readdirSync(nm)) {
      if (d === '@embedded-postgres') continue;
      fs.cpSync(path.join(nm, d), path.join(stage, 'node_modules', d), { recursive: true, verbatimSymlinks: true });
    }
    for (const d of fs.readdirSync(path.join(nm, '@embedded-postgres'))) {
      fs.cpSync(path.join(nm, '@embedded-postgres', d), path.join(stage, 'node_modules', '@embedded-postgres', d), { recursive: true, verbatimSymlinks: true });
    }
    fs.copyFileSync(path.join(__dirname, 'pg-helper.js'), path.join(stage, 'pg-helper.js'));
    execFileSync('chmod', ['-R', 'a+rX', stage]);
    fs.chmodSync(tmp, 0o777);
    pgProc = spawn('su', ['-s', '/bin/sh', 'nobody', '-c',
      `HOME=${tmp} node ${path.join(stage, 'pg-helper.js')} ${pgPort} ${path.join(tmp, 'pgdata')}`],
      { stdio: ['ignore', 'pipe', 'pipe'] });
  } else {
    pgProc = spawn('node', helperArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
  }
  await new Promise((resolve, reject) => {
    let out = '';
    pgProc.stdout.on('data', d => { out += d; if (out.includes('READY')) resolve(); });
    pgProc.stderr.on('data', d => process.stderr.write('[pg] ' + d));
    pgProc.on('exit', code => reject(new Error('embedded postgres exited early: ' + code)));
    setTimeout(() => reject(new Error('embedded postgres start timeout')), 120000);
  });
  const databaseUrl = `postgresql://postgres:test-password@127.0.0.1:${pgPort}/mah_test`;

  let app;
  const spawnApp = (extraEnv = {}) => {
    app = spawn('node', ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT: String(port), BOT_TOKEN, BOT_USERNAME: 'MyanmarAIHubBot',
        ADMIN_TELEGRAM_IDS: String(ADMIN_ID), SESSION_SECRET: 'test-secret',
        AI_API_KEY: 'test-key', AI_API_BASE_URL: `http://127.0.0.1:${aiPort}/v1`, AI_MODEL: 'test-model',
        DATABASE_URL: databaseUrl, ALLOW_DEV_AUTH: 'false',
        WEBAPP_URL: 'https://myanmar-ai-hub.example.com',
        TELEGRAM_API_BASE_URL: `http://127.0.0.1:${tgPort}`,
        CLOD_API_KEY: '', CLOD_API_BASE_URL: `http://127.0.0.1:${clodPort}/v1`,
        CLOD_VIDEO_MODEL: 'clod/wan2p2-ti2v-5b', VIDEO_GLOBAL_DAILY_LIMIT: '',
        AGNES_API_KEY: '', AGNES_API_BASE_URL: `http://127.0.0.1:${agnesPort}`,
        AGNES_VIDEO_MODEL: 'agnes-video-2.5-flash',
        MINIMAX_API_KEY: '', MINIMAX_API_BASE_URL: `http://127.0.0.1:${minimaxPort}`,
        MINIMAX_VIDEO_MODEL: 'MiniMax-H3-Lite', VIDEO_DAILY_LIMIT: '5',
        // Empty = unset-equivalent: maintenance defaults ON. Phases that
        // exercise normal user video flows pass 'false' explicitly.
        VIDEO_MAINTENANCE_MODE: '', MADS_SECRET: 'test-mads-secret', TADS_WEBHOOK_SECRET: 'test-tads-secret', ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    app.stderr.on('data', d => process.stderr.write('[app] ' + d));
    return app;
  };
  spawnApp();
  const base = `http://127.0.0.1:${port}`;
  const call = async (p, { method = 'GET', token, body, headers = {} } = {}) => {
    const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  try {
    let healthy = false;
    for (let i = 0; i < 100; i++) {
      try { const h = await fetch(base + '/api/health'); if (h.ok && (await h.json()).ok) { healthy = true; break; } } catch {}
      await new Promise(r => setTimeout(r, 200));
    }
    check('Health ok with Postgres connected', healthy);

    const cfg = await call('/api/config');
    const pm = Object.fromEntries(cfg.data.paymentMethods.map(m => [m.id, m]));
    check('KBZPay exact', pm.kbzpay.phone === '09420236393' && pm.kbzpay.accountName === 'MG Htet MYET Aung');
    check('WavePay exact', pm.wavepay.phone === '09779944100' && pm.wavepay.accountName === 'Htet Myat Aung');
    check('AYA Pay exact', pm.ayapay.phone === '09779944100' && pm.ayapay.accountName === 'Htet MYET Aung');
    check('Config creator + version', cfg.data.creator === 'Creator by HTET MYET AUNG' && Boolean(cfg.data.appVersion));

    const bad = await call('/api/auth/telegram', { method: 'POST', body: { initData: 'user=%7B%22id%22%3A999%7D&auth_date=1&hash=deadbeef' } });
    check('Forged initData rejected', bad.status >= 400, `(${bad.status})`);

    const admin = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: ADMIN_ID, first_name: 'Admin', username: 'admin' }) } });
    check('Admin Telegram auth', admin.status === 200 && admin.data.user.isAdmin === true);
    const user1 = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 222222, first_name: 'Htet', username: 'htet' }) } });
    check('User auth + welcome credits', user1.status === 200 && user1.data.user.balance === 10, `(balance=${user1.data.user.balance})`);
    const t1 = user1.data.token, ta = admin.data.token;

    check('Video unconfigured in config/health booleans only, maintenance defaults ON',
      cfg.data.videoConfigured === false && cfg.data.videoProvider === null
      && cfg.data.videoMaintenance === true
      && !JSON.stringify(cfg.data).includes('MINIMAX_API_KEY')
      && !JSON.stringify(cfg.data).includes('AGNES_API_KEY'));
    const videoUnconfigured = await call('/api/video/generate', { method: 'POST', token: t1,
      body: { prompt: 'Yangon sunset', ratio: '9:16', duration: 5, resolution: '768P', idempotencyKey: 'video-unconfigured' } });
    const meUnconfigured = await call('/api/me', { token: t1 });
    check('Video maintenance (default ON) -> 503 VIDEO_MAINTENANCE, no deduction, no provider call',
      videoUnconfigured.status === 503 && videoUnconfigured.data.code === 'VIDEO_MAINTENANCE'
      && meUnconfigured.data.user.balance === 10
      && videoCreates.length === 0 && agnesCreates.length === 0,
      `(status=${videoUnconfigured.status} code=${videoUnconfigured.data.code} balance=${meUnconfigured.data.user.balance} creates=${videoCreates.length})`);

    const tools = await call('/api/tools', { token: t1 });
    check('10 AI tools', tools.data.tools.length === 10);

    const gen = await call('/api/ai/generate', { method: 'POST', token: t1, body: { toolId: 'fb-caption', input: 'tea shop', language: 'my', idempotencyKey: 'gen-1' } });
    check('AI generation + deduction', gen.status === 200 && gen.data.balance === 9, `(balance=${gen.data.balance})`);
    const dup = await call('/api/ai/generate', { method: 'POST', token: t1, body: { toolId: 'fb-caption', input: 'tea shop', language: 'my', idempotencyKey: 'gen-1' } });
    check('Duplicate generation not double-charged', dup.data.balance === 9 && dup.data.duplicate === true);
    aiMode = 'text-ok';
    const badAi = await call('/api/ai/generate', { method: 'POST', token: t1, body: { toolId: 'fb-caption', input: 'tea shop', language: 'my', idempotencyKey: 'gen-bad-ai' } });
    aiMode = 'json';
    const meBadAi = await call('/api/me', { token: t1 });
    check('Non-JSON AI response -> friendly error, no deduction, no parse error leaked',
      badAi.status >= 400 && /Credits မဖြတ်ထားပါ/.test(badAi.data.error || '') &&
      !/not valid JSON|Unexpected token/i.test(badAi.data.error || '') &&
      meBadAi.data.user.balance === 9,
      `(status=${badAi.status} error=${badAi.data.error} balance=${meBadAi.data.user.balance})`);
    aiMode = 'provider-error';
    const provErr = await call('/api/ai/generate', { method: 'POST', token: t1, body: { toolId: 'fb-caption', input: 'tea shop', language: 'my', idempotencyKey: 'gen-prov-err' } });
    aiMode = 'json';
    const meProvErr = await call('/api/me', { token: t1 });
    check('Provider HTTP error -> friendly Burmese only, no detail leaked, no deduction',
      provErr.status === 502 && provErr.data.code === 'AI_PROVIDER_ERROR' &&
      /ခဏစောင့်ပြီး ပြန်စမ်းပါ/.test(provErr.data.error || '') &&
      !/SECRET-DETAIL|quota|429|provider/i.test(provErr.data.error || '') &&
      meProvErr.data.user.balance === 9,
      `(status=${provErr.status} error=${provErr.data.error} balance=${meProvErr.data.user.balance})`);
    const appJsSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
    check('Client: insufficient-credits Watch Ad prompt + result Share with bot link',
      appJsSrc.includes("e.code === 'INSUFFICIENT_CREDITS'") && appJsSrc.includes('data-watch-ad') &&
      appJsSrc.includes('watchAdGet') && appJsSrc.includes("id=\"out-share\"") && appJsSrc.includes('botLink()'));
    const premium = await call('/api/ai/generate', { method: 'POST', token: t1, body: { toolId: 'marketing', input: 'x', language: 'en', idempotencyKey: 'gen-2' } });
    check('Premium tool blocked on FREE', premium.status === 403);

    const daily = await call('/api/wallet/daily-claim', { method: 'POST', token: t1, body: {} });
    check('Daily claim', daily.status === 200 && daily.data.balance === 14);
    const daily2 = await call('/api/wallet/daily-claim', { method: 'POST', token: t1, body: {} });
    check('Daily claim once only', daily2.status === 409);

    // referral: user2 joins with user1's code
    const ref = await call('/api/referral', { token: t1 });
    check('Referral link uses named Mini App', ref.data.link.startsWith('https://t.me/MyanmarAIHubBot/aihubbot?startapp=ref_'));
    const user2 = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 333333, first_name: 'Friend' }, ref.data.code) } });
    check('Referred user joins', user2.status === 200);
    const me1 = await call('/api/me', { token: t1 });
    check('Referral reward credited (+20)', me1.data.user.balance === 34, `(balance=${me1.data.user.balance})`);
    // Mini Ads rewarded: client claim +3, idempotent, cooldown, auth (fresh user)
    const adUser = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 444444, first_name: 'AdFan' }) } });
    const tAd = adUser.data.token;
    const ad1 = await call('/api/wallet/ad-reward', { method: 'POST', token: tAd, body: { idempotencyKey: 'ad-test-1' } });
    check('Ad reward client claim +3', ad1.status === 200 && ad1.data.claimed === 3 && ad1.data.balance === 13, `(status=${ad1.status} balance=${ad1.data.balance})`);
    const adDup = await call('/api/wallet/ad-reward', { method: 'POST', token: tAd, body: { idempotencyKey: 'ad-test-1' } });
    check('Ad reward duplicate not double-granted', adDup.status === 200 && adDup.data.claimed === 0 && adDup.data.balance === 13);
    const adCool = await call('/api/wallet/ad-reward', { method: 'POST', token: tAd, body: { idempotencyKey: 'ad-test-2' } });
    check('Ad reward cooldown 429', adCool.status === 429);
    const adUnauth = await call('/api/wallet/ad-reward', { method: 'POST', body: { idempotencyKey: 'ad-test-3' } });
    check('Ad reward unauthenticated 401', adUnauth.status === 401);
    // Mini Ads signed callback
    const madsSig = (block, user, ts) => crypto.createHmac('sha256', 'test-mads-secret').update(`${block}:${user}:${ts}`).digest('hex');
    const tsNow = Math.floor(Date.now() / 1000);
    const cbBad = await call(`/mads-reward?user=444444&block=mb-a54f70cf5c&ts=${tsNow}&sig=deadbeef`);
    check('Mads callback bad sig 403', cbBad.status === 403);
    const tsStale = tsNow - 3600;
    const cbStale = await call(`/mads-reward?user=444444&block=mb-a54f70cf5c&ts=${tsStale}&sig=${madsSig('mb-a54f70cf5c', '444444', tsStale)}`);
    check('Mads callback stale ts 403', cbStale.status === 403);
    const cbWrongBlock = await call(`/mads-reward?user=444444&block=mb-0000000000&ts=${tsNow}&sig=${madsSig('mb-0000000000', '444444', tsNow)}`);
    check('Mads callback wrong block 403', cbWrongBlock.status === 403);
    const cb1 = await call(`/mads-reward?user=444444&block=mb-a54f70cf5c&ts=${tsNow}&sig=${madsSig('mb-a54f70cf5c', '444444', tsNow)}`);
    check('Mads callback grants +3', cb1.status === 200 && cb1.data.claimed === 3, `(status=${cb1.status} claimed=${cb1.data.claimed})`);
    const cbReplay = await call(`/mads-reward?user=444444&block=mb-a54f70cf5c&ts=${tsNow}&sig=${madsSig('mb-a54f70cf5c', '444444', tsNow)}`);
    check('Mads callback replay no double', cbReplay.status === 200 && cbReplay.data.claimed === 0);
    // shared daily cap: already 6 today, 3 more callbacks = 15, next capped
    for (let i = 1; i <= 3; i++) {
      const ts = tsNow + i;
      const cb = await call(`/mads-reward?user=444444&block=mb-a54f70cf5c&ts=${ts}&sig=${madsSig('mb-a54f70cf5c', '444444', ts)}`);
      check(`Mads callback cap fill ${i}`, cb.status === 200 && cb.data.claimed === 3);
    }
    const tsCap = tsNow + 9;
    const cbCap = await call(`/mads-reward?user=444444&block=mb-a54f70cf5c&ts=${tsCap}&sig=${madsSig('mb-a54f70cf5c', '444444', tsCap)}`);
    check('Mads shared daily cap 15', cbCap.status === 200 && cbCap.data.claimed === 0 && cbCap.data.capped === true);
    // TADS reward webhook (signed POST, +3, shared cap, idempotent)
    const tadsUser = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 777001, first_name: 'TadsFan' }) } });
    check('TADS test user registered', tadsUser.status === 200);
    const tadsCall = (payload, t, secret = 'test-tads-secret') => {
      const raw = JSON.stringify(payload);
      const v1 = crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
      return call('/tads-reward', { method: 'POST', body: payload, headers: { 'X-TADS-Signature': `t=${t},v1=${v1}` } });
    };
    const tNow = Math.floor(Date.now() / 1000);
    const tBad = await tadsCall({ telegram_id: 777001, widget_id: 14800 }, tNow, 'wrong-secret');
    check('TADS bad signature 401', tBad.status === 401);
    const tExpired = await tadsCall({ telegram_id: 777001, widget_id: 14800 }, tNow - 3600);
    check('TADS expired signature 401', tExpired.status === 401);
    const tUnsigned = await call('/tads-reward', { method: 'POST', body: { telegram_id: 777001, widget_id: 14800 } });
    check('TADS unsigned 401', tUnsigned.status === 401);
    const tWrongWidget = await tadsCall({ telegram_id: 777001, widget_id: 99999 }, tNow);
    check('TADS wrong widget 400', tWrongWidget.status === 400);
    const tUnknown = await tadsCall({ telegram_id: 999999999, widget_id: 14800 }, tNow);
    check('TADS unknown user 200 no grant', tUnknown.status === 200 && tUnknown.data.claimed === 0 && tUnknown.data.unknownUser === true);
    const t1st = await tadsCall({ telegram_id: 777001, widget_id: 14800 }, tNow);
    check('TADS valid grants +3', t1st.status === 200 && t1st.data.claimed === 3, `(status=${t1st.status} claimed=${t1st.data.claimed})`);
    const tReplay = await tadsCall({ telegram_id: 777001, widget_id: 14800 }, tNow);
    check('TADS replay no double', tReplay.status === 200 && tReplay.data.claimed === 0 && tReplay.data.duplicate === true);
    for (let i = 1; i <= 4; i++) {
      const tr = await tadsCall({ telegram_id: 777001, widget_id: 14800 }, tNow + i);
      check(`TADS cap fill ${i}`, tr.status === 200 && tr.data.claimed === 3);
    }
    const tCap = await tadsCall({ telegram_id: 777001, widget_id: 14800 }, tNow + 9);
    check('TADS shared daily cap 15', tCap.status === 200 && tCap.data.claimed === 0 && tCap.data.capped === true);
    const cfgAds = await call('/api/config');
    check('Config miniAds rules, no secret', cfgAds.data.miniAds?.blockId === 'mb-a54f70cf5c' && cfgAds.data.miniAds?.rewardCredits === 3 && cfgAds.data.miniAds?.dailyCapCredits === 15 && !JSON.stringify(cfgAds.data).includes('test-mads-secret'));
    const miniAdsIndexHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
    check('MiniAds SDK script order', miniAdsIndexHtml.indexOf('telegram-web-app.js') < miniAdsIndexHtml.indexOf('app.miniempire.app/mads/sdk.js'));
    // Speed: index must reference current content-hashed minified assets
    // (run `npm run build:assets` after editing app.js/styles.css), SDKs
    // deferred so they don't block first paint.
    {
      const crypto = require('crypto');
      const pubDir = path.join(__dirname, '..', 'public');
      const ref = (re) => (miniAdsIndexHtml.match(re) || [])[1];
      const jsRef = ref(/\/(app\.[0-9a-f]{10}\.min\.js)/);
      const cssRef = ref(/\/(styles\.[0-9a-f]{10}\.min\.css)/);
      const hashOf = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(pubDir, f))).digest('hex').slice(0, 10);
      check('Hashed minified assets current + SDKs deferred (speed)',
        !!jsRef && !!cssRef
        && jsRef === `app.${hashOf(jsRef)}.min.js`
        && cssRef === `styles.${hashOf(cssRef)}.min.css`
        && fs.readFileSync(path.join(pubDir, jsRef), 'utf8').startsWith(`/*src:${hashOf('app.js')}*/`)
        && fs.readFileSync(path.join(pubDir, cssRef), 'utf8').startsWith(`/*src:${hashOf('styles.css')}*/`)
        && fs.statSync(path.join(pubDir, jsRef)).size < fs.statSync(path.join(pubDir, 'app.js')).size
        && miniAdsIndexHtml.includes('defer src="https://telegram.org/js/telegram-web-app.js"')
        && miniAdsIndexHtml.includes('defer src="https://app.miniempire.app/mads/sdk.js"')
        && miniAdsIndexHtml.includes('defer src="https://w.tads.me/widget.js"'));
    }
    const miniAdsAppJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
    check('MiniAds init + Watch ad UI', miniAdsAppJs.includes("blockId: 'mb-a54f70cf5c'") && miniAdsAppJs.includes("botId: '8817350774'") && miniAdsAppJs.includes('ကြော်ငြာကြည့်ပြီး Credits ယူပါ') && miniAdsAppJs.includes('+3 Credits') && miniAdsAppJs.includes('(+3)') && !miniAdsAppJs.includes('+2 Credits'));
    check('Adsterra Smartlink sponsored card (labelled, no-credit, external openLink)',
      miniAdsAppJs.includes('https://full-measure.org/4/90b63f6b594c090730ebeb45d617950a')
      && miniAdsAppJs.includes('data-sponsored-deals') && miniAdsAppJs.includes('sponsoredCardHtml()')
      && miniAdsAppJs.includes('🔥 ဒီနေ့အတွက် အထူး Deals') && miniAdsAppJs.includes("🔥 Today's Special Deals")
      && miniAdsAppJs.includes('credit မရပါ') && miniAdsAppJs.includes('Sponsored link (no credits)')
      && miniAdsAppJs.includes('tg.openLink(SPONSORED_DEALS_URL)'));
    const serverJs = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    check('DB init serialized across instances (advisory xact lock before SCHEMA, retry kept)',
      serverJs.includes('pg_advisory_xact_lock($1, $2)')
      && serverJs.indexOf('pg_advisory_xact_lock') < serverJs.indexOf('await client.query(SCHEMA)')
      && serverJs.includes('attempt >= 3'));
    check('Cold-start: batched seeds + schema marker fast path + time-box fail-open',
      serverJs.includes('plans.flat()') && serverJs.includes('pkgs.flat()') && serverJs.includes('settings.flat()')
      && serverJs.includes("SCHEMA_MARKER_KEY = 'schema_ready_v1'")
      && serverJs.includes('timeBox(initDb(), DB_INIT_WAIT_MS')
      && serverJs.includes('connectionTimeoutMillis: 5000')
      && serverJs.includes('AbortSignal.timeout(timeoutMs)') && serverJs.includes('timeoutMs = 10000'));
    const apiIndexJs = fs.readFileSync(path.join(__dirname, '..', 'api', 'index.js'), 'utf8');
    check('Cold-start: serverless entry non-blocking (no await initOnce on request path)',
      apiIndexJs.includes('initOnce(); // fire-and-forget') && !apiIndexJs.includes('await initOnce()'));
    const snowCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'styles.css'), 'utf8');
    check('December snowfall (Dec-only, reduced-motion, visibility pause, pointer-events none)',
      miniAdsAppJs.includes('SNOW_ENABLED') && miniAdsAppJs.includes('getMonth() !== 11') &&
      miniAdsAppJs.includes('prefers-reduced-motion') && miniAdsAppJs.includes('visibilitychange') &&
      snowCss.includes('.snow-canvas') && snowCss.includes('pointer-events:none'));

    // payment flow
    const pngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    const pay = await call('/api/payments', { method: 'POST', token: t1, body: { kind: 'credits', itemId: 'credits-100', method: 'kbzpay', transactionId: 'TXN123456', amountMmk: 3000, screenshot: 'data:image/png;base64,' + pngB64 } });
    check('Payment submitted pending', pay.status === 201 && pay.data.status === 'pending');
    const payDup = await call('/api/payments', { method: 'POST', token: t1, body: { kind: 'credits', itemId: 'credits-100', method: 'kbzpay', transactionId: 'TXN123456', amountMmk: 3000 } });
    check('Duplicate transaction rejected', payDup.status === 409);
    const notAdmin = await call(`/api/admin/payments/${pay.data.id}/approve`, { method: 'POST', token: t1, body: {} });
    check('Non-admin cannot approve', notAdmin.status === 403);
    const approve = await call(`/api/admin/payments/${pay.data.id}/approve`, { method: 'POST', token: ta, body: {} });
    check('Admin approval adds credits (+100)', approve.status === 200 && approve.data.balance === 134, `(balance=${approve.data.balance})`);
    const approve2 = await call(`/api/admin/payments/${pay.data.id}/approve`, { method: 'POST', token: ta, body: {} });
    check('Double approval blocked', approve2.status === 409);

    const stats = await call('/api/admin/stats', { token: ta });
    check('Admin stats', stats.status === 200 && stats.data.totalUsers === 5 && stats.data.totalGenerations === 1);
    // Admin/owner unlimited: premium tool free repeatedly, balance untouched
    const adminTools = await call('/api/tools', { token: ta });
    check('Admin tools list shows 0 cost / unlimited', adminTools.data.unlimited === true
      && adminTools.data.tools.every(t => t.cost === 0 && t.premium === false));
    const adminGen1 = await call('/api/ai/generate', { method: 'POST', token: ta, body: { toolId: 'marketing', input: 'tea shop', language: 'en', idempotencyKey: 'admin-gen-1' } });
    const adminGen2 = await call('/api/ai/generate', { method: 'POST', token: ta, body: { toolId: 'marketing', input: 'coffee shop', language: 'en', idempotencyKey: 'admin-gen-2' } });
    check('Admin premium AI tool free repeatedly, no deduction (balance 10)',
      adminGen1.status === 200 && adminGen2.status === 200
      && adminGen1.data.creditsUsed === 0 && adminGen2.data.creditsUsed === 0
      && adminGen1.data.balance === 10 && adminGen2.data.balance === 10,
      `(s=${adminGen1.status}/${adminGen2.status} b=${adminGen1.data.balance}/${adminGen2.data.balance})`);

    const hist = await call('/api/history', { token: t1 });
    check('Generation history saved', hist.data.history.length === 1);
    const home = await fetch(base + '/');
    check('Web app serves', home.status === 200 && (await home.text()).includes('MYANMAR AI HUB'));

    const shot = await fetch(`${base}/api/admin/payments/${pay.data.id}/screenshot`, { headers: { Authorization: 'Bearer ' + ta } });
    const shotBytes = Buffer.from(await shot.arrayBuffer());
    check('Payment screenshot served from Postgres', shot.status === 200 && shotBytes.equals(Buffer.from(pngB64, 'base64')));
    const shotJson = await call(`/api/admin/payments/${pay.data.id}/screenshot?format=json`, { token: ta });
    check('Payment screenshot data URL for Telegram WebView', shotJson.status === 200 && shotJson.data.dataUrl === 'data:image/png;base64,' + pngB64);

    // --- restart persistence: kill the app server, restart against same DB ---
    app.kill();
    await new Promise(r => app.on('exit', r));
    spawnApp({ MINIMAX_API_KEY: 'test-minimax-key', VIDEO_DAILY_LIMIT: '2', VIDEO_MAINTENANCE_MODE: 'false', TADS_WEBHOOK_SECRET: '' });
    let healthy2 = false;
    for (let i = 0; i < 100; i++) {
      try { const h = await fetch(base + '/api/health'); if (h.ok && (await h.json()).ok) { healthy2 = true; break; } } catch {}
      await new Promise(r => setTimeout(r, 200));
    }
    check('Health ok after restart', healthy2);
    const tNoSecret = await call('/tads-reward', { method: 'POST', body: { telegram_id: 777001, widget_id: 14800 }, headers: { 'X-TADS-Signature': 't=1,v1=deadbeef' } });
    check('TADS missing secret fail-closed 503', tNoSecret.status === 503);
    const meAfter = await call('/api/me', { token: t1 });
    check('User + credits survive restart', meAfter.status === 200 && meAfter.data.user.balance === 134, `(balance=${meAfter.data.user?.balance})`);
    const histAfter = await call('/api/history', { token: t1 });
    check('History survives restart', histAfter.data.history.length === 1);
    const shotAfter = await fetch(`${base}/api/admin/payments/${pay.data.id}/screenshot`, { headers: { Authorization: 'Bearer ' + ta } });
    const shotAfterBytes = Buffer.from(await shotAfter.arrayBuffer());
    check('Screenshot survives restart', shotAfter.status === 200 && shotAfterBytes.equals(Buffer.from(pngB64, 'base64')));
    const statsAfter = await call('/api/admin/stats', { token: ta });
    check('Admin stats survive restart', statsAfter.data.totalUsers === 5 && statsAfter.data.approvedRevenueMmk === 3000);

    // --- Telegram bot: startup self-setup (webhook/menu/commands) ---
    const setWebhook = tgCalls.find(c => c.method === 'setWebhook');
    check('Startup setWebhook -> /api/telegram/webhook with secret',
      Boolean(setWebhook) && setWebhook.payload.url === 'https://myanmar-ai-hub.example.com/api/telegram/webhook'
      && typeof setWebhook.payload.secret_token === 'string' && setWebhook.payload.secret_token.length >= 32);
    check('Startup setChatMenuButton web_app', tgCalls.some(c => c.method === 'setChatMenuButton'
      && c.payload.menu_button.type === 'web_app' && c.payload.menu_button.web_app.url === 'https://myanmar-ai-hub.example.com'));
    check('Startup setMyCommands /start+/help+/feedback', tgCalls.some(c => c.method === 'setMyCommands'
      && c.payload.commands.map(x => x.command).join(',') === 'start,help,feedback'));
    check('Startup setMyDescription exact text', tgCalls.some(c => c.method === 'setMyDescription'
      && c.payload.description === [
        '🇲🇲 MYANMAR AI HUB — မြန်မာ့အကောင်းဆုံး Premium AI App',
        '',
        'Facebook Caption, TikTok Script, Product Description, Marketing Strategy, Business Name, Ad Copy, Hashtag, Translator, Customer Reply, Content Ideas — AI Tools ၁၀ မျိုးကို တစ်နေရာတည်းမှာ သုံးနိုင်ပါတယ်။',
        '',
        '🎁 နေ့တိုင်း Free Credits',
        '💰 KBZPay / WavePay / AYA Pay ဖြင့် အလွယ်တကူ ဝယ်ယူနိုင်',
        '👑 Premium Plans နှင့် Referral Rewards',
        '',
        '🚀 /start နှိပ်ပြီး စသုံးလိုက်ပါ!',
        '',
        'Creator by HTET MYET AUNG',
      ].join('\n')));
    check('Startup setMyShortDescription exact text (<=120 chars)', tgCalls.some(c => c.method === 'setMyShortDescription'
      && c.payload.short_description === '🇲🇲 AI Tools ၁၀ မျိုး — Caption, Script, Marketing, Translator ကို မြန်မာလို လွယ်ကူစွာ ဖန်တီးနိုင်သော Premium AI App ✨'
      && c.payload.short_description.length <= 120));

    // --- /start webhook: feature buttons + registration ---
    const webhookSecret = crypto.createHmac('sha256', BOT_TOKEN).update('myanmar-ai-hub-webhook').digest('hex');
    const webhook = (update, secret = webhookSecret) => call('/api/telegram/webhook', {
      method: 'POST', body: update, headers: { 'X-Telegram-Bot-Api-Secret-Token': secret } });
    const startUpdate = (id, text = '/start') => ({ update_id: id, message: {
      message_id: 1, date: Math.floor(Date.now() / 1000), chat: { id, type: 'private' },
      from: { id, first_name: 'BotUser' + id, username: 'botuser' + id }, text } });

    const wrongSecret = await webhook(startUpdate(555555), 'wrong-secret');
    check('Webhook wrong secret rejected', wrongSecret.status === 401 && tgSentTo(555555).length === 0);

    const start1 = await webhook(startUpdate(555555));
    const welcome = tgSentTo(555555)[0]?.payload;
    const buttons = (welcome?.reply_markup?.inline_keyboard || []).flat();
    check('/start sends Burmese welcome + 8 feature buttons (incl. Feedback + Contact Admin)',
      start1.status === 200 && welcome.text.includes('မင်္ဂလာပါ') && welcome.text.includes('MYANMAR AI HUB') && buttons.length === 8);
    check('Bot welcome has creator credit', welcome.text.includes('Creator by HTET MYET AUNG'));
    check('Feature buttons carry premium icon_custom_emoji_id, no unicode emoji in text',
      buttons.every(b => /^\d{16,}$/.test(b.icon_custom_emoji_id || '')
        && !/[\u{1F000}-\u{1FAFF}\u2600-\u27BF]/u.test(b.text))
      && buttons[0].icon_custom_emoji_id === '5348035114532122116' && buttons[0].style === 'primary');
    check('Welcome is HTML with tg-emoji premium icons',
      welcome.parse_mode === 'HTML' && welcome.text.includes('<tg-emoji emoji-id="5346144452748553633">'));
    check('Feature buttons are web_app deep links + Contact Admin url button',
      buttons.filter(b => b.web_app).every(b => b.web_app.url.startsWith('https://myanmar-ai-hub.example.com'))
      && buttons.some(b => b.text === 'Contact Admin' && b.url === 'https://t.me/player00h')
      && ['view=tools', 'view=wallet', 'view=plans', 'view=referral', 'view=profile', 'view=feedback']
        .every(v => buttons.some(b => b.web_app.url.includes(v)))
      && buttons.some(b => b.text.includes('Feedback')));
    const botUser = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 555555, first_name: 'BotUser555555' }) } });
    check('/start registered user with welcome credits', botUser.status === 200 && botUser.data.user.balance === 10);
    await webhook(startUpdate(555555));
    const botUser2 = await call('/api/me', { token: botUser.data.token });
    check('Repeat /start does not duplicate welcome credits', botUser2.data.user.balance === 10);

    // /start with referral code rewards referrer exactly once
    const balanceBefore = (await call('/api/me', { token: t1 })).data.user.balance;
    await webhook(startUpdate(666666, '/start ' + ref.data.code));
    await webhook(startUpdate(666666, '/start ' + ref.data.code));
    const balanceAfter = (await call('/api/me', { token: t1 })).data.user.balance;
    check('/start referral rewards referrer once (+20)', balanceAfter === balanceBefore + 20, `(${balanceBefore}->${balanceAfter})`);

    const helpBefore = tgSentTo(555555).length;
    const help = await webhook(startUpdate(555555, '/help'));
    check('/help sends feature buttons again', help.status === 200 && tgSentTo(555555).length === helpBefore + 1);
    const fbCmd = await webhook(startUpdate(555555, '/feedback'));
    const fbCmdMsg = tgSentTo(555555).at(-1)?.payload;
    check('/feedback command sends feedback prompt + buttons',
      fbCmd.status === 200 && fbCmdMsg.text.includes('Feedback')
      && fbCmdMsg.reply_markup.inline_keyboard.flat().some(b => b.web_app.url.includes('view=feedback')));
    const otherBefore = tgCalls.filter(c => c.method === 'sendMessage').length;
    const other = await webhook(startUpdate(555555, 'hello there'));
    check('Non-command update ignored gracefully',
      other.status === 200 && tgCalls.filter(c => c.method === 'sendMessage').length === otherBefore);

    // SPA honors ?view= deep links
    const appJs = await (await fetch(base + '/app.js')).text();
    check('SPA handles view deep links (incl. plans + feedback sheet)',
      miniAdsAppJs.includes('initialView') && miniAdsAppJs.includes('plans-section')
      && miniAdsAppJs.includes('pendingFeedback') && miniAdsAppJs.includes('openFeedback'));

    // --- Admin broadcast ---
    const bcForbidden = await call('/api/admin/broadcast', { method: 'POST', token: t1, body: { message: 'hi' } });
    check('Non-admin broadcast forbidden', bcForbidden.status === 403);
    const bcEmpty = await call('/api/admin/broadcast', { method: 'POST', token: ta, body: { message: '   ' } });
    check('Empty broadcast rejected', bcEmpty.status === 400);
    const bc = await call('/api/admin/broadcast', { method: 'POST', token: ta, body: { message: '📣 စမ်းသပ် broadcast' } });
    check('Broadcast counts (5 total, 1 blocked)', bc.status === 200 && bc.data.total === 7 && bc.data.sent === 6 && bc.data.failed === 1,
      JSON.stringify(bc.data));
    check('Broadcast attempted to every user',
      tgCalls.filter(c => c.method === 'sendMessage' && c.payload.text === '📣 စမ်းသပ် broadcast').length === 7);

    // --- Admin statistics ---
    const stForbidden = await call('/api/admin/statistics', { token: t1 });
    check('Non-admin statistics forbidden', stForbidden.status === 403);
    const st = await call('/api/admin/statistics', { token: ta });
    const s = st.data;
    check('Statistics users/generations', st.status === 200 && s.totalUsers === 7 && s.newUsersToday === 7
      && s.newUsers7d === 7 && s.newUsers30d === 7 && s.activeUsers7d === 2
      && s.totalGenerations === 3 && s.generationsToday === 3, JSON.stringify({ u: s.totalUsers, g: s.totalGenerations }));
    check('Statistics credits issued/spent', s.creditsIssued === 245 && s.creditsSpent === 1,
      `(issued=${s.creditsIssued} spent=${s.creditsSpent})`);
    check('Statistics payments + revenue', s.payments.pending === 0 && s.payments.approved === 1
      && s.payments.rejected === 0 && s.payments.approvedRevenueMmk === 3000 && s.payments.approvedRevenue30dMmk === 3000);
    check('Statistics referrals + plans + top tools', s.referralCount === 2 && s.referralRewardsIssued === 40
      && s.subscriptionsByPlan.find(x => x.plan_id === 'free')?.users === 7
      && s.topTools[0]?.tool_id === 'marketing' && s.topTools[0]?.generations === 2);
    check('Statistics 14-day series', s.dailySeries.length === 14
      && s.dailySeries[13].new_users === 7 && s.dailySeries[13].generations === 3
      && s.broadcastRecipients === 7);

    // --- Feedback ---
    const fbNoAuth = await call('/api/feedback', { method: 'POST', body: { rating: 5 } });
    check('Feedback requires auth', fbNoAuth.status === 401);
    const fbEmpty = await call('/api/feedback', { method: 'POST', token: t1, body: {} });
    check('Feedback needs rating or message', fbEmpty.status === 400);
    const fbBadRating = await call('/api/feedback', { method: 'POST', token: t1, body: { rating: 6 } });
    const fbFracRating = await call('/api/feedback', { method: 'POST', token: t1, body: { rating: 2.5 } });
    check('Feedback rating must be integer 1-5', fbBadRating.status === 400 && fbFracRating.status === 400);
    const fbBadCat = await call('/api/feedback', { method: 'POST', token: t1, body: { rating: 4, category: 'spam' } });
    check('Feedback category validated', fbBadCat.status === 400);
    const fbLong = await call('/api/feedback', { method: 'POST', token: t1, body: { rating: 4, message: 'x'.repeat(1001) } });
    check('Feedback message max 1000 chars', fbLong.status === 400);

    const adminMsgsBefore = tgSentTo(ADMIN_ID).length;
    const fb1 = await call('/api/feedback', { method: 'POST', token: t1,
      body: { rating: 5, category: 'general', message: 'အရမ်းအဆင်ပြေပါတယ် ✨' } });
    check('Feedback submitted (rating + message)', fb1.status === 201 && fb1.data.id > 0, JSON.stringify(fb1.data));
    // admin notification is fire-and-forget: poll briefly for it
    let adminNotify = null;
    for (let i = 0; i < 50 && !adminNotify; i++) {
      adminNotify = tgSentTo(ADMIN_ID).slice(adminMsgsBefore)
        .find(c => c.payload.text.includes('Feedback') && c.payload.text.includes('အရမ်းအဆင်ပြေပါတယ်'));
      if (!adminNotify) await new Promise(r => setTimeout(r, 100));
    }
    check('Admin notified via Telegram (stars/category/user/message)',
      Boolean(adminNotify) && adminNotify.payload.text.includes('⭐⭐⭐⭐⭐')
      && adminNotify.payload.text.includes('အထွေထွေ') && adminNotify.payload.text.includes('@htet'));

    const fbMsgOnly = await call('/api/feedback', { method: 'POST', token: user2.data.token,
      body: { category: 'bug', message: 'Button တစ်ခု နှိပ်မရပါ' } });
    check('Feedback message-only (no rating) accepted', fbMsgOnly.status === 201);

    // daily limit: user1 already sent 1 today; 4 more ok, 6th rejected
    let limitOk = true;
    for (const rating of [4, 3, 5, 4]) {
      const r = await call('/api/feedback', { method: 'POST', token: t1, body: { rating, category: 'feature' } });
      if (r.status !== 201) limitOk = false;
    }
    const fbOverLimit = await call('/api/feedback', { method: 'POST', token: t1, body: { rating: 5 } });
    check('Feedback daily limit 5/day', limitOk && fbOverLimit.status === 429, `(${fbOverLimit.status})`);

    const fbForbidden = await call('/api/admin/feedback', { token: t1 });
    check('Non-admin feedback list forbidden', fbForbidden.status === 403);
    const fbList = await call('/api/admin/feedback', { token: ta });
    const fsum = fbList.data.summary || {};
    check('Admin feedback list + summary',
      fbList.status === 200 && fbList.data.feedback.length === 6
      && fsum.total === 6 && fsum.unread === 6 && fsum.averageRating === 4.2
      && fsum.byRating['5'] === 2 && fsum.byRating['4'] === 2 && fsum.byRating['3'] === 1
      && fsum.byRating['1'] === 0 && fsum.byRating['2'] === 0,
      JSON.stringify(fsum));
    const fbFirst = fbList.data.feedback.find(f => f.id === fb1.data.id);
    check('Admin feedback row has user info',
      Boolean(fbFirst) && fbFirst.first_name === 'Htet' && fbFirst.username === 'htet'
      && String(fbFirst.telegram_id) === '222222' && fbFirst.status === 'new');

    const fbReadForbidden = await call(`/api/admin/feedback/${fb1.data.id}/read`, { method: 'POST', token: t1, body: {} });
    check('Non-admin mark-read forbidden', fbReadForbidden.status === 403);
    const fbRead = await call(`/api/admin/feedback/${fb1.data.id}/read`, { method: 'POST', token: ta, body: {} });
    const fbList2 = await call('/api/admin/feedback', { token: ta });
    check('Admin mark feedback read',
      fbRead.status === 200 && fbRead.data.status === 'read'
      && fbList2.data.summary.unread === 5
      && fbList2.data.feedback.find(f => f.id === fb1.data.id).status === 'read');
    const fbRead404 = await call('/api/admin/feedback/999999/read', { method: 'POST', token: ta, body: {} });
    check('Mark-read unknown feedback 404', fbRead404.status === 404);

    // --- pre-launch QA regressions ---
    const t2 = user2.data.token;
    const crossIdem = await call('/api/ai/generate', { method: 'POST', token: t2, body: { toolId: 'fb-caption', input: 'x', language: 'en', idempotencyKey: 'gen-1' } });
    check('Cross-user idempotency key charged separately (no free generation)',
      crossIdem.status === 200 && crossIdem.data.duplicate === false && crossIdem.data.balance === 9,
      `(balance=${crossIdem.data.balance} dup=${crossIdem.data.duplicate})`);
    const badJson = await fetch(base + '/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t1 }, body: '{not json' });
    check('Invalid JSON body -> 400 (not 500)', badJson.status === 400, `(${badJson.status})`);
    const fakeShot = await call('/api/payments', { method: 'POST', token: t1, body: { kind: 'credits', itemId: 'credits-100', method: 'kbzpay', transactionId: 'TXNFAKE1', amountMmk: 3000, screenshot: 'data:image/png;base64,' + Buffer.from('not a png').toString('base64') } });
    check('Disguised screenshot rejected (magic bytes)', fakeShot.status === 400, `(${fakeShot.status})`);
    const longTxn = await call('/api/payments', { method: 'POST', token: t1, body: { kind: 'credits', itemId: 'credits-100', method: 'kbzpay', transactionId: 'X'.repeat(100), amountMmk: 3000 } });
    check('Overlong transaction ID rejected', longTxn.status === 400, `(${longTxn.status})`);
    const allUsers = await call('/api/admin/users', { token: ta });
    const u2row = allUsers.data.users.find(u => String(u.telegram_id) === '333333');
    const hugeCredits = await call(`/api/admin/users/${u2row.id}/credits`, { method: 'POST', token: ta, body: { amount: 999999999 } });
    check('Admin credit amount capped', hugeCredits.status === 400, `(${hugeCredits.status})`);
    const balBeforeSelfRef = (await call('/api/me', { token: t1 })).data.user.balance;
    await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 222222, first_name: 'Htet', username: 'htet' }, ref.data.code) } });
    const balAfterSelfRef = (await call('/api/me', { token: t1 })).data.user.balance;
    check('Self-referral gives no reward', balAfterSelfRef === balBeforeSelfRef, `(${balBeforeSelfRef}->${balAfterSelfRef})`);
    await call(`/api/admin/users/${u2row.id}/ban`, { method: 'POST', token: ta, body: {} });
    const bannedMe = await call('/api/me', { token: t2 });
    check('Banned user blocked', bannedMe.status === 403, `(${bannedMe.status})`);
    await call(`/api/admin/users/${u2row.id}/unban`, { method: 'POST', token: ta, body: {} });
    const unbannedMe = await call('/api/me', { token: t2 });
    check('Unbanned user restored', unbannedMe.status === 200, `(${unbannedMe.status})`);
    const traversal = await fetch(base + '/%2e%2e%2fserver.js');
    const traversalBody = await traversal.text();
    check('Static path traversal does not serve server.js', !traversalBody.includes('PAYMENT_METHODS') && traversalBody.includes('MYANMAR AI HUB'));
    const appJsQa = await (await fetch(base + '/app.js')).text();
    check('SPA date formatter handles ISO timestamps', appJsQa.includes('isNaN(d)') && !appJsQa.includes("replace(' ','T')+'Z'"));
    const bc1 = await call('/api/admin/broadcast', { method: 'POST', token: ta, body: { message: 'QA broadcast' } });
    const bc2 = await call('/api/admin/broadcast', { method: 'POST', token: ta, body: { message: 'QA broadcast again' } });
    check('Broadcast double-send guard (30s)', (bc1.status === 200 || bc1.status === 429) && bc2.status === 429, `(${bc1.status}/${bc2.status})`);

    // --- AI Video (MiniMax mock): pricing 480P=50, 768P=80 credits / 5s ---
    const cfgVideo = await call('/api/config');
    check('MiniMax fallback config: provider + pricing (no key leaked)',
      cfgVideo.data.videoConfigured === true
      && cfgVideo.data.videoProvider === 'minimax'
      && JSON.stringify(cfgVideo.data.videoResolutions) === JSON.stringify(['480P', '768P'])
      && cfgVideo.data.videoCreditsPerSec['480P'] === 10
      && cfgVideo.data.videoCreditsPerSec['768P'] === 16
      && cfgVideo.data.videoDailyLimit === 2
      && cfgVideo.data.videoMaintenance === false
      && !JSON.stringify(cfgVideo.data).includes('test-minimax-key'));

    const videoPoor = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 777777, first_name: 'VideoPoor' }) } });
    const videoInsufficient = await call('/api/video/generate', { method: 'POST', token: videoPoor.data.token,
      body: { prompt: 'tea shop', ratio: '9:16', duration: 5, resolution: '768P', idempotencyKey: 'video-poor-1' } });
    check('Video insufficient credits -> 402, no provider call',
      videoInsufficient.status === 402 && videoCreates.length === 0,
      `(status=${videoInsufficient.status} creates=${videoCreates.length})`);

    const videoUser = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 888888, first_name: 'VideoUser' }) } });
    const tv = videoUser.data.token;
    const allUsersVideo = await call('/api/admin/users', { token: ta });
    const videoRow = allUsersVideo.data.users.find(u => String(u.telegram_id) === '888888');
    const grant = await call(`/api/admin/users/${videoRow.id}/credits`, { method: 'POST', token: ta, body: { amount: 500 } });
    check('Video test user granted credits (510)', grant.status === 200 && grant.data.balance === 510,
      `(balance=${grant.data.balance})`);

    const videoBadDuration = await call('/api/video/generate', { method: 'POST', token: tv,
      body: { prompt: 'tea shop', ratio: '9:16', duration: 10, resolution: '768P', idempotencyKey: 'video-bad-duration' } });
    check('Video 10s rejected at launch (5s only), no provider call',
      videoBadDuration.status === 400 && videoCreates.length === 0);

    const videoOk = await call('/api/video/generate', { method: 'POST', token: tv,
      body: { prompt: 'Yangon tea shop at sunset', ratio: '9:16', duration: 5, resolution: '768P', idempotencyKey: 'video-ok-1' } });
    check('Video create deducts 80 credits (768P 5s)',
      videoOk.status === 201 && videoOk.data.balance === 430 && videoOk.data.job.creditsUsed === 80,
      `(status=${videoOk.status} balance=${videoOk.data.balance})`);
    check('MiniMax create payload contract',
      videoCreates.length === 1
      && videoCreates[0].auth === 'Bearer test-minimax-key'
      && videoCreates[0].payload.model === 'MiniMax-H3-Lite'
      && videoCreates[0].payload.content[0].type === 'text'
      && videoCreates[0].payload.resolution === '768P'
      && videoCreates[0].payload.duration === 5
      && videoCreates[0].payload.ratio === '9:16'
      && videoCreates[0].payload.generate_audio === true);
    const videoPoll = await call(`/api/video/jobs/${videoOk.data.job.id}`, { token: tv });
    check('Video poll succeeds with URL',
      videoPoll.status === 200 && videoPoll.data.job.status === 'succeeded'
      && videoPoll.data.job.videoUrl === 'https://example.com/video.mp4'
      && videoPoll.data.balance === 430);
    const videoDup = await call('/api/video/generate', { method: 'POST', token: tv,
      body: { prompt: 'Yangon tea shop at sunset', ratio: '9:16', duration: 5, resolution: '768P', idempotencyKey: 'video-ok-1' } });
    check('Video duplicate idempotency: no double charge/create',
      videoDup.status === 200 && videoDup.data.duplicate === true
      && videoDup.data.job.id === videoOk.data.job.id
      && videoDup.data.balance === 430 && videoCreates.length === 1);

    videoCreateMode = 'fail';
    const videoCreateFail = await call('/api/video/generate', { method: 'POST', token: tv,
      body: { prompt: 'provider will fail', ratio: '16:9', duration: 5, resolution: '480P', idempotencyKey: 'video-create-fail' } });
    videoCreateMode = 'ok';
    check('Video provider non-retryable create failure refunds 50 credits, no raw error leaked',
      videoCreateFail.status === 502 && videoCreateFail.data.balance === 430
      && videoCreateFail.data.job.status === 'failed' && videoCreateFail.data.job.refunded === true
      && !JSON.stringify(videoCreateFail.data).includes('secret-looking'),
      `(status=${videoCreateFail.status} balance=${videoCreateFail.data.balance})`);

    const videoTerminal = await call('/api/video/generate', { method: 'POST', token: tv,
      body: { prompt: 'fail-terminal scene', ratio: '1:1', duration: 5, resolution: '480P', idempotencyKey: 'video-terminal-fail' } });
    check('Video terminal-fail job deducts 50 first',
      videoTerminal.status === 201 && videoTerminal.data.balance === 380,
      `(balance=${videoTerminal.data.balance})`);
    const videoTerminalPoll = await call(`/api/video/jobs/${videoTerminal.data.job.id}`, { token: tv });
    const videoTerminalPoll2 = await call(`/api/video/jobs/${videoTerminal.data.job.id}`, { token: tv });
    check('Video terminal failed poll refunds exactly once',
      videoTerminalPoll.data.job.status === 'failed' && videoTerminalPoll.data.job.refunded === true
      && videoTerminalPoll.data.balance === 430 && videoTerminalPoll2.data.balance === 430,
      `(${videoTerminalPoll.data.balance}/${videoTerminalPoll2.data.balance})`);

    // Daily cap = 2 in this test run; only the 1 succeeded job counts so
    // far (create-fail + terminal-fail were refunded and must not block).
    const videoSecond = await call('/api/video/generate', { method: 'POST', token: tv,
      body: { prompt: 'second good video', ratio: '9:16', duration: 5, resolution: '480P', idempotencyKey: 'video-ok-2' } });
    check('Refunded jobs do not count toward daily cap (2nd success allowed, -50)',
      videoSecond.status === 201 && videoSecond.data.balance === 380,
      `(status=${videoSecond.status} balance=${videoSecond.data.balance})`);
    const createsBeforeCap = videoCreates.length;
    const videoCapped = await call('/api/video/generate', { method: 'POST', token: tv,
      body: { prompt: 'third video today', ratio: '9:16', duration: 5, resolution: '480P', idempotencyKey: 'video-capped' } });
    const meCapped = await call('/api/me', { token: tv });
    check('Daily video cap -> 429 before deduction/provider call',
      videoCapped.status === 429 && videoCapped.data.code === 'VIDEO_DAILY_LIMIT'
      && meCapped.data.user.balance === 380 && videoCreates.length === createsBeforeCap,
      `(status=${videoCapped.status} balance=${meCapped.data.user.balance})`);
    const videoJobs = await call('/api/video/jobs', { token: tv });
    check('Video recent jobs list (4 jobs, own only)',
      videoJobs.status === 200 && videoJobs.data.jobs.length === 4,
      `(jobs=${videoJobs.data.jobs?.length})`);
    const videoOtherUser = await call(`/api/video/jobs/${videoOk.data.job.id}`, { token: t1 });
    check('Video job of another user -> 404', videoOtherUser.status === 404);

    // --- AI Video (Agnes mock, primary even when MiniMax key also set) ---
    app.kill();
    await new Promise(r => app.on('exit', r));
    spawnApp({ AGNES_API_KEY: 'test-agnes-key', MINIMAX_API_KEY: 'test-minimax-key', VIDEO_DAILY_LIMIT: '5',
      VIDEO_MAINTENANCE_MODE: 'false',
      VIDEO_CREATE_RETRY_MS: '100', VIDEO_CREATE_RETRY_BUDGET_MS: '2500' });
    let healthy3 = false;
    for (let i = 0; i < 100; i++) {
      try { const h = await fetch(base + '/api/health'); if (h.ok && (await h.json()).ok) { healthy3 = true; break; } } catch {}
      await new Promise(r => setTimeout(r, 200));
    }
    check('Health ok after Agnes restart', healthy3);
    const cfgAgnes = await call('/api/config');
    check('Agnes primary config: 720P only, 10 credits/sec (no keys leaked)',
      cfgAgnes.data.videoConfigured === true
      && cfgAgnes.data.videoProvider === 'agnes'
      && JSON.stringify(cfgAgnes.data.videoResolutions) === JSON.stringify(['720P'])
      && cfgAgnes.data.videoCreditsPerSec['720P'] === 10
      && cfgAgnes.data.videoDailyLimit === 5
      && cfgAgnes.data.videoMaintenance === false
      && !JSON.stringify(cfgAgnes.data).includes('test-agnes-key')
      && !JSON.stringify(cfgAgnes.data).includes('test-minimax-key'));

    const agnesPoor = await call('/api/video/generate', { method: 'POST', token: videoPoor.data.token,
      body: { prompt: 'tea shop', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-poor-1' } });
    check('Agnes insufficient credits -> 402, no provider call',
      agnesPoor.status === 402 && agnesCreates.length === 0,
      `(status=${agnesPoor.status} creates=${agnesCreates.length})`);

    const agnesUser = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 999999, first_name: 'AgnesUser' }) } });
    const tag = agnesUser.data.token;
    const allUsersAgnes = await call('/api/admin/users', { token: ta });
    const agnesRow = allUsersAgnes.data.users.find(u => String(u.telegram_id) === '999999');
    const agnesGrant = await call(`/api/admin/users/${agnesRow.id}/credits`, { method: 'POST', token: ta, body: { amount: 500 } });
    check('Agnes test user granted credits (510)', agnesGrant.status === 200 && agnesGrant.data.balance === 510,
      `(balance=${agnesGrant.data.balance})`);

    const agnesBadRes = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'tea shop', ratio: '9:16', duration: 5, resolution: '768P', idempotencyKey: 'agnes-bad-res' } });
    check('Agnes rejects non-720P resolution, no provider call',
      agnesBadRes.status === 400 && agnesCreates.length === 0);

    const minimaxCreatesBeforeAgnes = videoCreates.length;
    const agnesOk = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'Yangon tea shop at sunset', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-ok-1' } });
    check('Agnes create deducts 50 credits (720P 5s), MiniMax untouched',
      agnesOk.status === 201 && agnesOk.data.balance === 460
      && agnesOk.data.job.creditsUsed === 50 && agnesOk.data.job.provider === 'agnes'
      && agnesOk.data.job.resolution === '720P'
      && videoCreates.length === minimaxCreatesBeforeAgnes,
      `(status=${agnesOk.status} balance=${agnesOk.data.balance})`);
    check('Agnes create payload contract',
      agnesCreates.length === 1
      && agnesCreates[0].auth === 'Bearer test-agnes-key'
      && agnesCreates[0].payload.model === 'agnes-video-2.5-flash'
      && agnesCreates[0].payload.prompt === 'Yangon tea shop at sunset'
      && agnesCreates[0].payload.mode === 'text'
      && agnesCreates[0].payload.seconds === '5'
      && agnesCreates[0].payload.size === '720P'
      && agnesCreates[0].payload.aspect_ratio === '9:16'
      && agnesCreates[0].payload.n === 1);
    const agnesPoll = await call(`/api/video/jobs/${agnesOk.data.job.id}`, { token: tag });
    check('Agnes poll completed with top-level URL (retrieve contract)',
      agnesPoll.status === 200 && agnesPoll.data.job.status === 'succeeded'
      && agnesPoll.data.job.videoUrl === 'https://example.com/agnes-video.mp4'
      && agnesPoll.data.balance === 460
      && agnesQueries.length >= 1
      && agnesQueries[0].modelName === 'agnes-video-2.5-flash'
      && agnesQueries[0].auth === 'Bearer test-agnes-key');
    const agnesDup = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'Yangon tea shop at sunset', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-ok-1' } });
    check('Agnes duplicate idempotency: no double charge/create',
      agnesDup.status === 200 && agnesDup.data.duplicate === true
      && agnesDup.data.job.id === agnesOk.data.job.id
      && agnesDup.data.balance === 460 && agnesCreates.length === 1);

    agnesCreateMode = 'bad-request';
    const agnesCreateFail = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'provider will fail', ratio: '16:9', duration: 5, resolution: '720P', idempotencyKey: 'agnes-create-fail' } });
    agnesCreateMode = 'ok';
    check('Agnes non-retryable 400 create failure fails fast, refunds 50 credits, no raw error leaked',
      agnesCreateFail.status === 502 && agnesCreateFail.data.balance === 460
      && agnesCreateFail.data.job.status === 'failed' && agnesCreateFail.data.job.refunded === true
      && !JSON.stringify(agnesCreateFail.data).includes('secret-looking'),
      `(status=${agnesCreateFail.status} balance=${agnesCreateFail.data.balance})`);

    const agnesTerminal = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'fail-terminal scene', ratio: '1:1', duration: 5, resolution: '720P', idempotencyKey: 'agnes-terminal-fail' } });
    check('Agnes terminal-fail job deducts 50 first',
      agnesTerminal.status === 201 && agnesTerminal.data.balance === 410,
      `(balance=${agnesTerminal.data.balance})`);
    const agnesTerminalPoll = await call(`/api/video/jobs/${agnesTerminal.data.job.id}`, { token: tag });
    const agnesTerminalPoll2 = await call(`/api/video/jobs/${agnesTerminal.data.job.id}`, { token: tag });
    check('Agnes terminal failed poll refunds exactly once',
      agnesTerminalPoll.data.job.status === 'failed' && agnesTerminalPoll.data.job.refunded === true
      && agnesTerminalPoll.data.balance === 460 && agnesTerminalPoll2.data.balance === 460,
      `(${agnesTerminalPoll.data.balance}/${agnesTerminalPoll2.data.balance})`);

    // Global free-tier guard: one slow Agnes job blocks everyone else.
    const agnesSlow = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'agnes-slow river scene', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-slow' } });
    check('Agnes slow job stays running (-50)',
      agnesSlow.status === 201 && agnesSlow.data.balance === 410
      && agnesSlow.data.job.status === 'running',
      `(status=${agnesSlow.status} balance=${agnesSlow.data.balance} job=${agnesSlow.data.job?.status})`);
    const agnesCreatesBeforeBusy = agnesCreates.length;
    const agnesBusy = await call('/api/video/generate', { method: 'POST', token: t1,
      body: { prompt: 'another user video', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-busy' } });
    const meBusy = await call('/api/me', { token: t1 });
    check('Agnes busy guard -> 429 VIDEO_BUSY, no deduction/provider create (reconcile saw it still running)',
      agnesBusy.status === 429 && agnesBusy.data.code === 'VIDEO_BUSY'
      && meBusy.data.user.balance === 154 && agnesCreates.length === agnesCreatesBeforeBusy,
      `(status=${agnesBusy.status} balance=${meBusy.data.user.balance})`);
    // The slow job's owner never polls again. The provider has now
    // completed it, so another user's generate attempt must reconcile
    // it, free the busy guard, and proceed instead of 429ing forever.
    const agnesReconciled = await call('/api/video/generate', { method: 'POST', token: t1,
      body: { prompt: 'another user video after reconcile', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-reconciled' } });
    check('Abandoned Agnes job reconciled by another user: guard freed, attempt proceeds (-50)',
      agnesReconciled.status === 201 && agnesReconciled.data.balance === 104
      && agnesReconciled.data.job.status === 'succeeded'
      && agnesCreates.length === agnesCreatesBeforeBusy + 1,
      `(status=${agnesReconciled.status} balance=${agnesReconciled.data.balance})`);
    const agnesJobs = await call('/api/video/jobs', { token: tag });
    const agnesSlowListed = agnesJobs.data.jobs?.find(j => j.id === agnesSlow.data.job.id);
    check('Agnes recent jobs list (4 jobs, own only, abandoned slow job succeeded without owner polling)',
      agnesJobs.status === 200 && agnesJobs.data.jobs.length === 4
      && agnesJobs.data.jobs.every(j => j.provider === 'agnes')
      && agnesSlowListed?.status === 'succeeded'
      && agnesSlowListed?.videoUrl === 'https://example.com/agnes-video.mp4'
      && agnesJobs.data.balance === 410,
      `(jobs=${agnesJobs.data.jobs?.length} slow=${agnesSlowListed?.status} balance=${agnesJobs.data.balance})`);
    const agnesOtherUser = await call(`/api/video/jobs/${agnesOk.data.job.id}`, { token: t1 });
    check('Agnes job of another user -> 404', agnesOtherUser.status === 404);

    // Stuck job: provider stays 'running' forever. Backdate it past the
    // 60-minute bound; another user's generate attempt must fail +
    // refund it exactly once and then proceed.
    const agnesStuck = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'agnes-stuck river scene', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-stuck' } });
    check('Agnes stuck job starts running (-50)',
      agnesStuck.status === 201 && agnesStuck.data.balance === 360
      && agnesStuck.data.job.status === 'running',
      `(status=${agnesStuck.status} balance=${agnesStuck.data.balance} job=${agnesStuck.data.job?.status})`);
    const { Client } = require('pg');
    const pgClient = new Client({ connectionString: databaseUrl });
    await pgClient.connect();
    await pgClient.query(
      "UPDATE video_generations SET created_at = now() - interval '61 minutes' WHERE id=$1",
      [agnesStuck.data.job.id]);
    await pgClient.end();
    const agnesAfterStuck = await call('/api/video/generate', { method: 'POST', token: t1,
      body: { prompt: 'video after stuck reconcile', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-after-stuck' } });
    check('Stuck Agnes job timed out by another user attempt, which then proceeds (-50)',
      agnesAfterStuck.status === 201 && agnesAfterStuck.data.balance === 54
      && agnesAfterStuck.data.job.status === 'succeeded',
      `(status=${agnesAfterStuck.status} balance=${agnesAfterStuck.data.balance})`);
    const agnesJobsAfterStuck = await call('/api/video/jobs', { token: tag });
    const agnesStuckListed = agnesJobsAfterStuck.data.jobs?.find(j => j.id === agnesStuck.data.job.id);
    const agnesStuckPoll = await call(`/api/video/jobs/${agnesStuck.data.job.id}`, { token: tag });
    check('Stuck job failed + refunded exactly once (owner 360 -> 410, repeat poll no double refund)',
      agnesJobsAfterStuck.data.jobs.length === 5
      && agnesStuckListed?.status === 'failed' && agnesStuckListed?.refunded === true
      && agnesJobsAfterStuck.data.balance === 410
      && agnesStuckPoll.data.job.status === 'failed' && agnesStuckPoll.data.balance === 410,
      `(jobs=${agnesJobsAfterStuck.data.jobs?.length} stuck=${agnesStuckListed?.status} balance=${agnesJobsAfterStuck.data.balance}/${agnesStuckPoll.data.balance})`);

    // Crash-mid-create job: no provider_task_id recorded. Past the
    // 10-minute bound it must also be failed + refunded by reconcile.
    const agnesNoTask = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'agnes-stuck harbour scene', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-stuck-notask' } });
    check('Agnes no-task job starts running (-50)',
      agnesNoTask.status === 201 && agnesNoTask.data.balance === 360
      && agnesNoTask.data.job.status === 'running',
      `(status=${agnesNoTask.status} balance=${agnesNoTask.data.balance})`);
    const pgClient2 = new Client({ connectionString: databaseUrl });
    await pgClient2.connect();
    await pgClient2.query(
      "UPDATE video_generations SET provider_task_id=NULL, created_at = now() - interval '11 minutes' WHERE id=$1",
      [agnesNoTask.data.job.id]);
    await pgClient2.end();
    const agnesAfterNoTask = await call('/api/video/generate', { method: 'POST', token: t1,
      body: { prompt: 'video after no-task reconcile', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-after-notask' } });
    const agnesJobsAfterNoTask = await call('/api/video/jobs', { token: tag });
    const agnesNoTaskListed = agnesJobsAfterNoTask.data.jobs?.find(j => j.id === agnesNoTask.data.job.id);
    check('No-task job >10min failed + refunded by reconcile, attempt proceeds (owner back to 410)',
      agnesAfterNoTask.status === 201 && agnesAfterNoTask.data.balance === 4
      && agnesJobsAfterNoTask.data.jobs.length === 6
      && agnesNoTaskListed?.status === 'failed' && agnesNoTaskListed?.refunded === true
      && agnesJobsAfterNoTask.data.balance === 410,
      `(status=${agnesAfterNoTask.status} balance=${agnesAfterNoTask.data.balance} owner=${agnesJobsAfterNoTask.data.balance})`);

    // GET /api/video/jobs refreshes the caller's own active jobs, so
    // reopening the app shows completion without polling the single job.
    const agnesListSlow = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'agnes-list-slow harbour scene', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-list-slow' } });
    check('Agnes list-slow job starts running (-50)',
      agnesListSlow.status === 201 && agnesListSlow.data.balance === 360
      && agnesListSlow.data.job.status === 'running',
      `(status=${agnesListSlow.status} balance=${agnesListSlow.data.balance} job=${agnesListSlow.data.job?.status})`);
    const agnesJobsRefreshed = await call('/api/video/jobs', { token: tag });
    const agnesListSlowListed = agnesJobsRefreshed.data.jobs?.find(j => j.id === agnesListSlow.data.job.id);
    check('Jobs list refreshes own active job to succeeded (7 jobs, balance 360)',
      agnesJobsRefreshed.status === 200 && agnesJobsRefreshed.data.jobs.length === 7
      && agnesListSlowListed?.status === 'succeeded'
      && agnesListSlowListed?.videoUrl === 'https://example.com/agnes-video.mp4'
      && agnesJobsRefreshed.data.balance === 360,
      `(jobs=${agnesJobsRefreshed.data.jobs?.length} job=${agnesListSlowListed?.status} balance=${agnesJobsRefreshed.data.balance})`);

    // Admin/owner unlimited video: balance 10 (<50), 6 videos > daily limit 5, all free
    let adminVideoOk = true; const adminVideoBalances = [];
    for (let i = 1; i <= 6; i++) {
      const av = await call('/api/video/generate', { method: 'POST', token: ta,
        body: { prompt: `admin free video ${i}`, ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: `admin-video-${i}` } });
      adminVideoBalances.push(av.data.balance);
      if (!(av.status === 201 && av.data.job.creditsUsed === 0 && av.data.balance === 10)) adminVideoOk = false;
      if (av.data.job?.id) await call(`/api/video/jobs/${av.data.job.id}`, { token: ta }); // complete -> free global guard
    }
    check('Admin video free with balance<50, bypasses daily limit (6 videos, balance stays 10)',
      adminVideoOk, `(balances=${adminVideoBalances.join('/')})`);
    const meAdmin = await call('/api/me', { token: ta });
    check('Admin publicUser unlimited flag, real balance not faked',
      meAdmin.data.user.unlimited === true && meAdmin.data.user.isAdmin === true && meAdmin.data.user.balance === 10);

    // Queue-full retry: 503 twice, then success. Job stays queued (201,
    // single 50-credit charge, no refund) and eventually succeeds.
    // Balances here: tag=360, admin=10.
    agnesCreateMode = 'queue-full-then-ok'; agnesQueueFullRemaining = 2;
    const agnesCreatesBeforeQueue = agnesCreates.length;
    const agnesQueued = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'queue full then ok scene', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-queue-retry' } });
    check('Agnes 503 queue-full returns queued job immediately, single 50 charge, no refund',
      agnesQueued.status === 201 && agnesQueued.data.job.status === 'queued'
      && agnesQueued.data.job.creditsUsed === 50 && agnesQueued.data.balance === 310,
      `(status=${agnesQueued.status} job=${agnesQueued.data.job?.status} balance=${agnesQueued.data.balance})`);
    let agnesQueuedPoll = null;
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 200));
      agnesQueuedPoll = await call(`/api/video/jobs/${agnesQueued.data.job.id}`, { token: tag });
      if (['succeeded', 'failed', 'cancelled'].includes(agnesQueuedPoll.data.job.status)) break;
    }
    agnesCreateMode = 'ok';
    check('Agnes queue-full retries succeed: job succeeded, 3 create attempts, balance stays 310',
      agnesQueuedPoll.data.job.status === 'succeeded'
      && agnesQueuedPoll.data.job.videoUrl === 'https://example.com/agnes-video.mp4'
      && agnesQueuedPoll.data.balance === 310
      && agnesCreates.length === agnesCreatesBeforeQueue + 3,
      `(job=${agnesQueuedPoll.data.job.status} balance=${agnesQueuedPoll.data.balance} creates=${agnesCreates.length - agnesCreatesBeforeQueue})`);
    const agnesQueueGrantBack = await call(`/api/admin/users/${agnesRow.id}/credits`, { method: 'POST', token: ta, body: { amount: 50 } });
    check('Queue-retry test user restored to 360', agnesQueueGrantBack.data.balance === 360,
      `(balance=${agnesQueueGrantBack.data.balance})`);

    // Persistent queue-full: retries until budget (2.5s in tests) ends,
    // then fails + refunds exactly once.
    agnesCreateMode = 'queue-full-always';
    const agnesCreatesBeforePersistent = agnesCreates.length;
    const agnesPersistent = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'queue full forever scene', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'agnes-queue-persistent' } });
    check('Agnes persistent 503 starts queued with 50 reserved (360 -> 310)',
      agnesPersistent.status === 201 && agnesPersistent.data.job.status === 'queued'
      && agnesPersistent.data.balance === 310,
      `(status=${agnesPersistent.status} job=${agnesPersistent.data.job?.status} balance=${agnesPersistent.data.balance})`);
    let agnesPersistentPoll = null;
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 200));
      agnesPersistentPoll = await call(`/api/video/jobs/${agnesPersistent.data.job.id}`, { token: tag });
      if (['succeeded', 'failed', 'cancelled'].includes(agnesPersistentPoll.data.job.status)) break;
    }
    agnesCreateMode = 'ok';
    const agnesPersistentPoll2 = await call(`/api/video/jobs/${agnesPersistent.data.job.id}`, { token: tag });
    check('Agnes persistent queue-full exhausts budget: failed + refunded exactly once (back to 360)',
      agnesPersistentPoll.data.job.status === 'failed' && agnesPersistentPoll.data.job.refunded === true
      && agnesPersistentPoll.data.balance === 360 && agnesPersistentPoll2.data.balance === 360
      && agnesCreates.length > agnesCreatesBeforePersistent + 2,
      `(job=${agnesPersistentPoll.data.job.status} balance=${agnesPersistentPoll.data.balance}/${agnesPersistentPoll2.data.balance} attempts=${agnesCreates.length - agnesCreatesBeforePersistent})`);

    // AI Audio Enhancer charge/refund (browser DSP; server only charges).
    // Balances here: tag=360, t1=4, admin=10.
    const cfgAudio = await call('/api/config');
    check('Config exposes audioEnhanceCost=5', cfgAudio.data.audioEnhanceCost === 5);
    const audioCharge = await call('/api/audio/enhance', { method: 'POST', token: tag,
      body: { idempotencyKey: 'audio-test-1', preset: 'balanced', durationSec: 60, fileSize: 1024 * 1024 } });
    check('Audio enhance deducts 5 credits (360 -> 355)',
      audioCharge.status === 200 && audioCharge.data.balance === 355 && audioCharge.data.creditsUsed === 5 && audioCharge.data.duplicate === false,
      `(status=${audioCharge.status} balance=${audioCharge.data.balance})`);
    const audioDup = await call('/api/audio/enhance', { method: 'POST', token: tag,
      body: { idempotencyKey: 'audio-test-1', preset: 'balanced', durationSec: 60, fileSize: 1024 * 1024 } });
    check('Audio duplicate idempotency: no double charge',
      audioDup.status === 200 && audioDup.data.balance === 355 && audioDup.data.duplicate === true,
      `(balance=${audioDup.data.balance})`);
    const audioRefund = await call('/api/audio/refund', { method: 'POST', token: tag,
      body: { idempotencyKey: 'audio-test-1' } });
    check('Audio refund returns 5 credits (355 -> 360)',
      audioRefund.status === 200 && audioRefund.data.balance === 360 && audioRefund.data.refunded === 5 && audioRefund.data.duplicate === false,
      `(status=${audioRefund.status} balance=${audioRefund.data.balance})`);
    const audioRefund2 = await call('/api/audio/refund', { method: 'POST', token: tag,
      body: { idempotencyKey: 'audio-test-1' } });
    check('Audio refund only once (repeat is duplicate, balance stays 360)',
      audioRefund2.status === 200 && audioRefund2.data.balance === 360 && audioRefund2.data.duplicate === true,
      `(balance=${audioRefund2.data.balance})`);
    const audioRefundUnknown = await call('/api/audio/refund', { method: 'POST', token: tag,
      body: { idempotencyKey: 'audio-no-such-charge' } });
    check('Audio refund without matching charge -> 404', audioRefundUnknown.status === 404);
    const audioPoor = await call('/api/audio/enhance', { method: 'POST', token: t1,
      body: { idempotencyKey: 'audio-poor-1', preset: 'strong', durationSec: 30, fileSize: 2048 } });
    const meAudioPoor = await call('/api/me', { token: t1 });
    check('Audio insufficient credits -> 402, no deduction (balance stays 4)',
      audioPoor.status === 402 && audioPoor.data.code === 'INSUFFICIENT_CREDITS' && meAudioPoor.data.user.balance === 4,
      `(status=${audioPoor.status} balance=${meAudioPoor.data.user.balance})`);
    const audioAdmin = await call('/api/audio/enhance', { method: 'POST', token: ta,
      body: { idempotencyKey: 'audio-admin-1', preset: 'light', durationSec: 45, fileSize: 4096 } });
    check('Admin audio enhance free (creditsUsed 0, balance stays 10)',
      audioAdmin.status === 200 && audioAdmin.data.creditsUsed === 0 && audioAdmin.data.balance === 10 && audioAdmin.data.unlimited === true,
      `(status=${audioAdmin.status} balance=${audioAdmin.data.balance})`);
    const audioTooLong = await call('/api/audio/enhance', { method: 'POST', token: tag,
      body: { idempotencyKey: 'audio-long-1', preset: 'balanced', durationSec: 301, fileSize: 4096 } });
    check('Audio over 5 minutes rejected, no deduction', audioTooLong.status === 400);
    const audioAppJs = await (await fetch(base + '/app.js')).text();
    check('Audio Enhancer UI markers in app.js (card, OfflineAudioContext DSP, charge/refund endpoints)',
      audioAppJs.includes('AI Audio Enhancer') && audioAppJs.includes('data-open-audio')
      && audioAppJs.includes('OfflineAudioContext') && audioAppJs.includes('DynamicsCompressor')
      && audioAppJs.includes('/api/audio/enhance') && audioAppJs.includes('/api/audio/refund')
      && audioAppJs.includes('encodeWav'));
    check('RNNoise WASM denoise markers in app.js (loader, rn_process, fallback)',
      audioAppJs.includes('RNNOISE_WASM_B64') && audioAppJs.includes('rnnoiseDenoise')
      && audioAppJs.includes('rn_process') && audioAppJs.includes('rn_create'));
    const b64Match = audioAppJs.match(/RNNOISE_WASM_B64 =\s*([\s\S]*?);/);
    const wasmBytes = b64Match ? Buffer.from(b64Match[1].replace(/[^A-Za-z0-9+/=]/g, ''), 'base64') : Buffer.alloc(0);
    check('embedded RNNoise wasm decodes with wasm magic',
      wasmBytes.length > 100000 && wasmBytes.subarray(0, 4).toString('hex') === '0061736d',
      `(bytes=${wasmBytes.length})`);
    const noticesResp = await fetch(base + '/THIRD_PARTY_NOTICES.md');
    const noticesText = await noticesResp.text();
    check('Third-party notices served (RNNoise BSD attribution)',
      noticesResp.status === 200 && noticesText.includes('RNNoise') && noticesText.includes('BSD-3-Clause'));

    const stFb = await call('/api/admin/statistics', { token: ta });
    check('Statistics includes feedback summary',
      stFb.data.feedback?.total === 6 && stFb.data.feedback?.averageRating === 4.2
      && stFb.data.feedback?.unread === 5, JSON.stringify(stFb.data.feedback));

    // --- AI Video maintenance (default ON, configured provider) ---
    // Restart with Agnes configured but VIDEO_MAINTENANCE_MODE unset:
    // non-admins are blocked before deduction/provider call, admin can
    // still generate for live testing, status endpoints keep working.
    // Balances here: tag=360, admin=10.
    app.kill();
    await new Promise(r => app.on('exit', r));
    spawnApp({ AGNES_API_KEY: 'test-agnes-key', MINIMAX_API_KEY: 'test-minimax-key', VIDEO_DAILY_LIMIT: '5',
      VIDEO_CREATE_RETRY_MS: '100', VIDEO_CREATE_RETRY_BUDGET_MS: '2500' });
    let healthy4 = false;
    for (let i = 0; i < 100; i++) {
      try { const h = await fetch(base + '/api/health'); if (h.ok && (await h.json()).ok) { healthy4 = true; break; } } catch {}
      await new Promise(r => setTimeout(r, 200));
    }
    check('Health ok after maintenance restart', healthy4);
    const cfgMaint = await call('/api/config');
    check('Maintenance config: videoMaintenance true, provider still configured',
      cfgMaint.data.videoMaintenance === true && cfgMaint.data.videoConfigured === true
      && cfgMaint.data.videoProvider === 'agnes');
    const agnesCreatesBeforeMaint = agnesCreates.length;
    const maintBlocked = await call('/api/video/generate', { method: 'POST', token: tag,
      body: { prompt: 'maintenance blocked scene', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'video-maintenance-1' } });
    const meMaint = await call('/api/me', { token: tag });
    check('Maintenance blocks non-admin generate: 503 VIDEO_MAINTENANCE, no deduction, no provider call',
      maintBlocked.status === 503 && maintBlocked.data.code === 'VIDEO_MAINTENANCE'
      && String(maintBlocked.data.error).includes('ပြင်ဆင်နေပါသည်')
      && meMaint.data.user.balance === 360
      && agnesCreates.length === agnesCreatesBeforeMaint,
      `(status=${maintBlocked.status} code=${maintBlocked.data.code} balance=${meMaint.data.user.balance} creates=${agnesCreates.length - agnesCreatesBeforeMaint})`);
    const maintJobs = await call('/api/video/jobs', { token: tag });
    check('Maintenance: jobs status endpoint still works and exposes flag',
      maintJobs.status === 200 && maintJobs.data.videoMaintenance === true
      && maintJobs.data.balance === 360 && Array.isArray(maintJobs.data.jobs));
    const maintAdmin = await call('/api/video/generate', { method: 'POST', token: ta,
      body: { prompt: 'admin maintenance test scene', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'video-maintenance-admin' } });
    check('Maintenance: admin still generates free (test mode), balance stays 10',
      maintAdmin.status === 201 && maintAdmin.data.job.creditsUsed === 0 && maintAdmin.data.balance === 10
      && agnesCreates.length === agnesCreatesBeforeMaint + 1,
      `(status=${maintAdmin.status} balance=${maintAdmin.data.balance} creates=${agnesCreates.length - agnesCreatesBeforeMaint})`);
    const maintAdminPoll = await call(`/api/video/jobs/${maintAdmin.data.job.id}`, { token: ta });
    check('Maintenance: admin test job completes via status endpoint',
      maintAdminPoll.status === 200 && maintAdminPoll.data.job.status === 'succeeded'
      && maintAdminPoll.data.job.videoUrl === 'https://example.com/agnes-video.mp4');
    const maintAppJs = await (await fetch(base + '/app.js')).text();
    check('Maintenance UI strings in app.js (Burmese notice, sub-line, admin test mode, flag)',
      maintAppJs.includes('🛠 Video feature ကို ပြင်ဆင်နေပါသည်')
      && maintAppJs.includes('ပြင်ဆင်ပြီးရင် ပြန်ဖွင့်ပေးပါမယ်')
      && maintAppJs.includes('Credits လုံးဝ မဖြတ်ပါ')
      && maintAppJs.includes('AI Video is under maintenance')
      && maintAppJs.includes('Admin test mode')
      && maintAppJs.includes('videoMaintenance'));
    // --- AI Video (CLōD mock, primary even when Agnes/MiniMax keys set) ---
    // Maintenance off for user flows; global cap left unset-equivalent
    // so the default 3/day (whole account, admin counts) is exercised.
    app.kill();
    await new Promise(r => app.on('exit', r));
    spawnApp({ CLOD_API_KEY: 'test-clod-key', AGNES_API_KEY: 'test-agnes-key',
      MINIMAX_API_KEY: 'test-minimax-key', VIDEO_DAILY_LIMIT: '5',
      VIDEO_MAINTENANCE_MODE: 'false',
      VIDEO_CREATE_RETRY_MS: '100', VIDEO_CREATE_RETRY_BUDGET_MS: '2500' });
    let healthy5 = false;
    for (let i = 0; i < 100; i++) {
      try { const h = await fetch(base + '/api/health'); if (h.ok && (await h.json()).ok) { healthy5 = true; break; } } catch {}
      await new Promise(r => setTimeout(r, 200));
    }
    check('Health ok after CLōD restart', healthy5);
    const cfgClod = await call('/api/config');
    check('CLōD primary config: 720P, 16:9 only, no audio, global cap default 3 (no keys leaked)',
      cfgClod.data.videoConfigured === true
      && cfgClod.data.videoProvider === 'clod'
      && JSON.stringify(cfgClod.data.videoResolutions) === JSON.stringify(['720P'])
      && cfgClod.data.videoCreditsPerSec['720P'] === 10
      && JSON.stringify(cfgClod.data.videoRatios) === JSON.stringify(['16:9'])
      && cfgClod.data.videoHasAudio === false
      && cfgClod.data.videoGlobalDailyLimit === 3
      && cfgClod.data.videoMaintenance === false
      && !JSON.stringify(cfgClod.data).includes('test-clod-key')
      && !JSON.stringify(cfgClod.data).includes('test-agnes-key'));

    const clodUser = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 555555, first_name: 'ClodUser' }) } });
    const tcl = clodUser.data.token;
    const allUsersClod = await call('/api/admin/users', { token: ta });
    const clodRow = allUsersClod.data.users.find(u => String(u.telegram_id) === '555555');
    const clodGrant = await call(`/api/admin/users/${clodRow.id}/credits`, { method: 'POST', token: ta, body: { amount: 500 } });
    check('CLōD test user granted credits (510)', clodGrant.status === 200 && clodGrant.data.balance === 510,
      `(balance=${clodGrant.data.balance})`);

    const clodBadRatio = await call('/api/video/generate', { method: 'POST', token: tcl,
      body: { prompt: 'tea shop', ratio: '9:16', duration: 5, resolution: '720P', idempotencyKey: 'clod-bad-ratio' } });
    check('CLōD rejects 9:16 (16:9 only), no deduction/provider call',
      clodBadRatio.status === 400 && clodCreates.length === 0);

    // 402 insufficient balance: non-retryable, fail fast + refund once,
    // and it must not consume the global daily quota (no provider task).
    clodCreateMode = 'balance-fail';
    const clodBalanceFail = await call('/api/video/generate', { method: 'POST', token: tcl,
      body: { prompt: 'balance will fail', ratio: '16:9', duration: 5, resolution: '720P', idempotencyKey: 'clod-balance-fail' } });
    clodCreateMode = 'ok';
    check('CLōD 402 fails fast, refunds 50 credits, no raw error leaked',
      clodBalanceFail.status === 502 && clodBalanceFail.data.balance === 510
      && clodBalanceFail.data.job.status === 'failed' && clodBalanceFail.data.job.refunded === true
      && clodBalanceFail.data.job.provider === 'clod'
      && !JSON.stringify(clodBalanceFail.data).includes('secret-looking'),
      `(status=${clodBalanceFail.status} balance=${clodBalanceFail.data.balance})`);

    // 503 model_at_capacity twice, then success via auto-retry.
    clodCreateMode = 'capacity-then-ok'; clodCapacityRemaining = 2;
    const clodCreatesBeforeCapacity = clodCreates.length;
    const agnesCreatesBeforeClod = agnesCreates.length;
    const clodQueued = await call('/api/video/generate', { method: 'POST', token: tcl,
      body: { prompt: 'Yangon tea shop at sunset', ratio: '16:9', duration: 5, resolution: '720P', idempotencyKey: 'clod-capacity-retry' } });
    check('CLōD 503 model_at_capacity returns queued job, single 50 charge, Agnes untouched',
      clodQueued.status === 201 && clodQueued.data.job.status === 'queued'
      && clodQueued.data.job.creditsUsed === 50 && clodQueued.data.balance === 460
      && clodQueued.data.job.provider === 'clod' && clodQueued.data.job.ratio === '16:9'
      && agnesCreates.length === agnesCreatesBeforeClod,
      `(status=${clodQueued.status} job=${clodQueued.data.job?.status} balance=${clodQueued.data.balance})`);
    check('CLōD create payload contract (model/prompt/seconds/resolution, bearer, idempotency-key)',
      clodCreates.length === clodCreatesBeforeCapacity + 1
      && clodCreates[clodCreatesBeforeCapacity].auth === 'Bearer test-clod-key'
      && clodCreates[clodCreatesBeforeCapacity].payload.model === 'clod/wan2p2-ti2v-5b'
      && clodCreates[clodCreatesBeforeCapacity].payload.prompt === 'Yangon tea shop at sunset'
      && clodCreates[clodCreatesBeforeCapacity].payload.seconds === 5
      && clodCreates[clodCreatesBeforeCapacity].payload.resolution === '720p'
      && String(clodCreates[clodCreatesBeforeCapacity].idempotencyKey).startsWith('video-job-'));
    let clodQueuedPoll = null;
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 200));
      clodQueuedPoll = await call(`/api/video/jobs/${clodQueued.data.job.id}`, { token: tcl });
      if (['succeeded', 'failed', 'cancelled'].includes(clodQueuedPoll.data.job.status)) break;
    }
    clodCreateMode = 'ok';
    check('CLōD capacity retries succeed: completed download_url stored, 3 attempts, balance stays 460',
      clodQueuedPoll.data.job.status === 'succeeded'
      && clodQueuedPoll.data.job.videoUrl === 'https://example.com/clod-video.mp4?sig=test'
      && clodQueuedPoll.data.balance === 460
      && clodCreates.length === clodCreatesBeforeCapacity + 3
      && clodQueries.length >= 1 && clodQueries[0].auth === 'Bearer test-clod-key',
      `(job=${clodQueuedPoll.data.job.status} balance=${clodQueuedPoll.data.balance} creates=${clodCreates.length - clodCreatesBeforeCapacity})`);

    // Global cap: 1 used above. Admin test job counts too (2), one more
    // user job reaches 3, then everyone is rejected before deduction.
    const clodAdmin = await call('/api/video/generate', { method: 'POST', token: ta,
      body: { prompt: 'admin clod test scene', ratio: '16:9', duration: 5, resolution: '720P', idempotencyKey: 'clod-admin-1' } });
    const clodAdminPoll = clodAdmin.data.job?.id
      ? await call(`/api/video/jobs/${clodAdmin.data.job.id}`, { token: ta }) : null;
    check('CLōD admin job free and completes (counts toward global cap)',
      clodAdmin.status === 201 && clodAdmin.data.job.creditsUsed === 0 && clodAdmin.data.balance === 10
      && clodAdminPoll.data.job.status === 'succeeded',
      `(status=${clodAdmin.status} balance=${clodAdmin.data.balance} job=${clodAdminPoll?.data.job?.status})`);
    const clodThird = await call('/api/video/generate', { method: 'POST', token: tcl,
      body: { prompt: 'third clod video today', ratio: '16:9', duration: 5, resolution: '720P', idempotencyKey: 'clod-third' } });
    const clodThirdPoll = clodThird.data.job?.id
      ? await call(`/api/video/jobs/${clodThird.data.job.id}`, { token: tcl }) : null;
    check('CLōD third global job succeeds (-50, 460 -> 410)',
      clodThird.status === 201 && clodThird.data.balance === 410
      && clodThirdPoll.data.job.status === 'succeeded',
      `(status=${clodThird.status} balance=${clodThird.data.balance})`);
    const clodCreatesBeforeCap = clodCreates.length;
    const clodCapped = await call('/api/video/generate', { method: 'POST', token: tcl,
      body: { prompt: 'fourth clod video today', ratio: '16:9', duration: 5, resolution: '720P', idempotencyKey: 'clod-capped' } });
    const meClodCapped = await call('/api/me', { token: tcl });
    check('CLōD global cap -> 429 VIDEO_GLOBAL_DAILY_LIMIT, no deduction/provider call',
      clodCapped.status === 429 && clodCapped.data.code === 'VIDEO_GLOBAL_DAILY_LIMIT'
      && meClodCapped.data.user.balance === 410
      && clodCreates.length === clodCreatesBeforeCap,
      `(status=${clodCapped.status} code=${clodCapped.data.code} balance=${meClodCapped.data.user.balance})`);
    const clodAdminCapped = await call('/api/video/generate', { method: 'POST', token: ta,
      body: { prompt: 'admin over global cap', ratio: '16:9', duration: 5, resolution: '720P', idempotencyKey: 'clod-admin-capped' } });
    check('CLōD global cap also blocks admin (quota is account-wide), no provider call',
      clodAdminCapped.status === 429 && clodAdminCapped.data.code === 'VIDEO_GLOBAL_DAILY_LIMIT'
      && clodCreates.length === clodCreatesBeforeCap);
    const clodAppJs = await (await fetch(base + '/app.js')).text();
    check('CLōD UI honesty markers in app.js (no-audio sub, 16:9 note, config ratios)',
      clodAppJs.includes('videoSubNoAudio') && clodAppJs.includes('အသံမပါပါ')
      && clodAppJs.includes('16:9 (1280×704)') && clodAppJs.includes('videoRatios')
      && clodAppJs.includes('videoHasAudio'));

    // Maintenance (default ON) still blocks non-admins with CLōD primary.
    app.kill();
    await new Promise(r => app.on('exit', r));
    spawnApp({ CLOD_API_KEY: 'test-clod-key', AGNES_API_KEY: 'test-agnes-key',
      VIDEO_DAILY_LIMIT: '5', VIDEO_CREATE_RETRY_MS: '100', VIDEO_CREATE_RETRY_BUDGET_MS: '2500' });
    let healthy6 = false;
    for (let i = 0; i < 100; i++) {
      try { const h = await fetch(base + '/api/health'); if (h.ok && (await h.json()).ok) { healthy6 = true; break; } } catch {}
      await new Promise(r => setTimeout(r, 200));
    }
    check('Health ok after CLōD maintenance restart', healthy6);
    const cfgClodMaint = await call('/api/config');
    check('CLōD maintenance config: maintenance true, provider clod, 16:9 only',
      cfgClodMaint.data.videoMaintenance === true && cfgClodMaint.data.videoProvider === 'clod'
      && JSON.stringify(cfgClodMaint.data.videoRatios) === JSON.stringify(['16:9'])
      && cfgClodMaint.data.videoHasAudio === false);
    const clodCreatesBeforeMaint = clodCreates.length;
    const clodMaintBlocked = await call('/api/video/generate', { method: 'POST', token: tcl,
      body: { prompt: 'maintenance blocked clod scene', ratio: '16:9', duration: 5, resolution: '720P', idempotencyKey: 'clod-maintenance-1' } });
    const meClodMaint = await call('/api/me', { token: tcl });
    check('Maintenance blocks non-admin CLōD generate: 503, no deduction, no provider call',
      clodMaintBlocked.status === 503 && clodMaintBlocked.data.code === 'VIDEO_MAINTENANCE'
      && meClodMaint.data.user.balance === 410
      && clodCreates.length === clodCreatesBeforeMaint,
      `(status=${clodMaintBlocked.status} balance=${meClodMaint.data.user.balance})`);
    // QA-39: despite 6 app spawns/restarts against the same DB, each bot
    // setup method must have been called exactly once (DB marker cache).
    await new Promise(r => setTimeout(r, 1000));
    const setupCounts = Object.fromEntries(['setWebhook', 'setChatMenuButton', 'setMyCommands',
      'setMyDescription', 'setMyShortDescription'].map(m => [m, tgCalls.filter(c => c.method === m).length]));
    check('QA-39 bot setup exactly once across all restarts (marker cached)',
      Object.values(setupCounts).every(n => n === 1), JSON.stringify(setupCounts));
  } finally {
    if (app) app.kill();
    if (pgProc) pgProc.kill('SIGTERM');
    ai.close();
    tgMock.close();
    minimaxMock.close();
    agnesMock.close();
    clodMock.close();
    await new Promise(r => setTimeout(r, 1500));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL TESTS PASSED ✅');
  process.exit(failures ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
