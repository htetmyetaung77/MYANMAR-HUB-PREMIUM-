'use strict';
const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); try { tg.setHeaderColor('#05060f'); tg.setBackgroundColor('#05060f'); } catch {} }
const haptic = (type = 'light') => { try { tg?.HapticFeedback?.impactOccurred(type); } catch {} };
const hapticOk = () => { try { tg?.HapticFeedback?.notificationOccurred('success'); } catch {} };

const I18N = {
  my: { home:'ပင်မ', tools:'AI Tools', referral:'ဖိတ်ခေါ်', wallet:'Wallet', profile:'Profile',
    hello:'မင်္ဂလာပါ 👋', credits:'AI Credits', todayGen:'ဒီနေ့ Generate', todayUsed:'ဒီနေ့ သုံးပြီး',
    featured:'⭐ Featured AI Tools', seeAll:'အားလုံးကြည့်ရန်', recent:'🕘 Recent Activity',
    noRecent:'ဒီမှာ မကြာသေးခင်က လုပ်ဆောင်ချက်တွေ ပြပါမယ်။ ပထမဆုံး AI tool တစ်ခုကို စမ်းကြည့်ပါ။',
    daily:'Daily Credits', dailySub:'နေ့တိုင်း အခမဲ့ ရယူပါ', invite:'သူငယ်ချင်းဖိတ်ရန်', topup:'Credits ဖြည့်ရန်', history:'History',
    toolsTitle:'AI Tools 🤖', toolsSub:'လုပ်ငန်းနဲ့ content အတွက် AI tool ၁၀ မျိုး — မြန်မာ / English နှစ်မျိုးလုံး ရပါတယ်။',
    inputLabel:'အကြောင်းအရာ ရိုက်ထည့်ပါ', inputPh:'ဥပမာ — မြန်မာရိုးရာ လက်ဖက်ရည်ဆိုင် အသစ်ဖွင့်မယ်၊ လူငယ်တွေ လာအောင် ရေးပေးပါ…',
    langLabel:'ဘာသာစကား', generate:'✨ Generate လုပ်မယ်', generating:'AI က ဖန်တီးနေပါတယ်…',
    copy:'📋 Copy', regen:'🔄 ပြန်ထုတ်မယ်', saveHist:'History မှာ သိမ်းမယ်', copied:'Copy လုပ်ပြီးပါပြီ ✅',
    result:'ရလဒ်', premium:'PREMIUM', perUse:'credits / ကြိမ်', adminFree:'Admin · အခမဲ့',
    walletTitle:'Wallet 💳', walletSub:'Credits, subscription plan နဲ့ payment မှတ်တမ်းများ',
    balance:'လက်ကျန် Credits', claimDaily:'🎁 Daily Free Credits ရယူမယ်',
    plans:'Subscription Plans', packages:'Credit Packages', buy:'ဝယ်ယူမယ်', month:'/ လ',
    txHistory:'Credit မှတ်တမ်း', payHistory:'Payment မှတ်တမ်း', noTx:'မှတ်တမ်း မရှိသေးပါ',
    payTitle:'ငွေပေးချေရန်', payMethod:'Payment Method ရွေးပါ', accName:'Account Name', phone:'ဖုန်းနံပါတ်',
    copyPhone:'Copy', txnId:'Transaction ID', txnPh:'Payment app ထဲက Transaction ID ရိုက်ထည့်ပါ',
    amount:'လွှဲလိုက်တဲ့ ပမာဏ (MMK)', screenshot:'Payment Screenshot (ရွေးချယ်နိုင်)', chooseImg:'📸 Screenshot ရွေးရန်',
    submitPay:'✅ Payment တင်သွင်းမယ်', payNote:'ငွေလွှဲပြီးမှ တင်သွင်းပါ။ Admin က စစ်ဆေးအတည်ပြုပြီးမှ Credits / Plan ကို ထည့်ပေးပါမယ်။',
    refTitle:'Referral 🎁', refSub:'သူငယ်ချင်းဖိတ်ပြီး Credits အခမဲ့ ရယူပါ',
    refReward:'သူငယ်ချင်းတစ်ယောက် ဝင်တိုင်း', refCredits:'Credits ရပါမယ်',
    yourLink:'သင့် Referral Link', inviteBtn:'📨 သူငယ်ချင်းကို ဖိတ်မယ်',
    invited:'ဖိတ်ထားသူ', successful:'အောင်မြင်သူ', earned:'ရရှိပြီး Credits', refHistory:'Referral မှတ်တမ်း',
    profileTitle:'Profile 👤', settings:'Settings', language:'ဘာသာစကား / Language',
    plan:'လက်ရှိ Plan', telegramId:'Telegram ID', username:'Username',
    myHistory:'ကျွန်ုပ်၏ AI History', noHistory:'History မရှိသေးပါ။ AI tool တစ်ခု စမ်းသုံးကြည့်ပါ။',
    admin:'🛡️ Admin Dashboard', openTelegram:'ဒီ App ကို Telegram ထဲမှာ ဖွင့်ပါ',
    openTelegramSub:'သင့် Telegram account နဲ့ လုံခြုံစွာ ဝင်ရောက်ဖို့ Bot ကနေ Mini App ကို ဖွင့်ပေးပါ။',
    setupNeeded:'Setup လိုအပ်နေပါတယ်', close:'ပိတ်မယ်', loading:'ခဏစောင့်ပါ…',
    payMethods:'Payment Methods (ငွေလွှဲနည်းများ)', aboutHelp:'ℹ️ About & Help (အကြောင်းအရာနှင့် အကူအညီ)',
    version:'Version',
    feedbackBtn:'💬 Feedback ပေးရန်', feedbackCardSub:'သုံးရတာ အဆင်ပြေမပြေ ပြောပြပါ ⭐',
    feedbackTitle:'💬 Feedback ပေးရန်', feedbackSub:'သုံးရတာ အဆင်ပြေမပြေ သိချင်ပါတယ်။ Rating ပေးပြီး အကြံပြုချက်လေး ပြောခဲ့ပါဦး 🙏',
    feedbackRating:'အဆင်ပြေမှု Rating', feedbackCategory:'အမျိုးအစား',
    feedbackMsg:'ပြောချင်တာ (ရွေးချယ်နိုင်)', feedbackMsgPh:'ဥပမာ — သုံးရတာ အဆင်ပြေပါတယ် / ဒီ feature လေး ထပ်ထည့်စေချင်ပါတယ်…',
    feedbackSubmit:'💬 Feedback ပို့မယ်', feedbackSending:'ပို့နေပါတယ်…',
    feedbackNeed:'⭐ Rating တစ်ခုခု ရွေးပါ (သို့) စာသား ရိုက်ထည့်ပါ',
    feedbackThanks:'ကျေးဇူးအများကြီး တင်ပါတယ်! 🙏',
    feedbackThanksSub:'သင့် Feedback ကို လက်ခံရရှိပါပြီ။ ပိုကောင်းအောင် ဆက်လက် ကြိုးစားပါမယ် ✨',
    video:'AI Video', videoTitle:'🎬 AI Video', videoSub:'စာသားကနေ အသံပါတဲ့ video အတိုလေး ဖန်တီးပါ — TikTok / Reels အတွက် အကောင်းဆုံး',
    videoPrompt:'Video အကြောင်းအရာ ရိုက်ထည့်ပါ', videoPromptPh:'ဥပမာ — ရန်ကုန်မြို့ ညနေခင်း၊ လက်ဖက်ရည်ဆိုင်ရှေ့မှာ လူငယ်တွေ ရယ်မောနေကြတယ်၊ cinematic camera movement…',
    ratio:'အချိုးအစား', duration:'ကြာချိန်', resolution:'Resolution', seconds:'စက္ကန့်',
    videoCost:'ကုန်ကျမယ့် Credits', videoGenerate:'🎬 Video ထုတ်မယ်', videoGenerating:'Video ဖန်တီးနေပါတယ်…',
    videoQueued:'⏳ တန်းစီနေပါတယ်…', videoRunning:'🎬 Video ထုတ်နေပါတယ်… ခဏစောင့်ပါ',
    videoSuccess:'✅ Video ရပြီ!', videoFailed:'❌ Video ထုတ်မရပါ။ Credits ပြန်အမ်းပြီးပါပြီ။',
    videoSetup:'🚧 AI Video မကြာမီ လာမယ်', videoSetupSub:'Video provider setup မပြီးသေးပါ။ အခုချိန်မှာ Credits လုံးဝ မဖြတ်ပါ။',
    recentVideos:'🕘 မကြာသေးခင် Video များ', noVideos:'Video မထုတ်ရသေးပါ။ ပထမဆုံး video လေး စမ်းထုတ်ကြည့်ပါ။',
    download:'⬇️ Download', openVideo:'▶️ ဖွင့်ကြည့်မယ်', videoTimeout:'ကြာနေလို့ စောင့်တာ ရပ်လိုက်ပါတယ်။ Video က Recent ထဲမှာ ဆက်ရှိနေပြီး နောက်မှ ပြန်ကြည့်နိုင်ပါတယ်။',
    videoFrom:'credits က စတင်',
    audioTitle:'🎙️ AI Audio Enhancer', audioSub:'အသံဖိုင်ရဲ့ နောက်ခံဆူညံသံ လျှော့ပြီး အသံကို ကြည်လင်အောင် လုပ်ပေးမယ် — Voice note, TikTok အသံ အတွက် အကောင်းဆုံး',
    audioUpload:'🎵 Audio ဖိုင် ရွေးရန် (MP3 / WAV / M4A / OGG / WebM, အများဆုံး 25MB, ၅ မိနစ်)',
    audioRecord:'🎙️ Mic နဲ့ အသံသွင်းမယ်', audioStop:'⏹️ ရပ်မယ်', audioRecording:'🔴 အသံသွင်းနေပါတယ်',
    audioPreset:'Noise လျှော့ချမှု အဆင့်', audioLight:'Light', audioBalanced:'Balanced', audioStrong:'Strong',
    audioEnhance:'🎙️ အသံ ကြည်လင်အောင် လုပ်မယ်', audioEnhancing:'အသံ ပြင်နေပါတယ်…',
    audioBefore:'မူရင်း အသံ', audioAfter:'ပြင်ပြီးသား အသံ', audioDownload:'⬇️ Enhanced WAV Download',
    audioSuccess:'✅ အသံ ပြင်ပြီးပါပြီ! မူရင်းနဲ့ နှိုင်းယှဉ် နားထောင်ကြည့်ပါ။',
    audioNote:'မှတ်ချက် — အသံဖိုင်ကို သင့်ဖုန်း browser ထဲမှာပဲ process လုပ်တာပါ၊ server ပေါ် မတင်ပါဘူး။ Browser DSP (noise gate + EQ + compressor) သုံးထားလို့ ဆူညံသံ အရမ်းများရင် အကန့်အသတ် ရှိနိုင်ပါတယ်။',
    audioTooLarge:'ဖိုင်က 25MB ထက် ကြီးနေပါတယ်။', audioTooLong:'အသံဖိုင်က ၅ မိနစ်ထက် ရှည်နေပါတယ်။ Credits မဖြတ်ပါ။',
    audioBadFile:'MP3 / WAV / M4A / OGG / WebM audio ဖိုင်ပဲ ရွေးပေးပါ။',
    audioDecodeFail:'ဒီဖိုင်ကို ဖွင့်မရပါ။ တခြား audio ဖိုင် စမ်းကြည့်ပါ။ Credits မဖြတ်ပါ။',
    audioFailedRefund:'❌ အသံ ပြင်မရပါ။ Credits ပြန်အမ်းပြီးပါပြီ။',
    audioMicDenied:'Mic သုံးခွင့် မရပါ။ Telegram / browser settings မှာ microphone permission ဖွင့်ပြီး ထပ်စမ်းပါ၊ ဒါမှမဟုတ် audio ဖိုင် upload လုပ်ပါ။' },
  en: { home:'Home', tools:'AI Tools', referral:'Referral', wallet:'Wallet', profile:'Profile',
    hello:'Welcome back 👋', credits:'AI Credits', todayGen:'Generated today', todayUsed:'Credits used today',
    featured:'⭐ Featured AI Tools', seeAll:'See all', recent:'🕘 Recent Activity',
    noRecent:'Your recent activity will appear here. Try your first AI tool.',
    daily:'Daily Credits', dailySub:'Claim free every day', invite:'Invite friends', topup:'Top up credits', history:'History',
    toolsTitle:'AI Tools 🤖', toolsSub:'10 AI tools for business & content — in Myanmar or English.',
    inputLabel:'Describe what you need', inputPh:'e.g. Opening a new traditional Myanmar tea shop for young customers…',
    langLabel:'Language', generate:'✨ Generate', generating:'AI is creating…',
    copy:'📋 Copy', regen:'🔄 Regenerate', saveHist:'Save to history', copied:'Copied ✅',
    result:'Result', premium:'PREMIUM', perUse:'credits / use', adminFree:'Admin · FREE',
    walletTitle:'Wallet 💳', walletSub:'Credits, subscription plans and payment records',
    balance:'Available Credits', claimDaily:'🎁 Claim Daily Free Credits',
    plans:'Subscription Plans', packages:'Credit Packages', buy:'Buy now', month:'/ month',
    txHistory:'Credit History', payHistory:'Payment History', noTx:'No records yet',
    payTitle:'Make Payment', payMethod:'Choose payment method', accName:'Account Name', phone:'Phone number',
    copyPhone:'Copy', txnId:'Transaction ID', txnPh:'Enter the Transaction ID from your payment app',
    amount:'Amount transferred (MMK)', screenshot:'Payment screenshot (optional)', chooseImg:'📸 Choose screenshot',
    submitPay:'✅ Submit Payment', payNote:'Transfer first, then submit. An admin verifies manually before credits/plan are added.',
    refTitle:'Referral 🎁', refSub:'Invite friends and earn free credits',
    refReward:'Earn', refCredits:'credits for every friend who joins',
    yourLink:'Your Referral Link', inviteBtn:'📨 Invite Friends',
    invited:'Invited', successful:'Successful', earned:'Credits earned', refHistory:'Referral History',
    profileTitle:'Profile 👤', settings:'Settings', language:'Language / ဘာသာစကား',
    plan:'Current Plan', telegramId:'Telegram ID', username:'Username',
    myHistory:'My AI History', noHistory:'No history yet. Try an AI tool.',
    admin:'🛡️ Admin Dashboard', openTelegram:'Open this app inside Telegram',
    openTelegramSub:'Open the Mini App from the bot to sign in securely with your Telegram account.',
    setupNeeded:'Setup required', close:'Close', loading:'Please wait…',
    payMethods:'Payment Methods', aboutHelp:'ℹ️ About & Help', version:'Version',
    feedbackBtn:'💬 Give Feedback', feedbackCardSub:'Tell us how the app feels to use ⭐',
    feedbackTitle:'💬 Give Feedback', feedbackSub:'We want to know if the app is convenient to use. Leave a rating and a suggestion 🙏',
    feedbackRating:'How is your experience?', feedbackCategory:'Category',
    feedbackMsg:'Your message (optional)', feedbackMsgPh:'e.g. Easy to use / Please add this feature…',
    feedbackSubmit:'💬 Send Feedback', feedbackSending:'Sending…',
    feedbackNeed:'Please choose a star rating or write a message',
    feedbackThanks:'Thank you so much! 🙏',
    feedbackThanksSub:'We received your feedback and will keep improving ✨',
    video:'AI Video', videoTitle:'🎬 AI Video', videoSub:'Create a short video with sound from text — perfect for TikTok / Reels',
    videoPrompt:'Describe your video', videoPromptPh:'e.g. Yangon at sunset, young friends laughing outside a tea shop, cinematic camera movement…',
    ratio:'Aspect ratio', duration:'Duration', resolution:'Resolution', seconds:'seconds',
    videoCost:'Credits cost', videoGenerate:'🎬 Generate Video', videoGenerating:'Creating your video…',
    videoQueued:'⏳ Queued…', videoRunning:'🎬 Generating video… please wait',
    videoSuccess:'✅ Your video is ready!', videoFailed:'❌ Video failed. Your credits were refunded.',
    videoSetup:'🚧 AI Video coming soon', videoSetupSub:'Video provider setup is not finished yet. No credits will be charged right now.',
    recentVideos:'🕘 Recent Videos', noVideos:'No videos yet. Create your first one.',
    download:'⬇️ Download', openVideo:'▶️ Open video', videoTimeout:'Stopped waiting because it is taking long. Your video stays in Recent Videos to check later.',
    videoFrom:'credits from',
    audioTitle:'🎙️ AI Audio Enhancer', audioSub:'Reduce background noise and make voices clearer — great for voice notes and TikTok audio',
    audioUpload:'🎵 Choose audio file (MP3 / WAV / M4A / OGG / WebM, max 25MB, 5 min)',
    audioRecord:'🎙️ Record with mic', audioStop:'⏹️ Stop', audioRecording:'🔴 Recording',
    audioPreset:'Noise reduction strength', audioLight:'Light', audioBalanced:'Balanced', audioStrong:'Strong',
    audioEnhance:'🎙️ Enhance Audio', audioEnhancing:'Enhancing audio…',
    audioBefore:'Original', audioAfter:'Enhanced', audioDownload:'⬇️ Download Enhanced WAV',
    audioSuccess:'✅ Audio enhanced! Compare before and after below.',
    audioNote:'Note — your audio is processed inside your phone browser only and never uploaded to the server. It uses browser DSP (noise gate + EQ + compressor), so very noisy recordings have limits.',
    audioTooLarge:'File is larger than 25MB.', audioTooLong:'Audio is longer than 5 minutes. No credits were charged.',
    audioBadFile:'Please choose an MP3 / WAV / M4A / OGG / WebM audio file.',
    audioDecodeFail:'Could not decode this file. Try another audio file. No credits were charged.',
    audioFailedRefund:'❌ Audio enhancement failed. Your credits were refunded.',
    audioMicDenied:'Microphone access was denied. Enable microphone permission in Telegram / browser settings and try again, or upload an audio file.' },
};
const TOOL_COLORS = [
  ['#3b82f6','#1d4ed8','rgba(59,130,246,.45)'],['#ec4899','#9333ea','rgba(236,72,153,.42)'],
  ['#f59e0b','#ea580c','rgba(245,158,11,.42)'],['#10b981','#047857','rgba(16,185,129,.4)'],
  ['#facc15','#f97316','rgba(250,204,21,.38)'],['#ef4444','#be123c','rgba(239,68,68,.4)'],
  ['#06b6d4','#2563eb','rgba(6,182,212,.42)'],['#8b5cf6','#6d28d9','rgba(139,92,246,.45)'],
  ['#22c55e','#15803d','rgba(34,197,94,.4)'],['#a855f7','#db2777','rgba(168,85,247,.45)'],
];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
const state = { config:null, token:store.get('mah_token')||'', user:null, view:'home',
  tools:[], me:null, wallet:null, referral:null, history:null, pendingScroll:null, pendingFeedback:false };
