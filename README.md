# MYANMAR AI HUB 🇲🇲✨

**Creator by HTET MYET AUNG** ✨

Premium **Telegram Mini App + Web App** — AI tools ၁၀ မျိုး၊ credits/wallet၊ subscription plans၊
KBZPay / WavePay / AYA Pay manual payment verification၊ referral system နဲ့ admin dashboard အပြည့်အစုံ။

## Tech Stack (ဘာကြောင့် ဒီ stack လဲ)

| အပိုင်း | ရွေးထားတာ | အကြောင်းပြချက် |
|---|---|---|
| Frontend | Vanilla HTML/CSS/JS + Telegram Web Apps SDK | Mini App က lightweight ဖြစ်ရမယ်၊ build step မလိုဘဲ မြန်တယ်၊ Android/iOS နှစ်ခုလုံး အလုပ်လုပ်တယ် |
| Backend | Node.js ≥ 22.5 + `pg` | API key တွေ server မှာပဲ ရှိတယ် |
| Database | External PostgreSQL (Neon free tier, `DATABASE_URL`) | Data က server အပြင်မှာ ရှိတာမို့ Render free plan restart/redeploy ဖြစ်လည်း user/credits/payment/screenshot မပျောက်ဘူး |
| AI | OpenAI-compatible Chat Completions API | OpenAI / OpenRouter / အခြား compatible provider အားလုံး သုံးလို့ရတယ် |
| Auth | Telegram `initData` HMAC validation (server-side) | Client က ပို့တဲ့ user info ကို မယုံဘူး၊ Bot Token နဲ့ signature စစ်ပြီးမှ session ထုတ်ပေးတယ် |

## ပါဝင်တဲ့ Features

- 🏠 Home — profile, credit balance, daily stats, featured tools, recent activity
- 🤖 AI Tools ၁၀ မျိုး — Facebook Caption, TikTok Script, Product Description, Marketing Strategy,
  Business Name, Ad Copy, Hashtag, မြန်မာ-English Translator, Customer Reply, Content Ideas
  (input, မြန်မာ/English ရွေးချယ်မှု, loading, copy, regenerate, history save, အောင်မြင်မှသာ credit ဖြတ်ခြင်း)
- 💳 Wallet — balance, daily free credits, credit/payment history
- 👑 Plans — FREE / BASIC / PRO (admin က price, credits, features ပြင်နိုင်)
- 🇲🇲 Payment — KBZPay / WavePay / AYA Pay အကောင့်အချက်အလက် အတိအကျ + Copy button,
  transaction ID + amount + screenshot တင်သွင်းခြင်း၊ **admin approve လုပ်မှသာ** credits/plan ဝင်ခြင်း
  (payment gateway API ချိတ်ထားတယ်လို့ မလိမ်ထားပါ — manual verification ပါ)
- 🎁 Referral — `https://t.me/<bot>?startapp=ref_xxx` deep link, self-referral/duplicate ကာကွယ်ထားပြီး
- 🛡️ Admin Dashboard — stats, payment approve/reject + screenshot ကြည့်ခြင်း, user credit adjust,
  ban/unban, plan ပြောင်းခြင်း, settings/plans/packages/tools ပြင်ဆင်ခြင်း (backend မှာ admin ID စစ်တယ်)
- 📣 Bot `/start` Feature Buttons — Bot မှာ `/start` (သို့ `/help`) နှိပ်ရင် မြန်မာလို ကြိုဆိုစာနဲ့
  🚀 Open App / 🛠 AI Tools / 💰 Wallet / 👑 Premium Plans / 🎁 Referral / 👤 Profile / 💬 Feedback ပေးရန်
  button တွေ ပေါ်ပြီး နှိပ်လိုက်ရင် App ရဲ့ သက်ဆိုင်ရာ screen ကို တိုက်ရိုက် ရောက်ပါတယ်
  (`?view=tools|wallet|plans|referral|profile|feedback`)။
  `/start ref_xxx` ဆိုရင် referral reward လည်း အလိုအလျောက် ဝင်ပါတယ်
- 📣 Admin Broadcast — Admin Panel ကနေ user အားလုံးဆီ Bot message ပို့ခြင်း
  (confirm အရင်မေးတယ်၊ အောင်မြင်/မရောက် အရေအတွက် ပြန်ပြတယ်)
