'use strict';
/* End-to-end smoke test: mock AI provider + real app server + temp DB.
   Covers Telegram initData validation, auth, AI generation + credit
   deduction + idempotency, daily claim, payment submit + admin approval,
   referral reward, admin-only access, and exact payment account details. */
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const BOT_TOKEN = '123456:test-bot-token';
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
  // mock OpenAI-compatible provider
  const ai = http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c);
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'စမ်းသပ် AI ရလဒ် ✨' } }] }));
    });
  });
  await new Promise(r => ai.listen(0, r));
  const aiPort = ai.address().port;

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mah-test-'));
  const port = 18765;
  const app = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), BOT_TOKEN, BOT_USERNAME: 'MyanmarAIHubBot',
      ADMIN_TELEGRAM_IDS: String(ADMIN_ID), SESSION_SECRET: 'test-secret',
      AI_API_KEY: 'test-key', AI_API_BASE_URL: `http://127.0.0.1:${aiPort}/v1`, AI_MODEL: 'test-model',
      DATABASE_PATH: path.join(tmp, 'app.db'), ALLOW_DEV_AUTH: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  app.stderr.on('data', d => process.stderr.write('[app] ' + d));
  const base = `http://127.0.0.1:${port}`;
  const call = async (p, { method = 'GET', token, body } = {}) => {
    const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(base + '/api/config'); break; } catch { await new Promise(r => setTimeout(r, 200)); } }

    const cfg = await call('/api/config');
    const pm = Object.fromEntries(cfg.data.paymentMethods.map(m => [m.id, m]));
    check('KBZPay exact', pm.kbzpay.phone === '09420236393' && pm.kbzpay.accountName === 'MG Htet MYET Aung');
    check('WavePay exact', pm.wavepay.phone === '09779944100' && pm.wavepay.accountName === 'Htet Myat Aung');
    check('AYA Pay exact', pm.ayapay.phone === '09779944100' && pm.ayapay.accountName === 'Htet MYET Aung');

    const bad = await call('/api/auth/telegram', { method: 'POST', body: { initData: 'user=%7B%22id%22%3A999%7D&auth_date=1&hash=deadbeef' } });
    check('Forged initData rejected', bad.status >= 400, `(${bad.status})`);

    const admin = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: ADMIN_ID, first_name: 'Admin', username: 'admin' }) } });
    check('Admin Telegram auth', admin.status === 200 && admin.data.user.isAdmin === true);
    const user1 = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 222222, first_name: 'Htet', username: 'htet' }) } });
    check('User auth + welcome credits', user1.status === 200 && user1.data.user.balance === 10, `(balance=${user1.data.user.balance})`);
    const t1 = user1.data.token, ta = admin.data.token;

    const tools = await call('/api/tools', { token: t1 });
    check('10 AI tools', tools.data.tools.length === 10);

    const gen = await call('/api/ai/generate', { method: 'POST', token: t1, body: { toolId: 'fb-caption', input: 'tea shop', language: 'my', idempotencyKey: 'gen-1' } });
    check('AI generation + deduction', gen.status === 200 && gen.data.balance === 9, `(balance=${gen.data.balance})`);
    const dup = await call('/api/ai/generate', { method: 'POST', token: t1, body: { toolId: 'fb-caption', input: 'tea shop', language: 'my', idempotencyKey: 'gen-1' } });
    check('Duplicate generation not double-charged', dup.data.balance === 9 && dup.data.duplicate === true);
    const premium = await call('/api/ai/generate', { method: 'POST', token: t1, body: { toolId: 'marketing', input: 'x', language: 'en', idempotencyKey: 'gen-2' } });
    check('Premium tool blocked on FREE', premium.status === 403);

    const daily = await call('/api/wallet/daily-claim', { method: 'POST', token: t1, body: {} });
    check('Daily claim', daily.status === 200 && daily.data.balance === 14);
    const daily2 = await call('/api/wallet/daily-claim', { method: 'POST', token: t1, body: {} });
    check('Daily claim once only', daily2.status === 409);

    // referral: user2 joins with user1's code
    const ref = await call('/api/referral', { token: t1 });
    check('Referral link uses bot username', ref.data.link.startsWith('https://t.me/MyanmarAIHubBot?startapp=ref_'));
    const user2 = await call('/api/auth/telegram', { method: 'POST', body: { initData: makeInitData({ id: 333333, first_name: 'Friend' }, ref.data.code) } });
    check('Referred user joins', user2.status === 200);
    const me1 = await call('/api/me', { token: t1 });
    check('Referral reward credited (+20)', me1.data.user.balance === 34, `(balance=${me1.data.user.balance})`);

    // payment flow
    const pay = await call('/api/payments', { method: 'POST', token: t1, body: { kind: 'credits', itemId: 'credits-100', method: 'kbzpay', transactionId: 'TXN123456', amountMmk: 3000 } });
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
    check('Admin stats', stats.status === 200 && stats.data.totalUsers === 3 && stats.data.totalGenerations === 1);
    const hist = await call('/api/history', { token: t1 });
    check('Generation history saved', hist.data.history.length === 1);
    const home = await fetch(base + '/');
    check('Web app serves', home.status === 200 && (await home.text()).includes('MYANMAR AI HUB'));
  } finally {
    app.kill(); ai.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL TESTS PASSED ✅');
  process.exit(failures ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