// Deep links from bot feature buttons: ?view=tools|wallet|plans|referral|profile|feedback
// (also honored via Telegram start_param / ?startapp=). Referral codes
// (ref_xxx) are not views and fall through to home. view=feedback lands on
// Home and opens the feedback sheet right after load.
function initialView() {
  const q = new URLSearchParams(location.search);
  const raw = q.get('view') || q.get('startapp') || tg?.initDataUnsafe?.start_param || '';
  const v = String(raw).replace(/^view[_-]/, '');
  if (v === 'plans') { state.pendingScroll = 'plans-section'; return 'wallet'; }
  if (v === 'feedback') { state.pendingFeedback = true; return 'home'; }
  return ['home','tools','referral','wallet','profile'].includes(v) ? v : 'home';
}
const t = k => (I18N[state.user?.language || 'my'] || I18N.my)[k] || k;
const isAdminUser = () => Boolean(state.user?.isAdmin || state.user?.unlimited);
const costLabel = cost => isAdminUser() ? t('adminFree') : `🪙 ${cost}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate = s => {
  if (!s) return '';
  const d = new Date(String(s).includes('T') ? s : String(s).replace(' ', 'T') + 'Z');
  return isNaN(d) ? String(s) : d.toLocaleString();
};
const safePhoto = u => (/^https:\/\//i.test(u || '') ? u : '');
const $ = sel => document.querySelector(sel);

function toast(msg, kind='') {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .35s'; setTimeout(() => el.remove(), 380); }, 3600);
}
async function api(path, opts = {}) {
  let r;
  try {
    r = await fetch(path, { method: opts.method || 'GET',
      headers: { 'Content-Type':'application/json', ...(state.token ? { Authorization:'Bearer ' + state.token } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(120000) }); // AI generation can take a while
  } catch (e) {
    const my = (state.user?.language || 'my') === 'my';
    throw new Error(e.name === 'TimeoutError' || e.name === 'AbortError'
      ? (my ? 'ကြာလွန်းလို့ ရပ်လိုက်ပါတယ်။ ခဏနေမှ ထပ်စမ်းပါ။' : 'Request timed out. Please try again.')
      : (my ? 'Internet connection စစ်ပြီး ထပ်စမ်းပါ။' : 'Network error. Check your connection and try again.'));
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || ('Error ' + r.status)); e.status = r.status; e.data = data; throw e; }
  return data;
}
function confirmDialog(message) {
  // Telegram WebView confirm()/prompt() are unreliable on some clients.
  if (tg?.showConfirm) return new Promise(res => { try { tg.showConfirm(message, ok => res(Boolean(ok))); } catch { res(confirm(message)); } });
  return Promise.resolve(confirm(message));
}
async function copyText(text) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
  }
  if (ok) { hapticOk(); toast(t('copied'), 'ok'); }
  else toast(text, 'err'); // show the text so the user can copy it manually
}

const creatorCredit = () => `<div class="creator-credit">✨ ${esc(state.config?.creator || 'Creator by HTET MYET AUNG')}</div>`;

// ---------- sheet ----------
let sheetCleanup = null;
function openSheet(html) {
  closeSheet();
  const wrap = document.createElement('div'); wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet"><div class="grab"></div>${html}</div>`;
  wrap.addEventListener('click', e => { if (e.target === wrap) closeSheet(); });
  $('#sheet-root').appendChild(wrap);
  if (tg?.BackButton) { tg.BackButton.show(); tg.BackButton.onClick(closeSheet); }
  return wrap.querySelector('.sheet');
}
function closeSheet() {
  $('#sheet-root').innerHTML = '';
  if (tg?.BackButton) { try { tg.BackButton.hide(); tg.BackButton.offClick(closeSheet); } catch {} }
  if (sheetCleanup) { sheetCleanup(); sheetCleanup = null; }
}

// ---------- chrome ----------
function renderChrome() {
  const u = state.user;
  $('#topbar').innerHTML = `<div class="top-row">
    <div class="brand"><div class="brand-badge">✦</div>
      <div><div class="brand-name">MYANMAR <span>AI HUB</span></div><div class="brand-sub">Premium AI Tools</div></div></div>
    <button class="credit-pill" id="pill-credits">🪙 ${u.balance}</button>
    <button class="avatar" id="pill-avatar">${safePhoto(u.photoUrl) ? `<img src="${esc(safePhoto(u.photoUrl))}" alt="">` : esc((u.firstName||'M')[0])}</button>
  </div>`;
  $('#pill-credits').onclick = () => go('wallet');
  $('#pill-avatar').onclick = () => go('profile');
  const tabs = [['home','🏠'],['tools','🤖'],['referral','🎁'],['wallet','💳'],['profile','👤']];
  $('#bottomnav').innerHTML = tabs.map(([v,icon]) =>
    `<button data-view="${v}" class="${state.view===v?'on':''}"><span class="ni">${icon}</span>${t(v)}</button>`).join('');
  document.querySelectorAll('#bottomnav button').forEach(b => b.onclick = () => { haptic(); go(b.dataset.view); });
}
function go(view) { state.view = view; render(); window.scrollTo({ top:0 }); }
let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  renderChrome();
  const v = $('#view'); v.style.animation = 'none'; void v.offsetWidth; v.style.animation = '';
  try {
    if (state.view === 'home') await viewHome(v);
    else if (state.view === 'tools') await viewTools(v);
    else if (state.view === 'referral') await viewReferral(v);
    else if (state.view === 'wallet') await viewWallet(v);
    else if (state.view === 'profile') await viewProfile(v);
  } catch (e) {
    if (seq !== renderSeq) return; // a newer view already replaced this one
    v.innerHTML = `<div class="card empty"><span class="ei">⚠️</span>${esc(e.message)}
      <div style="margin-top:16px"><button class="btn" id="view-retry">🔄 ${(state.user?.language || 'my') === 'my' ? 'ထပ်စမ်းမယ်' : 'Try again'}</button></div></div>`;
    const rb = $('#view-retry'); if (rb) rb.onclick = () => render();
  }
}
function toolCard(tool, i) {
  const [c1,c2,glow] = TOOL_COLORS[i % TOOL_COLORS.length];
  const lang = state.user.language || 'my';
  return `<button class="tool" data-tool="${tool.id}" style="--c1:${c1};--c2:${c2};--glow:${glow};animation-delay:${i*0.045}s">
    <div class="ti">${esc(tool.icon)}</div><h3>${esc(tool.name[lang] || tool.name.en)}</h3>
    <p>${esc(tool.desc[lang] || tool.desc.en)}</p>
    <div class="meta"><span class="cost">${costLabel(tool.cost)}</span>${tool.premium && !isAdminUser() ? `<span class="premium-tag">${t('premium')}</span>` : ''}<span class="arrow">›</span></div>
  </button>`;
}
function bindTools(root) {
  root.querySelectorAll('[data-tool]').forEach(el => el.onclick = () => { haptic(); openTool(el.dataset.tool); });
}
async function loadTools() { if (!state.tools.length) state.tools = (await api('/api/tools')).tools; return state.tools; }