- 📊 Admin Statistics — user အသစ် (ဒီနေ့/7d/30d), active users, generations, credits issued/spent,
  payment/revenue, plan အလိုက် subscribers, referral, Top 5 AI tools နဲ့ ၁၄ ရက် bar chart
- 🌐 မြန်မာ Unicode default + English switcher (Settings/Profile မှာ)
- ℹ️ Profile မှာ About & Help / FAQ — credits အလုပ်လုပ်ပုံ၊ KBZPay/WavePay/AYA Pay နဲ့ ဝယ်နည်း
  (admin verification), referral နဲ့ support လမ်းညွှန်၊ app version နဲ့ **Creator by HTET MYET AUNG** credit
- 🎬 AI Video (Agnes free trial primary၊ MiniMax fallback) — စာသားကနေ video အတို ဖန်တီးခြင်း
  (launch MVP: ၅ စက္ကန့်သာ၊ 9:16 / 16:9 / 1:1၊ Agnes ဆိုရင် 720P တစ်မျိုးတည်း 50 credits၊
  MiniMax ဆိုရင် 480P / 768P၊ polling + video player/download၊ recent jobs၊
  provider fail ဖြစ်ရင် credits အလိုအလျောက် ပြန်အမ်းခြင်း၊
  တစ်နေ့ user တစ်ယောက် video အရေအတွက် ကန့်သတ်ချက်၊
  Agnes free tier အတွက် တစ်ချိန်တည်း video တစ်ခုသာ generating ခွင့်ပြုခြင်း)
- 🎙️ AI Audio Enhancer — audio ဖိုင် upload (MP3/WAV/M4A/OGG/WebM, အများဆုံး 25MB / ၅ မိနစ်)
  သို့မဟုတ် mic နဲ့ အသံသွင်းပြီး RNNoise neural denoise (WebAssembly, `public/rnnoise.wasm`
  134KB self-hosted, BSD-3-Clause; @katana-video/web-denoise MIT — `public/THIRD_PARTY_NOTICES.md`
  ကြည့်ပါ) + browser DSP (noise gate + EQ + compressor + normalization,
  Light/Balanced/Strong preset) နဲ့ နောက်ခံဆူညံသံ လျှော့ကာ အသံကြည်လင်အောင်
  လုပ်ခြင်း၊ before/after player + enhanced WAV download။ ဖိုင်ကို server ပေါ် မတင်ပါ
  (ဖုန်း browser ထဲမှာပဲ process လုပ်သည်)၊ WASM load မရရင် DSP-only fallback။
  5 credits / ကြိမ် (Admin အခမဲ့)၊ process fail ဖြစ်ရင် credits ပြန်အမ်းခြင်း
- 💬 Feedback — Home နဲ့ Profile မှာ **💬 Feedback ပေးရန်** button ပါပြီး ⭐ rating (1–5)၊
  category (အထွေထွေ / Bug / Feature အကြံပြု / Payment / အခြား) နဲ့ စာသား (optional) ပို့နိုင်ပါတယ်
  (တစ်နေ့ အများဆုံး ၅ ကြိမ်)။ ပို့လိုက်တာနဲ့ Admin ဆီ Bot ကနေ အသိပေးစာ တန်းရောက်ပြီး
  Admin Panel ရဲ့ **💬 Feedback** section မှာ average rating, unread အရေအတွက်နဲ့ feedback စာရင်းကို
  ကြည့်ပြီး mark-as-read လုပ်နိုင်ပါတယ်။ Bot မှာ `/feedback` command နဲ့ `/start` button တွေထဲက
  💬 Feedback button ကနေလည်း တိုက်ရိုက် ဝင်နိုင်ပါတယ်

Database tables: `users, user_profiles, subscriptions, plans, credit_balances, credit_transactions,
ai_generations, video_generations, payment_requests, referrals, referral_rewards, credit_packages, admin_settings, activity_logs, feedback`

## အဆင့်ဆင့် Setup လုပ်နည်း

