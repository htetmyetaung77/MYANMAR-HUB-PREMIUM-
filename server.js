'use strict';
/* MYANMAR AI HUB — Telegram Mini App + Web App backend
   Node.js + external PostgreSQL (e.g. Neon free tier) via DATABASE_URL,
   so data survives Render free-plan restarts. Payment screenshots are
   stored in Postgres (BYTEA), never on local disk.
   Secrets come only from environment variables. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Pool } = require('pg');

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
  aiBase: (process.env.AI_API_BASE_URL || 'https://api.cohere.ai/compatibility/v1').replace(/\/$/, ''),
  aiModel: process.env.AI_MODEL || 'command-a-03-2025',
  clodKey: process.env.CLOD_API_KEY || '',
  clodBase: (process.env.CLOD_API_BASE_URL || 'https://api.clod.io/v1').replace(/\/$/, ''),
  clodVideoModel: process.env.CLOD_VIDEO_MODEL || 'clod/wan2p2-ti2v-5b',
  agnesKey: process.env.AGNES_API_KEY || '',
  agnesBase: (process.env.AGNES_API_BASE_URL || 'https://apihub.agnes-ai.com').replace(/\/$/, ''),
  agnesVideoModel: process.env.AGNES_VIDEO_MODEL || 'agnes-video-2.5-flash',
  minimaxKey: process.env.MINIMAX_API_KEY || '',
  minimaxBase: (process.env.MINIMAX_API_BASE_URL || 'https://api.minimax.io').replace(/\/$/, ''),
  minimaxVideoModel: process.env.MINIMAX_VIDEO_MODEL || 'MiniMax-H3-Lite',
  videoDailyLimit: (() => { const n = Math.trunc(Number(process.env.VIDEO_DAILY_LIMIT)); return Number.isFinite(n) && n >= 0 && process.env.VIDEO_DAILY_LIMIT !== undefined ? n : 5; })(),
  // CLōD free tier allows only 3 videos/day for the whole account, so
  // when CLōD is the provider a global (all-users) daily cap applies.
  // Default 3; VIDEO_GLOBAL_DAILY_LIMIT=0 means unlimited.
  videoGlobalDailyLimit: (() => { const raw = process.env.VIDEO_GLOBAL_DAILY_LIMIT; if (raw === undefined || String(raw).trim() === '') return 3; const n = Math.trunc(Number(raw)); return Number.isFinite(n) && n >= 0 ? n : 3; })(),
  // Provider create retry (queue-full/transient): first retry delay and
  // total budget. Defaults: ~25s backoff for up to ~5 minutes.
  videoCreateRetryMs: (() => { const n = Math.trunc(Number(process.env.VIDEO_CREATE_RETRY_MS)); return Number.isFinite(n) && n > 0 ? n : 25000; })(),
  videoCreateRetryBudgetMs: (() => { const n = Math.trunc(Number(process.env.VIDEO_CREATE_RETRY_BUDGET_MS)); return Number.isFinite(n) && n > 0 ? n : 5 * 60 * 1000; })(),
  // AI Video maintenance notice: ON by default (unset/empty/true) so the
  // notice shows immediately on deploy while generation is being fixed.
  // Set VIDEO_MAINTENANCE_MODE=false to reopen. Admins can still generate
  // during maintenance for live testing; non-admins are blocked before
  // any credit deduction.
  videoMaintenance: !['false', '0', 'off', 'no'].includes(
    String(process.env.VIDEO_MAINTENANCE_MODE || '').trim().toLowerCase()),
  // Whole-app maintenance override (e.g. host migration): forced ON only
  // by MAINTENANCE_MODE=on/true/1/yes. Unset/off = normal behavior.
  // Non-admin generation/payments are blocked before any credit charge;
  // admins bypass so the owner can test. Health/config stay up.
  maintenance: ['on', 'true', '1', 'yes'].includes(
    String(process.env.MAINTENANCE_MODE || '').trim().toLowerCase()),
  databaseUrl: process.env.DATABASE_URL || '',
  allowDevAuth: process.env.ALLOW_DEV_AUTH === 'true' && !process.env.VERCEL && process.env.NODE_ENV !== 'production',
  webappUrl: process.env.WEBAPP_URL || '',
  telegramApiBase: (process.env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org').replace(/\/$/, ''),
  telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || '',
  madsSecret: process.env.MADS_SECRET || '',
  tadsWebhookSecret: process.env.TADS_WEBHOOK_SECRET || '',
};
const CREATOR = 'Creator by HTET MYET AUNG';
const APP_VERSION = '1.0.0';
// AI Audio Enhancer runs entirely in the browser (Web Audio DSP); the
// server only charges/refunds credits, it never receives the audio file.
const AUDIO_ENHANCE_COST = 5;
// Mini Ads (Mini Empire) rewarded ads: +3 credits per watched ad, hard cap
// 15 ad-reward credits/user/day shared by client claim + signed callback.
const MINIADS_BLOCK_ID = 'mb-a54f70cf5c';
const TADS_WIDGET_ID = '14800'; // MYANMAR AI HUB BOT (Rewarded)
const AD_REWARD_CREDITS = 3;
const AD_REWARD_DAILY_CAP = 15;
const AD_REWARD_COOLDOWN_MS = 60000;
const AUDIO_MAX_SECONDS = 300;
const AUDIO_MAX_BYTES = 25 * 1024 * 1024;
const FEEDBACK_CATEGORIES = {
  general: 'အထွေထွေ (General)',
  bug: 'အမှား Bug',
  feature: 'Feature အကြံပြု',
  payment: 'Payment',
  other: 'အခြား (Other)',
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

// ---------- database (external PostgreSQL, e.g. Neon) ----------
// pg warns (and pg v9 changes semantics) when the connection string carries
// sslmode=prefer/require/verify-ca. TLS is configured explicitly via the
// `ssl` option at Pool creation, so strip sslmode/uselibpqcompat from the
// string handed to pg: identical TLS behavior, no warning, and the
// DATABASE_URL environment value itself is left untouched.
function pgConnectionString(url) {
  let out = String(url);
  let prev;
  do {
    prev = out;
    out = out.replace(/([?&])(?:sslmode|uselibpqcompat)=[^&]*&?/gi, (m, p) => (p === '?' ? '?' : ''));
  } while (out !== prev);
  return out.replace(/\?&/, '?').replace(/[?&]$/, '');
}

function poolConfig() {
  const url = ENV.databaseUrl;
  let ssl = false;
  try {
    const u = new URL(url);
    const local = ['localhost', '127.0.0.1', '::1'].includes(u.hostname);
    // Neon (and most hosted Postgres) require SSL. rejectUnauthorized:false
    // is needed for Neon's pooler endpoint certificates.
    if (!local || /sslmode=require/i.test(url)) ssl = { rejectUnauthorized: false };
  } catch { /* invalid URL: pg will surface the error on connect */ }
  // Cold-start bounds: fail a stuck connect/query fast instead of eating
  // the whole serverless request (webhook fail-open then replies).
  return { connectionString: pgConnectionString(url), ssl, max: 5, idleTimeoutMillis: 10000, connectionTimeoutMillis: 5000, query_timeout: 15000, options: '-c timezone=UTC' };
}
const pool = ENV.databaseUrl ? new Pool(poolConfig()) : null;
if (pool) {
  pool.on('error', err => console.error('Postgres pool error:', err.message));
}
const dbSetupError = () => {
  const e = new Error('Database is not configured yet. Admin: set DATABASE_URL (external Postgres, e.g. a free Neon database) in server environment variables.');
  e.code = 'SETUP_REQUIRED';
  return e;
};
async function query(text, params = [], client) {
  if (!pool) throw dbSetupError();
  const r = await (client || pool).query(text, params);
  return r.rows;
}
async function one(text, params = [], client) {
  const rows = await query(text, params, client);
  return rows[0] || null;
}
// Real Postgres transaction on a single client: BEGIN/COMMIT/ROLLBACK.
async function tx(fn) {
  if (!pool) throw dbSetupError();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await fn(client);
    await client.query('COMMIT');
    return r;
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch {}
    throw e;
  } finally {
    client.release();
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(
  id SERIAL PRIMARY KEY,
  telegram_id TEXT UNIQUE NOT NULL,
  username TEXT, first_name TEXT, last_name TEXT, photo_url TEXT,
  referral_code TEXT UNIQUE NOT NULL,
  is_banned INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS user_profiles(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'my',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS plans(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, price_mmk INTEGER NOT NULL DEFAULT 0,
  credits INTEGER NOT NULL DEFAULT 0, duration_days INTEGER NOT NULL DEFAULT 30,
  features TEXT NOT NULL DEFAULT '[]', is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS subscriptions(
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  status TEXT NOT NULL DEFAULT 'active',
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_sub_user ON subscriptions(user_id, status);
CREATE TABLE IF NOT EXISTS credit_balances(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS credit_transactions(
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL, balance_after INTEGER NOT NULL,
  type TEXT NOT NULL, description TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_ctx_user ON credit_transactions(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS ai_generations(
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tool_id TEXT NOT NULL, language TEXT NOT NULL, input TEXT NOT NULL, output TEXT NOT NULL,
  credits_used INTEGER NOT NULL, saved INTEGER NOT NULL DEFAULT 1,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_gen_user ON ai_generations(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS credit_packages(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, credits INTEGER NOT NULL,
  price_mmk INTEGER NOT NULL, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS payment_requests(
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('plan','credits')),
  item_id TEXT NOT NULL, method TEXT NOT NULL,
  transaction_id TEXT NOT NULL, amount_mmk INTEGER NOT NULL CHECK(amount_mmk > 0),
  screenshot_data BYTEA, screenshot_mime TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  admin_note TEXT, reviewed_by TEXT, reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(method, transaction_id));
CREATE INDEX IF NOT EXISTS idx_pay_status ON payment_requests(status, created_at DESC);
CREATE TABLE IF NOT EXISTS referrals(
  id SERIAL PRIMARY KEY,
  referrer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'rewarded',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK(referrer_user_id <> referred_user_id));
CREATE TABLE IF NOT EXISTS referral_rewards(
  id SERIAL PRIMARY KEY,
  referral_id INTEGER UNIQUE NOT NULL REFERENCES referrals(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credits INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS admin_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS activity_logs(
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL, details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_log_created ON activity_logs(created_at DESC);
CREATE TABLE IF NOT EXISTS feedback(
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER CHECK(rating IS NULL OR (rating >= 1 AND rating <= 5)),
  category TEXT NOT NULL DEFAULT 'general'
    CHECK(category IN ('general','bug','feature','payment','other')),
  message TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','read')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_user_day ON feedback(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS video_generations(
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  ratio TEXT NOT NULL CHECK(ratio IN ('9:16','16:9','1:1')),
  duration INTEGER NOT NULL CHECK(duration = 5),
  resolution TEXT NOT NULL CHECK(resolution IN ('480P','720P','768P')),
  provider TEXT NOT NULL DEFAULT 'minimax' CHECK(provider IN ('clod','agnes','minimax')),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK(status IN ('queued','running','succeeded','failed','cancelled')),
  provider_task_id TEXT,
  video_url TEXT,
  credits_used INTEGER NOT NULL CHECK(credits_used >= 0),
  refunded INTEGER NOT NULL DEFAULT 0 CHECK(refunded IN (0,1)),
  error TEXT,
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, idempotency_key));
CREATE INDEX IF NOT EXISTS idx_video_user ON video_generations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_status ON video_generations(user_id, status, created_at DESC);
-- Existing databases were created before CLōD: widen the provider check.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname='video_generations_provider_check'
             AND pg_get_constraintdef(oid) NOT LIKE '%clod%') THEN
    ALTER TABLE video_generations DROP CONSTRAINT video_generations_provider_check;
    ALTER TABLE video_generations ADD CONSTRAINT video_generations_provider_check
      CHECK(provider IN ('clod','agnes','minimax'));
  END IF;
END $$;
-- Additive migration for databases created before Agnes support: existing
-- rows keep provider='minimax'; the resolution check is widened to 720P.
-- Idempotent: safe to run on every startup.
ALTER TABLE video_generations ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'minimax';
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'video_generations'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%resolution%'
      AND pg_get_constraintdef(oid) NOT LIKE '%720P%'
  LOOP
    EXECUTE format('ALTER TABLE video_generations DROP CONSTRAINT %I', r.conname);
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'video_generations'::regclass
                   AND conname = 'video_generations_resolution_check') THEN
    ALTER TABLE video_generations ADD CONSTRAINT video_generations_resolution_check
      CHECK(resolution IN ('480P','720P','768P'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'video_generations'::regclass
                   AND conname = 'video_generations_provider_check') THEN
    ALTER TABLE video_generations ADD CONSTRAINT video_generations_provider_check
      CHECK(provider IN ('agnes','minimax'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_video_provider_status ON video_generations(provider, status);
`;
async function seed(client) {
  const plans = [
    ['free', 'FREE', 0, 10, 30, JSON.stringify(['Limited AI credits', 'Basic tools', 'Daily free credits'])],
    ['basic', 'BASIC', 5000, 200, 30, JSON.stringify(['200 AI credits', 'Standard AI tools', 'Generation history'])],
    ['pro', 'PRO', 15000, 1000, 30, JSON.stringify(['1000 AI credits', 'All premium tools', 'Priority access'])],
  ];
  // Batched multi-row inserts: 3 round-trips total instead of 10 sequential
  // ones on every cold start. Same rows/values, ON CONFLICT DO NOTHING.
  await query(`INSERT INTO plans(id,name,price_mmk,credits,duration_days,features)
    VALUES($1,$2,$3,$4,$5,$6),($7,$8,$9,$10,$11,$12),($13,$14,$15,$16,$17,$18)
    ON CONFLICT(id) DO NOTHING`, plans.flat(), client);
  const pkgs = [
    ['credits-100', '100 Credits', 100, 3000],
    ['credits-500', '500 Credits', 500, 12000],
    ['credits-1500', '1500 Credits', 1500, 30000],
  ];
  await query(`INSERT INTO credit_packages(id,name,credits,price_mmk)
    VALUES($1,$2,$3,$4),($5,$6,$7,$8),($9,$10,$11,$12)
    ON CONFLICT(id) DO NOTHING`, pkgs.flat(), client);
  const settings = [
    ['daily_free_credits', '5'],
    ['referral_reward_credits', '20'],
    ['welcome_credits', '10'],
    ['ai_tools', JSON.stringify(TOOLS.map(({ prompt, ...t }) => ({ ...t, enabled: true })))],
  ];
  await query(`INSERT INTO admin_settings(key,value)
    VALUES($1,$2),($3,$4),($5,$6),($7,$8)
    ON CONFLICT(key) DO NOTHING`, settings.flat(), client);
}
let dbReady = false;
let initPromise = null;
// QA-20261224-22: serialize DB init across concurrent serverless cold
// instances. Without this, each instance runs the SCHEMA transaction at
// once and they can deadlock on catalog/table locks (retry then succeeds,
// but logs noise and slows cold starts). A transaction-scoped advisory
// lock is pooler-safe (released on COMMIT/ROLLBACK) and makes other
// instances wait, then run the idempotent schema/seed harmlessly.
const DB_INIT_LOCK_KEYS = [20261224, 22];
// Bump when SCHEMA/seed change: after a full init succeeds, this marker is
// written in the same transaction, so later cold starts skip the whole
// SCHEMA+seed transaction (dozens of DDL + advisory-lock queueing across
// instances) and only pay one indexed lookup. Missing table/marker (fresh
// or older DB) falls through to the full idempotent init below.
const SCHEMA_MARKER_KEY = 'schema_ready_v1';
const DB_INIT_WAIT_MS = 8000;
// Time-box a promise; on timeout reject with `err` while the underlying
// work keeps running in the background (init/registration still finish).
function timeBox(promise, ms, err) {
  let t;
  return Promise.race([
    promise.finally(() => clearTimeout(t)),
    new Promise((_, reject) => { t = setTimeout(() => reject(err), ms); }),
  ]);
}
function initDb() {
  if (!pool) {
    console.error('⚠️ DATABASE_URL is not set — database features are disabled. Set DATABASE_URL to an external Postgres (e.g. free Neon) connection string.');
    return Promise.resolve(false);
  }
  if (!initPromise) {
    initPromise = (async () => {
      // Fast path: schema+seed already applied by an earlier instance.
      try {
        const marker = await one('SELECT value FROM admin_settings WHERE key=$1', [SCHEMA_MARKER_KEY]);
        if (marker) { dbReady = true; return true; }
      } catch { /* table missing on a fresh DB: full init below */ }
      // Retry a few times: hosted Postgres (Neon) may cold-start. Kept
      // short (3 tries, sub-second backoff): the old 5 tries with
      // 2s/4s/6s/8s sleeps could stall a cold /start for ~20s+; callers
      // time-box/fail-open and the next request retries init.
      for (let attempt = 1; ; attempt++) {
        try {
          await tx(async client => {
            await client.query('SELECT pg_advisory_xact_lock($1, $2)', DB_INIT_LOCK_KEYS);
            await client.query(SCHEMA);
            await seed(client);
            await query('INSERT INTO admin_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',
              [SCHEMA_MARKER_KEY, '1'], client);
          });
          dbReady = true;
          console.log('✅ PostgreSQL connected; schema ready.');
          return true;
        } catch (e) {
          if (attempt >= 3) { console.error('❌ Database init failed:', e.message); initPromise = null; return false; }
          console.error(`Database init attempt ${attempt} failed (${e.message}); retrying…`);
          await new Promise(r => setTimeout(r, 750 * attempt));
        }
      }
    })();
  }
  return initPromise;
}
async function ensureDb() {
  if (!pool) throw dbSetupError();
  if (!dbReady) {
    // Time-boxed fail-open gate: never let a slow cold DB init eat the
    // whole request; init keeps running and the next request succeeds.
    const e = new Error('Database is unavailable right now. Please try again in a moment.'); e.status = 503;
    await timeBox(initDb(), DB_INIT_WAIT_MS, e);
  }
  if (!dbReady) { const e = new Error('Database is unavailable right now. Please try again in a moment.'); e.status = 503; throw e; }
}
async function getSetting(k, d, client) {
  if (!pool) return d;
  try {
    const r = await one('SELECT value FROM admin_settings WHERE key=$1', [k], client);
    return r ? r.value : d;
  } catch { return d; } // e.g. /api/config before schema is ready
}
// Settings are admin-editable text; never let a bad value become NaN/negative.
async function numSetting(k, d, client) {
  const n = Math.trunc(Number(await getSetting(k, String(d), client)));
  return Number.isFinite(n) && n >= 0 ? n : d;
}
const setSetting = (k, v, client) => query(
  'INSERT INTO admin_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',
  [k, String(v)], client);
async function getTools(client) {
  try {
    const stored = JSON.parse(await getSetting('ai_tools', '[]', client));
    return TOOLS.map(t => { const s = stored.find(x => x.id === t.id) || {}; const cost = Math.trunc(Number(s.cost ?? t.cost)); return { ...t, enabled: s.enabled !== false, cost: Number.isFinite(cost) ? Math.min(100, Math.max(0, cost)) : t.cost, premium: Boolean(s.premium ?? t.premium) }; });
  } catch { return TOOLS.map(t => ({ ...t, enabled: true })); }
}
async function log(userId, action, details, client) {
  try {
    await query('INSERT INTO activity_logs(user_id,action,details) VALUES($1,$2,$3)',
      [userId || null, action, details ? JSON.stringify(details).slice(0, 1000) : null], client);
  } catch {}
}

// ---------- credits (server-side, idempotent, never negative) ----------
// Must be called inside tx(); the balance row is locked FOR UPDATE so
// concurrent adjustments for the same user serialize.
async function adjustCredits(client, userId, amount, type, description, idempotencyKey) {
  if (idempotencyKey) {
    const existing = await one('SELECT * FROM credit_transactions WHERE idempotency_key=$1', [idempotencyKey], client);
    if (existing) return { duplicate: true, balance: existing.balance_after };
  }
  await query('INSERT INTO credit_balances(user_id,balance) VALUES($1,0) ON CONFLICT(user_id) DO NOTHING', [userId], client);
  const row = await one('SELECT balance FROM credit_balances WHERE user_id=$1 FOR UPDATE', [userId], client);
  const balance = row.balance + amount;
  if (balance < 0) { const e = new Error('INSUFFICIENT_CREDITS'); e.code = 'INSUFFICIENT_CREDITS'; throw e; }
  await query('UPDATE credit_balances SET balance=$1, updated_at=now() WHERE user_id=$2', [balance, userId], client);
  await query('INSERT INTO credit_transactions(user_id,amount,balance_after,type,description,idempotency_key) VALUES($1,$2,$3,$4,$5,$6)',
    [userId, amount, balance, type, description || null, idempotencyKey || null], client);
  return { duplicate: false, balance };
}
async function getBalance(userId, client) {
  const r = await one('SELECT balance FROM credit_balances WHERE user_id=$1', [userId], client);
  return r ? r.balance : 0;
}
// Grant one Mini Ads reward inside tx(). Balance row lock serializes per
// user so the shared daily cap + cooldown cannot be raced.
async function grantAdReward(client, userId, idempotencyKey, source) {
  await query('INSERT INTO credit_balances(user_id,balance) VALUES($1,0) ON CONFLICT(user_id) DO NOTHING', [userId], client);
  await one('SELECT balance FROM credit_balances WHERE user_id=$1 FOR UPDATE', [userId], client);
  const dup = await one('SELECT balance_after FROM credit_transactions WHERE idempotency_key=$1', [idempotencyKey], client);
  if (dup) return { duplicate: true, balance: dup.balance_after, claimed: 0 };
  if (source === 'client') {
    const last = await one("SELECT created_at FROM credit_transactions WHERE user_id=$1 AND type='ad_reward' AND description='Mini Ads rewarded (client)' ORDER BY id DESC LIMIT 1", [userId], client);
    if (last && Date.now() - new Date(last.created_at).getTime() < AD_REWARD_COOLDOWN_MS) {
      const e = new Error('Please wait a minute before the next ad reward.'); e.code = 'AD_COOLDOWN'; throw e;
    }
  }
  const today = await one("SELECT COALESCE(SUM(amount),0)::int total FROM credit_transactions WHERE user_id=$1 AND type='ad_reward' AND amount>0 AND created_at::date = CURRENT_DATE", [userId], client);
  if (today.total + AD_REWARD_CREDITS > AD_REWARD_DAILY_CAP) {
    const e = new Error('Daily ad reward limit reached. Come back tomorrow.'); e.code = 'AD_CAP'; throw e;
  }
  const r = await adjustCredits(client, userId, AD_REWARD_CREDITS, 'ad_reward',
    source === 'client' ? 'Mini Ads rewarded (client)' : source === 'tads' ? 'TADS rewarded (webhook)' : 'Mini Ads rewarded (callback)', idempotencyKey);
  return { duplicate: r.duplicate, balance: r.balance, claimed: r.duplicate ? 0 : AD_REWARD_CREDITS };
}
async function currentPlan(userId, client) {
  const r = await one(`SELECT p.* FROM subscriptions s JOIN plans p ON p.id=s.plan_id
    WHERE s.user_id=$1 AND s.status='active' AND (s.expires_at IS NULL OR s.expires_at > now())
    ORDER BY s.id DESC LIMIT 1`, [userId], client);
  return r || (await one("SELECT * FROM plans WHERE id='free'", [], client)) || { id: 'free', name: 'FREE', price_mmk: 0, credits: 0, duration_days: 30, features: '[]' };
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
async function upsertUser(tg, startParam) {
  // Telegram profile fields are user-controlled: bound lengths, https photo only.
  tg = { ...tg,
    username: tg.username ? String(tg.username).slice(0, 64) : null,
    first_name: tg.first_name ? String(tg.first_name).slice(0, 128) : null,
    last_name: tg.last_name ? String(tg.last_name).slice(0, 128) : null,
    photo_url: /^https:\/\//i.test(tg.photo_url || '') ? String(tg.photo_url).slice(0, 512) : null };
  try {
    return await upsertUserTx(tg, startParam);
  } catch (e) {
    // Concurrent first logins (e.g. /start + app open) can race the INSERT;
    // the loser retries and finds the row the winner created.
    if (e.code === '23505') return upsertUserTx(tg, startParam);
    throw e;
  }
}
async function upsertUserTx(tg, startParam) {
  return tx(async client => {
    let user = await one('SELECT * FROM users WHERE telegram_id=$1', [String(tg.id)], client);
    const isNew = !user;
    if (isNew) {
      const code = 'ref_' + crypto.randomBytes(6).toString('hex');
      user = await one(
        'INSERT INTO users(telegram_id,username,first_name,last_name,photo_url,referral_code) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',
        [String(tg.id), tg.username || null, tg.first_name || null, tg.last_name || null, tg.photo_url || null, code], client);
      await query("INSERT INTO user_profiles(user_id,language) VALUES($1,'my')", [user.id], client);
      await query("INSERT INTO subscriptions(user_id,plan_id,expires_at) VALUES($1,'free',now() + interval '30 days')", [user.id], client);
      await adjustCredits(client, user.id, await numSetting('welcome_credits', 10, client), 'welcome', 'Welcome credits', `welcome:${user.id}`);
      // referral: start_param is the referrer's referral_code
      if (startParam) {
        const referrer = await one('SELECT * FROM users WHERE referral_code=$1', [startParam], client);
        if (referrer && referrer.id !== user.id && !referrer.is_banned) {
          const reward = await numSetting('referral_reward_credits', 20, client);
          const ref = await one(
            'INSERT INTO referrals(referrer_user_id,referred_user_id) VALUES($1,$2) ON CONFLICT(referred_user_id) DO NOTHING RETURNING id',
            [referrer.id, user.id], client);
          if (ref && reward > 0) {
            await query('INSERT INTO referral_rewards(referral_id,user_id,credits) VALUES($1,$2,$3)', [ref.id, referrer.id, reward], client);
            await adjustCredits(client, referrer.id, reward, 'referral', 'Referral reward', `referral:${user.id}`);
          }
        }
      }
      await log(user.id, 'user_registered', { telegram_id: String(tg.id) }, client);
    } else {
      user = await one(
        "UPDATE users SET username=$1,first_name=$2,last_name=$3,photo_url=$4,last_seen_at=now() WHERE id=$5 RETURNING *",
        [tg.username || null, tg.first_name || null, tg.last_name || null, tg.photo_url || null, user.id], client);
    }
    return user;
  });
}
const isAdmin = user => ENV.adminIds.has(String(user.telegram_id));
const MAINTENANCE_MESSAGE = '🛠 App ကို ပြင်ဆင်နေပါသည် (Maintenance)။ ခဏစောင့်ပြီး ပြန်လာခဲ့ပါ။ Credits လုံးဝ မဖြတ်ပါ။ (The app is under maintenance. Please come back shortly. No credits were deducted.)';
// Returns true (and replies 503) when whole-app maintenance blocks this
// non-admin user. Call right after requireUser, before any credit charge.
function maintenanceBlock(res, user) {
  if (!ENV.maintenance || isAdmin(user)) return false;
  fail(res, 503, MAINTENANCE_MESSAGE, 'MAINTENANCE');
  return true;
}
async function publicUser(user) {
  const [profile, plan, balance] = await Promise.all([
    one('SELECT language FROM user_profiles WHERE user_id=$1', [user.id]),
    currentPlan(user.id),
    getBalance(user.id),
  ]);
  return {
    id: user.id, telegramId: user.telegram_id, username: user.username,
    firstName: user.first_name, lastName: user.last_name, photoUrl: user.photo_url,
    referralCode: user.referral_code, language: profile ? profile.language : 'my',
    balance, isAdmin: isAdmin(user), unlimited: isAdmin(user),
    plan: { id: plan.id, name: plan.name },
  };
}

// ---------- Telegram bot (webhook /start buttons, broadcast) ----------
// Public base URL: explicit WEBAPP_URL wins; Render injects
// RENDER_EXTERNAL_URL; Vercel injects VERCEL_PROJECT_PRODUCTION_URL
// (stable production domain) and VERCEL_URL (per-deployment domain).
const effectiveWebappUrl = () => {
  const raw = ENV.webappUrl || process.env.RENDER_EXTERNAL_URL
    || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
    || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
  return raw.replace(/\/$/, '');
};
// Webhook secret: explicit env wins; otherwise derive deterministically
// from BOT_TOKEN so no extra setup is needed. Never logged or returned.
function webhookSecret() {
  if (ENV.telegramWebhookSecret) return ENV.telegramWebhookSecret;
  if (!ENV.botToken) return '';
  return crypto.createHmac('sha256', ENV.botToken).update('myanmar-ai-hub-webhook').digest('hex');
}
async function telegramApi(method, payload, fetchImpl = fetch, timeoutMs = 10000) {
  if (!ENV.botToken) return { ok: false, description: 'BOT_TOKEN not configured' };
  try {
    const r = await fetchImpl(`${ENV.telegramApiBase}/bot${ENV.botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await r.json().catch(() => ({}));
    return { ok: Boolean(data.ok), status: r.status, description: data.description, result: data.result };
  } catch (e) {
    return { ok: false, description: e.message };
  }
}
// Premium (custom) emoji icons — bot owner has Telegram Premium, so the
// bot may send custom emoji in private/group chats (icon_custom_emoji_id).
const ICON = {
  rocket: '5348035114532122116', wallet: '5346214507960120304',
  gift: '5345916304085790027', diamond: '5346173765900345546',
  robot: '5348419419615834928', user: '5348085180965888383',
  chat: '5348438721198860908', sparkles: '5346144452748553633',
  money: '5348042428861427522', star: '5348221138155644425',
};
const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tgEmoji = (id, fallback) => `<tg-emoji emoji-id="${id}">${fallback}</tg-emoji>`;
function featureKeyboard() {
  const base = effectiveWebappUrl();
  const btn = (text, view, icon, style) => ({
    text, ...(style ? { style } : {}), icon_custom_emoji_id: icon,
    web_app: { url: view ? `${base}/?view=${view}` : `${base}/` },
  });
  return {
    inline_keyboard: [
      [btn('Open App / App ဖွင့်မယ်', '', ICON.rocket, 'primary')],
      [btn('AI Tools', 'tools', ICON.robot), btn('Wallet / Credits', 'wallet', ICON.wallet)],
      [btn('Premium Plans', 'plans', ICON.diamond), btn('Referral', 'referral', ICON.gift)],
      [btn('Profile', 'profile', ICON.user), btn('Feedback ပေးရန်', 'feedback', ICON.chat)],
      [{ text: 'Contact Admin', icon_custom_emoji_id: ICON.star, url: 'https://t.me/player00h' }],
    ],
  };
}
async function handleTelegramWebhook(req, res) {
  // Not configured yet: acknowledge so Telegram does not retry forever.
  if (!ENV.botToken || !/^https:\/\//i.test(effectiveWebappUrl())) {
    return send(res, 200, { ok: true, skipped: 'Telegram bot not configured (BOT_TOKEN / WEBAPP_URL)' });
  }
  const expected = webhookSecret();
  const given = String(req.headers['x-telegram-bot-api-secret-token'] || '');
  const a = Buffer.from(expected), b = Buffer.from(given);
  if (!expected || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return fail(res, 401, 'Invalid webhook secret');
  }
  let update;
  try { update = await readBody(req); } catch { return send(res, 200, { ok: true }); }
  try {
    const msg = update.message || update.edited_message;
    const text = String(msg?.text || '').trim();
    const m = text.match(/^\/(start|help|feedback)(?:@\w+)?(?:\s+(\S+))?/i);
    if (!msg || !msg.from || msg.from.is_bot || !msg.chat || !m) return send(res, 200, { ok: true }); // ignore other updates
    const startParam = m[2] && m[2].startsWith('ref_') ? m[2] : '';
    // Non-blocking registration: time-box cold DB init + upsert. On a slow
    // cold start the catch below still sends the welcome immediately
    // (fail-open, /start never silent); registration keeps running in the
    // background and opening the app also registers via /api/auth.
    const slow = new Error('DB slow on cold start; replying fail-open');
    const user = await timeBox((async () => { await ensureDb(); return upsertUser(msg.from, startParam); })(), DB_INIT_WAIT_MS, slow);
    if (user.is_banned) {
      await telegramApi('sendMessage', { chat_id: msg.chat.id, text: '🚫 သင့် account ကို ပိတ်ထားပါတယ်။ Admin ကို ဆက်သွယ်ပါ။' });
      return send(res, 200, { ok: true });
    }
    if (ENV.maintenance && !isAdmin(user)) {
      await telegramApi('sendMessage', { chat_id: msg.chat.id, text: MAINTENANCE_MESSAGE });
      return send(res, 200, { ok: true });
    }
    const balance = await getBalance(user.id);
    // HTML parse mode for <tg-emoji>; user-supplied name is escaped first.
    const name = msg.from.first_name ? ` ${escapeHtml(msg.from.first_name)}` : '';
    const welcome = [
      `မင်္ဂလာပါ${name} 👋`,
      '',
      `${tgEmoji(ICON.sparkles, '✨')} <b>MYANMAR AI HUB</b> မှ ကြိုဆိုပါတယ် ${tgEmoji(ICON.sparkles, '✨')}`,
      'Facebook Caption, TikTok Script, Marketing စတဲ့ AI Tool ၁၀ မျိုးကို မြန်မာ / English နှစ်မျိုးလုံးနဲ့ သုံးလို့ရပါတယ်။',
      '',
      `${tgEmoji(ICON.money, '🪙')} သင့် Credits: ${balance}`,
      `${tgEmoji(ICON.gift, '🎁')} နေ့တိုင်း Daily Free Credits ရယူဖို့ မမေ့ပါနဲ့။`,
      ...(m[1].toLowerCase() === 'feedback'
        ? ['', `${tgEmoji(ICON.chat, '💬')} သုံးရတာ အဆင်ပြေမပြေ သိချင်ပါတယ် — အောက်က Feedback ပေးရန် button ကို နှိပ်ပြီး rating နဲ့ အကြံပြုချက်လေး ပေးခဲ့ပါဦး ${tgEmoji(ICON.star, '⭐')}`]
        : []),
      '',
      'အောက်က button တွေကို နှိပ်ပြီး စတင်လိုက်ပါ 👇',
      '',
      `${tgEmoji(ICON.sparkles, '✨')} ${escapeHtml(CREATOR)}`,
    ].join('\n');
    let sent = await telegramApi('sendMessage', {
      chat_id: msg.chat.id, text: welcome, parse_mode: 'HTML', reply_markup: featureKeyboard(),
    });
    for (let attempt = 0; !sent.ok && attempt < 2; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
      sent = await telegramApi('sendMessage', {
        chat_id: msg.chat.id, text: welcome, parse_mode: 'HTML', reply_markup: featureKeyboard(),
      });
    }
    if (!sent.ok) console.error('Telegram welcome message failed:', sent.description || sent.status);
    return send(res, 200, { ok: true });
  } catch (e) {
    // Always 200 after auth so Telegram does not hammer retries; log only.
    console.error('Telegram webhook error:', e.message);
    // /start must never go silent: if DB/user lookup failed, still reply.
    try {
      const msg = update && (update.message || update.edited_message);
      if (msg && msg.chat && /^\/(start|help|feedback)/i.test(String(msg.text || ''))) {
        if (ENV.maintenance && !ENV.adminIds.has(String(msg.from?.id))) {
          await telegramApi('sendMessage', { chat_id: msg.chat.id, text: MAINTENANCE_MESSAGE });
        } else {
          await telegramApi('sendMessage', {
            chat_id: msg.chat.id,
            text: `${tgEmoji(ICON.sparkles, '✨')} <b>MYANMAR AI HUB</b> မှ ကြိုဆိုပါတယ် ${tgEmoji(ICON.sparkles, '✨')}\n\nအောက်က button ကို နှိပ်ပြီး စတင်လိုက်ပါ 👇\n\n${tgEmoji(ICON.sparkles, '✨')} ${escapeHtml(CREATOR)}`,
            parse_mode: 'HTML',
            reply_markup: featureKeyboard(),
          });
        }
      }
    } catch {}
    return send(res, 200, { ok: true });
  }
}

// ---------- feedback ----------
async function feedbackSummary() {
  const agg = await one(`SELECT COUNT(*)::int total,
      COUNT(*) FILTER (WHERE status='new')::int unread,
      AVG(rating)::float average_rating
    FROM feedback`);
  const byRating = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of await query('SELECT rating, COUNT(*)::int c FROM feedback WHERE rating IS NOT NULL GROUP BY rating')) {
    byRating[r.rating] = r.c;
  }
  return {
    total: agg.total,
    unread: agg.unread,
    averageRating: agg.average_rating === null ? null : Math.round(agg.average_rating * 100) / 100,
    byRating,
  };
}
// Fire-and-forget admin notification: a Telegram failure must never fail
// the user's feedback submission.
function notifyAdminsOfFeedback(user, fb) {
  if (!ENV.botToken || !ENV.adminIds.size) return;
  const stars = fb.rating ? `${'⭐'.repeat(fb.rating)} (${fb.rating}/5)` : 'Rating မပေးထား (no rating)';
  const who = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'User';
  const text = [
    '💬 Feedback အသစ် ရရှိပါတယ်',
    '',
    `⭐ Rating: ${stars}`,
    `🏷️ Category: ${FEEDBACK_CATEGORIES[fb.category] || fb.category}`,
    `👤 User: ${who}${user.username ? ' (@' + user.username + ')' : ''} · ID ${user.telegram_id}`,
    '',
    fb.message || '(စာသား မပါပါ)',
  ].join('\n');
  void Promise.allSettled([...ENV.adminIds].map(id =>
    telegramApi('sendMessage', { chat_id: id, text })))
    .then(results => {
      for (const r of results) {
        if (r.status === 'fulfilled' && !r.value.ok) console.error('Feedback admin notify failed:', r.value.description || r.value.status);
      }
    })
    .catch(e => console.error('Feedback admin notify failed:', e.message));
}

// ---------- http helpers ----------
function send(res, status, body) {
  if (res.destroyed || res.writableEnded) return;
  try {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  } catch { /* client already gone */ }
}
const fail = (res, status, message, code) => send(res, status, { error: message, code: code || undefined });
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 7 * 1024 * 1024) { const e = new Error('Request body too large (max 7MB). Screenshot must be under 5MB.'); e.status = 413; reject(e); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { const e = new Error('Invalid JSON in request body'); e.status = 400; reject(e); } });
    req.on('error', reject);
  });
}
function readRawBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > maxBytes) { const e = new Error('Request body too large'); e.status = 413; reject(e); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const rateBuckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now(); const arr = (rateBuckets.get(key) || []).filter(t => now - t < windowMs);
  if (arr.length >= limit) { rateBuckets.set(key, arr); return false; }
  arr.push(now); rateBuckets.set(key, arr);
  if (rateBuckets.size > 5000) { // prune stale buckets so memory stays bounded
    for (const [k, v] of rateBuckets) if (!v.length || now - v[v.length - 1] > 3600000) rateBuckets.delete(k);
  }
  return true;
}
// Behind Render's proxy every user shares one socket IP; use the first
// X-Forwarded-For hop for rate-limit keys (spoofing only weakens own limit).
function clientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xff || req.socket.remoteAddress || 'unknown';
}
async function requireUser(req, res) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const uid = verifySession(token);
  if (!uid) { fail(res, 401, 'Unauthorized. Open the app inside Telegram again.'); return null; }
  const user = await one('SELECT * FROM users WHERE id=$1', [uid]);
  if (!user) { fail(res, 401, 'User not found'); return null; }
  if (user.is_banned) { fail(res, 403, 'Your account has been banned. Contact support.'); return null; }
  return user;
}
async function requireAdmin(req, res) {
  const user = await requireUser(req, res);
  if (!user) return null;
  if (!isAdmin(user)) { fail(res, 403, 'Admin only'); return null; }
  return user;
}

// ---------- AI ----------
const aiFriendlyError = language => {
  const e = new Error(language === 'en'
    ? 'AI is busy right now. Please wait a moment and try again. No credits were deducted.'
    : 'AI အခု အလုပ်များနေပါတယ်။ ခဏစောင့်ပြီး ပြန်စမ်းပါ။ Credits မဖြတ်ထားပါ။');
  e.status = 502; e.expose = true; e.code = 'AI_PROVIDER_ERROR'; return e;
};
async function callAI(tool, input, language) {
  if (!ENV.aiKey) { console.error('[ai] AI_API_KEY not configured'); throw aiFriendlyError(language); }
  const langName = language === 'en' ? 'English' : 'Myanmar (Burmese Unicode)';
  let r;
  try {
    r = await fetch(`${ENV.aiBase}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${ENV.aiKey}` },
    body: JSON.stringify({
      model: ENV.aiModel, temperature: 0.8,
      messages: [
        { role: 'system', content: `You are an expert Myanmar marketing and content assistant inside MYANMAR AI HUB. Reply in ${langName} unless the task is translation. Be practical, specific and ready to copy-paste. No preamble.` },
        { role: 'user', content: `${tool.prompt}\n\nUser input:\n${input}` },
      ],
    }),
      signal: AbortSignal.timeout(process.env.VERCEL ? 50000 : 60000),
    });
  } catch (err) {
    console.error(`[ai] provider network error: ${err?.name || 'Error'} ${String(err?.cause?.code || err?.message || '').slice(0, 120)}`);
    throw aiFriendlyError(language);
  }
  const raw = await r.text().catch(() => '');
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  if (!r.ok) {
    const detail = data?.error?.message || data?.message || raw || '';
    console.error(`[ai] provider HTTP ${r.status}: ${String(detail).replace(/sk-[A-Za-z0-9_-]+/g, '[redacted]').slice(0, 300)}`);
    throw aiFriendlyError(language);
  }
  if (!data || !Array.isArray(data.choices)) {
    console.error('[ai] provider returned unexpected/non-JSON response');
    throw aiFriendlyError(language);
  }
  const text = data.choices[0]?.message?.content?.trim();
  if (!text) { console.error('[ai] provider returned empty result'); throw aiFriendlyError(language); }
  return text;
}

// ---------- AI Video (CLōD free primary, Agnes, MiniMax fallback) ----------
// CLōD (clod/wan2p2-ti2v-5b) is primary when CLOD_API_KEY is set: free
// tier (no card) but only 3 videos/day for the whole account, 16:9 only
// (1280x704, i.e. 720P class), no audio. Agnes (agnes-video-2.5-flash)
// is next when AGNES_API_KEY is set: $0/sec trial, 720P only, but its
// free queue often returns 503 queue-full. MiniMax is the last fallback
// when only MINIMAX_API_KEY is set (480P $0.025/sec, 768P $0.04/sec;
// credits priced off the cheapest existing credit value, PRO 1,000
// credits / 15,000 MMK = 15 MMK/credit, so video is never sold below
// provider cost: 480P = 10 credits/sec, 768P = 16 credits/sec).
// CLōD/Agnes launch pricing is one option: 720P = 10 credits/sec
// (5s = 50 credits).
const VIDEO_CREDITS_PER_SEC = {
  clod: { '720P': 10 },
  agnes: { '720P': 10 },
  minimax: { '480P': 10, '768P': 16 },
};
const VIDEO_RATIOS = ['9:16', '16:9', '1:1'];
const VIDEO_DURATIONS = [5]; // launch MVP: 5 seconds only
const videoProvider = () => (ENV.clodKey ? 'clod' : ENV.agnesKey ? 'agnes' : ENV.minimaxKey ? 'minimax' : null);
// CLōD's free Wan2.2 model is 16:9 only; other providers keep all ratios.
const videoRatios = () => (videoProvider() === 'clod' ? ['16:9'] : VIDEO_RATIOS);
// CLōD free model has no audio; never promise sound for it in config/UI.
const videoHasAudio = () => videoProvider() !== 'clod';
const videoConfigured = () => Boolean(videoProvider());
// When unconfigured, advertise the intended Agnes launch option; the tool
// stays disabled (setup-required) until a provider key is set.
const videoCreditsPerSec = () => VIDEO_CREDITS_PER_SEC[videoProvider() || 'agnes'];
const videoResolutions = () => Object.keys(videoCreditsPerSec());
function publicVideoJob(row) {
  if (!row) return null;
  return {
    id: row.id, prompt: row.prompt, ratio: row.ratio, duration: row.duration,
    resolution: row.resolution, provider: row.provider || 'minimax',
    status: row.status, videoUrl: row.video_url || null,
    creditsUsed: row.credits_used, refunded: Boolean(row.refunded),
    error: row.error || null, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}
function videoProviderError(providerStatus = null, detail = '', retryable = false) {
  const e = new Error('AI Video provider is unavailable right now. Your credits were refunded if they were deducted. Please try again later.');
  e.status = 502; e.code = 'VIDEO_PROVIDER_ERROR'; e.expose = true;
  // Internal classification only (never sent to clients): HTTP status,
  // sanitized provider detail, and whether create may be retried.
  e.providerStatus = providerStatus;
  e.providerDetail = String(detail || '').replace(/sk-[A-Za-z0-9_-]+/g, '[redacted]').slice(0, 300);
  e.retryable = Boolean(retryable);
  return e;
}
const isRetryableProviderFailure = (status, detail) =>
  status === 429 || (typeof status === 'number' && status >= 500)
  || /queue is full|model_at_capacity|at capacity|rate.?limit|too many requests|try again later/i.test(String(detail || ''));
async function videoProviderFetch(provider, base, key, pathname, options = {}) {
  let r;
  try {
    r = await fetch(`${base}${pathname}`, {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json', Accept: 'application/json',
        Authorization: `Bearer ${key}`,
        ...(options.headers || {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(process.env.VERCEL ? 50000 : 60000),
    });
  } catch (e) {
    // Safe diagnostics only: never log the key, prompt, or request body.
    console.error(`[video] ${provider} ${options.method || 'GET'} ${pathname.split('?')[0]} network error: ${e?.name || 'Error'} ${String(e?.cause?.code || e?.message || '').slice(0, 120)}`);
    throw videoProviderError(null, 'network error', true); // transient: create may retry
  }
  const raw = await r.text().catch(() => '');
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  const baseCode = data?.base_resp?.status_code;
  if (!r.ok || !data || (baseCode !== undefined && Number(baseCode) !== 0)) {
    const detail = (typeof data?.error === 'string' ? data.error : null)
      || data?.error?.message || data?.error?.code || data?.message || data?.code
      || data?.base_resp?.status_msg || (data ? 'unexpected response shape' : 'non-JSON response');
    console.error(`[video] ${provider} ${options.method || 'GET'} ${pathname.split('?')[0]} HTTP ${r.status}: ${String(detail).replace(/sk-[A-Za-z0-9_-]+/g, '[redacted]').slice(0, 300)}`);
    throw videoProviderError(r.status, detail, isRetryableProviderFailure(r.status, detail));
  }
  return data;
}
const minimaxFetch = (pathname, options) => videoProviderFetch('minimax', ENV.minimaxBase, ENV.minimaxKey, pathname, options);
const agnesFetch = (pathname, options) => videoProviderFetch('agnes', ENV.agnesBase, ENV.agnesKey, pathname, options);
const clodFetch = (pathname, options) => videoProviderFetch('clod', ENV.clodBase, ENV.clodKey, pathname, options);
function extractProviderTaskId(data) {
  const id = data?.video_id || data?.task_id || data?.task?.id || data?.task?.task_id || data?.id
    || data?.data?.video_id || data?.data?.task_id || data?.data?.task?.id || data?.data?.id;
  return id === undefined || id === null || id === '' ? null : String(id);
}
function normalizeVideoStatus(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (['succeeded', 'success', 'completed', 'complete', 'done'].includes(s)) return 'succeeded';
  if (['failed', 'fail', 'error'].includes(s)) return 'failed';
  if (['cancelled', 'canceled', 'cancel'].includes(s)) return 'cancelled';
  if (['running', 'processing', 'in_progress', 'generating'].includes(s)) return 'running';
  return 'queued';
}
function extractVideoUrl(data) {
  const candidates = [
    data?.task?.content?.url, data?.content?.url, data?.task?.video_url,
    data?.video_url, data?.download_url, data?.data?.task?.content?.url, data?.data?.content?.url,
    data?.data?.video_url, data?.data?.download_url, data?.url,
  ];
  const url = candidates.find(u => typeof u === 'string' && /^https?:\/\//i.test(u));
  return url || null;
}
// Terminal failure/cancel refund: row lock + refunded flag + idempotent
// credit transaction make the refund happen exactly once, even when the
// client polls repeatedly or two polls race.
async function refundVideoJob(jobId, terminalStatus) {
  return tx(async client => {
    const job = await one('SELECT * FROM video_generations WHERE id=$1 FOR UPDATE', [jobId], client);
    if (!job) return null;
    if (job.refunded || job.status === 'succeeded') return { job, balance: await getBalance(job.user_id, client) };
    const adj = await adjustCredits(client, job.user_id, job.credits_used, 'video_refund',
      'AI Video refund', `video-refund:${job.id}`);
    const updated = await one(
      `UPDATE video_generations SET status=$1, refunded=1,
         error='AI Video generation failed. Your credits were refunded.', updated_at=now()
       WHERE id=$2 RETURNING *`,
      [terminalStatus === 'cancelled' ? 'cancelled' : 'failed', job.id], client);
    await log(job.user_id, 'video_refund', { jobId: job.id, credits: job.credits_used }, client);
    return { job: updated, balance: adj.balance };
  });
}
async function refreshVideoJob(job) {
  if (!job || !['queued', 'running'].includes(job.status) || !job.provider_task_id) return job;
  const provider = job.provider || 'minimax';
  if (provider === 'clod' ? !ENV.clodKey : provider === 'agnes' ? !ENV.agnesKey : !ENV.minimaxKey) return job;
  let data;
  try {
    data = provider === 'clod'
      ? await clodFetch(`/videos/${encodeURIComponent(job.provider_task_id)}`)
      : provider === 'agnes'
        ? await agnesFetch(`/agnesapi?video_id=${encodeURIComponent(job.provider_task_id)}&model_name=${encodeURIComponent(ENV.agnesVideoModel)}`)
        : await minimaxFetch(`/v2/query/video_generation/${encodeURIComponent(job.provider_task_id)}`);
  } catch {
    return job; // transient provider/network error: keep polling, never refund on a query failure
  }
  const rawStatus = data?.task?.status || data?.status || data?.data?.task?.status || data?.data?.status;
  const status = normalizeVideoStatus(rawStatus);
  if (status === 'failed' || status === 'cancelled') {
    const r = await refundVideoJob(job.id, status);
    return r ? r.job : job;
  }
  if (status === 'succeeded') {
    // CLōD completed jobs carry a signed download_url that expires in
    // ~24h; it is stored as-is, so old CLōD videos may stop playing.
    const videoUrl = extractVideoUrl(data);
    if (!videoUrl) return job; // success without a URL yet: stay pollable
    return one(
      `UPDATE video_generations SET status='succeeded', video_url=$1, error=NULL, updated_at=now()
       WHERE id=$2 AND status IN ('queued','running') RETURNING *`,
      [videoUrl, job.id]) || one('SELECT * FROM video_generations WHERE id=$1', [job.id]);
  }
  if (status !== job.status) {
    // Guard on still-active so a concurrent terminal refund/success is
    // never overwritten back to queued/running.
    return one(
      `UPDATE video_generations SET status=$1, updated_at=now()
       WHERE id=$2 AND status IN ('queued','running') RETURNING *`,
      [status, job.id]) || one('SELECT * FROM video_generations WHERE id=$1', [job.id]) || job;
  }
  return job;
}
// Provider create + queue-full retry. The Agnes free queue often answers
// 503 "video queue is full, please retry later" — that is transient, so
// the job stays queued and create is retried in the background with
// backoff for up to the budget instead of failing + refunding at once.
// One retry loop per job (in-process guard); the DB update is guarded on
// provider_task_id IS NULL + still-active so concurrent loops/polls can
// never record two provider tasks or resurrect a terminal job. Exhaustion
// or a non-retryable error fails + refunds exactly once.
const videoCreateRetries = new Set();
const sleepMs = ms => new Promise(r => setTimeout(r, ms));
async function createProviderVideoTask(job) {
  const providerData = (job.provider || 'minimax') === 'clod'
    ? await clodFetch('/videos', {
        method: 'POST',
        // Idempotency-Key derived from our job id: create retries after
        // a queue-full/capacity error cannot create duplicate CLōD jobs.
        headers: { 'Idempotency-Key': `video-job-${job.id}` },
        body: {
          model: ENV.clodVideoModel, prompt: job.prompt,
          seconds: job.duration, resolution: '720p',
        },
      })
    : (job.provider || 'minimax') === 'agnes'
    ? await agnesFetch('/v1/videos', {
        method: 'POST',
        body: {
          model: ENV.agnesVideoModel, prompt: job.prompt, mode: 'text',
          seconds: String(job.duration), size: job.resolution,
          aspect_ratio: job.ratio, n: 1,
        },
      })
    : await minimaxFetch('/v2/video_generation', {
        method: 'POST',
        body: {
          model: ENV.minimaxVideoModel,
          content: [{ type: 'text', text: job.prompt }],
          resolution: job.resolution, duration: job.duration, ratio: job.ratio, generate_audio: true,
        },
      });
  const providerTaskId = extractProviderTaskId(providerData);
  if (!providerTaskId) throw videoProviderError(200, 'missing provider task id', false);
  const providerStatus = normalizeVideoStatus(
    providerData?.task?.status || providerData?.status || providerData?.data?.task?.status || providerData?.data?.status);
  const updated = await one(
    `UPDATE video_generations SET provider_task_id=$1, status=$2, updated_at=now()
     WHERE id=$3 AND provider_task_id IS NULL AND status IN ('queued','running') RETURNING *`,
    [providerTaskId, providerStatus === 'succeeded' ? 'running' : providerStatus, job.id]);
  return updated || one('SELECT * FROM video_generations WHERE id=$1', [job.id]);
}
function startVideoCreateRetry(job) {
  if (!job || job.provider_task_id || !['queued', 'running'].includes(job.status)) return false;
  if (videoCreateRetries.has(job.id)) return false;
  videoCreateRetries.add(job.id);
  (async () => {
    const deadline = Date.now() + ENV.videoCreateRetryBudgetMs;
    let delay = ENV.videoCreateRetryMs;
    try {
      while (Date.now() < deadline) {
        await sleepMs(Math.min(delay, Math.max(0, deadline - Date.now())));
        delay = Math.min(Math.round(delay * 1.5), Math.max(ENV.videoCreateRetryMs, 30000));
        const current = await one('SELECT * FROM video_generations WHERE id=$1', [job.id]).catch(() => null);
        if (!current || current.provider_task_id || !['queued', 'running'].includes(current.status)) return;
        try {
          const created = await createProviderVideoTask(current);
          await refreshVideoJob(created); // may already be terminal
          return;
        } catch (e) {
          if (!e.retryable) break; // non-retryable: fail fast below
          // queue still full / transient: keep waiting until budget ends
        }
      }
      await refundVideoJob(job.id, 'failed');
    } catch { /* refund/reconcile paths remain the backstop */ }
    finally { videoCreateRetries.delete(job.id); }
  })();
  return true;
}
// Stale-job reconciliation. The Agnes free tier allows only 1 generating
// video globally, so an abandoned job (owner closed the app and never
// polls again) or a crash mid-create must not block everyone forever.
// Before a new generation (and when listing the caller's jobs) we refresh
// active jobs oldest-first, bounded, outside any reservation transaction
// so no lock is held during provider network calls. A job still active
// after refresh is terminally failed + refunded exactly once when it is
// truly stuck: no provider_task_id past the create-retry budget plus a
// margin (floor 10 minutes; a job still inside its queue-full retry
// window, or with a live retry loop, is never killed here), or older
// than 60 minutes regardless of provider state. Younger jobs are never
// refunded here, and a transient provider query failure only matters
// once a job is past those bounds. A young no-task job with no live
// retry loop (e.g. server restarted mid-retry) gets its loop restarted.
const VIDEO_JOB_NO_TASK_TIMEOUT_MS = Math.max(10 * 60 * 1000, ENV.videoCreateRetryBudgetMs + 2 * 60 * 1000);
const VIDEO_JOB_MAX_AGE_MS = 60 * 60 * 1000;
const VIDEO_RECONCILE_LIMIT = 10;
async function reconcileActiveVideoJobs({ userId = null, limit = VIDEO_RECONCILE_LIMIT } = {}) {
  let rows;
  try {
    rows = userId === null
      ? await query(
          `SELECT * FROM video_generations
           WHERE status IN ('queued','running')
           ORDER BY created_at ASC, id ASC LIMIT $1`, [limit])
      : await query(
          `SELECT * FROM video_generations
           WHERE user_id=$1 AND status IN ('queued','running')
           ORDER BY created_at ASC, id ASC LIMIT $2`, [userId, limit]);
  } catch { return; } // best effort: the busy/cap checks still guard below
  for (const row of rows) {
    let job;
    try { job = await refreshVideoJob(row); } catch { job = row; }
    if (!job || !['queued', 'running'].includes(job.status)) continue;
    const ageMs = Date.now() - new Date(job.created_at).getTime();
    if (!Number.isFinite(ageMs)) continue;
    // >90s: the initial create call (60s timeout) cannot still be in
    // flight, so restarting the loop cannot duplicate a provider task.
    if (!job.provider_task_id && ageMs > 90000 && ageMs <= ENV.videoCreateRetryBudgetMs) {
      startVideoCreateRetry(job); // restart loop after a server restart; guard dedupes
      continue;
    }
    const stuckNoTask = !job.provider_task_id && !videoCreateRetries.has(job.id)
      && ageMs > VIDEO_JOB_NO_TASK_TIMEOUT_MS;
    if (stuckNoTask || ageMs > VIDEO_JOB_MAX_AGE_MS) {
      // refundVideoJob locks the row and refunds exactly once; it also
      // no-ops if a concurrent poll just succeeded/refunded the job.
      try { await refundVideoJob(job.id, 'failed'); } catch { /* busy guard still applies */ }
    }
  }
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname;
  const method = req.method;
  try {
    if (p === '/api/health' && method === 'GET') {
      if (!pool) return send(res, 503, { ok: false, maintenance: ENV.maintenance, error: 'DATABASE_URL not configured. Set it to an external Postgres (e.g. free Neon) connection string.' });
      try {
        await pool.query('SELECT 1');
        if (!dbReady) await timeBox(initDb(), DB_INIT_WAIT_MS, new Error('DB init slow'));
        let bot = { configured: Boolean(ENV.botToken), setup: lastBotSetup };
        if (ENV.botToken) {
          const info = await telegramApi('getWebhookInfo', {});
          bot.webhook = info.ok ? {
            url: info.result.url || '',
            pending: info.result.pending_update_count,
            lastError: info.result.last_error_message || null,
            lastErrorAt: info.result.last_error_date ? new Date(info.result.last_error_date * 1000).toISOString() : null,
          } : { error: String(info.description || info.status || 'unknown').slice(0, 200) };
        }
        return send(res, dbReady ? 200 : 503, dbReady ? { ok: true, maintenance: ENV.maintenance, videoConfigured: videoConfigured(), videoProvider: videoProvider(), bot } : { ok: false, maintenance: ENV.maintenance, error: 'Database schema not ready yet', bot });
      } catch (e) {
        console.error('Health DB check failed:', e.message); return send(res, 503, { ok: false, error: 'Database unreachable' });
      }
    }
    if (p === '/api/config' && method === 'GET') {
      const [dailyFreeCredits, referralRewardCredits] = await Promise.all([
        numSetting('daily_free_credits', 5), numSetting('referral_reward_credits', 20),
      ]);
      return send(res, 200, {
        botUsername: ENV.botUsername, devAuth: ENV.allowDevAuth,
        aiConfigured: Boolean(ENV.aiKey), telegramConfigured: Boolean(ENV.botToken),
        videoConfigured: videoConfigured(), videoProvider: videoProvider(),
        videoMaintenance: ENV.videoMaintenance,
        maintenance: ENV.maintenance, maintenanceMessage: MAINTENANCE_MESSAGE,
        videoResolutions: videoResolutions(), videoCreditsPerSec: videoCreditsPerSec(),
        videoRatios: videoRatios(), videoHasAudio: videoHasAudio(),
        videoDailyLimit: ENV.videoDailyLimit,
        videoGlobalDailyLimit: ENV.videoGlobalDailyLimit,
        audioEnhanceCost: AUDIO_ENHANCE_COST,
        databaseConfigured: Boolean(ENV.databaseUrl),
        paymentMethods: PAYMENT_METHODS, creator: CREATOR, appVersion: APP_VERSION,
        dailyFreeCredits,
        referralRewardCredits,
        miniAds: { blockId: MINIADS_BLOCK_ID, rewardCredits: AD_REWARD_CREDITS, dailyCapCredits: AD_REWARD_DAILY_CAP },
      });
    }
    if (p === '/api/telegram/webhook' && method === 'POST') return handleTelegramWebhook(req, res);
    await ensureDb();
    if (p === '/api/auth/telegram' && method === 'POST') {
      if (!rateLimit('auth:' + clientIp(req), 60, 60000)) return fail(res, 429, 'Too many attempts');
      const body = await readBody(req);
      let tg, startParam = String(body.startParam || '').slice(0, 64);
      if (body.initData) {
        const v = verifyTelegramInitData(body.initData);
        tg = v.user; startParam = v.startParam || startParam;
      } else if (ENV.allowDevAuth && body.devUser?.id && /^\d{1,20}$/.test(String(body.devUser.id))) {
        tg = body.devUser; // local browser testing only; disabled unless ALLOW_DEV_AUTH=true
      } else if (!ENV.botToken) {
        return fail(res, 503, 'Telegram is not configured yet. Admin: set BOT_TOKEN in server environment variables.', 'SETUP_REQUIRED');
      } else {
        return fail(res, 400, 'Open this app inside Telegram so your identity can be verified.');
      }
      const user = await upsertUser(tg, startParam);
      if (user.is_banned) return fail(res, 403, 'Your account has been banned. Contact support.');
      return send(res, 200, { token: signSession(user.id), user: await publicUser(user) });
    }

    if (p === '/api/me' && method === 'GET') {
      const user = await requireUser(req, res); if (!user) return;
      const today = await one("SELECT COUNT(*)::int c, COALESCE(SUM(credits_used),0)::int used FROM ai_generations WHERE user_id=$1 AND created_at::date = CURRENT_DATE", [user.id]);
      const recent = await query('SELECT id,tool_id,language,left(input,80) input,credits_used,created_at FROM ai_generations WHERE user_id=$1 ORDER BY id DESC LIMIT 5', [user.id]);
      return send(res, 200, { user: await publicUser(user), today: { generations: today.c, creditsUsed: today.used }, recent });
    }
    if (p === '/api/me/language' && method === 'POST') {
      const user = await requireUser(req, res); if (!user) return;
      const { language } = await readBody(req);
      if (!['my', 'en'].includes(language)) return fail(res, 400, 'language must be my or en');
      await query("INSERT INTO user_profiles(user_id,language) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET language=EXCLUDED.language, updated_at=now()", [user.id, language]);
      return send(res, 200, { user: await publicUser(user) });
    }
    if (p === '/api/tools' && method === 'GET') {
      const user = await requireUser(req, res); if (!user) return;
      const admin = isAdmin(user);
      return send(res, 200, { tools: (await getTools()).filter(t => t.enabled).map(({ prompt, ...t }) => admin ? { ...t, cost: 0, premium: false } : t), plan: (await currentPlan(user.id)).id, unlimited: admin });
    }
    if (p === '/api/ai/generate' && method === 'POST') {
      const user = await requireUser(req, res); if (!user) return;
      if (maintenanceBlock(res, user)) return; // whole-app maintenance: before any credit charge/payment
      if (!rateLimit('gen:' + user.id, 20, 60000)) return fail(res, 429, 'Too many generations. Wait a minute.');
      const body = await readBody(req);
      const tool = (await getTools()).find(t => t.id === body.toolId && t.enabled);
      if (!tool) return fail(res, 404, 'Tool not found');
      const input = String(body.input || '').trim().slice(0, 4000);
      if (!input) return fail(res, 400, 'Please enter some input first.');
      const language = body.language === 'en' ? 'en' : 'my';
      const idem = String(body.idempotencyKey || crypto.randomUUID()).slice(0, 100);
      // Scope the stored key per user: the column is globally UNIQUE, and
      // one user reusing another's key must not block or free-ride them.
      // Legacy rows used the raw key, so check both forms.
      const dbIdem = `${user.id}:${idem}`;
      const existing = await one('SELECT * FROM ai_generations WHERE idempotency_key IN ($1,$2) AND user_id=$3', [idem, dbIdem, user.id]);
      if (existing) return send(res, 200, { output: existing.output, balance: await getBalance(user.id), creditsUsed: existing.credits_used, duplicate: true });
      const admin = isAdmin(user);
      const cost = admin ? 0 : tool.cost; // admin/owner: unlimited free use, balance untouched
      if (!admin && tool.premium && (await currentPlan(user.id)).id === 'free') return fail(res, 403, 'This is a premium tool. Upgrade to BASIC or PRO to use it.', 'PREMIUM_REQUIRED');
      if (!admin && await getBalance(user.id) < tool.cost) return fail(res, 402, 'Credits မလောက်ပါ။ ကြော်ငြာကြည့်ပြီး +3 ယူပါ (သို့) Wallet မှာ ဖြည့်ပါ။ Not enough credits.', 'INSUFFICIENT_CREDITS');
      const output = await callAI(tool, input, language); // throws before any deduction on failure/setup
      let result;
      try {
        result = await tx(async client => {
        const again = await one('SELECT * FROM ai_generations WHERE idempotency_key IN ($1,$2) AND user_id=$3', [idem, dbIdem, user.id], client);
        if (again) return { balance: await getBalance(user.id, client), duplicate: true };
        const adj = await adjustCredits(client, user.id, -cost, 'ai_generation', tool.id, `gen:${user.id}:${idem}`);
        await query('INSERT INTO ai_generations(user_id,tool_id,language,input,output,credits_used,saved,idempotency_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
          [user.id, tool.id, language, input, output, cost, body.save === false ? 0 : 1, dbIdem], client);
        await log(user.id, 'ai_generation', { tool: tool.id, cost, admin }, client);
        return { balance: adj.balance, duplicate: false };
        });
      } catch (e) {
        // Concurrent duplicate submit: unique idempotency key rolled the
        // loser back (no double charge); report it as a duplicate.
        if (e.code !== '23505') throw e;
        const existing2 = await one('SELECT * FROM ai_generations WHERE idempotency_key IN ($1,$2) AND user_id=$3', [idem, dbIdem, user.id]);
        if (!existing2) throw e;
        return send(res, 200, { output: existing2.output, balance: await getBalance(user.id), creditsUsed: existing2.credits_used, duplicate: true });
      }
      return send(res, 200, { output, balance: result.balance, creditsUsed: cost, duplicate: result.duplicate });
    }
    if (p === '/api/history' && method === 'GET') {
      const user = await requireUser(req, res); if (!user) return;
      const rows = await query('SELECT id,tool_id,language,input,output,credits_used,created_at FROM ai_generations WHERE user_id=$1 AND saved=1 ORDER BY id DESC LIMIT 50', [user.id]);
      return send(res, 200, { history: rows });
    }
    // AI Audio Enhancer: browser-side DSP, server-authoritative credit
    // charge. Client charges only after the file decoded successfully;
    // if processing then fails it calls /api/audio/refund with the same
    // idempotency key (refund once, within 10 minutes, max 3/day).
    if (p === '/api/audio/enhance' && method === 'POST') {
      const user = await requireUser(req, res); if (!user) return;
      if (maintenanceBlock(res, user)) return; // whole-app maintenance: before any credit charge/payment
      if (!rateLimit('audio:' + user.id, 20, 60000)) return fail(res, 429, 'Too many audio requests. Wait a minute.');
      const body = await readBody(req);
      const idem = String(body.idempotencyKey || '').slice(0, 100);
      if (idem.length < 8) return fail(res, 400, 'idempotencyKey is required.');
      const preset = ['light', 'balanced', 'strong'].includes(body.preset) ? body.preset : 'balanced';
      const durationSec = Number(body.durationSec);
      if (body.durationSec !== undefined && (!Number.isFinite(durationSec) || durationSec <= 0 || durationSec > AUDIO_MAX_SECONDS)) {
        return fail(res, 400, `Audio must be at most ${AUDIO_MAX_SECONDS / 60} minutes.`);
      }
      const fileSize = Number(body.fileSize);
      if (body.fileSize !== undefined && (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > AUDIO_MAX_BYTES)) {
        return fail(res, 400, 'Audio file must be at most 25MB.');
      }
      const admin = isAdmin(user);
      const cost = admin ? 0 : AUDIO_ENHANCE_COST; // admin/owner: unlimited free use
      try {
        const result = await tx(async client => {
          const adj = await adjustCredits(client, user.id, -cost, 'audio_enhance',
            `AI Audio Enhancer (${preset})`, `audio:${user.id}:${idem}`);
          if (!adj.duplicate) await log(user.id, 'audio_enhance', { preset, cost, admin }, client);
          return { balance: adj.duplicate ? await getBalance(user.id, client) : adj.balance, duplicate: adj.duplicate };
        });
        return send(res, 200, { balance: result.balance, creditsUsed: cost, duplicate: result.duplicate, unlimited: admin });
      } catch (e) {
        if (e.code === 'INSUFFICIENT_CREDITS') {
          return fail(res, 402, 'Not enough credits for AI Audio Enhancer. Claim daily credits or top up in Wallet.', 'INSUFFICIENT_CREDITS');
        }
        throw e;
      }
    }
    if (p === '/api/audio/refund' && method === 'POST') {
      const user = await requireUser(req, res); if (!user) return;
      if (!rateLimit('audio-refund:' + user.id, 20, 60000)) return fail(res, 429, 'Too many audio requests. Wait a minute.');
      const body = await readBody(req);
      const idem = String(body.idempotencyKey || '').slice(0, 100);
      if (idem.length < 8) return fail(res, 400, 'idempotencyKey is required.');
      const charge = await one(
        "SELECT * FROM credit_transactions WHERE idempotency_key=$1 AND user_id=$2 AND type='audio_enhance'",
        [`audio:${user.id}:${idem}`, user.id]);
      if (!charge) return fail(res, 404, 'No matching audio charge found.');
      const amount = Math.abs(charge.amount);
      const existingRefund = await one('SELECT id FROM credit_transactions WHERE idempotency_key=$1',
        [`audio-refund:${user.id}:${idem}`]);
      if (!existingRefund) {
        if (Date.now() - new Date(charge.created_at).getTime() > 10 * 60000) {
          return fail(res, 409, 'Refund window expired for this audio charge.');
        }
        const refundsToday = await one(
          "SELECT COUNT(*)::int c FROM credit_transactions WHERE user_id=$1 AND type='audio_refund' AND amount > 0 AND created_at::date = CURRENT_DATE",
          [user.id]);
        if (amount > 0 && refundsToday.c >= 3) return fail(res, 429, 'Daily audio refund limit reached.');
      }
      const result = await tx(async client => {
        const adj = await adjustCredits(client, user.id, amount, 'audio_refund',
          'AI Audio Enhancer refund', `audio-refund:${user.id}:${idem}`);
        if (!adj.duplicate) await log(user.id, 'audio_refund', { amount }, client);
        return { balance: adj.duplicate ? await getBalance(user.id, client) : adj.balance, duplicate: adj.duplicate };
      });
      return send(res, 200, { balance: result.balance, refunded: amount, duplicate: result.duplicate });
    }
    if (p === '/api/video/generate' && method === 'POST') {
      const user = await requireUser(req, res); if (!user) return;
      if (maintenanceBlock(res, user)) return; // whole-app maintenance: before any credit charge/payment
      if (!rateLimit('video:' + user.id, 20, 60000)) return fail(res, 429, 'Too many video requests. Wait a minute.');
      const body = await readBody(req);
      const prompt = String(body.prompt || '').trim();
      if (!prompt || prompt.length > 2000) return fail(res, 400, 'Video prompt must be 1-2000 characters.');
      const provider = videoProvider();
      const creditsPerSec = videoCreditsPerSec();
      const ratio = String(body.ratio || (provider === 'clod' ? '16:9' : '9:16'));
      const resolution = String(body.resolution || videoResolutions()[videoResolutions().length - 1]);
      const duration = Number(body.duration);
      if (!videoRatios().includes(ratio)) return fail(res, 400, `ratio must be ${videoRatios().join(', ')}`);
      // Unconfigured: accept any known resolution so the setup-required
      // response (not a validation error) is what the user sees.
      const knownResolutions = provider ? videoResolutions() : ['480P', '720P', '768P'];
      if (!knownResolutions.includes(resolution)) {
        return fail(res, 400, `resolution must be ${knownResolutions.join(' or ')}`);
      }
      if (!VIDEO_DURATIONS.includes(duration)) return fail(res, 400, 'duration must be 5 seconds');
      const idem = String(body.idempotencyKey || crypto.randomUUID()).slice(0, 100);
      const existing = await one('SELECT * FROM video_generations WHERE user_id=$1 AND idempotency_key=$2', [user.id, idem]);
      if (existing) {
        const refreshed = await refreshVideoJob(existing);
        return send(res, 200, { job: publicVideoJob(refreshed), balance: await getBalance(user.id), duplicate: true });
      }
      // Maintenance: non-admins cannot start new jobs (blocked before any
      // credit deduction or provider call). Admins proceed as before so
      // the fix can be live-tested before reopening. Existing jobs above
      // and the status endpoints below keep working during maintenance.
      if (ENV.videoMaintenance && !isAdmin(user)) {
        return fail(res, 503,
          '🛠 Video feature ကို ပြင်ဆင်နေပါသည်။ ပြင်ပြီးရင် ပြန်ဖွင့်ပေးပါမယ်။ Credits မဖြတ်ပါ။ (AI Video is under maintenance and will reopen when fixed. No credits were deducted.)',
          'VIDEO_MAINTENANCE');
      }
      if (!videoConfigured()) {
        return fail(res, 503, 'AI Video is coming soon. Admin: set CLOD_API_KEY (free tier), AGNES_API_KEY (free trial) or MINIMAX_API_KEY to enable it. No credits were deducted.', 'SETUP_REQUIRED');
      }
      // Reconcile abandoned/stuck active jobs first (outside the
      // reservation transaction below): a provider-completed job frees
      // the Agnes 1-job busy guard even if its owner never polls again,
      // and a truly stuck job is failed + refunded instead of blocking
      // every other user indefinitely.
      await reconcileActiveVideoJobs();
      const active = await one(
        "SELECT COUNT(*)::int c FROM video_generations WHERE user_id=$1 AND status IN ('queued','running')", [user.id]);
      const admin = isAdmin(user); // admin/owner: free + no daily/per-user caps (global Agnes guard still applies)
      if (!admin && active.c >= 3) return fail(res, 429, 'You already have 3 videos generating. Wait for one to finish.');
      const creditsUsed = admin ? 0 : creditsPerSec[resolution] * duration;
      // Reserve atomically: insert job + deduct in one transaction. A
      // concurrent duplicate loses on UNIQUE(user_id,idempotency_key) and
      // rolls back, so it can never double-charge or call the provider.
      let reserved;
      try {
        reserved = await tx(async client => {
          const again = await one('SELECT * FROM video_generations WHERE user_id=$1 AND idempotency_key=$2', [user.id, idem], client);
          if (again) return { job: again, balance: await getBalance(user.id, client), duplicate: true };
          // Serialize per-user video creation on the balance row so the
          // daily cap cannot be raced. Failed/cancelled (refunded) jobs do
          // not count, so a provider failure never blocks the user all day.
          await query('INSERT INTO credit_balances(user_id,balance) VALUES($1,0) ON CONFLICT(user_id) DO NOTHING', [user.id], client);
          await one('SELECT balance FROM credit_balances WHERE user_id=$1 FOR UPDATE', [user.id], client);
          if (provider === 'agnes' || provider === 'clod') {
            // Free tiers: only 1 video generating globally at a time.
            // The advisory lock serializes reservations across users until
            // commit, so two concurrent requests cannot both pass.
            await query('SELECT pg_advisory_xact_lock($1,$2)', [20261216, 1], client);
            const busy = await one(
              `SELECT COUNT(*)::int c FROM video_generations
               WHERE provider=$1 AND status IN ('queued','running')`, [provider], client);
            if (busy.c >= 1) {
              const e = new Error('AI Video is busy generating another video right now. Please wait a minute and try again. No credits were deducted.');
              e.code = 'VIDEO_BUSY'; e.status = 429; throw e;
            }
          }
          if (provider === 'clod' && ENV.videoGlobalDailyLimit > 0) {
            // CLōD free allowance is only ~3 videos/day for the WHOLE
            // account (admin test jobs consume it too), so cap globally
            // before any credit deduction. Day boundary: Asia/Yangon.
            // Count jobs that reserved/consumed quota: still active,
            // succeeded, or failed after a provider task was created.
            // A create rejected before a task exists (402/503) is free.
            await query('SELECT pg_advisory_xact_lock($1,$2)', [20261216, 2], client);
            const globalToday = await one(
              `SELECT COUNT(*)::int c FROM video_generations
               WHERE provider='clod'
                 AND (created_at AT TIME ZONE 'Asia/Yangon')::date
                   = (now() AT TIME ZONE 'Asia/Yangon')::date
                 AND (status IN ('queued','running','succeeded')
                      OR provider_task_id IS NOT NULL)`, [], client);
            if (globalToday.c >= ENV.videoGlobalDailyLimit) {
              const e = new Error(`ဒီနေ့အတွက် Video ထုတ်နိုင်တဲ့ အရေအတွက် ပြည့်သွားပါပြီ (${ENV.videoGlobalDailyLimit} ခု/ရက်)။ မနက်ဖြန် ပြန်စမ်းပါ။ Credits မဖြတ်ပါ။ (Today's AI Video limit for everyone is full (${ENV.videoGlobalDailyLimit}/day). Please try again tomorrow. No credits were deducted.)`);
              e.code = 'VIDEO_GLOBAL_DAILY_LIMIT'; e.status = 429; throw e;
            }
          }
          const todayCount = await one(
            `SELECT COUNT(*)::int c FROM video_generations
             WHERE user_id=$1 AND created_at::date = CURRENT_DATE
               AND status IN ('queued','running','succeeded')`, [user.id], client);
          if (!admin && todayCount.c >= ENV.videoDailyLimit) {
            const e = new Error(`Daily AI Video limit reached (${ENV.videoDailyLimit} per day). Try again tomorrow. No credits were deducted.`);
            e.code = 'VIDEO_DAILY_LIMIT'; e.status = 429; throw e;
          }
          const job = await one(
            `INSERT INTO video_generations(user_id,prompt,ratio,duration,resolution,provider,status,credits_used,idempotency_key)
             VALUES($1,$2,$3,$4,$5,$6,'queued',$7,$8) RETURNING *`,
            [user.id, prompt, ratio, duration, resolution, provider, creditsUsed, idem], client);
          const adj = await adjustCredits(client, user.id, -creditsUsed, 'video_generation',
            `AI Video ${resolution} ${duration}s`, `video:${user.id}:${idem}`);
          await log(user.id, 'video_generation', { jobId: job.id, provider, resolution, duration, credits: creditsUsed }, client);
          return { job, balance: adj.balance, duplicate: false };
        });
      } catch (e) {
        if (e.code === 'VIDEO_DAILY_LIMIT' || e.code === 'VIDEO_BUSY' || e.code === 'VIDEO_GLOBAL_DAILY_LIMIT') return fail(res, 429, e.message, e.code);
        if (e.code === 'INSUFFICIENT_CREDITS') {
          return fail(res, 402, 'Not enough credits for AI Video. Claim daily credits or top up in Wallet.', 'INSUFFICIENT_CREDITS');
        }
        if (e.code === '23505') {
          const dupJob = await one('SELECT * FROM video_generations WHERE user_id=$1 AND idempotency_key=$2', [user.id, idem]);
          if (dupJob) return send(res, 200, { job: publicVideoJob(await refreshVideoJob(dupJob)), balance: await getBalance(user.id), duplicate: true });
        }
        throw e;
      }
      if (reserved.duplicate) {
        return send(res, 200, { job: publicVideoJob(await refreshVideoJob(reserved.job)), balance: reserved.balance, duplicate: true });
      }
      let job;
      try {
        job = await createProviderVideoTask(reserved.job);
      } catch (e) {
        if (e.retryable) {
          // Queue full / transient (e.g. Agnes 503): keep the job queued,
          // retry create in the background, and return immediately; the
          // client polls. Credits stay reserved; refund only happens if
          // the retry budget is exhausted or a later error is terminal.
          startVideoCreateRetry(reserved.job);
          return send(res, 201, { job: publicVideoJob(reserved.job), balance: reserved.balance, duplicate: false });
        }
        const refunded = await refundVideoJob(reserved.job.id, 'failed');
        return send(res, 502, {
          error: 'AI Video could not be started. Your credits were refunded. Please try again later.',
          code: 'VIDEO_PROVIDER_ERROR',
          job: publicVideoJob(refunded?.job || reserved.job),
          balance: refunded?.balance ?? await getBalance(user.id),
        });
      }
      // A provider may already be terminal on create; refresh once so a
      // failed job refunds immediately instead of waiting for a poll.
      const refreshed = await refreshVideoJob(job);
      return send(res, 201, { job: publicVideoJob(refreshed), balance: await getBalance(user.id), duplicate: false });
    }
    if (p === '/api/video/jobs' && method === 'GET') {
      const user = await requireUser(req, res); if (!user) return;
      // Refresh the caller's own active jobs first (bounded, oldest
      // first) so reopening the app shows current status, including a
      // stuck-job refund, without needing to poll each job.
      await reconcileActiveVideoJobs({ userId: user.id });
      const rows = await query('SELECT * FROM video_generations WHERE user_id=$1 ORDER BY id DESC LIMIT 20', [user.id]);
      return send(res, 200, { jobs: rows.map(publicVideoJob), balance: await getBalance(user.id),
        videoConfigured: videoConfigured(), videoProvider: videoProvider(),
        videoMaintenance: ENV.videoMaintenance,
        videoRatios: videoRatios(), videoHasAudio: videoHasAudio(),
        videoGlobalDailyLimit: ENV.videoGlobalDailyLimit,
        videoResolutions: videoResolutions(), videoCreditsPerSec: videoCreditsPerSec() });
    }
    const videoJobMatch = p.match(/^\/api\/video\/jobs\/(\d+)$/);
    if (videoJobMatch && method === 'GET') {
      const user = await requireUser(req, res); if (!user) return;
      const job = await one('SELECT * FROM video_generations WHERE id=$1 AND user_id=$2', [Number(videoJobMatch[1]), user.id]);
      if (!job) return fail(res, 404, 'Video job not found');
      const refreshed = await refreshVideoJob(job);
      return send(res, 200, { job: publicVideoJob(refreshed), balance: await getBalance(user.id) });
    }
    if (p === '/api/wallet' && method === 'GET') {
      const user = await requireUser(req, res); if (!user) return;
      return send(res, 200, {
        balance: await getBalance(user.id), plan: (await publicUser(user)).plan,
        transactions: await query('SELECT * FROM credit_transactions WHERE user_id=$1 ORDER BY id DESC LIMIT 50', [user.id]),
        payments: await query('SELECT id,kind,item_id,method,transaction_id,amount_mmk,status,created_at FROM payment_requests WHERE user_id=$1 ORDER BY id DESC LIMIT 20', [user.id]),
        plans: (await query('SELECT * FROM plans WHERE is_active=1 ORDER BY price_mmk')).map(x => { let f = []; try { f = JSON.parse(x.features || '[]'); } catch {} return { ...x, features: Array.isArray(f) ? f : [] }; }),
        packages: await query('SELECT * FROM credit_packages WHERE is_active=1 ORDER BY price_mmk'),
        paymentMethods: PAYMENT_METHODS,
        dailyFreeCredits: await numSetting('daily_free_credits', 5),
      });
    }
    if (p === '/api/wallet/daily-claim' && method === 'POST') {
      const user = await requireUser(req, res); if (!user) return;
      if (maintenanceBlock(res, user)) return; // whole-app maintenance: before any credit charge/payment
      const amount = await numSetting('daily_free_credits', 5);
      if (amount <= 0) return fail(res, 400, 'Daily free credits are currently disabled.');
      const key = `daily:${user.id}:${new Date().toISOString().slice(0, 10)}`;
      const r = await tx(client => adjustCredits(client, user.id, amount, 'daily_free', 'Daily free credits', key));
      if (r.duplicate) return fail(res, 409, 'Daily credits already claimed today. Come back tomorrow.');
      await log(user.id, 'daily_claim', { amount });
      return send(res, 200, { balance: r.balance, claimed: amount });
    }
    if (p === '/api/wallet/ad-reward' && method === 'POST') {
      const user = await requireUser(req, res); if (!user) return;
      if (maintenanceBlock(res, user)) return;
      const body = await readBody(req);
      const idem = String(body.idempotencyKey || '').slice(0, 100);
      if (idem.length < 8) return fail(res, 400, 'idempotencyKey is required.');
      try {
        const r = await tx(client => grantAdReward(client, user.id, `ad:client:${user.id}:${idem}`, 'client'));
        await log(user.id, 'ad_reward', { source: 'client', claimed: r.claimed, duplicate: r.duplicate });
        return send(res, 200, { balance: r.balance, claimed: r.claimed, duplicate: r.duplicate });
      } catch (e) {
        if (e.code === 'AD_COOLDOWN' || e.code === 'AD_CAP') return fail(res, 429, e.message, e.code);
        throw e;
      }
    }
    if (p === '/mads-reward' && method === 'GET') {
      // Mini Ads server callback. Fail closed until MADS_SECRET is set.
      if (!ENV.madsSecret) return fail(res, 503, 'Reward callback not configured.', 'SETUP_REQUIRED');
      const userParam = String(url.searchParams.get('user') || '');
      const block = String(url.searchParams.get('block') || '');
      const ts = String(url.searchParams.get('ts') || '');
      const sig = String(url.searchParams.get('sig') || '');
      const want = crypto.createHmac('sha256', ENV.madsSecret).update(`${block}:${userParam}:${ts}`).digest('hex');
      const fresh = Number.isFinite(Number(ts)) && Math.abs(Date.now() / 1000 - Number(ts)) < 600;
      const same = sig.length === want.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want));
      if (block !== MINIADS_BLOCK_ID || !fresh || !same) return fail(res, 403, 'Invalid reward signature.');
      const target = await one('SELECT id FROM users WHERE telegram_id=$1', [userParam]);
      if (!target) return fail(res, 404, 'User not found.');
      try {
        const r = await tx(client => grantAdReward(client, target.id, `ad:callback:${userParam}:${ts}`, 'callback'));
        await log(target.id, 'ad_reward', { source: 'callback', claimed: r.claimed, duplicate: r.duplicate });
        return send(res, 200, { ok: true, claimed: r.claimed, duplicate: r.duplicate });
      } catch (e) {
        if (e.code === 'AD_CAP') return send(res, 200, { ok: true, claimed: 0, capped: true });
        throw e;
      }
    }
    if (p === '/tads-reward' && method === 'POST') {
      // TADS reward webhook. Fail closed until TADS_WEBHOOK_SECRET is set:
      // no secret = no grants, ever. Signature: X-TADS-Signature
      // t=<unix>,v1=<hex HMAC-SHA256 of "<t>.<rawBody>">, max age 5 min.
      if (!ENV.tadsWebhookSecret) return fail(res, 503, 'Reward webhook not configured.', 'SETUP_REQUIRED');
      const raw = await readRawBody(req);
      const header = Object.fromEntries(String(req.headers['x-tads-signature'] || '').split(',').map(part => part.split('=').map(x => x.trim())));
      const t = Number(header.t); const v1 = String(header.v1 || '');
      const fresh = Number.isFinite(t) && Math.abs(Date.now() / 1000 - t) < 300;
      const want = crypto.createHmac('sha256', ENV.tadsWebhookSecret).update(`${header.t}.`).update(raw).digest('hex');
      const same = v1.length === want.length && crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(want));
      if (!fresh || !same) return fail(res, 401, 'Invalid reward signature.');
      let payload; try { payload = JSON.parse(raw.toString() || '{}'); } catch { return fail(res, 400, 'Invalid JSON.'); }
      const telegramId = String(payload.telegram_id || '');
      const widgetId = String(payload.widget_id || '');
      if (!/^\d+$/.test(telegramId) || widgetId !== TADS_WIDGET_ID) return fail(res, 400, 'Invalid reward payload.');
      const target = await one('SELECT id FROM users WHERE telegram_id=$1', [telegramId]);
      // Unknown user: 200 with no grant so TADS does not retry-loop.
      if (!target) return send(res, 200, { ok: true, claimed: 0, unknownUser: true });
      try {
        const r = await tx(client => grantAdReward(client, target.id, `ad:tads:${telegramId}:${header.t}`, 'tads'));
        await log(target.id, 'ad_reward', { source: 'tads', claimed: r.claimed, duplicate: r.duplicate });
        return send(res, 200, { ok: true, claimed: r.claimed, duplicate: r.duplicate });
      } catch (e) {
        if (e.code === 'AD_CAP') return send(res, 200, { ok: true, claimed: 0, capped: true });
        throw e;
      }
    }
    if (p === '/api/payments' && method === 'POST') {
      const user = await requireUser(req, res); if (!user) return;
      if (maintenanceBlock(res, user)) return; // whole-app maintenance: before any credit charge/payment
      if (!rateLimit('pay:' + user.id, 10, 3600000)) return fail(res, 429, 'Too many payment submissions. Please wait and contact admin if needed.');
      const body = await readBody(req);
      const { kind, itemId, method: payMethod, transactionId, amountMmk, screenshot } = body;
      if (!['plan', 'credits'].includes(kind)) return fail(res, 400, 'Invalid purchase type');
      const item = kind === 'plan'
        ? await one('SELECT * FROM plans WHERE id=$1 AND is_active=1', [itemId])
        : await one('SELECT * FROM credit_packages WHERE id=$1 AND is_active=1', [itemId]);
      if (!item) return fail(res, 404, 'Plan/package not found');
      if (kind === 'plan' && item.id === 'free') return fail(res, 400, 'FREE plan does not need payment');
      if (!PAYMENT_METHODS.some(m => m.id === payMethod)) return fail(res, 400, 'Choose KBZPay, WavePay or AYA Pay');
      const txn = String(transactionId || '').trim();
      if (txn.length < 4 || txn.length > 64) return fail(res, 400, 'Enter the transaction ID from your payment app (4-64 characters)');
      const amount = Number(amountMmk);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) return fail(res, 400, 'Enter the amount you transferred');
      let screenshotData = null, screenshotMime = null;
      if (screenshot) {
        const m = String(screenshot).match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/);
        if (!m) return fail(res, 400, 'Screenshot must be a PNG, JPG or WebP image');
        screenshotData = Buffer.from(m[2], 'base64');
        if (screenshotData.length > 5 * 1024 * 1024) return fail(res, 400, 'Screenshot is too large (max 5MB)');
        // Verify magic bytes match the declared type (no disguised files).
        const magicOk = m[1] === 'png'
          ? screenshotData.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
          : m[1] === 'webp'
            ? screenshotData.subarray(0, 4).toString() === 'RIFF' && screenshotData.subarray(8, 12).toString() === 'WEBP'
            : screenshotData[0] === 0xff && screenshotData[1] === 0xd8;
        if (!magicOk) return fail(res, 400, 'Screenshot must be a real PNG, JPG or WebP image');
        screenshotMime = m[1] === 'png' ? 'image/png' : m[1] === 'webp' ? 'image/webp' : 'image/jpeg';
      }
      try {
        const row = await one(
          'INSERT INTO payment_requests(user_id,kind,item_id,method,transaction_id,amount_mmk,screenshot_data,screenshot_mime) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',
          [user.id, kind, itemId, payMethod, txn, Math.round(amount), screenshotData, screenshotMime]);
        await log(user.id, 'payment_submitted', { id: row.id, kind, itemId, payMethod });
        return send(res, 201, { id: row.id, status: 'pending', message: 'Payment submitted. An admin will verify it manually — credits are added after approval.' });
      } catch (e) {
        if (e.code === '23505') return fail(res, 409, 'This transaction ID was already submitted.');
        throw e;
      }
    }
    if (p === '/api/referral' && method === 'GET') {
      const user = await requireUser(req, res); if (!user) return;
      const shortName = (process.env.BOT_MINIAPP_SHORT_NAME || 'aihubbot').replace(/[^A-Za-z0-9_]/g, '');
      const link = ENV.botUsername ? `https://t.me/${ENV.botUsername}/${shortName}?startapp=${user.referral_code}` : '';
      const stats = await one('SELECT COUNT(*)::int total FROM referrals WHERE referrer_user_id=$1', [user.id]);
      const earned = await one('SELECT COALESCE(SUM(credits),0)::int c FROM referral_rewards WHERE user_id=$1', [user.id]);
      const history = await query(`SELECT r.created_at, u.first_name, u.username, rr.credits FROM referrals r
        JOIN users u ON u.id=r.referred_user_id LEFT JOIN referral_rewards rr ON rr.referral_id=r.id
        WHERE r.referrer_user_id=$1 ORDER BY r.id DESC LIMIT 50`, [user.id]);
      return send(res, 200, { link, code: user.referral_code, totalInvited: stats.total, successful: stats.total, earnedCredits: earned.c, rewardPerReferral: await numSetting('referral_reward_credits', 20), history, botConfigured: Boolean(ENV.botUsername) });
    }

    if (p === '/api/feedback' && method === 'POST') {
      const user = await requireUser(req, res); if (!user) return;
      const body = await readBody(req);
      let rating = null;
      if (body.rating !== undefined && body.rating !== null && body.rating !== '') {
        rating = Number(body.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          return fail(res, 400, 'Rating က 1 ကနေ 5 အတွင်း ဖြစ်ရပါမယ်။ Rating must be a whole number from 1 to 5.');
        }
      }
      const category = body.category === undefined || body.category === '' ? 'general' : String(body.category);
      if (!Object.prototype.hasOwnProperty.call(FEEDBACK_CATEGORIES, category)) {
        return fail(res, 400, 'Category မမှန်ပါ။ Invalid feedback category.');
      }
      const message = String(body.message || '').trim();
      if (message.length > 1000) return fail(res, 400, 'စာသား ရှည်လွန်းပါတယ် (အများဆုံး 1000 လုံး)။ Message is too long (max 1000 characters).');
      if (rating === null && !message) {
        return fail(res, 400, '⭐ Rating တစ်ခုခု ရွေးပါ (သို့) စာသား ရိုက်ထည့်ပါ။ Please choose a star rating or write a message.');
      }
      if (!rateLimit('fb:' + user.id, 10, 60000)) return fail(res, 429, 'ခဏစောင့်ပြီးမှ ထပ်ပို့ပါ။ Please wait a moment before sending more feedback.');
      const today = await one("SELECT COUNT(*)::int c FROM feedback WHERE user_id=$1 AND created_at::date = CURRENT_DATE", [user.id]);
      if (today.c >= 5) {
        return fail(res, 429, 'ဒီနေ့အတွက် Feedback ၅ ကြိမ် ပြည့်သွားပါပြီ။ မနက်ဖြန် ထပ်ပို့နိုင်ပါတယ်။ Daily feedback limit reached (5 per day). Please try again tomorrow.');
      }
      const row = await one(
        'INSERT INTO feedback(user_id,rating,category,message) VALUES($1,$2,$3,$4) RETURNING id,rating,category,message,status,created_at',
        [user.id, rating, category, message || null]);
      await log(user.id, 'feedback_submitted', { id: row.id, rating, category });
      notifyAdminsOfFeedback(user, row);
      return send(res, 201, { id: row.id, message: 'ကျေးဇူးအများကြီး တင်ပါတယ်! 🙏 သင့် Feedback ကို လက်ခံရရှိပါပြီ။ Thank you for your feedback!' });
    }

    // ----- admin -----
    if (p.startsWith('/api/admin/')) {
      const admin = await requireAdmin(req, res); if (!admin) return;
      if (p === '/api/admin/stats' && method === 'GET') {
        const oneCount = async sql => (await one(sql)).c;
        return send(res, 200, {
          totalUsers: await oneCount('SELECT COUNT(*)::int c FROM users'),
          activeToday: await oneCount('SELECT COUNT(*)::int c FROM users WHERE last_seen_at::date = CURRENT_DATE'),
          totalGenerations: await oneCount('SELECT COUNT(*)::int c FROM ai_generations'),
          creditsInCirculation: await oneCount('SELECT COALESCE(SUM(balance),0)::int c FROM credit_balances'),
          pendingPayments: await oneCount("SELECT COUNT(*)::int c FROM payment_requests WHERE status='pending'"),
          broadcastRecipients: await oneCount("SELECT COUNT(*)::int c FROM users WHERE is_banned=0 AND telegram_id <> ''"),
          approvedRevenueMmk: await oneCount("SELECT COALESCE(SUM(amount_mmk),0)::int c FROM payment_requests WHERE status='approved'"),
          settings: { dailyFreeCredits: await numSetting('daily_free_credits', 5), referralRewardCredits: await numSetting('referral_reward_credits', 20), welcomeCredits: Number(await getSetting('welcome_credits', '10')) },
          plans: await query('SELECT * FROM plans ORDER BY price_mmk'),
          packages: await query('SELECT * FROM credit_packages ORDER BY price_mmk'),
          tools: (await getTools()).map(({ prompt, ...t }) => t),
        });
      }
      if (p === '/api/admin/statistics' && method === 'GET') {
        const c = async (sql, params = []) => (await one(sql, params)).c;
        const [payments, subscriptionsByPlan, topTools, dailySeries] = await Promise.all([
          one(`SELECT
            COUNT(*) FILTER (WHERE status='pending')::int pending,
            COUNT(*) FILTER (WHERE status='approved')::int approved,
            COUNT(*) FILTER (WHERE status='rejected')::int rejected,
            COALESCE(SUM(amount_mmk) FILTER (WHERE status='approved'),0)::int revenue_mmk,
            COALESCE(SUM(amount_mmk) FILTER (WHERE status='approved'
              AND COALESCE(reviewed_at,created_at) >= now() - interval '30 days'),0)::int revenue_30d_mmk
            FROM payment_requests`),
          query(`SELECT p.id plan_id, p.name, COUNT(s.id)::int users
            FROM plans p LEFT JOIN subscriptions s
              ON s.plan_id=p.id AND s.status='active' AND (s.expires_at IS NULL OR s.expires_at > now())
            GROUP BY p.id, p.name, p.price_mmk ORDER BY p.price_mmk`),
          query(`SELECT tool_id, COUNT(*)::int generations FROM ai_generations
            GROUP BY tool_id ORDER BY generations DESC, tool_id LIMIT 5`),
          query(`SELECT to_char(d.dt,'YYYY-MM-DD') date,
              COALESCE(u.new_users,0)::int new_users,
              COALESCE(g.generations,0)::int generations
            FROM generate_series(CURRENT_DATE - interval '13 days', CURRENT_DATE, interval '1 day') AS d(dt)
            LEFT JOIN (SELECT created_at::date dt, COUNT(*)::int new_users FROM users GROUP BY 1) u ON u.dt = d.dt::date
            LEFT JOIN (SELECT created_at::date dt, COUNT(*)::int generations FROM ai_generations GROUP BY 1) g ON g.dt = d.dt::date
            ORDER BY d.dt`),
        ]);
        return send(res, 200, {
          totalUsers: await c('SELECT COUNT(*)::int c FROM users'),
          newUsersToday: await c('SELECT COUNT(*)::int c FROM users WHERE created_at::date = CURRENT_DATE'),
          newUsers7d: await c("SELECT COUNT(*)::int c FROM users WHERE created_at >= now() - interval '7 days'"),
          newUsers30d: await c("SELECT COUNT(*)::int c FROM users WHERE created_at >= now() - interval '30 days'"),
          activeUsers7d: await c("SELECT COUNT(DISTINCT user_id)::int c FROM ai_generations WHERE created_at >= now() - interval '7 days'"),
          totalGenerations: await c('SELECT COUNT(*)::int c FROM ai_generations'),
          generationsToday: await c('SELECT COUNT(*)::int c FROM ai_generations WHERE created_at::date = CURRENT_DATE'),
          creditsIssued: await c('SELECT COALESCE(SUM(amount),0)::int c FROM credit_transactions WHERE amount > 0'),
          creditsSpent: await c('SELECT COALESCE(-SUM(amount),0)::int c FROM credit_transactions WHERE amount < 0'),
          creditsInCirculation: await c('SELECT COALESCE(SUM(balance),0)::int c FROM credit_balances'),
          payments: {
            pending: payments.pending, approved: payments.approved, rejected: payments.rejected,
            approvedRevenueMmk: payments.revenue_mmk, approvedRevenue30dMmk: payments.revenue_30d_mmk,
          },
          subscriptionsByPlan, topTools, dailySeries,
          feedback: await feedbackSummary(),
          referralCount: await c('SELECT COUNT(*)::int c FROM referrals'),
          referralRewardsIssued: await c('SELECT COALESCE(SUM(credits),0)::int c FROM referral_rewards'),
          broadcastRecipients: await c("SELECT COUNT(*)::int c FROM users WHERE is_banned=0 AND telegram_id <> ''"),
        });
      }
      if (p === '/api/admin/broadcast' && method === 'POST') {
        if (!ENV.botToken) return fail(res, 503, 'Telegram is not configured yet. Admin: set BOT_TOKEN in server environment variables.', 'SETUP_REQUIRED');
        const body = await readBody(req);
        const message = String(body.message || '').trim();
        if (!message) return fail(res, 400, 'Broadcast message is empty. စာသားရိုက်ထည့်ပါ။');
        if (message.length > 4000) return fail(res, 400, 'Broadcast message is too long (max 4000 characters).');
        if (!rateLimit('broadcast:' + admin.id, 1, 30000)) return fail(res, 429, 'Broadcast တစ်ခု ပို့ပြီးခါစပါ။ Double-send မဖြစ်အောင် ၃၀ စက္ကန့် စောင့်ပါ။');
        const recipients = await query("SELECT telegram_id FROM users WHERE is_banned=0 AND telegram_id <> '' ORDER BY id");
        let sent = 0, failed = 0;
        const BATCH = 20;
        for (let i = 0; i < recipients.length; i += BATCH) {
          const results = await Promise.all(recipients.slice(i, i + BATCH).map(r =>
            telegramApi('sendMessage', { chat_id: r.telegram_id, text: message })));
          for (const r of results) { if (r.ok) sent++; else failed++; }
          if (i + BATCH < recipients.length) await new Promise(r => setTimeout(r, 1100)); // ~20 msg/sec, under Telegram limits
        }
        await log(admin.id, 'admin_broadcast', { total: recipients.length, sent, failed, length: message.length });
        return send(res, 200, { total: recipients.length, sent, failed });
      }
      if (p === '/api/admin/feedback' && method === 'GET') {
        const rows = await query(`SELECT f.id, f.rating, f.category, f.message, f.status, f.created_at,
            u.first_name, u.last_name, u.username, u.telegram_id
          FROM feedback f JOIN users u ON u.id = f.user_id
          ORDER BY f.id DESC LIMIT 100`);
        return send(res, 200, { feedback: rows, summary: await feedbackSummary() });
      }
      const fbReadMatch = p.match(/^\/api\/admin\/feedback\/(\d+)\/read$/);
      if (fbReadMatch && method === 'POST') {
        const row = await one("UPDATE feedback SET status='read' WHERE id=$1 RETURNING id, status", [Number(fbReadMatch[1])]);
        if (!row) return fail(res, 404, 'Feedback not found');
        await log(admin.id, 'admin_feedback_read', { feedbackId: row.id });
        return send(res, 200, { ok: true, id: row.id, status: row.status });
      }
      if (p === '/api/admin/payments' && method === 'GET') {
        const rows = await query(`SELECT pr.id, pr.user_id, pr.kind, pr.item_id, pr.method, pr.transaction_id,
            pr.amount_mmk, pr.status, pr.admin_note, pr.reviewed_by, pr.reviewed_at, pr.created_at,
            (pr.screenshot_data IS NOT NULL) AS has_screenshot,
            u.first_name, u.username, u.telegram_id
          FROM payment_requests pr
          JOIN users u ON u.id=pr.user_id
          ORDER BY CASE pr.status WHEN 'pending' THEN 0 ELSE 1 END, pr.id DESC LIMIT 100`);
        // screenshot_path kept as a truthy marker for frontend compatibility;
        // the image itself lives in Postgres and is served by the screenshot endpoint.
        return send(res, 200, { payments: rows.map(({ has_screenshot, ...r }) => ({ ...r, screenshot_path: has_screenshot ? 'stored-in-db' : null })) });
      }
      const payMatch = p.match(/^\/api\/admin\/payments\/(\d+)\/(approve|reject)$/);
      if (payMatch && method === 'POST') {
        const id = Number(payMatch[1]), action = payMatch[2];
        const body = await readBody(req).catch(() => ({}));
        const result = await tx(async client => {
          const pr = await one('SELECT * FROM payment_requests WHERE id=$1 FOR UPDATE', [id], client);
          if (!pr) { const e = new Error('Payment not found'); e.status = 404; throw e; }
          if (pr.status !== 'pending') { const e = new Error(`Already ${pr.status}`); e.status = 409; throw e; }
          await query("UPDATE payment_requests SET status=$1, admin_note=$2, reviewed_by=$3, reviewed_at=now() WHERE id=$4",
            [action === 'approve' ? 'approved' : 'rejected', body.note ? String(body.note).slice(0, 500) : null, String(admin.telegram_id), id], client);
          let balance = await getBalance(pr.user_id, client);
          if (action === 'approve') {
            if (pr.kind === 'credits') {
              const pkg = await one('SELECT * FROM credit_packages WHERE id=$1', [pr.item_id], client);
              if (!pkg) { const e = new Error('Credit package no longer exists'); e.status = 409; throw e; }
              balance = (await adjustCredits(client, pr.user_id, pkg.credits, 'purchase', `Payment #${id} ${pkg.name}`, `payment:${id}`)).balance;
            } else {
              const plan = await one('SELECT * FROM plans WHERE id=$1', [pr.item_id], client);
              if (!plan) { const e = new Error('Plan no longer exists'); e.status = 409; throw e; }
              await query("UPDATE subscriptions SET status='replaced' WHERE user_id=$1 AND status='active'", [pr.user_id], client);
              await query("INSERT INTO subscriptions(user_id,plan_id,expires_at) VALUES($1,$2,now() + make_interval(days => $3))", [pr.user_id, plan.id, plan.duration_days], client);
              balance = (await adjustCredits(client, pr.user_id, plan.credits, 'subscription', `Payment #${id} ${plan.name} plan`, `payment:${id}`)).balance;
            }
          }
          await log(admin.id, action === 'approve' ? 'payment_approved' : 'payment_rejected', { paymentId: id }, client);
          return { status: action === 'approve' ? 'approved' : 'rejected', balance };
        });
        return send(res, 200, result);
      }
      if (p === '/api/admin/users' && method === 'GET') {
        const q = `%${url.searchParams.get('q') || ''}%`;
        const rows = await query(`SELECT u.id,u.telegram_id,u.username,u.first_name,u.is_banned,u.created_at,u.last_seen_at,
          COALESCE(cb.balance,0) balance FROM users u LEFT JOIN credit_balances cb ON cb.user_id=u.id
          WHERE u.first_name ILIKE $1 OR u.username ILIKE $1 OR u.telegram_id ILIKE $1 ORDER BY u.id DESC LIMIT 100`, [q]);
        return send(res, 200, { users: rows });
      }
      const userMatch = p.match(/^\/api\/admin\/users\/(\d+)\/(credits|ban|unban|plan)$/);
      if (userMatch && method === 'POST') {
        const targetId = Number(userMatch[1]), action = userMatch[2];
        const body = await readBody(req);
        const target = await one('SELECT * FROM users WHERE id=$1', [targetId]);
        if (!target) return fail(res, 404, 'User not found');
        if (action === 'credits') {
          const amount = Math.trunc(Number(body.amount));
          if (!amount || Math.abs(amount) > 1000000) return fail(res, 400, 'Enter a non-zero credit amount (max 1,000,000)');
          const r = await tx(client => adjustCredits(client, targetId, amount, 'admin_adjust', String(body.reason || 'Admin adjustment').slice(0, 500)));
          await log(admin.id, 'admin_credit_adjust', { targetId, amount });
          return send(res, 200, { balance: r.balance });
        }
        if (action === 'ban' || action === 'unban') {
          await query('UPDATE users SET is_banned=$1 WHERE id=$2', [action === 'ban' ? 1 : 0, targetId]);
          await log(admin.id, `user_${action}`, { targetId });
          return send(res, 200, { ok: true });
        }
        if (action === 'plan') {
          const plan = await one('SELECT * FROM plans WHERE id=$1', [body.planId]);
          if (!plan) return fail(res, 404, 'Plan not found');
          await tx(async client => {
            await query("UPDATE subscriptions SET status='replaced' WHERE user_id=$1 AND status='active'", [targetId], client);
            await query("INSERT INTO subscriptions(user_id,plan_id,expires_at) VALUES($1,$2,now() + make_interval(days => $3))", [targetId, plan.id, plan.duration_days], client);
          });
          await log(admin.id, 'admin_plan_change', { targetId, planId: plan.id });
          return send(res, 200, { ok: true });
        }
      }
      if (p === '/api/admin/settings' && method === 'POST') {
        const body = await readBody(req);
        await tx(async client => {
          if (body.dailyFreeCredits !== undefined) await setSetting('daily_free_credits', Math.min(100000, Math.max(0, Math.trunc(Number(body.dailyFreeCredits)) || 0)), client);
          if (body.referralRewardCredits !== undefined) await setSetting('referral_reward_credits', Math.min(100000, Math.max(0, Math.trunc(Number(body.referralRewardCredits)) || 0)), client);
          if (body.welcomeCredits !== undefined) await setSetting('welcome_credits', Math.min(100000, Math.max(0, Math.trunc(Number(body.welcomeCredits)) || 0)), client);
          if (Array.isArray(body.plans)) for (const pl of body.plans) {
            await query('UPDATE plans SET price_mmk=$1, credits=$2, duration_days=$3 WHERE id=$4',
              [Math.min(10000000, Math.max(0, Math.trunc(Number(pl.price_mmk)) || 0)), Math.min(1000000, Math.max(0, Math.trunc(Number(pl.credits)) || 0)), Math.min(3650, Math.max(1, Math.trunc(Number(pl.duration_days)) || 30)), pl.id], client);
          }
          if (Array.isArray(body.packages)) for (const pk of body.packages) {
            await query('UPDATE credit_packages SET price_mmk=$1, credits=$2 WHERE id=$3',
              [Math.min(10000000, Math.max(0, Math.trunc(Number(pk.price_mmk)) || 0)), Math.min(1000000, Math.max(0, Math.trunc(Number(pk.credits)) || 0)), pk.id], client);
          }
          if (Array.isArray(body.tools)) {
            const clean = (await getTools(client)).map(t => { const s = body.tools.find(x => x.id === t.id) || {}; const { prompt, ...rest } = t; return { ...rest, enabled: s.enabled !== false, cost: Math.min(100, Math.max(0, Math.trunc(Number(s.cost ?? t.cost)) || 0)), premium: Boolean(s.premium ?? t.premium) }; });
            await setSetting('ai_tools', JSON.stringify(clean), client);
          }
        });
        await log(admin.id, 'admin_settings_update', {});
        return send(res, 200, { ok: true });
      }
      if (p === '/api/admin/transactions' && method === 'GET') {
        return send(res, 200, { transactions: await query(`SELECT ct.*, u.first_name, u.telegram_id FROM credit_transactions ct JOIN users u ON u.id=ct.user_id ORDER BY ct.id DESC LIMIT 100`) });
      }
      if (p === '/api/admin/logs' && method === 'GET') {
        return send(res, 200, { logs: await query(`SELECT al.*, u.first_name FROM activity_logs al LEFT JOIN users u ON u.id=al.user_id ORDER BY al.id DESC LIMIT 100`) });
      }
      const shotMatch = p.match(/^\/api\/admin\/payments\/(\d+)\/screenshot$/);
      if (shotMatch && method === 'GET') {
        const pr = await one('SELECT screenshot_data, screenshot_mime FROM payment_requests WHERE id=$1', [Number(shotMatch[1])]);
        if (!pr?.screenshot_data) return fail(res, 404, 'No screenshot');
        // Telegram WebView can fail to render blob: URLs; data URL is reliable.
        if (url.searchParams.get('format') === 'json') {
          return send(res, 200, { dataUrl: `data:${pr.screenshot_mime || 'image/jpeg'};base64,${Buffer.from(pr.screenshot_data).toString('base64')}` });
        }
        res.writeHead(200, { 'Content-Type': pr.screenshot_mime || 'image/jpeg', 'Cache-Control': 'no-store' });
        return res.end(pr.screenshot_data);
      }
      return fail(res, 404, 'Admin endpoint not found');
    }
    return fail(res, 404, 'Not found');
  } catch (e) {
    if (e.code === 'SETUP_REQUIRED') return fail(res, 503, e.message, e.code);
    if (/initData|signature|Missing hash|No Telegram user/.test(e.message || '')) return fail(res, 401, 'Telegram verification failed. Reopen the app inside Telegram.');
    if (e.code === 'INSUFFICIENT_CREDITS') return fail(res, 402, 'Not enough credits.', e.code);
    if (!e.status || e.status >= 500) console.error(e);
    // Never leak internals (DB/driver messages) to public users.
    const status = e.status || 500;
    return fail(res, status, status >= 500 && !e.expose
      ? 'Something went wrong on the server. Please try again in a moment.'
      : (e.message || 'Server error'), e.code);
  }
}