// ---------- views ----------
async function viewHome(v) {
  const [me, tools] = await Promise.all([api('/api/me'), loadTools()]);
  state.me = me; state.user = me.user; renderChrome();
  const u = me.user;
  v.innerHTML = `<div class="stagger">
    <div class="hero">
      <div class="hello">${t('hello')}</div>
      <div class="name">${esc(u.firstName || 'Friend')}${u.lastName ? ' ' + esc(u.lastName) : ''}</div>
      <span class="plan-chip ${u.plan.id==='pro'?'pro':''}">${u.plan.id==='pro'?'👑':u.plan.id==='basic'?'⭐':'🌱'} ${esc(u.plan.name)} PLAN</span>
      <div class="hero-grid" style="margin-top:16px">
        <div class="stat"><div class="v">🪙 ${u.balance}</div><div class="k">${t('credits')}</div></div>
        <div class="stat"><div class="v">${me.today.generations}</div><div class="k">${t('todayGen')}</div></div>
        <div class="stat"><div class="v">${me.today.creditsUsed}</div><div class="k">${t('todayUsed')}</div></div>
      </div>
    </div>
    <div class="quick">
      <button id="q-daily"><span class="qi qi-a">🎁</span>${t('daily')}</button>
      <button id="q-tools"><span class="qi qi-b">🤖</span>${t('tools')}</button>
      <button id="q-invite"><span class="qi qi-c">📨</span>${t('referral')}</button>
      <button id="q-topup"><span class="qi qi-d">💳</span>${t('wallet')}</button>
    </div>
    ${feedbackCardHtml()}
    ${videoCardHtml()}
    ${audioCardHtml()}
    <div class="section-head"><h2>${t('featured')}</h2><button id="see-all">${t('seeAll')} ›</button></div>
    <div class="tools-grid">${tools.slice(0,4).map(toolCard).join('')}</div>
    <div class="section-head"><h2>${t('recent')}</h2></div>
    <div class="card">${me.recent.length ? me.recent.map(r => {
      const tool = tools.find(x => x.id === r.tool_id);
      return `<div class="row"><div class="ri">${esc(tool?.icon || '✨')}</div>
        <div class="rt"><b>${esc(tool?.name[state.user.language] || r.tool_id)}</b><span>${esc(r.input)}…</span></div>
        <span class="amt minus">-${r.credits_used} 🪙</span></div>`;
    }).join('') : `<div class="empty"><span class="ei">🌟</span>${t('noRecent')}</div>`}</div>
    ${creatorCredit()}
  </div>`;
  bindTools(v);
  bindFeedbackButtons(v);
  bindVideoButtons(v);
  bindAudioButtons(v);
  $('#see-all').onclick = () => go('tools');
  $('#q-tools').onclick = () => go('tools');
  $('#q-invite').onclick = () => go('referral');
  $('#q-topup').onclick = () => go('wallet');
  $('#q-daily').onclick = claimDaily;
}
let claimingDaily = false;
async function claimDaily() {
  if (claimingDaily) return;
  claimingDaily = true;
  haptic();
  try {
    const r = await api('/api/wallet/daily-claim', { method:'POST', body:{} });
    state.user.balance = r.balance; hapticOk();
    toast(`🎁 +${r.claimed} credits`, 'ok'); render();
  } catch (e) { toast(e.message, 'err'); } finally { claimingDaily = false; }
}
// ---------- feedback ----------
const FEEDBACK_CATS = [
  ['general', '💬 အထွေထွေ', '💬 General'],
  ['bug', '🐞 အမှား Bug', '🐞 Bug'],
  ['feature', '💡 Feature အကြံပြု', '💡 Feature idea'],
  ['payment', '💳 Payment', '💳 Payment'],
  ['other', '📌 အခြား', '📌 Other'],
];
const STAR_LABELS = {
  my: ['', '😖 အဆင်မပြေဘူး', '😐 သိပ်မပြေဘူး', '🙂 အသင့်အတင့်', '😊 ကောင်းတယ်', '🤩 အရမ်းကောင်း'],
  en: ['', '😖 Poor', '😐 Not great', '🙂 Okay', '😊 Good', '🤩 Excellent'],
};
const feedbackCardHtml = () => `
  <button class="feedback-card" data-open-feedback>
    <span class="fb-icon">💬</span>
    <span class="fb-text"><b>${t('feedbackBtn')}</b><small>${t('feedbackCardSub')}</small></span>
    <span class="fb-stars">★★★★★</span><span class="arrow">›</span>
  </button>`;
function bindFeedbackButtons(root) {
  root.querySelectorAll('[data-open-feedback]').forEach(b => b.onclick = () => { haptic(); openFeedback(); });
}
function openFeedback() {
  const lang = state.user?.language || 'my';
  let rating = 0, category = 'general', busy = false;
  const sheet = openSheet(`
    <h2>${t('feedbackTitle')}</h2>
    <p class="sub" style="margin-bottom:6px">${t('feedbackSub')}</p>
    <label class="fl">${t('feedbackRating')}</label>
    <div class="stars" id="fb-stars" role="radiogroup" aria-label="rating">
      ${[1,2,3,4,5].map(n => `<button data-star="${n}" aria-label="${n} stars">☆</button>`).join('')}
    </div>
    <div class="star-label" id="fb-star-label">&nbsp;</div>
    <label class="fl">${t('feedbackCategory')}</label>
    <div class="chips" id="fb-cats">
      ${FEEDBACK_CATS.map(([id, my, en], i) => `<button data-cat="${id}" class="${i===0?'on':''}">${lang==='my'?my:en}</button>`).join('')}
    </div>
    <label class="fl">${t('feedbackMsg')}</label>
    <textarea class="ta" id="fb-msg" maxlength="1000" placeholder="${esc(t('feedbackMsgPh'))}"></textarea>
    <div class="char-count"><span id="fb-count">0</span> / 1000</div>
    <button class="btn" id="fb-submit">${t('feedbackSubmit')}</button>`);
  const paintStars = () => {
    sheet.querySelectorAll('[data-star]').forEach(b => {
      const on = Number(b.dataset.star) <= rating;
      b.textContent = on ? '★' : '☆';
      b.classList.toggle('on', on);
    });
    sheet.querySelector('#fb-star-label').textContent = rating ? STAR_LABELS[lang][rating] : ' ';
  };
  sheet.querySelectorAll('[data-star]').forEach(b => b.onclick = () => { rating = Number(b.dataset.star); haptic(); paintStars(); });
  sheet.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => {
    category = b.dataset.cat; haptic();
    sheet.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x === b));
  });
  const msgEl = sheet.querySelector('#fb-msg');
  msgEl.oninput = () => { sheet.querySelector('#fb-count').textContent = msgEl.value.length; };
  sheet.querySelector('#fb-submit').onclick = async () => {
    if (busy) return;
    const message = msgEl.value.trim();
    if (!rating && !message) { toast(t('feedbackNeed'), 'err'); return; }
    busy = true; haptic('medium');
    const btn = sheet.querySelector('#fb-submit');
    btn.disabled = true; btn.innerHTML = `<span class="spin"></span> ${t('feedbackSending')}`;
    try {
      const r = await api('/api/feedback', { method:'POST', body:{ rating: rating || undefined, category, message: message || undefined } });
      hapticOk();
      toast('💬 ' + r.message, 'ok');
      sheet.innerHTML = `<div class="grab"></div>
        <div style="text-align:center;padding:22px 6px 8px">
          <div style="font-size:56px">🙏</div>
          <h2 style="margin:12px 0 8px">${t('feedbackThanks')}</h2>
          <p class="sub" style="margin-bottom:20px">${t('feedbackThanksSub')}</p>
          ${rating ? `<div class="stars" style="pointer-events:none">${[1,2,3,4,5].map(n => `<button class="${n<=rating?'on':''}">${n<=rating?'★':'☆'}</button>`).join('')}</div>` : ''}
          <button class="btn" id="fb-close" style="margin-top:18px">${t('close')}</button>
        </div>`;
      sheet.querySelector('#fb-close').onclick = closeSheet;
    } catch (e) {
      toast(e.message, 'err');
      busy = false; btn.disabled = false; btn.textContent = t('feedbackSubmit');
    }
  };
}
// ---------- AI Video (Agnes primary, MiniMax fallback) ----------
// Resolution options/pricing come from /api/config (provider-dependent:
// Agnes = 720P only, MiniMax = 480P/768P); these are offline fallbacks.
const VIDEO_CREDITS_PER_SEC = { '480P': 10, '720P': 10, '768P': 16 };
const videoResolutions = () => {
  const fromConfig = state.config?.videoResolutions;
  return Array.isArray(fromConfig) && fromConfig.length ? fromConfig : ['720P'];
};
const videoMinCost = () => Math.min(...videoResolutions().map(r =>
  (state.config?.videoCreditsPerSec?.[r] || VIDEO_CREDITS_PER_SEC[r] || 10) * 5));
const videoCardHtml = () => `
  <button class="video-card" data-open-video>
    <span class="vc-icon">🎬</span>
    <span class="vc-text"><b>${t('videoTitle')} <span class="premium-tag">${t('premium')}</span></b>
    <small>${t('videoSub')}</small></span>
    <span class="cost">${isAdminUser() ? t('adminFree') : `🪙 ${videoMinCost()}+ ${t('videoFrom')}`}</span><span class="arrow">›</span>
  </button>`;