### ၁။ Telegram Bot ဖန်တီးပါ
1. Telegram မှာ [@BotFather](https://t.me/BotFather) ကို ဖွင့်ပြီး `/newbot` ပို့ပါ။
2. Bot နာမည်နဲ့ username (ဥပမာ `MyanmarAIHubBot`) ပေးပါ။
3. ရလာတဲ့ **Bot Token** ကို သိမ်းထားပါ။ ⚠️ Token ကို chat တွေထဲ မပို့ပါနဲ့ — server environment variable ထဲမှာပဲ ထည့်ပါ။
4. ကိုယ့် **Telegram numeric ID** သိဖို့ [@userinfobot](https://t.me/userinfobot) ကို message ပို့ပါ။ ဒါက Admin ID ပါ။

### ၂။ AI API Key ရယူပါ
OpenAI (သို့) OpenRouter လို OpenAI-compatible provider ဆီက API key ယူပါ။
Key မထည့်ရသေးရင် app က fake result မပြဘဲ setup message ပဲ ပြပါမယ်၊ credit လည်း မဖြတ်ပါ။

### ၂.၁။ AI Video (Agnes / MiniMax) Setup
AI Video tool က provider နှစ်ခု ထောက်ပံ့ပါတယ် — **Agnes** (`agnes-video-2.5-flash`,
free trial) က primary ဖြစ်ပြီး `AGNES_API_KEY` ထည့်ထားရင် အရင်သုံးပါတယ်။
`AGNES_API_KEY` မရှိဘဲ `MINIMAX_API_KEY` ပဲ ရှိရင် MiniMax (`MiniMax-H3-Lite`) ကို
fallback အဖြစ် သုံးပါတယ်။ Server environment variables
(key တွေကို chat/Git ထဲ လုံးဝ မထည့်ပါနဲ့):

```
AGNES_API_KEY=              # Agnes API key (server env only)
AGNES_API_BASE_URL=https://apihub.agnes-ai.com
AGNES_VIDEO_MODEL=agnes-video-2.5-flash
MINIMAX_API_KEY=            # MiniMax pay-as-you-go API key (fallback, server env only)
MINIMAX_API_BASE_URL=https://api.minimax.io
MINIMAX_VIDEO_MODEL=MiniMax-H3-Lite
VIDEO_DAILY_LIMIT=5         # per-user daily video cap (failed/refunded jobs မရေတွက်ပါ)
```

- **Agnes (primary):** လက်ရှိ trial က **$0/စက္ကန့်** (limited-time)၊ 720P တစ်မျိုးတည်း၊
  ၄–၁၂ စက္ကန့် ရပေမယ့် app မှာ launch အဖြစ် **၅ စက္ကန့် = 50 credits**
  (10 credits/စက္ကန့်) တစ်မျိုးတည်း ဖွင့်ထားပါတယ်။ Free tier ကန့်သတ်ချက်အရ
  တစ်ချိန်တည်း video **တစ်ခုသာ** generating ခွင့်ပြုပြီး နောက်တစ်ခု ထပ်တောင်းရင်
  `VIDEO_BUSY` (429) ပြန်ပြီး credits မဖြတ်ပါ။ Trial ပြီးသွားရင် provider စျေး
  ပြန်စစ်ပြီး credits စျေး ပြန်ညှိရန် လိုနိုင်ပါတယ်။
- **MiniMax (fallback):** Provider စျေး 480P **$0.025/စက္ကန့်**၊ 768P **$0.04/စက္ကန့်**။
  App credits: 480P **10 credits/စက္ကန့်** (၅ စက္ကန့် = **50 credits**)၊
  768P **16 credits/စက္ကန့်** (၅ စက္ကန့် = **80 credits**)
  (အသက်သာဆုံး credit တန်ဖိုး PRO 1,000 credits / 15,000 MMK = 15 MMK/credit နဲ့
  တွက်ပြီး provider cost အောက် မရောင်းမိအောင် သတ်မှတ်ထားပါတယ်)
- Key နှစ်ခုလုံး မထည့်ရသေးရင် tool က “coming soon / setup required” ပြပြီး
  credits လုံးဝ မဖြတ်ပါ။ Job တိုင်းမှာ သုံးခဲ့တဲ့ provider ကို DB ထဲ သိမ်းထားပြီး
  polling က အဲဒီ provider ကိုပဲ ပြန်မေးပါတယ်။
- ⚠️ Production မှာ ဖွင့်ဖို့ deploy အတွက် owner ရဲ့ သီးခြား approval လိုပါတယ်။

### ၃။ Local မှာ စမ်းရန်
```bash
npm install
cp .env.example .env   # ပြီးရင် .env ထဲက တန်ဖိုးတွေ ဖြည့်ပါ (DATABASE_URL အပါအဝင်)
npm run dev            # ALLOW_DEV_AUTH=true — browser မှာ dev user နဲ့ စမ်းလို့ရတယ်
# http://localhost:3000 ကို ဖွင့်ပါ
```
⚠️ `ALLOW_DEV_AUTH=true` ကို production မှာ **လုံးဝ မဖွင့်ပါနဲ့**။

### ၄။ Production Deploy လုပ်ရန် (HTTPS မဖြစ်မနေ လိုပါတယ်)
Telegram Mini App က HTTPS URL ပဲ လက်ခံပါတယ်။ ရွေးချယ်စရာများ:
- **Railway / Render / Fly.io** — repo ချိတ်ပြီး environment variables ထည့်ရုံပဲ (Dockerfile ပါပြီးသား)
- **VPS** — Node 24 တင်ပြီး `npm start` ကို systemd/pm2 နဲ့ run၊ Nginx + Let's Encrypt နဲ့ HTTPS ခံပါ
- Database အတွက် [Neon](https://neon.tech) free Postgres ဖန်တီးပြီး connection string ကို `DATABASE_URL` အဖြစ် ထည့်ပါ (payment screenshots လည်း DB ထဲမှာပဲ သိမ်းပါတယ်)

Environment variables:
```
PORT=3000
WEBAPP_URL=https://your-domain.example.com
BOT_TOKEN=<BotFather က ရတဲ့ token>
BOT_USERNAME=MyanmarAIHubBot
ADMIN_TELEGRAM_IDS=<ကိုယ့် Telegram ID>     # တစ်ယောက်ထက်ပိုရင် comma ခြားပါ
SESSION_SECRET=<random string ရှည်ရှည်>
AI_API_KEY=<AI provider key>
AI_API_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
DATABASE_URL=<Neon Postgres connection string>
ALLOW_DEV_AUTH=false
```

### ၅။ Bot ကို အလိုအလျောက် Setup လုပ်ခြင်း (Webhook + Menu Button + Commands)
`BOT_TOKEN` နဲ့ `WEBAPP_URL` (HTTPS) ထည့်ထားရင် server စတင်တိုင်း Bot API ကနေ
**အလိုအလျောက်** လုပ်ပေးပါတယ် — BotFather မှာ ဘာမှ လုပ်စရာ မလိုပါ:
- `setWebhook` → `WEBAPP_URL/api/telegram/webhook` (secret token နဲ့ ကာကွယ်ထားပြီး
  `TELEGRAM_WEBHOOK_SECRET` မထည့်ရင် BOT_TOKEN ကနေ အလိုအလျောက် ထုတ်ယူပါတယ်)
- `setChatMenuButton` → Mini App menu button
- `setMyCommands` → `/start`, `/help`, `/feedback`

ဒါကြောင့် deploy ပြီးတာနဲ့ Bot မှာ `/start` နှိပ်ရင် Feature Button တွေ တန်းပေါ်ပါမယ်။
(လိုချင်ရင် `npm run set-menu-button` နဲ့ menu button ကို သီးသန့်လည်း ချိတ်လို့ရပါတယ်။)
နောက်ထပ် BotFather မှာ `/newapp` နဲ့ Mini App ကို register လုပ်ရင် `t.me/<bot>/<app>` link လည်း ရပါတယ်
(referral link အတွက် `?startapp=` ကို app က ကိုင်တွယ်ပြီးသားပါ)။

### ၆။ စမ်းသပ်ပါ
```bash
npm test
```
Auth, AI generation + credit deduction + idempotency, daily claim, payment submit/approve,
referral reward, admin-only access, payment account အတိအကျဖြစ်မှု၊ Bot `/start` feature buttons +
webhook secret + referral deep link, admin broadcast (blocked user အပါအဝင်), statistics aggregates,
feedback submit/validation/daily limit + admin list/mark-read + Telegram admin notification —
အားလုံး automated test ပါပါတယ် (Telegram Bot API ကို mock လုပ်ပြီး စစ်ပါတယ်)။
Test က embedded PostgreSQL အစစ်ကို run ပြီး server restart လုပ်ပြီးနောက် data ကျန်သေးလားပါ စစ်ပါတယ်။

ပြီးရင် Telegram ထဲက bot menu button ကနေ Mini App ကို ဖွင့်ပြီး Android/iOS မှာ စမ်းပါ။

## လုံခြုံရေး မှတ်ချက်များ
- Bot Token / AI API Key တွေကို frontend မှာ လုံးဝ မထားပါ — server env မှာပဲ ရှိပါတယ်။
- Telegram `initData` ကို documented HMAC-SHA256 နည်းနဲ့ server မှာ စစ်ပြီး `auth_date` freshness လည်း စစ်ပါတယ်။
- Credit ဖြတ်ခြင်းအားလုံး server-side transaction + idempotency key နဲ့ပါ — negative balance, double deduction မဖြစ်နိုင်ပါ။
- Payment ကို screenshot တစ်ခုတည်းနဲ့ auto-approve မလုပ်ပါ — admin verification မဖြစ်မနေ လိုပါတယ်။
- Admin endpoint တိုင်းကို backend မှာ `ADMIN_TELEGRAM_IDS` နဲ့ စစ်ပါတယ်။

## Project Structure
```
server.js                  # backend API + PostgreSQL + auth
public/index.html          # Mini App shell + Telegram SDK
public/styles.css          # premium dark glassmorphism UI
public/app.js              # SPA: Home / Tools / Referral / Wallet / Profile / Admin
scripts/set-menu-button.js # bot menu button setup
test/smoke.test.js         # end-to-end tests (mock AI + embedded PostgreSQL)
```

## Render မှာ Deploy လုပ်နည်း (အဆင့်ဆင့်)

> ✅ Render **free plan** နဲ့ deploy လို့ရပါတယ် — data အားလုံး (user, credits, payment မှတ်တမ်း,
> screenshot) ကို external PostgreSQL (**Neon free tier**) ထဲမှာ သိမ်းတာမို့ server restart/redeploy
> ဖြစ်လည်း **မပျောက်ပါဘူး**။ အရင် [neon.tech](https://neon.tech) မှာ free project တစ်ခု ဖန်တီးပြီး
> pooled connection string ကို ကူးထားပါ။

1. Project ကို **GitHub repo** တစ်ခုထဲ push လုပ်ပါ (`.env` မပါစေနဲ့ — `.gitignore` က ကာထားပြီးသား)။
2. [Render Dashboard](https://dashboard.render.com) → **New +** → **Blueprint**။
3. GitHub repo ကို connect လုပ်ပါ။ Render က `render.yaml` ကို အလိုအလျောက် ဖတ်ပါမယ်။
4. Render က တောင်းတဲ့ တန်ဖိုးတွေ ဖြည့်ပါ:
   - `DATABASE_URL` — Neon Postgres connection string (⚠️ ဒီနေရာမှာပဲ ထည့်ပါ၊ chat/Git ထဲ မထည့်ပါနဲ့)
   - `BOT_TOKEN` — BotFather က token
   - `BOT_USERNAME` — ဥပမာ `MyanmarAIHubBot` (@ မပါဘဲ)
   - `ADMIN_TELEGRAM_IDS` — ကိုယ့် Telegram numeric ID
   - `AI_API_KEY` — AI provider key
   - `WEBAPP_URL` — `https://myanmar-ai-hub-tau.vercel.app` (service name ပြောင်းရင် URL လည်း လိုက်ပြောင်းပါ)
5. **Apply** နှိပ်ပါ။ Deploy ပြီးရင် `https://<service-name>.onrender.com/api/health` ကို ဖွင့်ကြည့်ပါ — `{"ok":true}` ပြရပါမယ်။
6. Bot menu button ချိတ်ပါ — local မှာ `.env` ဖြည့်ပြီး:
   ```bash
   npm run set-menu-button
   ```
   ဒါမှမဟုတ် BotFather → `/setmenubutton` → Web App URL အဖြစ် Render URL ကို ထည့်ပါ။
7. Telegram ထဲက bot ကို ဖွင့်ပြီး menu button ကနေ Mini App ကို စမ်းပါ။ Admin ID မှန်ရင်
   Profile မှာ **Admin Dashboard** ပေါ်ပါမယ်။
