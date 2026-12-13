'use strict';
/* MYANMAR AI HUB — Telegram Mini App + Web App backend
   Zero-dependency Node.js (>=22.5) + SQLite (node:sqlite).
   Secrets come only from environment variables. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

// ---------- env ----------
const ROOT = __dirname;
(function loadEnv() {
  const p = path.join(ROOT, '.env');
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
})();
const ENV = {
  port: Number(process.env.PORT || 3000),
  botToken: process.env.BOT_TOKEN || '',
  botUsername: (process.env.BOT_USERNAME || '').replace(/^@/, ''),
  adminIds: new Set((process.env.ADMIN_TELEGRAM_IDS || '').split(',').map(s => s.trim()).filter(Boolean)),
  sessionSecret: process.env.SESSION_SECRET || '',
  aiKey: process.env.AI_API_KEY || '',
  aiBase: (process.env.AI_API_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
  aiModel: process.env.AI_MODEL || 'gpt-4o-mini',
  dataDir: process.env.DATA_DIR || path.join(ROOT, 'data'),
  dbPath: process.env.DATABASE_PATH || path.join(process.env.DATA_DIR || path.join(ROOT, 'data'), 'app.db'),
  allowDevAuth: process.env.ALLOW_DEV_AUTH === 'true',
  webappUrl: process.env.WEBAPP_URL || '',
};
const PAYMENT_METHODS = [
  { id: 'kbzpay', name: 'KBZPay', phone: '09420236393', accountName: 'MG Htet MYET Aung' },
  { id: 'wavepay', name: 'WavePay', phone: '09779944100', accountName: 'Htet Myat Aung' },
  { id: 'ayapay', name: 'AYA Pay', phone: '09779944100', accountName: 'Htet MYET Aung' },
];
const TOOLS = [
  { id: 'fb-caption', icon: '✍️', premium: false, cost: 1, name: { my: 'Facebook Caption', en: 'Facebook Caption' }, desc: { my: 'ဆွဲဆောင်မှုရှိတဲ့ Facebook caption ရေးပေးမယ်', en: 'Engaging Facebook captions' }, prompt: 'Write 3 engaging Facebook captions with emojis and a call to action.' },
  { id: 'tiktok-script', icon: '🎬', premium: false, cost: 2, name: { my: 'TikTok Video Script', en: 'TikTok Video Script' }, desc: { my: 'Hook ကောင်းတဲ့ TikTok script', en: 'Viral-ready TikTok scripts' }, prompt: 'Write a TikTok video script with a strong 3-second hook, scene-by-scene lines, on-screen text and CTA.' },
  { id: 'product-desc', icon: '🛍️', premium: false, cost: 1, name: { my: 'Product Description', en: 'Product Description' }, desc: { my: 'ရောင်းအားတက်စေမယ့် product description', en: 'Descriptions that sell' }, prompt: 'Write a persuasive product description with benefits, features and CTA.' },
  { id: 'marketing', icon: '📈', premium: true, cost: 3, name: { my: 'Marketing Strategy', en: 'Marketing Strategy' }, desc: { my: 'လက်တွေ့ကျတဲ့ marketing plan', en: 'Practical marketing plans' }, prompt: 'Create a practical marketing strategy: audience, channels, 7-day content plan, budget tips and KPIs.' },
  { id: 'business-name', icon: '💡', premium: false, cost: 1, name: { my: 'Business Name', en: 'Business Name' }, desc: { my: 'မှတ်မိလွယ်တဲ့ လုပ်ငန်းနာမည်များ', en: 'Memorable business names' }, prompt: 'Generate 15 memorable business names with a short meaning for each.' },
  { id: 'ad-copy', icon: '📣', premium: true, cost: 2, name: { my: 'Advertisement Copy', en: 'Advertisement Copy' }, desc: { my: 'ကြော်ငြာစာသား အမျိုးမျိုး', en: 'High-converting ad copy' }, prompt: 'Write 3 advertisement copies (short, medium, long) with headline and CTA.' },
  { id: 'hashtag', icon: '🏷️', premium: false, cost: 1, name: { my: 'Hashtag Generator', en: 'Hashtag Generator' }, desc: { my: 'Reach တက်စေမယ့် hashtag များ', en: 'Hashtags that reach' }, prompt: 'Generate 25 relevant hashtags grouped by reach (broad, niche, local Myanmar).' },
  { id: 'translator', icon: '🌐', premium: false, cost: 1, name: { my: 'မြန်မာ-English ဘာသာပြန်', en: 'Burmese-English Translator' }, desc: { my: 'သဘာဝကျတဲ့ ဘာသာပြန်', en: 'Natural translation' }, prompt: 'Translate the text naturally between Burmese and English (detect direction). Give the translation first, then 1-2 alternative phrasings.' },
  { id: 'customer-reply', icon: '💬', premium: false, cost: 1, name: { my: 'Customer Reply', en: 'Customer Reply' }, desc: { my: 'ဖော်ရွေတဲ့ customer reply များ', en: 'Friendly customer replies' }, prompt: 'Write 3 polite, helpful customer reply options in different tones (friendly, professional, short).' },
  { id: 'content-ideas', icon: '🚀', premium: true, cost: 2, name: { my: 'Content Ideas', en: 'Content Ideas' }, desc: { my: 'နေ့တိုင်းတင်ဖို့ content idea များ', en: 'Daily content ideas' }, prompt: 'Generate 10 content ideas with hook, format and caption angle for each.' },
];

// ---------- database ----------
fs.mkdirSync(path.dirname(ENV.dbPath), { recursive: true });
fs.mkdirSync(path.join(ENV.dataDir, 'uploads'), { recursive: true });
const db = new DatabaseSync(ENV.dbPath);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_id TEXT UNIQUE NOT NULL,
  username TEXT, first_name TEXT, last_name TEXT, photo_url TEXT,
  referral_code TEXT UNIQUE NOT NULL,
  is_banned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS user_profiles(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'my',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS plans(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, price_mmk INTEGER NOT NULL DEFAULT 0,
  credits INTEGER NOT NULL DEFAULT 0, duration_days INTEGER NOT NULL DEFAULT 30,
  features TEXT NOT NULL DEFAULT '[]', is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS subscriptions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  status TEXT NOT NULL DEFAULT 'active',
  starts_at TEXT NOT NULL DEFAULT (datetime('now')), expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_sub_user ON subscriptions(user_id, status);
CREATE TABLE IF NOT EXISTS credit_balances(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS credit_transactions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL, balance_after INTEGER NOT NULL,
  type TEXT NOT NULL, description TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_ctx_user ON credit_transactions(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS ai_generations(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tool_id TEXT NOT NULL, language TEXT NOT NULL, input TEXT NOT NULL, output TEXT NOT NULL,
  credits_used INTEGER NOT NULL, saved INTEGER NOT NULL DEFAULT 1,
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_gen_user ON ai_generations(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS credit_packages(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, credits INTEGER NOT NULL,
  price_mmk INTEGER NOT NULL, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS payment_requests(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('plan','credits')),
  item_id TEXT NOT NULL, method TEXT NOT NULL,
  transaction_id TEXT NOT NULL, amount_mmk INTEGER NOT NULL CHECK(amount_mmk > 0),
  screenshot_path TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  admin_note TEXT, reviewed_by TEXT, reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(method, transaction_id));
CREATE INDEX IF NOT EXISTS idx_pay_status ON payment_requests(status, created_at DESC);
CREATE TABLE IF NOT EXISTS referrals(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'rewarded',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK(referrer_user_id <> referred_user_id));
CREATE TABLE IF NOT EXISTS referral_rewards(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referral_id INTEGER UNIQUE NOT NULL REFERENCES referrals(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credits INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS admin_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS activity_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL, details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_log_created ON activity_logs(created_at DESC);
`);
function seed() {
  const plan = db.prepare('INSERT OR IGNORE INTO plans(id,name,price_mmk,credits,duration_days,features) VALUES(?,?,?,?,?,?)');
  plan.run('free', 'FREE', 0, 10, 30, JSON.stringify(['Limited AI credits', 'Basic tools', 'Daily free credits']));
  plan.run('basic', 'BASIC', 5000, 200, 30, JSON.stringify(['200 AI credits', 'Standard AI tools', 'Generation history']));
  plan.run('pro', 'PRO', 15000, 1000, 30, JSON.stringify(['1000 AI credits', 'All premium tools', 'Priority access']));
  const pkg = db.prepare('INSERT OR IGNORE INTO credit_packages(id,name,credits,price_mmk) VALUES(?,?,?,?)');
  pkg.run('credits-100', '100 Credits', 100, 3000);
  pkg.run('credits-500', '500 Credits', 500, 12000);
  pkg.run('credits-1500', '1500 Credits', 1500, 30000);
  const set = db.prepare('INSERT OR IGNORE INTO admin_settings(key,value) VALUES(?,?)');
  set.run('daily_free_credits', '5');
  set.run('referral_reward_credits', '20');
  set.run('welcome_credits', '10');
  set.run('ai_tools', JSON.stringify(TOOLS.map(({ prompt, ...t }) => ({ ...t, enabled: true }))));
}
seed();
const getSetting = (k, d) => { const r = db.prepare('SELECT value FROM admin_settings WHERE key=?').get(k); return r ? r.value : d; };
const setSetting = (k, v) => db.prepare('INSERT INTO admin_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, String(v));
function getTools() {
  try {
    const stored = JSON.parse(getSetting('ai_tools', '[]'));
    return TOOLS.map(t => { const s = stored.find(x => x.id === t.id) || {}; return { ...t, enabled: s.enabled !== false, cost: Number(s.cost ?? t.cost), premium: s.premium ?? t.premium }; });
  } catch { return TOOLS.map(t => ({ ...t, enabled: true })); }
}
function log(userId, action, details) {
  try { db.prepare('INSERT INTO activity_logs(user_id,action,details) VALUES(?,?,?)').run(userId || null, action, details ? JSON.stringify(details).slice(0, 1000) : null); } catch {}
}
function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; } }

// ---------- credits (server-side, idempotent, never negative) ----------
function adjustCredits(userId, amount, type, description, idempotencyKey) {
  if (idempotencyKey) {
    const existing = db.prepare('SELECT * FROM credit_transactions WHERE idempotency_key=?').get(idempotencyKey);
    if (existing) return { duplicate: true, balance: existing.balance_after };
  }
  const row = db.prepare('SELECT balance FROM credit_balances WHERE user_id=?').get(userId);
  const balance = (row ? row.balance : 0) + amount;
  if (balance < 0) { const e = new Error('INSUFFICIENT_CREDITS'); e.code = 'INSUFFICIENT_CREDITS'; throw e; }
  db.prepare('INSERT INTO credit_balances(user_id,balance) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET balance=excluded.balance, updated_at=datetime(\'now\')').run(userId, balance);
  db.prepare('INSERT INTO credit_transactions(user_id,amount,balance_after,type,description,idempotency_key) VALUES(?,?,?,?,?,?)')
    .run(userId, amount, balance, type, description || null, idempotencyKey || null);
  return { duplicate: false, balance };
}
const getBalance = userId => { const r = db.prepare('SELECT balance FROM credit_balances WHERE user_id=?').get(userId); return r ? r.balance : 0; };
function currentPlan(userId) {
  const r = db.prepare(`SELECT p.* FROM subscriptions s JOIN plans p ON p.id=s.plan_id
    WHERE s.user_id=? AND s.status='active' AND (s.expires_at IS NULL OR s.expires_at > datetime('now'))
    ORDER BY s.id DESC LIMIT 1`).get(userId);
  return r || db.prepare("SELECT * FROM plans WHERE id='free'").get();
}

// ---------- auth ----------
function verifyTelegramInitData(initData) {
  if (!ENV.botToken) { const e = new Error('BOT_TOKEN not configured on server'); e.code = 'SETUP_REQUIRED'; throw e; }
  const params = new URLSearchParams(initData || '');
  const hash = params.get('hash');
  if (!hash) throw new Error('Missing hash');
  params.delete('hash');
  const pairs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`);
  const secret = crypto.createHmac('sha256', 'WebAppData').update(ENV.botToken).digest();
  const calc = crypto.createHmac('sha256', secret).update(pairs.join('\n')).digest('hex');
  const a = Buffer.from(calc), b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('Invalid initData signature');
  const authDate = Number(params.get('auth_date') || 0);
  if (!authDate || Math.abs(Date.now() / 1000 - authDate) > 86400) throw new Error('initData expired');
  const user = JSON.parse(params.get('user') || '{}');
  if (!user.id) throw new Error('No Telegram user in initData');
  return { user, startParam: params.get('start_param') || '' };
}
const secretKey = () => ENV.sessionSecret || ENV.botToken || (ENV.allowDevAuth ? 'dev-only-secret' : '');
function signSession(userId) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + 7 * 864e5 })).toString('base64url');
  const sig = crypto.createHmac('sha256', secretKey()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function verifySession(token) {
  if (!token || !secretKey()) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const calc = crypto.createHmac('sha256', secretKey()).update(payload).digest('base64url');
  const a = Buffer.from(calc), b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const d = JSON.parse(Buffer.from(payload, 'base64url').toString()); return d.exp > Date.now() ? d.uid : null; } catch { return null; }
}
function upsertUser(tg, startParam) {
  return tx(() => {
    let user = db.prepare('SELECT * FROM users WHERE telegram_id=?').get(String(tg.id));
    const isNew = !user;
    if (isNew) {
      const code = 'ref_' + crypto.randomBytes(6).toString('hex');
      const info = db.prepare('INSERT INTO users(telegram_id,username,first_name,last_name,photo_url,referral_code) VALUES(?,?,?,?,?,?)')
        .run(String(tg.id), tg.username || null, tg.first_name || null, tg.last_name || null, tg.photo_url || null, code);
      user = db.prepare('SELECT * FROM users WHERE id=?').get(Number(info.lastInsertRowid));
      db.prepare("INSERT INTO user_profiles(user_id,language) VALUES(?,?)").run(user.id, (tg.language_code || '').startsWith('my') ? 'my' : 'my');
      db.prepare("INSERT INTO subscriptions(user_id,plan_id,expires_at) VALUES(?,'free',datetime('now','+30 days'))").run(user.id);
      adjustCredits(user.id, Number(getSetting('welcome_credits', '10')), 'welcome', 'Welcome credits', `welcome:${user.id}`);
      // referral: start_param is the referrer's referral_code
      if (startParam) {
        const referrer = db.prepare('SELECT * FROM users WHERE referral_code=?').get(startParam);
        if (referrer && referrer.id !== user.id && !referrer.is_banned) {
          const reward = Number(getSetting('referral_reward_credits', '20'));
          const info2 = db.prepare("INSERT OR IGNORE INTO referrals(referrer_user_id,referred_user_id) VALUES(?,?)").run(referrer.id, user.id);
          if (Number(info2.changes) > 0 && reward > 0) {
            db.prepare('INSERT INTO referral_rewards(referral_id,user_id,credits) VALUES(?,?,?)').run(Number(info2.lastInsertRowid), referrer.id, reward);
            adjustCredits(referrer.id, reward, 'referral', 'Referral reward', `referral:${user.id}`);
          }
        }
      }
      log(user.id, 'user_registered', { telegram_id: String(tg.id) });
    } else {
      db.prepare("UPDATE users SET username=?,first_name=?,last_name=?,photo_url=?,last_seen_at=datetime('now') WHERE id=?")
        .run(tg.username || null, tg.first_name || null, tg.last_name || null, tg.photo_url || null, user.id);
      user = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
    }
    return user;
  });
}
const isAdmin = user => ENV.adminIds.has(String(user.telegram_id));
function publicUser(user) {
  const profile = db.prepare('SELECT language FROM user_profiles WHERE user_id=?').get(user.id);
  const plan = currentPlan(user.id);
  return {
    id: user.id, telegramId: user.telegram_id, username: user.username,
    firstName: user.first_name, lastName: user.last_name, photoUrl: user.photo_url,
    referralCode: user.referral_code, language: profile ? profile.language : 'my',
    balance: getBalance(user.id), isAdmin: isAdmin(user),
    plan: { id: plan.id, name: plan.name },
  };
}

// ---------- http helpers ----------
function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
}
const fail = (res, status, message, code) => send(res, status, { error: message, code: code || undefined });
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 7 * 1024 * 1024) { reject(new Error('Body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
const rateBuckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now(); const arr = (rateBuckets.get(key) || []).filter(t => now - t < windowMs);
  if (arr.length >= limit) return false;
  arr.push(now); rateBuckets.set(key, arr); return true;
}
function requireUser(req, res) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const uid = verifySession(token);
  if (!uid) { fail(res, 401, 'Unauthorized. Open the app inside Telegram again.'); return null; }
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(uid);
  if (!user) { fail(res, 401, 'User not found'); return null; }
  if (user.is_banned) { fail(res, 403, 'Your account has been banned. Contact support.'); return null; }
  return user;
}
function requireAdmin(req, res) {
  const user = requireUser(req, res);
  if (!user) return null;
  if (!isAdmin(user)) { fail(res, 403, 'Admin only'); return null; }
  return user;
}

// ---------- AI ----------
async function callAI(tool, input, language) {
  if (!ENV.aiKey) { const e = new Error('AI is not configured yet. Admin: set AI_API_KEY (and AI_MODEL) in server environment variables.'); e.code = 'SETUP_REQUIRED'; throw e; }
  const langName = language === 'en' ? 'English' : 'Myanmar (Burmese Unicode)';
  const r = await fetch(`${ENV.aiBase}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ENV.aiKey}` },
    body: JSON.stringify({
      model: ENV.aiModel, temperature: 0.8,
      messages: [
        { role: 'system', content: `You are an expert Myanmar marketing and content assistant inside MYANMAR AI HUB. Reply in ${langName} unless the task is translation. Be practical, specific and ready to copy-paste. No preamble.` },
        { role: 'user', content: `${tool.prompt}\n\nUser input:\n${input}` },
      ],
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Error(`AI provider error (${r.status}). Please try again.`);
  const data = await r.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('AI returned an empty result. No credits were deducted.');
  return text;
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname;
  const method = req.method;
  try {
    if (p === '/api/health' && method === 'GET') return send(res, 200, { ok: true });
    if (p === '/api/config' && method === 'GET') {
      return send(res, 200, {
        botUsername: ENV.botUsername, devAuth: ENV.allowDevAuth,
        aiConfigured: Boolean(ENV.aiKey), telegramConfigured: Boolean(ENV.botToken),
        paymentMethods: PAYMENT_METHODS,
        dailyFreeCredits: Number(getSetting('daily_free_credits', '5')),
        referralRewardCredits: Number(getSetting('referral_reward_credits', '20')),
      });
    }
    if (p === '/api/auth/telegram' && method === 'POST') {
      if (!rateLimit('auth:' + req.socket.remoteAddress, 30, 60000)) return fail(res, 429, 'Too many attempts');
      const body = await readBody(req);
      let tg, startParam = body.startParam || '';
      if (body.initData) {
        const v = verifyTelegramInitData(body.initData);
        tg = v.user; startParam = v.startParam || startParam;
      } else if (ENV.allowDevAuth && body.devUser?.id) {
        tg = body.devUser; // local browser testing only; disabled unless ALLOW_DEV_AUTH=true
      } else if (!ENV.botToken) {
        return fail(res, 503, 'Telegram is not configured yet. Admin: set BOT_TOKEN in server environment variables.', 'SETUP_REQUIRED');
      } else {
        return fail(res, 400, 'Open this app inside Telegram so your identity can be verified.');
      }
      const user = upsertUser(tg, startParam);
      if (user.is_banned) return fail(res, 403, 'Your account has been banned. Contact support.');
      return send(res, 200, { token: signSession(user.id), user: publicUser(user) });
    }

    if (p === '/api/me' && method === 'GET') {
      const user = requireUser(req, res); if (!user) return;
      const today = db.prepare("SELECT COUNT(*) c, COALESCE(SUM(credits_used),0) used FROM ai_generations WHERE user_id=? AND date(created_at)=date('now')").get(user.id);
      const recent = db.prepare('SELECT id,tool_id,language,substr(input,1,80) input,credits_used,created_at FROM ai_generations WHERE user_id=? ORDER BY id DESC LIMIT 5').all(user.id);
      return send(res, 200, { user: publicUser(user), today: { generations: today.c, creditsUsed: today.used }, recent });
    }
    if (p === '/api/me/language' && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      const { language } = await readBody(req);
      if (!['my', 'en'].includes(language)) return fail(res, 400, 'language must be my or en');
      db.prepare("INSERT INTO user_profiles(user_id,language) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET language=excluded.language, updated_at=datetime('now')").run(user.id, language);
      return send(res, 200, { user: publicUser(user) });
    }
    if (p === '/api/tools' && method === 'GET') {
      const user = requireUser(req, res); if (!user) return;
      return send(res, 200, { tools: getTools().filter(t => t.enabled).map(({ prompt, ...t }) => t), plan: currentPlan(user.id).id });
    }
    if (p === '/api/ai/generate' && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      if (!rateLimit('gen:' + user.id, 20, 60000)) return fail(res, 429, 'Too many generations. Wait a minute.');
      const body = await readBody(req);
      const tool = getTools().find(t => t.id === body.toolId && t.enabled);
      if (!tool) return fail(res, 404, 'Tool not found');
      const input = String(body.input || '').trim().slice(0, 4000);
      if (!input) return fail(res, 400, 'Please enter some input first.');
      const language = body.language === 'en' ? 'en' : 'my';
      const idem = String(body.idempotencyKey || crypto.randomUUID()).slice(0, 100);
      const existing = db.prepare('SELECT * FROM ai_generations WHERE idempotency_key=? AND user_id=?').get(idem, user.id);
      if (existing) return send(res, 200, { output: existing.output, balance: getBalance(user.id), creditsUsed: existing.credits_used, duplicate: true });
      if (tool.premium && currentPlan(user.id).id === 'free') return fail(res, 403, 'This is a premium tool. Upgrade to BASIC or PRO to use it.', 'PREMIUM_REQUIRED');
      if (getBalance(user.id) < tool.cost) return fail(res, 402, 'Not enough credits. Claim daily credits or top up in Wallet.', 'INSUFFICIENT_CREDITS');
      const output = await callAI(tool, input, language); // throws before any deduction on failure/setup
      const result = tx(() => {
        const again = db.prepare('SELECT * FROM ai_generations WHERE idempotency_key=?').get(idem);
        if (again) return { balance: getBalance(user.id), duplicate: true };
        const adj = adjustCredits(user.id, -tool.cost, 'ai_generation', tool.id, `gen:${idem}`);
        db.prepare('INSERT INTO ai_generations(user_id,tool_id,language,input,output,credits_used,saved,idempotency_key) VALUES(?,?,?,?,?,?,?,?)')
          .run(user.id, tool.id, language, input, output, tool.cost, body.save === false ? 0 : 1, idem);
        log(user.id, 'ai_generation', { tool: tool.id, cost: tool.cost });
        return { balance: adj.balance, duplicate: false };
      });
      return send(res, 200, { output, balance: result.balance, creditsUsed: tool.cost, duplicate: result.duplicate });
    }
    if (p === '/api/history' && method === 'GET') {
      const user = requireUser(req, res); if (!user) return;
      const rows = db.prepare('SELECT id,tool_id,language,input,output,credits_used,created_at FROM ai_generations WHERE user_id=? AND saved=1 ORDER BY id DESC LIMIT 50').all(user.id);
      return send(res, 200, { history: rows });
    }
    if (p === '/api/wallet' && method === 'GET') {
      const user = requireUser(req, res); if (!user) return;
      return send(res, 200, {
        balance: getBalance(user.id), plan: publicUser(user).plan,
        transactions: db.prepare('SELECT * FROM credit_transactions WHERE user_id=? ORDER BY id DESC LIMIT 50').all(user.id),
        payments: db.prepare('SELECT id,kind,item_id,method,transaction_id,amount_mmk,status,created_at FROM payment_requests WHERE user_id=? ORDER BY id DESC LIMIT 20').all(user.id),
        plans: db.prepare('SELECT * FROM plans WHERE is_active=1 ORDER BY price_mmk').all().map(x => ({ ...x, features: JSON.parse(x.features || '[]') })),
        packages: db.prepare('SELECT * FROM credit_packages WHERE is_active=1 ORDER BY price_mmk').all(),
        paymentMethods: PAYMENT_METHODS,
        dailyFreeCredits: Number(getSetting('daily_free_credits', '5')),
      });
    }
    if (p === '/api/wallet/daily-claim' && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      const amount = Number(getSetting('daily_free_credits', '5'));
      const key = `daily:${user.id}:${new Date().toISOString().slice(0, 10)}`;
      const r = tx(() => adjustCredits(user.id, amount, 'daily_free', 'Daily free credits', key));
      if (r.duplicate) return fail(res, 409, 'Daily credits already claimed today. Come back tomorrow.');
      log(user.id, 'daily_claim', { amount });
      return send(res, 200, { balance: r.balance, claimed: amount });
    }
    if (p === '/api/payments' && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      const body = await readBody(req);
      const { kind, itemId, method: payMethod, transactionId, amountMmk, screenshot } = body;
      if (!['plan', 'credits'].includes(kind)) return fail(res, 400, 'Invalid purchase type');
      const item = kind === 'plan'
        ? db.prepare('SELECT * FROM plans WHERE id=? AND is_active=1').get(itemId)
        : db.prepare('SELECT * FROM credit_packages WHERE id=? AND is_active=1').get(itemId);
      if (!item) return fail(res, 404, 'Plan/package not found');
      if (kind === 'plan' && item.id === 'free') return fail(res, 400, 'FREE plan does not need payment');
      if (!PAYMENT_METHODS.some(m => m.id === payMethod)) return fail(res, 400, 'Choose KBZPay, WavePay or AYA Pay');
      const txn = String(transactionId || '').trim();
      if (txn.length < 4) return fail(res, 400, 'Enter the transaction ID from your payment app');
      const amount = Number(amountMmk);
      if (!Number.isFinite(amount) || amount <= 0) return fail(res, 400, 'Enter the amount you transferred');
      let screenshotPath = null;
      if (screenshot) {
        const m = String(screenshot).match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/);
        if (!m) return fail(res, 400, 'Screenshot must be a PNG, JPG or WebP image');
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length > 5 * 1024 * 1024) return fail(res, 400, 'Screenshot is too large (max 5MB)');
        screenshotPath = `uploads/${Date.now()}-${user.id}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
        fs.writeFileSync(path.join(ENV.dataDir, screenshotPath), buf);
      }
      try {
        const info = db.prepare('INSERT INTO payment_requests(user_id,kind,item_id,method,transaction_id,amount_mmk,screenshot_path) VALUES(?,?,?,?,?,?,?)')
          .run(user.id, kind, itemId, payMethod, txn, Math.round(amount), screenshotPath);
        log(user.id, 'payment_submitted', { id: Number(info.lastInsertRowid), kind, itemId, payMethod });
        return send(res, 201, { id: Number(info.lastInsertRowid), status: 'pending', message: 'Payment submitted. An admin will verify it manually — credits are added after approval.' });
      } catch (e) {
        if (String(e.message).includes('UNIQUE')) return fail(res, 409, 'This transaction ID was already submitted.');
        throw e;
      }
    }
    if (p === '/api/referral' && method === 'GET') {
      const user = requireUser(req, res); if (!user) return;
      const link = ENV.botUsername ? `https://t.me/${ENV.botUsername}?startapp=${user.referral_code}` : '';
      const stats = db.prepare('SELECT COUNT(*) total FROM referrals WHERE referrer_user_id=?').get(user.id);
      const earned = db.prepare('SELECT COALESCE(SUM(credits),0) c FROM referral_rewards WHERE user_id=?').get(user.id);
      const history = db.prepare(`SELECT r.created_at, u.first_name, u.username, rr.credits FROM referrals r
        JOIN users u ON u.id=r.referred_user_id LEFT JOIN referral_rewards rr ON rr.referral_id=r.id
        WHERE r.referrer_user_id=? ORDER BY r.id DESC LIMIT 50`).all(user.id);
      return send(res, 200, { link, code: user.referral_code, totalInvited: stats.total, successful: stats.total, earnedCredits: earned.c, rewardPerReferral: Number(getSetting('referral_reward_credits', '20')), history, botConfigured: Boolean(ENV.botUsername) });
    }

    // ----- admin -----
    if (p.startsWith('/api/admin/')) {
      const admin = requireAdmin(req, res); if (!admin) return;
      if (p === '/api/admin/stats' && method === 'GET') {
        const one = sql => db.prepare(sql).get().c;
        return send(res, 200, {
          totalUsers: one('SELECT COUNT(*) c FROM users'),
          activeToday: one("SELECT COUNT(*) c FROM users WHERE date(last_seen_at)=date('now')"),
          totalGenerations: one('SELECT COUNT(*) c FROM ai_generations'),
          creditsInCirculation: one('SELECT COALESCE(SUM(balance),0) c FROM credit_balances'),
          pendingPayments: one("SELECT COUNT(*) c FROM payment_requests WHERE status='pending'"),
          approvedRevenueMmk: one("SELECT COALESCE(SUM(amount_mmk),0) c FROM payment_requests WHERE status='approved'"),
          settings: { dailyFreeCredits: Number(getSetting('daily_free_credits', '5')), referralRewardCredits: Number(getSetting('referral_reward_credits', '20')), welcomeCredits: Number(getSetting('welcome_credits', '10')) },
          plans: db.prepare('SELECT * FROM plans ORDER BY price_mmk').all(),
          packages: db.prepare('SELECT * FROM credit_packages ORDER BY price_mmk').all(),
          tools: getTools().map(({ prompt, ...t }) => t),
        });
      }
      if (p === '/api/admin/payments' && method === 'GET') {
        const rows = db.prepare(`SELECT pr.*, u.first_name, u.username, u.telegram_id FROM payment_requests pr
          JOIN users u ON u.id=pr.user_id ORDER BY CASE pr.status WHEN 'pending' THEN 0 ELSE 1 END, pr.id DESC LIMIT 100`).all();
        return send(res, 200, { payments: rows });
      }
      const payMatch = p.match(/^\/api\/admin\/payments\/(\d+)\/(approve|reject)$/);
      if (payMatch && method === 'POST') {
        const id = Number(payMatch[1]), action = payMatch[2];
        const body = await readBody(req).catch(() => ({}));
        const result = tx(() => {
          const pr = db.prepare('SELECT * FROM payment_requests WHERE id=?').get(id);
          if (!pr) { const e = new Error('Payment not found'); e.status = 404; throw e; }
          if (pr.status !== 'pending') { const e = new Error(`Already ${pr.status}`); e.status = 409; throw e; }
          db.prepare("UPDATE payment_requests SET status=?, admin_note=?, reviewed_by=?, reviewed_at=datetime('now') WHERE id=?")
            .run(action === 'approve' ? 'approved' : 'rejected', body.note || null, String(admin.telegram_id), id);
          let balance = getBalance(pr.user_id);
          if (action === 'approve') {
            if (pr.kind === 'credits') {
              const pkg = db.prepare('SELECT * FROM credit_packages WHERE id=?').get(pr.item_id);
              balance = adjustCredits(pr.user_id, pkg.credits, 'purchase', `Payment #${id} ${pkg.name}`, `payment:${id}`).balance;
            } else {
              const plan = db.prepare('SELECT * FROM plans WHERE id=?').get(pr.item_id);
              db.prepare("UPDATE subscriptions SET status='replaced' WHERE user_id=? AND status='active'").run(pr.user_id);
              db.prepare("INSERT INTO subscriptions(user_id,plan_id,expires_at) VALUES(?,?,datetime('now',?))").run(pr.user_id, plan.id, `+${plan.duration_days} days`);
              balance = adjustCredits(pr.user_id, plan.credits, 'subscription', `Payment #${id} ${plan.name} plan`, `payment:${id}`).balance;
            }
          }
          log(admin.id, action === 'approve' ? 'payment_approved' : 'payment_rejected', { paymentId: id });
          return { status: action === 'approve' ? 'approved' : 'rejected', balance };
        });
        return send(res, 200, result);
      }
      if (p === '/api/admin/users' && method === 'GET') {
        const q = `%${url.searchParams.get('q') || ''}%`;
        const rows = db.prepare(`SELECT u.id,u.telegram_id,u.username,u.first_name,u.is_banned,u.created_at,u.last_seen_at,
          COALESCE(cb.balance,0) balance FROM users u LEFT JOIN credit_balances cb ON cb.user_id=u.id
          WHERE u.first_name LIKE ? OR u.username LIKE ? OR u.telegram_id LIKE ? ORDER BY u.id DESC LIMIT 100`).all(q, q, q);
        return send(res, 200, { users: rows });
      }
      const userMatch = p.match(/^\/api\/admin\/users\/(\d+)\/(credits|ban|unban|plan)$/);
      if (userMatch && method === 'POST') {
        const targetId = Number(userMatch[1]), action = userMatch[2];
        const body = await readBody(req);
        const target = db.prepare('SELECT * FROM users WHERE id=?').get(targetId);
        if (!target) return fail(res, 404, 'User not found');
        if (action === 'credits') {
          const amount = Math.trunc(Number(body.amount));
          if (!amount) return fail(res, 400, 'Enter a non-zero credit amount');
          const r = tx(() => adjustCredits(targetId, amount, 'admin_adjust', body.reason || 'Admin adjustment'));
          log(admin.id, 'admin_credit_adjust', { targetId, amount });
          return send(res, 200, { balance: r.balance });
        }
        if (action === 'ban' || action === 'unban') {
          db.prepare('UPDATE users SET is_banned=? WHERE id=?').run(action === 'ban' ? 1 : 0, targetId);
          log(admin.id, `user_${action}`, { targetId });
          return send(res, 200, { ok: true });
        }
        if (action === 'plan') {
          const plan = db.prepare('SELECT * FROM plans WHERE id=?').get(body.planId);
          if (!plan) return fail(res, 404, 'Plan not found');
          tx(() => {
            db.prepare("UPDATE subscriptions SET status='replaced' WHERE user_id=? AND status='active'").run(targetId);
            db.prepare("INSERT INTO subscriptions(user_id,plan_id,expires_at) VALUES(?,?,datetime('now',?))").run(targetId, plan.id, `+${plan.duration_days} days`);
          });
          log(admin.id, 'admin_plan_change', { targetId, planId: plan.id });
          return send(res, 200, { ok: true });
        }
      }
      if (p === '/api/admin/settings' && method === 'POST') {
        const body = await readBody(req);
        tx(() => {
          if (body.dailyFreeCredits !== undefined) setSetting('daily_free_credits', Math.max(0, Math.trunc(Number(body.dailyFreeCredits)) || 0));
          if (body.referralRewardCredits !== undefined) setSetting('referral_reward_credits', Math.max(0, Math.trunc(Number(body.referralRewardCredits)) || 0));
          if (body.welcomeCredits !== undefined) setSetting('welcome_credits', Math.max(0, Math.trunc(Number(body.welcomeCredits)) || 0));
          if (Array.isArray(body.plans)) for (const pl of body.plans) {
            db.prepare('UPDATE plans SET price_mmk=?, credits=?, duration_days=? WHERE id=?')
              .run(Math.max(0, Math.trunc(Number(pl.price_mmk)) || 0), Math.max(0, Math.trunc(Number(pl.credits)) || 0), Math.max(1, Math.trunc(Number(pl.duration_days)) || 30), pl.id);
          }
          if (Array.isArray(body.packages)) for (const pk of body.packages) {
            db.prepare('UPDATE credit_packages SET price_mmk=?, credits=? WHERE id=?')
              .run(Math.max(0, Math.trunc(Number(pk.price_mmk)) || 0), Math.max(0, Math.trunc(Number(pk.credits)) || 0), pk.id);
          }
          if (Array.isArray(body.tools)) {
            const clean = getTools().map(t => { const s = body.tools.find(x => x.id === t.id) || {}; const { prompt, ...rest } = t; return { ...rest, enabled: s.enabled !== false, cost: Math.max(0, Math.trunc(Number(s.cost ?? t.cost)) || 0), premium: Boolean(s.premium ?? t.premium) }; });
            setSetting('ai_tools', JSON.stringify(clean));
          }
        });
        log(admin.id, 'admin_settings_update', {});
        return send(res, 200, { ok: true });
      }
      if (p === '/api/admin/transactions' && method === 'GET') {
        return send(res, 200, { transactions: db.prepare(`SELECT ct.*, u.first_name, u.telegram_id FROM credit_transactions ct JOIN users u ON u.id=ct.user_id ORDER BY ct.id DESC LIMIT 100`).all() });
      }
      if (p === '/api/admin/logs' && method === 'GET') {
        return send(res, 200, { logs: db.prepare(`SELECT al.*, u.first_name FROM activity_logs al LEFT JOIN users u ON u.id=al.user_id ORDER BY al.id DESC LIMIT 100`).all() });
      }
      const shotMatch = p.match(/^\/api\/admin\/payments\/(\d+)\/screenshot$/);
      if (shotMatch && method === 'GET') {
        const pr = db.prepare('SELECT screenshot_path FROM payment_requests WHERE id=?').get(Number(shotMatch[1]));
        if (!pr?.screenshot_path) return fail(res, 404, 'No screenshot');
        const file = path.join(ENV.dataDir, pr.screenshot_path);
        if (!file.startsWith(ENV.dataDir) || !fs.existsSync(file)) return fail(res, 404, 'Screenshot file missing');
        const ext = path.extname(file).slice(1);
        res.writeHead(200, { 'Content-Type': ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg', 'Cache-Control': 'no-store' });
        return res.end(fs.readFileSync(file));
      }
      return fail(res, 404, 'Admin endpoint not found');
    }
    return fail(res, 404, 'Not found');
  } catch (e) {
    if (e.code === 'SETUP_REQUIRED') return fail(res, 503, e.message, e.code);
    if (/initData|signature|Missing hash|No Telegram user/.test(e.message || '')) return fail(res, 401, 'Telegram verification failed. Reopen the app inside Telegram.');
    if (e.code === 'INSUFFICIENT_CREDITS') return fail(res, 402, 'Not enough credits.', e.code);
    console.error(e);
    return fail(res, e.status || 500, e.message || 'Server error');
  }
}

// ---------- static ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) return api(req, res, url);
  let file = path.join(ROOT, 'public', url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(path.join(ROOT, 'public')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(ROOT, 'public', 'index.html');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(fs.readFileSync(file));
});
if (require.main === module) {
  server.listen(ENV.port, () => console.log(`MYANMAR AI HUB running on http://localhost:${ENV.port} (devAuth=${ENV.allowDevAuth})`));
}
module.exports = { server, db, verifyTelegramInitData };