function bindVideoButtons(root) {
  root.querySelectorAll('[data-open-video]').forEach(b => b.onclick = () => { haptic(); openVideoTool(); });
}
const safeVideoUrl = u => (/^https?:\/\//i.test(u || '') ? u : '');
function openVideoTool() {
  const configured = Boolean(state.config?.videoConfigured);
  const resolutions = videoResolutions();
  let ratio = '9:16', duration = 5, busy = false, cancelled = false;
  let resolution = resolutions.includes('768P') ? '768P' : resolutions[resolutions.length - 1];
  const cost = () => isAdminUser() ? 0 : (state.config?.videoCreditsPerSec?.[resolution] || VIDEO_CREDITS_PER_SEC[resolution]) * duration;
  const sheet = openSheet(`
    <h2>${t('videoTitle')} <span class="premium-tag">${t('premium')}</span></h2>
    <p class="sub" style="margin-bottom:2px">${t('videoSub')}</p>
    ${configured ? '' : `<div class="notice" style="margin-top:12px"><b>${t('videoSetup')}</b><br>${t('videoSetupSub')}</div>`}
    <label class="fl">${t('videoPrompt')}</label>
    <textarea class="ta" id="video-prompt" maxlength="2000" placeholder="${esc(t('videoPromptPh'))}" ${configured ? '' : 'disabled'}></textarea>
    <label class="fl">${t('ratio')}</label>
    <div class="seg" id="video-ratio">
      ${['9:16','16:9','1:1'].map(r => `<button data-v="${r}" class="${r===ratio?'on':''}">${r}</button>`).join('')}
    </div>
    <label class="fl">${t('duration')}</label>
    <div class="seg" id="video-duration">
      ${[5].map(d => `<button data-v="${d}" class="${d===duration?'on':''}">${d} ${t('seconds')}</button>`).join('')}
    </div>
    <label class="fl">${t('resolution')}</label>
    <div class="seg" id="video-resolution">
      ${resolutions.map(r => `<button data-v="${esc(r)}" class="${r===resolution?'on':''}">${esc(r)}</button>`).join('')}
    </div>
    <div class="kv" style="margin-top:14px"><span>${t('balance')}</span><b>🪙 <span id="video-balance">${state.user.balance}</span></b></div>
    <div class="kv"><span>${t('videoCost')}</span><b style="color:#fde68a"><span id="video-cost">${costLabel(cost())}</span></b></div>
    <button class="btn" id="video-gen" style="margin-top:16px" ${configured ? '' : 'disabled'}>${configured ? `${t('videoGenerate')} · ${costLabel(cost())}` : t('videoSetup')}</button>
    <div id="video-out" style="margin-top:16px"></div>
    <div class="section-head"><h2>${t('recentVideos')}</h2></div>
    <div class="card" id="video-recent"><div class="empty">${t('loading')}</div></div>`);
  sheetCleanup = () => { cancelled = true; };
  const paintCost = () => {
    sheet.querySelector('#video-cost').textContent = costLabel(cost());
    if (configured && !busy) sheet.querySelector('#video-gen').innerHTML = `${t('videoGenerate')} · ${costLabel(cost())}`;
  };
  const segBind = (id, apply) => sheet.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => {
    if (busy) return;
    apply(b.dataset.v); haptic();
    sheet.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle('on', x === b));
    paintCost();
  });
  segBind('video-ratio', v => { ratio = v; });
  segBind('video-duration', v => { duration = Number(v); });
  segBind('video-resolution', v => { resolution = v; });
  const setBalance = balance => {
    if (typeof balance === 'number') { state.user.balance = balance; renderChrome(); }
    const el = sheet.querySelector('#video-balance');
    if (el) el.textContent = state.user.balance;
  };
  const statusHtml = job => {
    if (!job) return '';
    if (job.status === 'succeeded' && safeVideoUrl(job.videoUrl)) {
      return `<div class="notice" style="background:rgba(52,211,153,.1);border-color:rgba(52,211,153,.45);color:#a7f3d0">${t('videoSuccess')}</div>
        <video class="video-player" controls playsinline preload="metadata" src="${esc(safeVideoUrl(job.videoUrl))}"></video>
        <div class="btn-row" style="margin-top:12px">
          <a class="btn" style="text-decoration:none" href="${esc(safeVideoUrl(job.videoUrl))}" download target="_blank" rel="noopener">${t('download')}</a>
          <a class="btn ghost" style="text-decoration:none" href="${esc(safeVideoUrl(job.videoUrl))}" target="_blank" rel="noopener">${t('openVideo')}</a>
        </div>`;
    }
    if (job.status === 'failed' || job.status === 'cancelled') {
      return `<div class="notice" style="margin:0">⚠️ ${t('videoFailed')}</div>`;
    }
    return `<div class="video-status"><span class="spin"></span><span>${job.status === 'queued' ? t('videoQueued') : t('videoRunning')}</span></div>
      <div class="shimmer" style="margin-top:12px"><i style="width:88%"></i><i style="width:64%"></i></div>`;
  };
  async function loadRecent() {
    try {
      const r = await api('/api/video/jobs');
      if (cancelled) return;
      setBalance(r.balance);
      const box = sheet.querySelector('#video-recent');
      if (!box) return;
      box.innerHTML = r.jobs.length ? r.jobs.map(job => `
        <button class="row video-job" data-video-job="${job.id}">
          <span class="ri">🎬</span>
          <span class="rt"><b>${esc(String(job.prompt || '').slice(0, 70))}</b>
          <span>${esc(job.resolution)} · ${job.duration}s · ${esc(job.ratio)} · ${fmtDate(job.createdAt)}</span></span>
          <span class="badge ${job.status === 'succeeded' ? 'approved' : job.status === 'failed' || job.status === 'cancelled' ? 'rejected' : 'pending'}">${esc(String(job.status).toUpperCase())}</span>
        </button>`).join('') : `<div class="empty"><span class="ei">🎬</span>${t('noVideos')}</div>`;
      box.querySelectorAll('[data-video-job]').forEach(b => b.onclick = () => {
        const job = r.jobs.find(j => j.id == b.dataset.videoJob);
        if (!job) return;
        haptic();
        sheet.querySelector('#video-out').innerHTML = statusHtml(job);
        sheet.querySelector('#video-out').scrollIntoView({ behavior:'smooth', block:'nearest' });
        if (job.status === 'queued' || job.status === 'running') pollJob(job.id);
      });
    } catch {
      const box = sheet.querySelector('#video-recent');
      if (box && !cancelled) box.innerHTML = `<div class="empty">${t('noVideos')}</div>`;
    }
  }
  async function pollJob(jobId) {
    let delay = 3000;
    for (let attempt = 0; attempt < 70 && !cancelled; attempt++) {
      await new Promise(r => setTimeout(r, delay));
      if (cancelled) return;
      delay = Math.min(6000, delay + 500);
      try {
        const r = await api(`/api/video/jobs/${jobId}`);
        if (cancelled) return;
        setBalance(r.balance);
        sheet.querySelector('#video-out').innerHTML = statusHtml(r.job);
        if (['succeeded','failed','cancelled'].includes(r.job.status)) {
          if (r.job.status === 'succeeded') hapticOk();
          loadRecent();
          return;
        }
      } catch { /* transient network error: keep polling until timeout */ }
    }
    if (!cancelled) {
      sheet.querySelector('#video-out').innerHTML = `<div class="notice" style="margin:0">⏳ ${t('videoTimeout')}</div>`;
      loadRecent();
    }
  }
  sheet.querySelector('#video-gen').onclick = async () => {
    if (busy || !configured) return;
    const prompt = sheet.querySelector('#video-prompt').value.trim();
    if (!prompt) { toast(t('videoPrompt') + ' ✍️', 'err'); return; }
    if (!isAdminUser() && state.user.balance < cost()) { toast(`🪙 ${t('videoCost')}: ${cost()} · ${t('balance')}: ${state.user.balance}`, 'err'); return; }
    busy = true; haptic('medium');
    const btn = sheet.querySelector('#video-gen');
    btn.disabled = true; btn.innerHTML = `<span class="spin"></span> ${t('videoGenerating')}`;
    sheet.querySelector('#video-out').innerHTML = statusHtml({ status:'queued' });
    try {
      const r = await api('/api/video/generate', { method:'POST', body:{
        prompt, ratio, duration, resolution,
        idempotencyKey: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random() } });
      setBalance(r.balance);
      sheet.querySelector('#video-out').innerHTML = statusHtml(r.job);
      loadRecent();
      if (r.job.status === 'queued' || r.job.status === 'running') await pollJob(r.job.id);
      else if (r.job.status === 'succeeded') hapticOk();
    } catch (e) {
      if (e.data) {
        setBalance(e.data.balance);
        sheet.querySelector('#video-out').innerHTML = e.data.job ? statusHtml(e.data.job)
          : `<div class="notice" style="margin:0">⚠️ ${esc(e.message)}</div>`;
      } else {
        sheet.querySelector('#video-out').innerHTML = `<div class="notice" style="margin:0">⚠️ ${esc(e.message)}</div>`;
      }
      toast(e.message, 'err');
      loadRecent();
    } finally {
      busy = false;
      if (!cancelled) { btn.disabled = !configured; paintCost(); }
    }
  };
  loadRecent();
}
// ---------- AI Audio Enhancer (browser Web Audio DSP, no upload) ----------
// Honest scope: this is client-side DSP (noise gate + EQ + compressor +
// normalization), NOT a neural model like RNNoise/VoiceFixer. The audio
// file never leaves the phone; the server only charges/refunds credits.
const AUDIO_COST_FALLBACK = 5;
const AUDIO_MAX_BYTES = 25 * 1024 * 1024;
const AUDIO_MAX_SECONDS = 300;
const audioCost = () => isAdminUser() ? 0 : (Number(state.config?.audioEnhanceCost) || AUDIO_COST_FALLBACK);
const audioCardHtml = () => `
  <button class="video-card audio-card" data-open-audio>
    <span class="vc-icon">🎙️</span>
    <span class="vc-text"><b>${t('audioTitle')}</b>
    <small>${t('audioSub')}</small></span>
    <span class="cost">${isAdminUser() ? t('adminFree') : `🪙 ${audioCost()} ${t('perUse')}`}</span><span class="arrow">›</span>
  </button>`;