// ---------- static ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.md': 'text/markdown; charset=utf-8' };
// Named handler so the same code serves Render (http server below) and
// Vercel serverless (api/index.js exports this handler).
async function requestHandler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org");
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { res.writeHead(400); return res.end('Bad request'); }
  if (url.pathname.startsWith('/api/') || url.pathname === '/mads-reward' || url.pathname === '/tads-reward') {
    return api(req, res, url).catch(e => { console.error('API crash:', e); send(res, 500, { error: 'Something went wrong on the server. Please try again in a moment.' }); });
  }
  const publicDir = path.join(ROOT, 'public');
  let pathname = url.pathname;
  try { pathname = decodeURIComponent(pathname); } catch { /* keep raw */ }
  let file = path.join(publicDir, pathname === '/' ? 'index.html' : pathname);
  if (!(file === publicDir || file.startsWith(publicDir + path.sep)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(publicDir, 'index.html');
  }
  try {
    const data = fs.readFileSync(file);
    // Content-hashed minified assets (scripts/build-assets.js) never
    // change at the same URL: cache immutably. HTML/source: revalidate.
    const hashed = /^(app|styles)\.[0-9a-f]{10}\.min\.(js|css)$/.test(path.basename(file));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
}
const server = http.createServer(requestHandler);
// ---------- Telegram bot self-setup ----------
// The server already holds BOT_TOKEN, so it configures the bot itself via
// the Bot API: webhook (for /start feature buttons), chat menu button
// (Mini App), commands and descriptions — no manual BotFather steps.
// QA-20261229-39: this used to run on EVERY serverless cold instance and
// Telegram timeouts (setMyDescription etc.) filled the runtime error log.
// Now a DB marker (admin_settings.bot_setup_v1 = {hash, at, state}) makes
// setup run at most once per success TTL across all instances, or
// immediately when the setup payload hash changes (URL/commands/text).
// A short-lived 'running' claim (advisory-locked) stops concurrent cold
// instances racing; failures back off instead of retry-storming.
// Fire-and-forget: never blocks health/requests, failures are non-fatal
// and logged once as a single summary line.
const BOT_SETUP_MARKER_KEY = 'bot_setup_v1';
const BOT_SETUP_SUCCESS_TTL_MS = 24 * 60 * 60 * 1000; // re-assert daily
const BOT_SETUP_FAILURE_RETRY_MS = 30 * 60 * 1000; // no retry storm
const BOT_SETUP_CLAIM_TTL_MS = 10 * 60 * 1000; // stale 'running' reclaim
const BOT_SETUP_CALL_TIMEOUT_MS = 8000; // per Bot API call
const BOT_SETUP_LOCK_KEYS = [20261229, 39];
let lastBotSetup = null;
let botSetupInFlight = null;
let botSetupMemoryMarker = null; // fallback when no DB is configured
function botSetupHash(calls) {
  // Hash the payloads with the webhook secret redacted: the marker proves
  // "same setup" without storing anything derived from the secret itself.
  const redacted = calls.map(([method, payload]) => [method,
    method === 'setWebhook' ? { ...payload, secret_token: '[redacted]' } : payload]);
  return crypto.createHash('sha256').update(JSON.stringify(redacted)).digest('hex').slice(0, 32);
}
function parseBotSetupMarker(value) {
  try {
    const o = JSON.parse(value);
    if (o && typeof o.hash === 'string' && Number.isFinite(o.at) && typeof o.state === 'string') return o;
  } catch { /* corrupt/legacy marker: treat as absent */ }
  return null;
}
function botSetupDecision(marker, hash, now = Date.now()) {
  if (!marker) return { run: true, reason: 'no-marker' };
  if (marker.hash !== hash) return { run: true, reason: 'setup-changed' };
  const age = now - marker.at;
  if (marker.state === 'ok' && age < BOT_SETUP_SUCCESS_TTL_MS) return { run: false, reason: 'cached' };
  if (marker.state === 'running' && age < BOT_SETUP_CLAIM_TTL_MS) return { run: false, reason: 'claimed' };
  if (marker.state === 'failed' && age < BOT_SETUP_FAILURE_RETRY_MS) return { run: false, reason: 'failure-backoff' };
  return { run: true, reason: 'stale' };
}
// Atomically decide + claim. With a DB, the advisory lock serializes cold
// instances so exactly one wins; the Telegram calls themselves run AFTER
// the transaction commits (no DB connection held during Bot API calls).
// If the marker cannot be read/written, skip setup on this instance
// (next cold start retries the claim) rather than storming Telegram.
async function claimBotSetup(hash, now) {
  if (!pool) {
    const d = botSetupDecision(botSetupMemoryMarker, hash, now);
    if (d.run) botSetupMemoryMarker = { hash, at: now, state: 'running' };
    return d;
  }
  try {
    await timeBox(initDb(), DB_INIT_WAIT_MS, new Error('DB init slow'));
    return await tx(async client => {
      await client.query('SELECT pg_advisory_xact_lock($1, $2)', BOT_SETUP_LOCK_KEYS);
      const row = await one('SELECT value FROM admin_settings WHERE key=$1', [BOT_SETUP_MARKER_KEY], client);
      const d = botSetupDecision(parseBotSetupMarker(row?.value), hash, now);
      if (d.run) {
        await setSetting(BOT_SETUP_MARKER_KEY, JSON.stringify({ hash, at: now, state: 'running' }), client);
      }
      return d;
    });
  } catch (e) {
    return { run: false, reason: 'marker-unavailable', error: e.message };
  }
}
async function finishBotSetupMarker(hash, ok, now) {
  const marker = { hash, at: now, state: ok ? 'ok' : 'failed' };
  botSetupMemoryMarker = marker;
  if (!pool) return;
  try { await setSetting(BOT_SETUP_MARKER_KEY, JSON.stringify(marker)); } catch { /* claim TTL reclaims */ }
}
async function runTelegramBotSetup(fetchImpl) {
  const url = effectiveWebappUrl();
  if (!ENV.botToken || !/^https:\/\//i.test(url)) return { skipped: true };
  const calls = [
    ['setWebhook', { url: `${url}/api/telegram/webhook`, secret_token: webhookSecret(), allowed_updates: ['message'] }],
    ['setChatMenuButton', { menu_button: { type: 'web_app', text: 'MYANMAR AI HUB', web_app: { url } } }],
    ['setMyCommands', { commands: [
      { command: 'start', description: '🚀 MYANMAR AI HUB စတင်ရန်' },
      { command: 'help', description: '❓ အကူအညီ / Feature buttons' },
      { command: 'feedback', description: '💬 Feedback ပေးရန် / အဆင်ပြေမပြေ ပြောရန်' },
    ] }],
    ['setMyDescription', { description: [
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
    ].join('\n') }],
    ['setMyShortDescription', { short_description: '🇲🇲 AI Tools ၁၀ မျိုး — Caption, Script, Marketing, Translator ကို မြန်မာလို လွယ်ကူစွာ ဖန်တီးနိုင်သော Premium AI App ✨' }],
  ];
  const hash = botSetupHash(calls);
  const claim = await claimBotSetup(hash, Date.now());
  if (!claim.run) {
    lastBotSetup = { at: new Date().toISOString(), skipped: true, reason: claim.reason, results: null };
    if (claim.reason === 'marker-unavailable') {
      console.error(`Telegram bot setup skipped (marker unavailable): ${claim.error}`);
    }
    return { skipped: true, reason: claim.reason };
  }
  const results = {};
  // Parallel with a per-call timeout; only setWebhook (the one that must
  // be right for /start) gets a single retry. Profile setters never retry.
  await Promise.all(calls.map(async ([method, payload]) => {
    let r = await telegramApi(method, payload, fetchImpl, BOT_SETUP_CALL_TIMEOUT_MS);
    if (method === 'setWebhook' && !r.ok) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      r = await telegramApi(method, payload, fetchImpl, BOT_SETUP_CALL_TIMEOUT_MS);
    }
    results[method] = r.ok;
    if (!r.ok) results[method + 'Error'] = String(r.description || r.status || 'unknown').slice(0, 200);
  }));
  const failed = calls.map(([m]) => m).filter(m => !results[m]);
  await finishBotSetupMarker(hash, failed.length === 0, Date.now());
  lastBotSetup = { at: new Date().toISOString(), results };
  if (failed.length === 0) console.log('Telegram bot setup ok (cached 24h)');
  else console.error(`Telegram bot setup partial failure (${failed.map(m => `${m}: ${results[m + 'Error']}`).join('; ')}); retry after 30m`);
  return results;
}
function ensureTelegramBotSetup(fetchImpl = fetch) {
  // One in-flight setup per instance; concurrent callers share it.
  if (!botSetupInFlight) {
    botSetupInFlight = runTelegramBotSetup(fetchImpl)
      .catch((e) => { console.error('Telegram bot setup failed:', e.message); return { skipped: true, reason: 'error' }; })
      .finally(() => { botSetupInFlight = null; });
  }
  return botSetupInFlight;
}
const ensureTelegramMenuButton = ensureTelegramBotSetup; // backwards-compatible alias
if (require.main === module) {
  server.listen(ENV.port, () => console.log(`MYANMAR AI HUB running on http://localhost:${ENV.port} (devAuth=${ENV.allowDevAuth})`));
  initDb();
  ensureTelegramBotSetup();
  // Self-heal check: the DB marker makes this a cheap no-op unless the
  // setup changed, the 24h cache expired, or a failure backoff elapsed.
  setInterval(() => { ensureTelegramBotSetup().catch(() => {}); }, 30 * 60 * 1000).unref();
}
module.exports = { server, requestHandler, pool, initDb, verifyTelegramInitData, ensureTelegramMenuButton, ensureTelegramBotSetup, botSetupDecision, botSetupHash };