function bindAudioButtons(root) {
  root.querySelectorAll('[data-open-audio]').forEach(b => b.onclick = () => { haptic(); openAudioTool(); });
}
const AUDIO_PRESETS = {
  light:    { hp: 70,  mud: 0,    presence: 2.5, deess: -1.5, compThr: -18, compRatio: 2.5, makeup: 1.15, gateThrDb: -42, gateFloor: 0.45 },
  balanced: { hp: 85,  mud: -1.5, presence: 4,   deess: -2.5, compThr: -20, compRatio: 3.5, makeup: 1.35, gateThrDb: -38, gateFloor: 0.25 },
  strong:   { hp: 100, mud: -3,   presence: 5.5, deess: -3.5, compThr: -24, compRatio: 5,   makeup: 1.6,  gateThrDb: -34, gateFloor: 0.08 },
};
// Noise-gate gain curve from the input RMS envelope: quiet sections
// (background noise between words) are pulled down toward gateFloor,
// speech passes through. Smoothed so it does not chop word endings.
function audioGateCurve(buffer, preset) {
  const hop = 1024;
  const frames = Math.max(1, Math.ceil(buffer.length / hop));
  const curve = new Float32Array(frames);
  const chans = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) chans.push(buffer.getChannelData(c));
  let env = 0;
  for (let f = 0; f < frames; f++) {
    let sum = 0, n = 0;
    const start = f * hop, end = Math.min(buffer.length, start + hop);
    for (const data of chans) for (let i = start; i < end; i += 2) { sum += data[i] * data[i]; n++; }
    const rms = n ? Math.sqrt(sum / n) : 0;
    env = rms > env ? env + (rms - env) * 0.65 : env + (rms - env) * 0.12; // fast attack, slow release
    const db = 20 * Math.log10(env + 1e-9);
    const x = Math.min(1, Math.max(0, (db - (preset.gateThrDb - 7)) / 14));
    const smooth = x * x * (3 - 2 * x);
    curve[f] = preset.gateFloor + (1 - preset.gateFloor) * smooth;
  }
  return { curve, hopSeconds: hop / buffer.sampleRate };
}
async function enhanceAudioBuffer(buffer, presetName) {
  const preset = AUDIO_PRESETS[presetName] || AUDIO_PRESETS.balanced;
  const channels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = Math.min(44100, buffer.sampleRate);
  const ctx = new OfflineAudioContext(channels, Math.ceil(buffer.duration * sampleRate), sampleRate);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gate = ctx.createGain();
  const { curve, hopSeconds } = audioGateCurve(buffer, preset);
  gate.gain.setValueCurveAtTime(curve, 0, Math.max(hopSeconds, curve.length * hopSeconds));
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = preset.hp; hp.Q.value = 0.7;
  const mud = ctx.createBiquadFilter();
  mud.type = 'peaking'; mud.frequency.value = 250; mud.Q.value = 0.9; mud.gain.value = preset.mud;
  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking'; presence.frequency.value = 3500; presence.Q.value = 0.8; presence.gain.value = preset.presence;
  const deess = ctx.createBiquadFilter();
  deess.type = 'peaking'; deess.frequency.value = 7000; deess.Q.value = 1.4; deess.gain.value = preset.deess;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = preset.compThr; comp.ratio.value = preset.compRatio;
  comp.attack.value = 0.01; comp.release.value = 0.25; comp.knee.value = 18;
  const makeup = ctx.createGain();
  makeup.gain.value = preset.makeup;
  source.connect(gate); gate.connect(hp); hp.connect(mud); mud.connect(presence);
  presence.connect(deess); deess.connect(comp); comp.connect(makeup); makeup.connect(ctx.destination);
  source.start();
  const rendered = await ctx.startRendering();
  // Peak normalization to -1 dBFS (applied during WAV encode).
  let peak = 0;
  for (let c = 0; c < rendered.numberOfChannels; c++) {
    const data = rendered.getChannelData(c);
    for (let i = 0; i < data.length; i++) { const a = Math.abs(data[i]); if (a > peak) peak = a; }
  }
  const normGain = peak > 0 ? Math.min(4, 0.89 / peak) : 1;
  return encodeWav(rendered, normGain);
}
function encodeWav(buffer, gain = 1) {
  const channels = buffer.numberOfChannels, sampleRate = buffer.sampleRate, length = buffer.length;
  const bytes = 44 + length * channels * 2;
  const ab = new ArrayBuffer(bytes);
  const view = new DataView(ab);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF'); view.setUint32(4, bytes - 8, true); writeStr(8, 'WAVE');
  writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, channels, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true); view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true); writeStr(36, 'data'); view.setUint32(40, length * channels * 2, true);
  const chans = [];
  for (let c = 0; c < channels; c++) chans.push(buffer.getChannelData(c));
  let off = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < channels; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i] * gain));
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}
function openAudioTool() {
  let preset = 'balanced', busy = false, cancelled = false;
  let fileBlob = null, fileName = '', originalUrl = '', enhancedUrl = '';
  let recorder = null, recordStream = null, recordTimer = null, recordStarted = 0;
  const sheet = openSheet(`
    <h2>${t('audioTitle')}</h2>
    <p class="sub" style="margin-bottom:2px">${t('audioSub')}</p>
    <label class="fl">${t('audioUpload')}</label>
    <label class="upload" id="audio-upload-label">🎵 <span id="audio-file-name">${t('audioUpload')}</span>
      <input type="file" id="audio-file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm" hidden>
    </label>
    <button class="btn ghost" id="audio-record" style="margin-top:12px">${t('audioRecord')}</button>
    <div id="audio-before" style="margin-top:14px"></div>
    <label class="fl">${t('audioPreset')}</label>
    <div class="seg" id="audio-preset">
      ${['light','balanced','strong'].map(p => `<button data-v="${p}" class="${p===preset?'on':''}">${t('audio' + p[0].toUpperCase() + p.slice(1))}</button>`).join('')}
    </div>
    <div class="kv" style="margin-top:14px"><span>${t('balance')}</span><b>🪙 <span id="audio-balance">${state.user.balance}</span></b></div>
    <div class="kv"><span>${t('videoCost')}</span><b style="color:#fde68a">${costLabel(audioCost())}</b></div>
    <button class="btn" id="audio-enhance" style="margin-top:16px" disabled>${t('audioEnhance')} · ${costLabel(audioCost())}</button>
    <div id="audio-out" style="margin-top:16px"></div>
    <div class="notice" style="margin-top:14px;background:rgba(99,102,241,.1);border-color:rgba(148,163,255,.4);color:#dbe2ff">${t('audioNote')}</div>`);
  const setBalance = balance => {
    if (typeof balance === 'number') { state.user.balance = balance; renderChrome(); }
    const el = sheet.querySelector('#audio-balance');
    if (el) el.textContent = state.user.balance;
  };
  const stopRecordingTracks = () => {
    if (recordTimer) { clearInterval(recordTimer); recordTimer = null; }
    if (recordStream) { recordStream.getTracks().forEach(tr => tr.stop()); recordStream = null; }
  };
  sheetCleanup = () => {
    cancelled = true;
    if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch {} }
    stopRecordingTracks();
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (enhancedUrl) URL.revokeObjectURL(enhancedUrl);
  };
  const setFile = (blob, name) => {
    fileBlob = blob; fileName = name || 'audio';
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (enhancedUrl) { URL.revokeObjectURL(enhancedUrl); enhancedUrl = ''; }
    originalUrl = URL.createObjectURL(blob);
    sheet.querySelector('#audio-file-name').textContent = fileName;
    sheet.querySelector('#audio-before').innerHTML =
      `<label class="fl" style="margin-top:0">${t('audioBefore')}</label>
       <audio class="audio-player" controls preload="metadata" src="${originalUrl}"></audio>`;
    sheet.querySelector('#audio-out').innerHTML = '';
    sheet.querySelector('#audio-enhance').disabled = busy;
  };
  sheet.querySelector('#audio-file').onchange = e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const okType = /^audio\//.test(file.type || '') || /\.(mp3|wav|m4a|ogg|webm)$/i.test(file.name || '');
    if (!okType) { toast(t('audioBadFile'), 'err'); e.target.value = ''; return; }
    if (file.size > AUDIO_MAX_BYTES) { toast(t('audioTooLarge'), 'err'); e.target.value = ''; return; }
    haptic();
    setFile(file, file.name);
  };
  sheet.querySelectorAll('#audio-preset button').forEach(b => b.onclick = () => {
    if (busy) return;
    preset = b.dataset.v; haptic();
    sheet.querySelectorAll('#audio-preset button').forEach(x => x.classList.toggle('on', x === b));
  });
  sheet.querySelector('#audio-record').onclick = async () => {
    const btn = sheet.querySelector('#audio-record');
    if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
    if (busy) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast(t('audioMicDenied'), 'err'); return;
    }
    try {
      recordStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch { toast(t('audioMicDenied'), 'err'); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
      .find(m => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || '';
    const chunks = [];
    recorder = new MediaRecorder(recordStream, mime ? { mimeType: mime } : undefined);
    recorder.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
    recorder.onstop = () => {
      stopRecordingTracks();
      btn.innerHTML = t('audioRecord');
      if (cancelled || !chunks.length) return;
      const type = recorder.mimeType || mime || 'audio/webm';
      const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
      setFile(new Blob(chunks, { type }), `recording.${ext}`);
      hapticOk();
    };
    recordStarted = Date.now();
    recorder.start();
    haptic('medium');
    const paint = () => {
      const sec = Math.floor((Date.now() - recordStarted) / 1000);
      btn.innerHTML = `${t('audioRecording')} ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} · ${t('audioStop')}`;
      if (sec >= AUDIO_MAX_SECONDS && recorder?.state === 'recording') recorder.stop();
    };
    paint();
    recordTimer = setInterval(paint, 500);
  };
  sheet.querySelector('#audio-enhance').onclick = async () => {
    if (busy || !fileBlob) return;
    if (!isAdminUser() && state.user.balance < audioCost()) {
      toast(`🪙 ${t('videoCost')}: ${audioCost()} · ${t('balance')}: ${state.user.balance}`, 'err'); return;
    }
    busy = true; haptic('medium');
    const btn = sheet.querySelector('#audio-enhance');
    const out = sheet.querySelector('#audio-out');
    btn.disabled = true; btn.innerHTML = `<span class="spin"></span> ${t('audioEnhancing')}`;
    out.innerHTML = '';
    let idem = null, charged = false;
    try {
      // Decode first: a bad/too-long file must never be charged.
      const raw = await fileBlob.arrayBuffer();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx || typeof OfflineAudioContext === 'undefined') throw new Error(t('audioDecodeFail'));
      const decodeCtx = new AudioCtx();
      let buffer;
      try { buffer = await decodeCtx.decodeAudioData(raw.slice(0)); }
      catch { throw new Error(t('audioDecodeFail')); }
      finally { decodeCtx.close().catch(() => {}); }
      if (buffer.duration > AUDIO_MAX_SECONDS) throw new Error(t('audioTooLong'));
      idem = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random();
      const charge = await api('/api/audio/enhance', { method: 'POST', body: {
        idempotencyKey: idem, preset, durationSec: Math.round(buffer.duration), fileSize: fileBlob.size } });
      charged = true;
      setBalance(charge.balance);
      const wav = await enhanceAudioBuffer(buffer, preset);
      if (enhancedUrl) URL.revokeObjectURL(enhancedUrl);
      enhancedUrl = URL.createObjectURL(wav);
      const baseName = (fileName.replace(/\.[^.]+$/, '') || 'audio').replace(/[^\w\- ]+/g, '').trim() || 'audio';
      out.innerHTML = `<div class="notice" style="background:rgba(52,211,153,.1);border-color:rgba(52,211,153,.45);color:#a7f3d0">${t('audioSuccess')}</div>
        <label class="fl" style="margin-top:0">${t('audioAfter')}</label>
        <audio class="audio-player" controls preload="metadata" src="${enhancedUrl}"></audio>
        <a class="btn" style="text-decoration:none;margin-top:12px" href="${enhancedUrl}" download="${esc(baseName)}-enhanced.wav">${t('audioDownload')}</a>`;
      out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      hapticOk();
    } catch (e) {
      if (charged && idem) {
        // Processing failed after charging: refund once via the same key.
        try {
          const refund = await api('/api/audio/refund', { method: 'POST', body: { idempotencyKey: idem } });
          setBalance(refund.balance);
          out.innerHTML = `<div class="notice" style="margin:0">⚠️ ${t('audioFailedRefund')}</div>`;
        } catch {
          out.innerHTML = `<div class="notice" style="margin:0">⚠️ ${esc(e.message)}</div>`;
        }
      } else {
        out.innerHTML = `<div class="notice" style="margin:0">⚠️ ${esc(e.message)}</div>`;
      }
      toast(e.message, 'err');
    } finally {
      busy = false;
      if (!cancelled) { btn.disabled = !fileBlob; btn.innerHTML = `${t('audioEnhance')} · ${costLabel(audioCost())}`; }
    }
  };
}
async function viewTools(v) {
  const tools = await loadTools();
  v.innerHTML = `<h1 class="page">${t('toolsTitle')}</h1><p class="sub">${t('toolsSub')}</p>
    ${state.config && !state.config.aiConfigured ? `<div class="notice">⚙️ ${t('setupNeeded')}: AI_API_KEY</div>` : ''}
    ${videoCardHtml()}
    ${audioCardHtml()}
    <div class="tools-grid" style="margin-top:14px">${tools.map(toolCard).join('')}</div>`;
  bindTools(v);
  bindVideoButtons(v);
  bindAudioButtons(v);
}
function openTool(toolId) {
  const tool = state.tools.find(x => x.id === toolId); if (!tool) return;
  const lang0 = state.user.language || 'my';
  let genLang = lang0, save = true, lastOutput = '', busy = false;
  const sheet = openSheet(`
    <h2>${esc(tool.icon)} ${esc(tool.name[lang0] || tool.name.en)}</h2>
    <p class="sub" style="margin-bottom:2px">${esc(tool.desc[lang0] || tool.desc.en)} · ${isAdminUser() ? t('adminFree') : `🪙 ${tool.cost} ${t('perUse')}`}${tool.premium && !isAdminUser() ? ' · ' + t('premium') : ''}</p>
    <label class="fl">${t('inputLabel')}</label>
    <textarea class="ta" id="tool-input" maxlength="4000" placeholder="${esc(t('inputPh'))}"></textarea>
    <label class="fl">${t('langLabel')}</label>
    <div class="seg" id="tool-lang">
      <button data-l="my" class="${genLang==='my'?'on':''}">🇲🇲 မြန်မာ</button>
      <button data-l="en" class="${genLang==='en'?'on':''}">🇬🇧 English</button>
    </div>
    <div class="switch-row"><span>${t('saveHist')}</span><button class="toggle on" id="tool-save" aria-label="save"></button></div>
    <button class="btn" id="tool-gen">${t('generate')} · ${costLabel(tool.cost)}</button>
    <div id="tool-out" style="margin-top:16px"></div>`);
  sheet.querySelectorAll('#tool-lang button').forEach(b => b.onclick = () => {
    genLang = b.dataset.l; haptic();
    sheet.querySelectorAll('#tool-lang button').forEach(x => x.classList.toggle('on', x === b));
  });
  const saveBtn = sheet.querySelector('#tool-save');
  saveBtn.onclick = () => { save = !save; saveBtn.classList.toggle('on', save); haptic(); };
  async function generate() {
    if (busy) return;
    const input = sheet.querySelector('#tool-input').value.trim();
    if (!input) { toast(t('inputLabel') + ' ✍️', 'err'); return; }
    busy = true; haptic('medium');
    const btn = sheet.querySelector('#tool-gen');
    btn.disabled = true; btn.innerHTML = `<span class="spin"></span> ${t('generating')}`;
    sheet.querySelector('#tool-out').innerHTML = `<div class="shimmer"><i style="width:92%"></i><i style="width:78%"></i><i style="width:85%"></i><i style="width:55%"></i></div>`;
    try {
      const r = await api('/api/ai/generate', { method:'POST', body:{
        toolId: tool.id, input, language: genLang, save,
        idempotencyKey: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random() } });
      lastOutput = r.output; state.user.balance = r.balance; renderChrome(); hapticOk();
      sheet.querySelector('#tool-out').innerHTML = `
        <label class="fl">${t('result')} · 🪙 ${state.user.balance}</label>
        <div class="result">${esc(lastOutput)}</div>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn" id="out-copy">${t('copy')}</button>
          <button class="btn ghost" id="out-regen">${t('regen')} · ${costLabel(tool.cost)}</button>
        </div>`;
      sheet.querySelector('#out-copy').onclick = () => copyText(lastOutput);
      sheet.querySelector('#out-regen').onclick = generate;
      sheet.querySelector('#tool-out').scrollIntoView({ behavior:'smooth', block:'nearest' });
    } catch (e) {
      sheet.querySelector('#tool-out').innerHTML = `<div class="notice" style="margin:0">⚠️ ${esc(e.message)}</div>`;
      toast(e.message, 'err');
    } finally {
      busy = false; btn.disabled = false; btn.innerHTML = `${t('generate')} · ${costLabel(tool.cost)}`;
    }
  }
  sheet.querySelector('#tool-gen').onclick = generate;
  setTimeout(() => sheet.querySelector('#tool-input')?.focus(), 350);
}

async function viewWallet(v) {
  const w = await api('/api/wallet'); state.wallet = w;
  state.user.balance = w.balance; renderChrome();
  v.innerHTML = `<div class="stagger">
    <h1 class="page">${t('walletTitle')}</h1><p class="sub">${t('walletSub')}</p>
    <div class="hero">
      <div class="hello">${t('balance')}</div>
      <div class="name" style="font-size:40px;margin-bottom:6px">🪙 ${w.balance}</div>
      <span class="plan-chip ${w.plan.id==='pro'?'pro':''}">${esc(w.plan.name)} PLAN</span>
      <button class="btn" id="claim" style="margin-top:18px;background:rgba(255,255,255,.16);box-shadow:none;border:1px solid rgba(255,255,255,.35)">${t('claimDaily')} (+${w.dailyFreeCredits})</button>
    </div>
    <div class="section-head"><h2>🇲🇲 ${t('payMethods')}</h2></div>
    <div class="card">${(state.config.paymentMethods || []).map(m => `
      <div class="row"><div class="ri" style="background:${PAY_STYLE[m.id]?.[1] || '#555'};color:#fff;font-weight:900">${PAY_STYLE[m.id]?.[0] || '₭'}</div>
        <div class="rt"><b>${esc(m.name)} · ${esc(m.phone)}</b><span>${esc(m.accountName)}</span></div>
        <button class="copy-btn" data-copy-phone="${esc(m.phone)}">📋 ${t('copyPhone')}</button></div>`).join('')}</div>
    <div class="section-head" id="plans-section"><h2>👑 ${t('plans')}</h2></div>
    <div class="plans">${w.plans.map(p => `
      <button class="plan ${p.id==='pro'?'sel':''}" data-buy-plan="${p.id}" ${p.id==='free'?'disabled':''}>
        ${p.id==='pro' ? '<span class="pop">POPULAR</span>' : ''}
        <div class="pname">${esc(p.name)}</div>
        <div class="price">${p.price_mmk ? p.price_mmk.toLocaleString() + ' <small>MMK ' + t('month') + '</small>' : 'FREE'}</div>
        <div style="color:#fde68a;font-weight:850">🪙 ${p.credits} credits</div>
        <ul>${(p.features||[]).map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      </button>`).join('')}</div>
    <div class="section-head"><h2>🪙 ${t('packages')}</h2></div>
    <div class="card">${w.packages.map(pk => `
      <div class="row"><div class="ri">🪙</div>
        <div class="rt"><b>${esc(pk.name)}</b><span>${pk.price_mmk.toLocaleString()} MMK</span></div>
        <button class="btn small" data-buy-pkg="${pk.id}">${t('buy')}</button></div>`).join('')}</div>
    <div class="section-head"><h2>${t('payHistory')}</h2></div>
    <div class="card">${w.payments.length ? w.payments.map(p => `
      <div class="row"><div class="ri">🧾</div>
        <div class="rt"><b>${esc(p.item_id)} · ${p.amount_mmk.toLocaleString()} MMK</b>
        <span>${esc(p.method)} · ${esc(p.transaction_id)} · ${fmtDate(p.created_at)}</span></div>
        <span class="badge ${p.status}">${p.status.toUpperCase()}</span></div>`).join('')
      : `<div class="empty">${t('noTx')}</div>`}</div>
    <div class="section-head"><h2>${t('txHistory')}</h2></div>
    <div class="card">${w.transactions.length ? w.transactions.map(x => `
      <div class="row"><div class="ri">${x.amount >= 0 ? '➕' : '✨'}</div>
        <div class="rt"><b>${esc(x.description || x.type)}</b><span>${fmtDate(x.created_at)} · balance ${x.balance_after}</span></div>
        <span class="amt ${x.amount >= 0 ? 'plus' : 'minus'}">${x.amount >= 0 ? '+' : ''}${x.amount} 🪙</span></div>`).join('')
      : `<div class="empty">${t('noTx')}</div>`}</div>
  </div>`;
  $('#claim').onclick = claimDaily;
  v.querySelectorAll('[data-copy-phone]').forEach(b => b.onclick = () => copyText(b.dataset.copyPhone));
  v.querySelectorAll('[data-buy-plan]').forEach(b => b.onclick = () => {
    const p = w.plans.find(x => x.id === b.dataset.buyPlan);
    openPayment('plan', p.id, `${p.name} Plan`, p.price_mmk);
  });
  v.querySelectorAll('[data-buy-pkg]').forEach(b => b.onclick = () => {
    const pk = w.packages.find(x => x.id === b.dataset.buyPkg);
    openPayment('credits', pk.id, pk.name, pk.price_mmk);
  });
  if (state.pendingScroll) {
    const target = document.getElementById(state.pendingScroll);
    state.pendingScroll = null;
    if (target) setTimeout(() => target.scrollIntoView({ behavior:'smooth', block:'start' }), 120);
  }
}
const PAY_STYLE = { kbzpay:['K','linear-gradient(135deg,#2563eb,#1e40af)'], wavepay:['W','linear-gradient(135deg,#facc15,#f97316)'], ayapay:['A','linear-gradient(135deg,#dc2626,#991b1b)'] };
function openPayment(kind, itemId, title, price) {
  haptic();
  const methods = state.config.paymentMethods;
  let method = methods[0], screenshotData = '';
  const sheet = openSheet(`
    <h2>${t('payTitle')}</h2>
    <p class="sub" style="margin-bottom:4px">${esc(title)} · <b style="color:#fde68a">${price.toLocaleString()} MMK</b></p>
    <label class="fl">${t('payMethod')}</label>
    <div class="pay-methods">${methods.map((m,i) => `
      <button class="pay-m ${i===0?'sel':''}" data-method="${m.id}" aria-pressed="${i===0}"><span class="pay-check">✓</span>
        <span class="dot" style="background:${PAY_STYLE[m.id]?.[1] || '#555'}">${PAY_STYLE[m.id]?.[0] || '₭'}</span>${esc(m.name)}
      </button>`).join('')}</div>
    <div class="pay-detail" id="pay-detail"></div>
    <label class="fl">${t('txnId')}</label>
    <input class="in" id="pay-txn" maxlength="64" placeholder="${esc(t('txnPh'))}" autocomplete="off">
    <label class="fl">${t('amount')}</label>
    <input class="in" id="pay-amount" type="number" inputmode="numeric" value="${price}">
    <label class="fl">${t('screenshot')}</label>
    <label class="upload" id="pay-upload"><span id="pay-upload-label">${t('chooseImg')}</span><input type="file" accept="image/png,image/jpeg,image/webp" hidden id="pay-file"></label>
    <div class="notice" style="margin-top:16px">ℹ️ ${t('payNote')}</div>
    <button class="btn" id="pay-submit">${t('submitPay')}</button>`);
  function renderDetail() {
    sheet.querySelector('#pay-detail').innerHTML = `
      <div class="k">${esc(method.name)} · ${t('phone')}</div>
      <div style="display:flex;align-items:center;gap:12px">
        <div class="phone" style="flex:1">${esc(method.phone)}</div>
        <button class="copy-btn" id="copy-phone">📋 ${t('copyPhone')}</button>
      </div>
      <div class="k" style="margin-top:10px">${t('accName')}</div>
      <div style="display:flex;align-items:center;gap:12px">
        <div class="aname" style="flex:1">${esc(method.accountName)}</div>
        <button class="copy-btn" id="copy-name">📋 ${t('copyPhone')}</button>
      </div>`;
    sheet.querySelector('#copy-phone').onclick = () => copyText(method.phone);
    sheet.querySelector('#copy-name').onclick = () => copyText(method.accountName);
  }
  renderDetail();
  sheet.querySelectorAll('[data-method]').forEach(b => b.onclick = () => {
    method = methods.find(m => m.id === b.dataset.method); haptic();
    sheet.querySelectorAll('[data-method]').forEach(x => { x.classList.toggle('sel', x === b); x.setAttribute('aria-pressed', x === b); });
    renderDetail();
  });
  sheet.querySelector('#pay-file').onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast((state.user?.language || 'my') === 'my' ? 'Screenshot က PNG / JPG / WebP ပဲ ရပါတယ်' : 'Screenshot must be PNG, JPG or WebP', 'err');
      e.target.value = ''; return;
    }
    if (file.size > 5 * 1024 * 1024) { toast('Max 5MB', 'err'); e.target.value = ''; return; }
    const reader = new FileReader();
    reader.onload = () => {
      screenshotData = reader.result;
      // Keep the file input alive so the user can re-choose a screenshot.
      sheet.querySelector('#pay-upload-label').innerHTML = `✅ ${esc(file.name)}<br><img src="${screenshotData}" alt="">`;
    };
    reader.onerror = () => toast('Screenshot ဖတ်လို့ မရပါ။ ထပ်ရွေးပါ။', 'err');
    reader.readAsDataURL(file);
  };
  sheet.querySelector('#pay-submit').onclick = async () => {
    const btn = sheet.querySelector('#pay-submit');
    const transactionId = sheet.querySelector('#pay-txn').value.trim();
    const amountMmk = Number(sheet.querySelector('#pay-amount').value);
    if (transactionId.length < 4 || !(amountMmk > 0)) { toast(t('txnId') + ' + ' + t('amount'), 'err'); return; }
    btn.disabled = true; btn.innerHTML = `<span class="spin"></span> ${t('loading')}`;
    try {
      const r = await api('/api/payments', { method:'POST', body:{ kind, itemId, method: method.id, transactionId, amountMmk, screenshot: screenshotData || undefined } });
      hapticOk(); toast('✅ ' + r.message, 'ok'); closeSheet(); go('wallet');
    } catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.textContent = t('submitPay'); }
  };
}
async function viewReferral(v) {
  const r = await api('/api/referral'); state.referral = r;
  v.innerHTML = `<div class="stagger">
    <h1 class="page">${t('refTitle')}</h1><p class="sub">${t('refSub')}</p>
    <div class="ref-hero">
      <div class="big">🎁</div>
      <div style="font-size:19px;font-weight:900;line-height:1.55">${t('refReward')} <span style="color:#fde68a">🪙 ${r.rewardPerReferral}</span> ${t('refCredits')}</div>
      ${r.link ? `<div class="link-box"><span>${esc(r.link)}</span><button class="copy-btn" id="ref-copy">📋 ${t('copyPhone')}</button></div>`
               : `<div class="notice" style="margin-top:14px;text-align:left">⚙️ ${t('setupNeeded')}: BOT_USERNAME</div>`}
      <button class="btn" id="ref-invite" style="margin-top:14px" ${r.link ? '' : 'disabled'}>${t('inviteBtn')}</button>
    </div>
    <div class="hero-grid" style="margin-top:14px">
      <div class="stat" style="background:var(--card);border:1px solid var(--border)"><div class="v">${r.totalInvited}</div><div class="k" style="color:var(--muted)">${t('invited')}</div></div>
      <div class="stat" style="background:var(--card);border:1px solid var(--border)"><div class="v">${r.successful}</div><div class="k" style="color:var(--muted)">${t('successful')}</div></div>
      <div class="stat" style="background:var(--card);border:1px solid var(--border)"><div class="v">🪙 ${r.earnedCredits}</div><div class="k" style="color:var(--muted)">${t('earned')}</div></div>
    </div>
    <div class="section-head"><h2>${t('refHistory')}</h2></div>
    <div class="card">${r.history.length ? r.history.map(h => `
      <div class="row"><div class="ri">👤</div>
        <div class="rt"><b>${esc(h.first_name || h.username || 'Friend')}</b><span>${fmtDate(h.created_at)}</span></div>
        <span class="amt plus">+${h.credits || 0} 🪙</span></div>`).join('')
      : `<div class="empty"><span class="ei">📨</span>${t('noTx')}</div>`}</div>
  </div>`;
  if (r.link) {
    $('#ref-copy').onclick = () => copyText(r.link);
    $('#ref-invite').onclick = () => {
      haptic();
      const text = encodeURIComponent('MYANMAR AI HUB — Premium AI Tools 🇲🇲✨');
      const share = `https://t.me/share/url?url=${encodeURIComponent(r.link)}&text=${text}`;
      if (tg?.openTelegramLink) tg.openTelegramLink(share); else window.open(share, '_blank', 'noopener');
    };
  }
}

function aboutHelpHtml() {
  const my = (state.user.language || 'my') === 'my';
  const methods = (state.config?.paymentMethods || []).map(m =>
    `<div class="kv"><span>${esc(m.name)}</span><b>${esc(m.phone)}<br><small style="color:var(--muted)">${esc(m.accountName)}</small></b></div>`).join('');
  const faq = my ? [
    ['MYANMAR AI HUB ဆိုတာ ဘာလဲ?', 'မြန်မာလုပ်ငန်းရှင်နဲ့ content creator တွေအတွက် Facebook Caption, TikTok Script, Marketing စတဲ့ AI Tool ၁၀ မျိုး ပါတဲ့ Premium Telegram Mini App ပါ။ မြန်မာ / English နှစ်မျိုးလုံး သုံးလို့ရပါတယ်။'],
    ['Credits ဆိုတာ ဘာလဲ? ဘယ်လို အလုပ်လုပ်လဲ?', 'AI tool တစ်ခါ သုံးတိုင်း tool အလိုက် credits ဖြတ်ပါတယ်။ Generate အောင်မြင်မှသာ ဖြတ်တာမို့ error ဖြစ်ရင် credits မကုန်ပါဘူး။ နေ့တိုင်း Daily Free Credits ကိုလည်း Wallet ထဲက အခမဲ့ ရယူနိုင်ပါတယ်။'],
    ['Credits / Plan ဘယ်လို ဝယ်ရမလဲ?', 'Wallet ထဲက Plan (သို့) Credit Package ကို ရွေးပြီး KBZPay / WavePay / AYA Pay တစ်ခုခုနဲ့ ငွေလွှဲပါ။ ပြီးရင် Transaction ID နဲ့ screenshot (ရှိရင်) တင်သွင်းပါ။ Admin က စစ်ဆေးအတည်ပြုပြီးမှ credits / plan ကို ထည့်ပေးပါမယ် — အလိုအလျောက် မဝင်ပါဘူး၊ ခဏစောင့်ပေးပါ။'],
    ['Referral က ဘယ်လို အလုပ်လုပ်လဲ?', 'Referral tab က သင့်ရဲ့ link ကို သူငယ်ချင်းတွေဆီ ပို့ပါ။ သူငယ်ချင်းက အဲဒီ link ကနေ ဝင်လာရင် သင့်ဆီ bonus credits အလိုအလျောက် ဝင်ပါမယ်။'],
    ['အကူအညီ လိုရင် ဘယ်လို ဆက်သွယ်ရမလဲ?', 'Payment အတည်ပြုတာ ကြာနေရင် (သို့) ပြဿနာတစ်ခုခု ရှိရင် ဒီ Bot ကနေတစ်ဆင့် Admin ကို ဆက်သွယ်ပါ။ Transaction ID ကို ပြောပြရင် ပိုမြန်ပါမယ်။'],
  ] : [
    ['What is MYANMAR AI HUB?', 'A premium Telegram Mini App with 10 AI tools for Myanmar businesses and content creators — Facebook captions, TikTok scripts, marketing and more, in Myanmar or English.'],
    ['What are credits and how do they work?', 'Each AI generation costs credits depending on the tool, and credits are only deducted after a successful generation. You can also claim Daily Free Credits in Wallet every day.'],
    ['How do I buy credits or a plan?', 'Pick a plan or credit package in Wallet, transfer via KBZPay, WavePay or AYA Pay, then submit your Transaction ID (and screenshot if you have one). An admin verifies manually before credits/plan are added, so please allow a little time.'],
    ['How does referral work?', 'Share your link from the Referral tab. When a friend joins through it, bonus credits are added to your balance automatically.'],
    ['How do I get support?', 'If a payment approval is taking long or something is wrong, contact the admin through this bot. Sharing your Transaction ID helps us check faster.'],
  ];
  return `<div class="section-head"><h2>${t('aboutHelp')}</h2></div>
    <div class="card pad">
      <div style="text-align:center;padding:6px 0 14px">
        <div style="font-size:34px">✦</div>
        <div style="font-size:18px;font-weight:900">MYANMAR <span style="color:#a78bfa">AI HUB</span></div>
        <div style="color:var(--muted);font-size:13px;margin-top:3px">${t('version')} ${esc(state.config?.appVersion || '1.0.0')}</div>
        ${creatorCredit()}
      </div>
      ${faq.map(([q, a]) => `<details class="faq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
      <button class="btn" data-open-feedback style="margin-top:14px">${t('feedbackBtn')}</button>
      <label class="fl">${t('payMethods')}</label>
      ${methods}
    </div>`;
}

async function viewProfile(v) {
  const [me, hist] = await Promise.all([api('/api/me'), api('/api/history'), loadTools().catch(() => [])]);
  state.user = me.user; renderChrome();
  const u = me.user;
  v.innerHTML = `<div class="stagger">
    <h1 class="page">${t('profileTitle')}</h1><p class="sub"></p>
    <div class="card pad" style="display:flex;gap:15px;align-items:center">
      <div class="avatar" style="width:64px;height:64px;font-size:27px">${safePhoto(u.photoUrl) ? `<img src="${esc(safePhoto(u.photoUrl))}" alt="">` : esc((u.firstName||'M')[0])}</div>
      <div style="flex:1;min-width:0">
        <div style="font-size:19px;font-weight:900">${esc(u.firstName || '')} ${esc(u.lastName || '')}</div>
        <div style="color:var(--muted);font-size:13.5px">${u.username ? '@' + esc(u.username) : ''}</div>
        <span class="plan-chip ${u.plan.id==='pro'?'pro':''}" style="margin-top:8px">${esc(u.plan.name)} PLAN · 🪙 ${u.balance}</span>
      </div>
    </div>
    <div class="section-head"><h2>⚙️ ${t('settings')}</h2></div>
    <div class="card pad">
      <label class="fl" style="margin-top:0">${t('language')}</label>
      <div class="seg" id="lang-seg">
        <button data-l="my" class="${u.language==='my'?'on':''}">🇲🇲 မြန်မာ</button>
        <button data-l="en" class="${u.language==='en'?'on':''}">🇬🇧 English</button>
      </div>
      <div style="margin-top:12px">
        <div class="kv"><span>${t('telegramId')}</span><b>${esc(u.telegramId)}</b></div>
        <div class="kv"><span>${t('plan')}</span><b>${esc(u.plan.name)}</b></div>
        <div class="kv" style="border:none"><span>${t('credits')}</span><b>🪙 ${u.balance}</b></div>
      </div>
    </div>
    ${u.isAdmin ? `<button class="btn" id="open-admin" style="margin-top:16px">${t('admin')}</button>` : ''}
    ${feedbackCardHtml()}
    ${aboutHelpHtml()}
    <div class="section-head"><h2>🕘 ${t('myHistory')}</h2></div>
    <div class="card">${hist.history.length ? hist.history.map(h => `
      <div class="row"><div class="ri">${esc(state.tools.find(x => x.id === h.tool_id)?.icon || '✨')}</div>
        <div class="rt"><b>${esc(h.input.slice(0, 60))}</b><span>${fmtDate(h.created_at)} · -${h.credits_used} 🪙</span></div>
        <button class="copy-btn" data-copy-hist="${h.id}">📋</button></div>`).join('')
      : `<div class="empty"><span class="ei">🌟</span>${t('noHistory')}</div>`}</div>
    ${creatorCredit()}
  </div>`;
  v.querySelectorAll('#lang-seg button').forEach(b => b.onclick = async () => {
    haptic();
    try {
      const r = await api('/api/me/language', { method:'POST', body:{ language: b.dataset.l } });
      state.user = r.user; render();
    } catch (e) { toast(e.message, 'err'); }
  });
  v.querySelectorAll('[data-copy-hist]').forEach(b => b.onclick = () => {
    const h = hist.history.find(x => x.id == b.dataset.copyHist);
    if (h) copyText(h.output);
  });
  bindFeedbackButtons(v);
  const adminBtn = $('#open-admin');
  if (adminBtn) adminBtn.onclick = openAdmin;
}

// ---------- admin ----------
async function openAdmin() {
  haptic();
  const sheet = openSheet(`<h2>${t('admin')}</h2><p class="sub">${t('loading')}</p><div class="shimmer"><i></i><i style="width:70%"></i><i style="width:85%"></i></div>`);
  try {
    const [stats, statistics, payments, users, feedbackData] = await Promise.all([
      api('/api/admin/stats'), api('/api/admin/statistics'), api('/api/admin/payments'), api('/api/admin/users'),
      api('/api/admin/feedback')]);
    const fbSummary = feedbackData.summary || { total: 0, unread: 0, averageRating: null, byRating: {} };
    const fbCatLabel = id => (FEEDBACK_CATS.find(c => c[0] === id) || [id, id])[1];
    const fbStars = n => n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '—';
    const st = statistics;
    const statCard = (v, k) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`;
    const chartMax = Math.max(1, ...st.dailySeries.flatMap(d => [d.new_users, d.generations]));
    const barH = n => n > 0 ? Math.max(6, Math.round(n / chartMax * 100)) : 2;
    const toolName = id => { const tool = stats.tools.find(x => x.id === id); return tool ? `${esc(tool.icon)} ${esc(tool.name.en)}` : esc(id); };
    sheet.innerHTML = `<div class="grab"></div><h2>${t('admin')}</h2><p class="sub">MYANMAR AI HUB</p>
      <div class="admin-grid">
        <div class="stat"><div class="v">${stats.totalUsers}</div><div class="k">Total users</div></div>
        <div class="stat"><div class="v">${stats.activeToday}</div><div class="k">Active today</div></div>
        <div class="stat"><div class="v">${stats.totalGenerations}</div><div class="k">AI generations</div></div>
        <div class="stat"><div class="v">🪙 ${stats.creditsInCirculation}</div><div class="k">Credits in circulation</div></div>
        <div class="stat"><div class="v">${stats.pendingPayments}</div><div class="k">Pending payments</div></div>
        <div class="stat"><div class="v">${stats.approvedRevenueMmk.toLocaleString()}</div><div class="k">Approved revenue (MMK)</div></div>
      </div>
      <div class="section-head"><h2>📣 Broadcast (အသိပေးစာ ပို့ရန်)</h2></div>
      <div class="card pad broadcast-box">
        <p class="sub" style="margin-bottom:10px">User အားလုံး (<b style="color:#fde68a">${st.broadcastRecipients}</b> ယောက်) ဆီ Bot ကနေ message ပို့ပါမယ်။</p>
        <textarea class="ta" id="broadcast-msg" maxlength="4000" placeholder="ဥပမာ — 🎉 Promotion အသစ်! ဒီနေ့ PRO plan ဝယ်ရင် credits ပိုရပါမယ်…"></textarea>
        <div class="char-count"><span id="broadcast-count">0</span> / 4000</div>
        <button class="btn" id="broadcast-send">📣 Broadcast ပို့မယ်</button>
        <div id="broadcast-result"></div>
      </div>
      <div class="section-head"><h2>💬 Feedback (အကြံပြုချက်များ)</h2></div>
      <div class="admin-grid">
        ${statCard(fbSummary.averageRating === null ? '—' : '⭐ ' + fbSummary.averageRating, 'Average rating (ပျမ်းမျှ)')}
        ${statCard(fbSummary.total, '💬 Total feedback')}
        ${statCard(fbSummary.unread, '🔴 Unread (မဖတ်ရသေး)')}
        ${statCard([5,4,3,2,1].map(n => `${n}★:${fbSummary.byRating?.[n] || 0}`).join(' '), 'Rating breakdown')}
      </div>
      <div class="card" style="margin-top:11px">${feedbackData.feedback.length ? feedbackData.feedback.map(f => `
        <div class="row fb-item ${f.status === 'new' ? 'unread' : ''}" style="align-items:flex-start">
          <div class="ri">💬</div>
          <div class="rt"><b><span class="fb-stars-sm">${fbStars(f.rating)}</span> ${esc(fbCatLabel(f.category))}</b>
          <span>${esc([f.first_name, f.last_name].filter(Boolean).join(' ') || 'User')}${f.username ? ' @' + esc(f.username) : ''} · ID ${esc(f.telegram_id)}<br>${fmtDate(f.created_at)}</span>
          ${f.message ? `<span class="fb-msg">${esc(f.message)}</span>` : ''}
          ${f.status === 'new' ? `<div style="margin-top:9px"><button class="btn small ghost" data-fb-read="${f.id}">✓ Mark as read (ဖတ်ပြီးပြီ)</button></div>` : ''}
          </div>
          <span class="badge ${f.status === 'new' ? 'pending' : 'approved'}">${f.status === 'new' ? 'NEW' : 'READ'}</span></div>`).join('')
        : '<div class="empty"><span class="ei">💬</span>Feedback မရှိသေးပါ</div>'}</div>
      <div class="section-head"><h2>📊 Statistics (စာရင်းအင်း)</h2></div>
      <div class="admin-grid">
        ${statCard(st.totalUsers, '👥 Total users (စုစုပေါင်း)')}
        ${statCard(st.newUsersToday, '🆕 New today (ဒီနေ့ အသစ်)')}
        ${statCard(st.newUsers7d, '📅 New 7 days')}
        ${statCard(st.newUsers30d, '📅 New 30 days')}
        ${statCard(st.activeUsers7d, '🔥 Active users (7d)')}
        ${statCard(st.totalGenerations, '🤖 Total generations')}
        ${statCard(st.generationsToday, '✨ Generations today')}
        ${statCard('🪙 ' + st.creditsIssued.toLocaleString(), '➕ Credits issued (ထုတ်ပေးပြီး)')}
        ${statCard('🪙 ' + st.creditsSpent.toLocaleString(), '➖ Credits spent (သုံးပြီး)')}
        ${statCard('🪙 ' + st.creditsInCirculation.toLocaleString(), '💰 Credits in circulation')}
        ${statCard(st.referralCount, '🎁 Referrals')}
        ${statCard('🪙 ' + st.referralRewardsIssued.toLocaleString(), '🎁 Referral rewards issued')}
      </div>
      <div class="card pad" style="margin-top:11px">
        <div class="kv"><span>🧾 Payments pending / approved / rejected</span><b>${st.payments.pending} / ${st.payments.approved} / ${st.payments.rejected}</b></div>
        <div class="kv"><span>💵 Approved revenue (စုစုပေါင်း)</span><b>${st.payments.approvedRevenueMmk.toLocaleString()} MMK</b></div>
        <div class="kv"><span>💵 Revenue last 30 days</span><b>${st.payments.approvedRevenue30dMmk.toLocaleString()} MMK</b></div>
        ${st.subscriptionsByPlan.map(s => `<div class="kv"><span>👑 ${esc(s.name)} subscribers</span><b>${s.users}</b></div>`).join('')}
        <div class="kv" style="border:none"><span>📣 Broadcast recipients</span><b>${st.broadcastRecipients}</b></div>
      </div>
      <div class="section-head"><h2>🏆 Top AI Tools</h2></div>
      <div class="card">${st.topTools.length ? st.topTools.map((x, i) => `
        <div class="row"><div class="ri">${['🥇','🥈','🥉','4️⃣','5️⃣'][i] || '✨'}</div>
          <div class="rt"><b>${toolName(x.tool_id)}</b><span>${x.generations} generations</span></div></div>`).join('')
        : '<div class="empty">No generations yet</div>'}</div>
      <div class="section-head"><h2>📈 Last 14 Days</h2></div>
      <div class="card pad">
        <div class="chart-legend"><span><i class="dot-u"></i>New users</span><span><i class="dot-g"></i>Generations</span></div>
        <div class="chart">${st.dailySeries.map(d => `
          <div class="chart-day" title="${d.date}: ${d.new_users} users, ${d.generations} generations">
            <div class="bars">
              <i class="bar bar-u" style="height:${barH(d.new_users)}%"></i>
              <i class="bar bar-g" style="height:${barH(d.generations)}%"></i>
            </div>
            <span>${d.date.slice(5)}</span>
          </div>`).join('')}</div>
      </div>
      <div class="section-head"><h2>🧾 Payment Requests</h2></div>
      <div class="card">${payments.payments.length ? payments.payments.map(p => `
        <div class="row" style="align-items:flex-start"><div class="ri">🧾</div>
          <div class="rt"><b>#${p.id} ${esc(p.item_id)} · ${p.amount_mmk.toLocaleString()} MMK</b>
          <span>${esc(p.first_name || '')} (${esc(p.telegram_id)})<br>${esc(p.method)} · Txn: ${esc(p.transaction_id)}<br>${fmtDate(p.created_at)}</span>
          ${p.status === 'pending' ? `<div class="btn-row" style="margin-top:10px">
            <button class="btn small" data-approve="${p.id}">✅ Approve</button>
            <button class="btn small danger" data-reject="${p.id}">Reject</button>
            ${p.screenshot_path ? `<button class="btn small ghost" data-shot="${p.id}">📸</button>` : ''}
          </div>` : ''}</div>
          <span class="badge ${p.status}">${p.status.toUpperCase()}</span></div>`).join('')
        : '<div class="empty">No payments</div>'}</div>
      <div class="section-head"><h2>👥 Users</h2></div>
      <input class="in" id="admin-q" placeholder="Search name / username / Telegram ID">
      <div class="card" id="admin-users" style="margin-top:10px"></div>
      <div class="section-head"><h2>⚙️ Settings</h2></div>
      <div class="card pad">
        <label class="fl" style="margin-top:0">Daily free credits</label>
        <input class="in" id="set-daily" type="number" value="${stats.settings.dailyFreeCredits}">
        <label class="fl">Referral reward credits</label>
        <input class="in" id="set-ref" type="number" value="${stats.settings.referralRewardCredits}">
        <label class="fl">Welcome credits</label>
        <input class="in" id="set-welcome" type="number" value="${stats.settings.welcomeCredits}">
        <label class="fl">Plans (price MMK / credits)</label>
        ${stats.plans.map(p => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
          <b style="width:64px">${esc(p.name)}</b>
          <input class="in" data-plan-price="${p.id}" type="number" value="${p.price_mmk}">
          <input class="in" data-plan-credits="${p.id}" type="number" value="${p.credits}"></div>`).join('')}
        <label class="fl">Credit packages (price MMK / credits)</label>
        ${stats.packages.map(p => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
          <b style="width:64px;font-size:12px">${esc(p.name)}</b>
          <input class="in" data-pkg-price="${p.id}" type="number" value="${p.price_mmk}">
          <input class="in" data-pkg-credits="${p.id}" type="number" value="${p.credits}"></div>`).join('')}
        <label class="fl">AI Tools (on/off · cost · premium)</label>
        ${stats.tools.map(tool => `<div class="switch-row" style="padding:9px 0">
          <span>${esc(tool.icon)} ${esc(tool.name.en)}</span>
          <span style="display:flex;gap:7px;align-items:center">
            <input class="in" style="width:64px;padding:8px" type="number" data-tool-cost="${tool.id}" value="${tool.cost}">
            <button class="toggle ${tool.enabled ? 'on' : ''}" data-tool-on="${tool.id}" title="enabled"></button>
            <button class="toggle ${tool.premium ? 'on' : ''}" data-tool-premium="${tool.id}" title="premium"></button>
          </span></div>`).join('')}
        <button class="btn" id="admin-save" style="margin-top:16px">💾 Save Settings</button>
      </div>`;
    const renderUsers = list => {
      sheet.querySelector('#admin-users').innerHTML = list.length ? list.map(u => `
        <div class="row" style="align-items:flex-start"><div class="ri">${u.is_banned ? '🚫' : '👤'}</div>
          <div class="rt"><b>${esc(u.first_name || '')} ${u.username ? '@' + esc(u.username) : ''}</b>
          <span>ID ${esc(u.telegram_id)} · 🪙 ${u.balance}</span>
          <div style="display:flex;gap:7px;margin-top:9px;flex-wrap:wrap">
            <button class="btn small ghost" data-u-credits="${u.id}">± Credits</button>
            <button class="btn small ghost" data-u-plan="${u.id}">Plan</button>
            <button class="btn small ${u.is_banned ? '' : 'danger'}" data-u-ban="${u.id}" data-banned="${u.is_banned}">${u.is_banned ? 'Unban' : 'Ban'}</button>
          </div></div></div>`).join('') : '<div class="empty">No users</div>';
      sheet.querySelectorAll('[data-u-credits]').forEach(b => b.onclick = async () => {
        const amount = prompt('Credits amount (use - to deduct):'); if (!amount) return;
        if (!Number.isFinite(Number(amount)) || Number(amount) === 0) { toast('Enter a non-zero number', 'err'); return; }
        try { await api(`/api/admin/users/${b.dataset.uCredits}/credits`, { method:'POST', body:{ amount:Number(amount) } }); toast('✅ Done', 'ok'); openAdmin(); }
        catch (e) { toast(e.message, 'err'); }
      });
      sheet.querySelectorAll('[data-u-plan]').forEach(b => b.onclick = async () => {
        const planId = prompt('Plan: free / basic / pro'); if (!planId) return;
        try { await api(`/api/admin/users/${b.dataset.uPlan}/plan`, { method:'POST', body:{ planId: planId.trim().toLowerCase() } }); toast('✅ Done', 'ok'); }
        catch (e) { toast(e.message, 'err'); }
      });
      sheet.querySelectorAll('[data-u-ban]').forEach(b => b.onclick = async () => {
        try { await api(`/api/admin/users/${b.dataset.uBan}/${b.dataset.banned === '1' ? 'unban' : 'ban'}`, { method:'POST', body:{} }); openAdmin(); }
        catch (e) { toast(e.message, 'err'); }
      });
    };
    const bcMsg = sheet.querySelector('#broadcast-msg');
    const bcCount = sheet.querySelector('#broadcast-count');
    bcMsg.oninput = () => { bcCount.textContent = bcMsg.value.length; };
    sheet.querySelector('#broadcast-send').onclick = async () => {
      const message = bcMsg.value.trim();
      if (!message) { toast('📣 Broadcast စာသား အရင် ရိုက်ထည့်ပါ', 'err'); return; }
      if (!(await confirmDialog(`User ${st.broadcastRecipients} ယောက်လုံးဆီ ဒီ message ပို့မှာ သေချာလား?\n\n${message.slice(0, 200)}`))) return;
      const btn = sheet.querySelector('#broadcast-send');
      const result = sheet.querySelector('#broadcast-result');
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span> ပို့နေပါတယ်…';
      result.innerHTML = '';
      try {
        const r = await api('/api/admin/broadcast', { method:'POST', body:{ message } });
        hapticOk();
        result.innerHTML = `<div class="notice" style="margin:14px 0 0;background:rgba(52,211,153,.1);border-color:rgba(52,211,153,.45);color:#a7f3d0">
          ✅ ပို့ပြီးပါပြီ — အောင်မြင် <b>${r.sent}</b> / ${r.total} ယောက်${r.failed ? ` · မရောက် ${r.failed} ယောက် (bot block လုပ်ထားသူများ ဖြစ်နိုင်ပါတယ်)` : ''}</div>`;
        toast(`📣 Broadcast: ${r.sent}/${r.total} sent`, 'ok');
        bcMsg.value = ''; bcCount.textContent = '0';
      } catch (e) {
        result.innerHTML = `<div class="notice" style="margin:14px 0 0">⚠️ ${esc(e.message)}</div>`;
        toast(e.message, 'err');
      } finally {
        btn.disabled = false; btn.textContent = '📣 Broadcast ပို့မယ်';
      }
    };
    renderUsers(users.users);
    let qTimer;
    sheet.querySelector('#admin-q').oninput = e => {
      clearTimeout(qTimer);
      qTimer = setTimeout(async () => {
        try { renderUsers((await api('/api/admin/users?q=' + encodeURIComponent(e.target.value))).users); }
        catch (err) { toast(err.message, 'err'); }
      }, 300);
    };
    sheet.querySelectorAll('[data-fb-read]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await api(`/api/admin/feedback/${b.dataset.fbRead}/read`, { method:'POST', body:{} }); hapticOk(); toast('✅ Read', 'ok'); openAdmin(); }
      catch (e) { toast(e.message, 'err'); b.disabled = false; }
    });
    sheet.querySelectorAll('[data-approve],[data-reject]').forEach(b => b.onclick = async () => {
      const action = b.dataset.approve ? 'approve' : 'reject';
      const id = b.dataset.approve || b.dataset.reject;
      if (!(await confirmDialog(`${action} payment #${id}?`))) return;
      try { await api(`/api/admin/payments/${id}/${action}`, { method:'POST', body:{} }); hapticOk(); toast('✅ ' + action + 'd', 'ok'); openAdmin(); }
      catch (e) { toast(e.message, 'err'); }
    });
    sheet.querySelectorAll('[data-shot]').forEach(b => b.onclick = async () => {
      try {
        toast('📸 Loading…');
        const data = await api(`/api/admin/payments/${b.dataset.shot}/screenshot?format=json`);
        if (!data.dataUrl) throw new Error('No screenshot');
        // Overlay with data URL: blob:/window.open are unreliable in Telegram WebView.
        const ov = document.createElement('div');
        ov.className = 'shot-overlay';
        ov.innerHTML = `<img src="${data.dataUrl}" alt="Payment screenshot"><button class="btn" style="margin-top:14px">${t('close')}</button>`;
        ov.onclick = () => ov.remove();
        document.body.appendChild(ov);
      } catch (e) { toast(e.message, 'err'); }
    });
    sheet.querySelectorAll('.toggle[data-tool-on],.toggle[data-tool-premium]').forEach(b => b.onclick = () => { b.classList.toggle('on'); haptic(); });
    sheet.querySelector('#admin-save').onclick = async () => {
      const val = sel => sheet.querySelector(sel)?.value;
      try {
        await api('/api/admin/settings', { method:'POST', body:{
          dailyFreeCredits:Number(val('#set-daily')), referralRewardCredits:Number(val('#set-ref')), welcomeCredits:Number(val('#set-welcome')),
          plans: stats.plans.map(p => ({ id:p.id, price_mmk:Number(val(`[data-plan-price="${p.id}"]`)), credits:Number(val(`[data-plan-credits="${p.id}"]`)), duration_days:p.duration_days })),
          packages: stats.packages.map(p => ({ id:p.id, price_mmk:Number(val(`[data-pkg-price="${p.id}"]`)), credits:Number(val(`[data-pkg-credits="${p.id}"]`)) })),
          tools: stats.tools.map(tool => ({ id:tool.id,
            cost:Number(val(`[data-tool-cost="${tool.id}"]`)),
            enabled: sheet.querySelector(`[data-tool-on="${tool.id}"]`).classList.contains('on'),
            premium: sheet.querySelector(`[data-tool-premium="${tool.id}"]`).classList.contains('on') })),
        }});
        state.tools = []; hapticOk(); toast('✅ Saved', 'ok');
      } catch (e) { toast(e.message, 'err'); }
    };
  } catch (e) {
    sheet.innerHTML = `<div class="grab"></div><div class="empty"><span class="ei">⚠️</span>${esc(e.message)}</div>`;
  }
}

// ---------- boot ----------
function showGate(title, sub, extra = '') {
  $('#splash').classList.add('gone');
  $('#app').classList.remove('hidden');
  $('#topbar').innerHTML = '';
  $('#bottomnav').innerHTML = '';
  $('#view').innerHTML = `<div style="padding-top:16dvh" class="stagger">
    <div class="hero" style="text-align:center;padding:36px 24px">
      <div style="font-size:58px">✦</div>
      <div class="name" style="font-size:24px">MYANMAR AI HUB</div>
      <p style="color:#c7d2fe;line-height:1.75;margin:0 0 18px"><b style="color:#fff">${esc(title)}</b><br>${esc(sub)}</p>
      ${extra}
      <div class="creator-credit" style="margin-top:20px">✨ Creator by HTET MYET AUNG</div>
    </div></div>`;
}
async function boot() {
  try {
    state.config = await api('/api/config');
    const initData = tg?.initData || '';
    const startParam = tg?.initDataUnsafe?.start_param || new URLSearchParams(location.search).get('startapp') || '';
    let authBody = null;
    if (initData) authBody = { initData, startParam };
    else if (state.config.devAuth) {
      let dev = null; try { dev = JSON.parse(store.get('mah_dev_user') || 'null'); } catch { dev = null; }
      if (!dev) {
        dev = { id: Math.floor(100000 + Math.random() * 900000), first_name: 'Dev User', username: 'devuser', language_code: 'my' };
        store.set('mah_dev_user', JSON.stringify(dev));
      }
      authBody = { devUser: dev, startParam };
    }
    if (!authBody) {
      const bot = state.config.botUsername;
      showGate(t('openTelegram'), t('openTelegramSub'),
        bot ? `<a class="btn" style="text-decoration:none" href="https://t.me/${esc(bot)}">📨 @${esc(bot)}</a>` : '');
      return;
    }
    const auth = await api('/api/auth/telegram', { method:'POST', body: authBody });
    state.token = auth.token; store.set('mah_token', auth.token);
    state.user = auth.user;
    document.documentElement.lang = auth.user.language || 'my';
    $('#splash').classList.add('gone');
    $('#app').classList.remove('hidden');
    state.view = initialView();
    await render();
    if (state.pendingFeedback) { state.pendingFeedback = false; openFeedback(); }
  } catch (e) {
    showGate(t('setupNeeded'), e.message,
      `<button class="btn" onclick="location.reload()">🔄 ${(state.user?.language || 'my') === 'my' ? 'ထပ်စမ်းမယ်' : 'Try again'}</button>`);
  }
}
boot();
