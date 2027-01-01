'use strict';
const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); try { tg.setHeaderColor('#05070d'); tg.setBackgroundColor('#05070d'); } catch {} }
const haptic = (type = 'light') => { try { tg?.HapticFeedback?.impactOccurred(type); } catch {} };
const hapticOk = () => { try { tg?.HapticFeedback?.notificationOccurred('success'); } catch {} };
// ❄️ December winter snowfall (seasonal, auto-off outside December).
// Set SNOW_ENABLED=false to disable entirely; ?snow=1 forces a preview.
const SNOW_ENABLED = true;
function initSnow() {
  try {
    if (!SNOW_ENABLED) return;
    const forced = new URLSearchParams(location.search).get('snow') === '1';
    if (!forced && new Date().getMonth() !== 11) return; // December only
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'snow-canvas'; canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let W = 0, H = 0, flakes = [], raf = 0, running = false;
    const makeFlakes = () => {
      const count = Math.max(35, Math.min(90, Math.round(W / 9)));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        r: 0.8 + Math.random() * 2.2,          // radius px
        vy: 0.35 + Math.random() * 0.85,       // fall speed
        sway: Math.random() * Math.PI * 2,     // sway phase
        swaySpeed: 0.004 + Math.random() * 0.01,
        alpha: 0.35 + Math.random() * 0.55,
      }));
    };
    const resize = () => {
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeFlakes();
    };
    const tick = () => {
      if (!running) return;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff';
      for (const f of flakes) {
        f.sway += f.swaySpeed;
        f.y += f.vy;
        f.x += Math.sin(f.sway) * 0.35;
        if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
        if (f.x > W + 4) f.x = -4; else if (f.x < -4) f.x = W + 4;
        ctx.globalAlpha = f.alpha;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    };
    const start = () => { if (!running && !document.hidden) { running = true; raf = requestAnimationFrame(tick); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    resize(); start();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  } catch {}
}
initSnow();
// Mini Ads controller. SDK script is deferred for fast first paint, so
// init lazily: try now, again on window load (starts panel auto ads),
// and on demand before showing a rewarded ad.
let miniAd = null;
function initMiniAd() {
  if (!miniAd) {
    try {
      if (tg?.initData && window.MiniAds) miniAd = window.MiniAds.init({ blockId: 'mb-a54f70cf5c', botId: '8817350774' });
    } catch {}
  }
  return miniAd;
}
initMiniAd();
window.addEventListener('load', initMiniAd);
let watchingAd = false, sessionGenCount = 0;
async function watchAd(btn) {
  if (watchingAd) return;
  if (!initMiniAd()) { toast(t('adError'), 'err'); return; }
  watchingAd = true; haptic();
  if (btn) btn.disabled = true;
  try {
    const r = await miniAd.show();
    if (r && r.done === true) {
      const res = await api('/api/wallet/ad-reward', { method:'POST', body:{
        idempotencyKey: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random() } });
      state.user.balance = res.balance; hapticOk();
      toast(`📺 ${t('adDone')} · +${res.claimed} credits`, 'ok'); render();
    }
  } catch (r) {
    const st = r && r.state;
    toast(st === 'no_fill' ? t('adNoFill') : st === 'busy' ? t('adBusy') : (r && r.message) || t('adError'), 'err');
  } finally { watchingAd = false; if (btn) btn.disabled = false; }
}
const watchAdCardHtml = () => `
  <button class="feedback-card fb-watch" data-watch-ad>
    <span class="fb-icon">📺</span>
    <span class="fb-text"><b>${t('watchAd')}</b><small>${t('watchAdSub')}</small></span>
    <span class="arrow">›</span>
  </button>`;
function bindWatchAdButtons(root) {
  root.querySelectorAll('[data-watch-ad]').forEach(b => b.onclick = () => watchAd(b));
}
// TADS rewarded fullscreen widget (#14800). The +3 credits reward is granted
// ONLY by the signed server webhook (/tads-reward) — the browser callbacks
// below are UI-only (toast + balance refresh) because they can be faked.
let tadsControllerPromise = null, watchingTadsAd = false;
function initTadsController() {
  if (tadsControllerPromise) return tadsControllerPromise;
  if (!window.tads?.ads?.init) return Promise.resolve(null);
  try {
    tadsControllerPromise = window.tads.ads.init({
      placement: 14800,
      type: 'FULLSCREEN_REWARDED',
      onShowReward: () => {
        hapticOk();
        toast(`🎁 ${t('adDone')} · +3 credits`, 'ok');
        // Webhook grants the reward server-side; refresh balance shortly after.
        setTimeout(async () => {
          try {
            const me = await api('/api/me');
            state.me = me; state.user = me.user; renderChrome();
            if (state.view === 'home' || state.view === 'wallet') render();
          } catch {}
        }, 2000);
      },
      onAdsNotFound: () => { toast(t('adNoFill'), 'err'); },
    }).catch(() => { tadsControllerPromise = null; return null; });
  } catch { tadsControllerPromise = null; return Promise.resolve(null); }
  return tadsControllerPromise;
}
async function watchTadsAd(btn) {
  if (watchingTadsAd) return;
  watchingTadsAd = true; haptic();
  if (btn) btn.disabled = true;
  try {
    const controller = await initTadsController();
    if (!controller?.showAd) { toast(t('adError'), 'err'); return; }
    await controller.showAd();
  } catch {
    toast(t('adError'), 'err');
  } finally { watchingTadsAd = false; if (btn) btn.disabled = false; }
}
const tadsAdCardHtml = () => `
  <button class="feedback-card fb-tads" data-tads-ad>
    <span class="fb-icon">🎁</span>
    <span class="fb-text"><b>${t('tadsWatchAd')}</b><small>${t('watchAdSub')}</small></span>
    <span class="arrow">›</span>
  </button>`;
function bindTadsAdButtons(root) {
  root.querySelectorAll('[data-tads-ad]').forEach(b => b.onclick = () => watchTadsAd(b));
}
// Adsterra Smartlink (owner's sponsored deals link). No callback exists for
// Smartlinks, so this NEVER grants credits — it is a plain external ad link,
// kept clearly separate from the MiniAds Watch Ad reward flow above.
const SPONSORED_DEALS_URL = 'https://full-measure.org/4/90b63f6b594c090730ebeb45d617950a';
const sponsoredCardHtml = () => `
  <button class="feedback-card fb-deals" data-sponsored-deals>
    <span class="fb-icon">🛍️</span>
    <span class="fb-text"><b>${t('sponsored')}</b><small>${t('sponsoredSub')}</small></span>
    <span class="arrow">›</span>
  </button>`;
function bindSponsoredButtons(root) {
  root.querySelectorAll('[data-sponsored-deals]').forEach(b => b.onclick = () => {
    haptic();
    if (tg?.openLink) tg.openLink(SPONSORED_DEALS_URL);
    else window.open(SPONSORED_DEALS_URL, '_blank', 'noopener');
  });
}
const contactCardHtml = () => `
  <button class="feedback-card fb-contact" data-contact-admin>
    <span class="fb-icon">👤</span>
    <span class="fb-text"><b>${t('contactAdmin')}</b><small>${t('contactAdminSub')}</small></span>
    <span class="arrow">›</span>
  </button>`;
function bindContactButtons(root) {
  root.querySelectorAll('[data-contact-admin]').forEach(b => b.onclick = () => {
    haptic();
    if (tg?.openTelegramLink) tg.openTelegramLink('https://t.me/player00h');
    else window.open('https://t.me/player00h', '_blank', 'noopener');
  });
}
function shareToTelegram(text, url) {
  haptic();
  const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  if (tg?.openTelegramLink) tg.openTelegramLink(share); else window.open(share, '_blank', 'noopener');
}
const botLink = () => state.config?.botUsername ? `https://t.me/${state.config.botUsername}` : 'https://t.me/myanmar_ai_hub_bot';

const I18N = {
  my: { home:'ပင်မ', tools:'AI Tools', referral:'ဖိတ်ခေါ်', wallet:'Wallet', profile:'Profile',
    hello:'မင်္ဂလာပါ 👋', credits:'AI Credits', todayGen:'ဒီနေ့ Generate', todayUsed:'ဒီနေ့ သုံးပြီး',
    featured:'⭐ Featured AI Tools', seeAll:'အားလုံးကြည့်ရန်', recent:'🕘 Recent Activity',
    noRecent:'ဒီမှာ မကြာသေးခင်က လုပ်ဆောင်ချက်တွေ ပြပါမယ်။ ပထမဆုံး AI tool တစ်ခုကို စမ်းကြည့်ပါ။',
    daily:'Daily Credits', dailySub:'နေ့တိုင်း အခမဲ့ ရယူပါ',
    watchAd:'ကြော်ငြာကြည့်ပြီး Credits ယူပါ', watchAdSub:'ကြော်ငြာတစ်ခု အဆုံးထိကြည့်ရင် +3 Credits (တစ်နေ့ အများဆုံး 15)',
    tadsWatchAd:'TADS ကြော်ငြာကြည့်ပြီး +3 credits ယူပါ',
    sponsored:'🔥 ဒီနေ့အတွက် အထူး Deals', sponsoredSub:'ကြော်ငြာ link ဖြစ်ပါတယ် (credit မရပါ)',
    adNoFill:'အခုချိန် ကြော်ငြာ မရှိသေးပါ။ နောက်မှ ပြန်စမ်းပါ။', adBusy:'ကြော်ငြာ ဖွင့်နေပါတယ်၊ ခဏစောင့်ပါ။',
    adError:'ကြော်ငြာ ဖွင့်မရပါ။ Telegram ထဲကနေ ပြန်ဖွင့်ပြီး စမ်းပါ။', adDone:'ကြော်ငြာကြည့်ပြီးပါပြီ', watchAdGet:'📺 ကြော်ငြာကြည့်ပြီး +3 ယူပါ', notEnough:'Credits မလောက်ပါ', shareResult:'📤 Share', invite:'သူငယ်ချင်းဖိတ်ရန်', topup:'Credits ဖြည့်ရန်', history:'History',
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
    videoSubNoAudio:'စာသားကနေ video အတိုလေး ဖန်တီးပါ — 16:9 အချိုးအစား၊ အသံမပါပါ',
    videoClodNote:'ℹ️ လက်ရှိ provider က 16:9 (1280×704) ပဲ ရပါတယ်၊ အသံမပါပါ။ တစ်နေ့ ထုတ်နိုင်တဲ့ အရေအတွက် အကန့်အသတ် ရှိပါတယ်။',
    videoPrompt:'Video အကြောင်းအရာ ရိုက်ထည့်ပါ', videoPromptPh:'ဥပမာ — ရန်ကုန်မြို့ ညနေခင်း၊ လက်ဖက်ရည်ဆိုင်ရှေ့မှာ လူငယ်တွေ ရယ်မောနေကြတယ်၊ cinematic camera movement…',
    ratio:'အချိုးအစား', duration:'ကြာချိန်', resolution:'Resolution', seconds:'စက္ကန့်',
    videoCost:'ကုန်ကျမယ့် Credits', videoGenerate:'🎬 Video ထုတ်မယ်', videoGenerating:'Video ဖန်တီးနေပါတယ်…',
    videoQueued:'⏳ တန်းစီနေပါတယ်… အလိုအလျောက် ထပ်ကြိုးစားနေပါတယ်၊ ခဏစောင့်ပါ', videoRunning:'🎬 Video ထုတ်နေပါတယ်… ခဏစောင့်ပါ',
    videoSuccess:'✅ Video ရပြီ!', videoFailed:'❌ Video ထုတ်မရပါ။ Credits ပြန်အမ်းပြီးပါပြီ။',
    videoSetup:'🚧 AI Video မကြာမီ လာမယ်', videoSetupSub:'Video provider setup မပြီးသေးပါ။ အခုချိန်မှာ Credits လုံးဝ မဖြတ်ပါ။',
    videoMaintenance:'🛠 Video feature ကို ပြင်ဆင်နေပါသည်',
    videoMaintenanceSub:'ပြင်ဆင်ပြီးရင် ပြန်ဖွင့်ပေးပါမယ်။ ပြင်ဆင်နေစဉ်အတွင်း Credits လုံးဝ မဖြတ်ပါ။',
    videoMaintenanceAdmin:'🛡️ Admin test mode — ပြင်ဆင်နေစဉ် စမ်းသပ်ဖို့ Video ထုတ်နိုင်ပါတယ်',
    maintenance:'🛠 App ကို ပြင်ဆင်နေပါသည် (Maintenance)',
    maintenanceSub:'ခဏစောင့်ပြီး ပြန်လာခဲ့ပါ။ ပြင်ဆင်နေစဉ်အတွင်း Generate / Payment လုပ်လို့ မရသေးပါ၊ Credits လုံးဝ မဖြတ်ပါ။',
    maintenanceAdmin:'🛡️ Admin test mode — ပြင်ဆင်နေစဉ် စမ်းသပ်သုံးနိုင်ပါတယ်',
    videoAdminTest:'Admin test mode',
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
    audioNote:'မှတ်ချက် — အသံဖိုင်ကို သင့်ဖုန်း browser ထဲမှာပဲ process လုပ်တာပါ၊ server ပေါ် မတင်ပါဘူး။ RNNoise AI denoise + EQ + compressor သုံးထားပါတယ်။ ဆူညံသံ အရမ်းများရင် အကန့်အသတ် ရှိနိုင်ပါတယ်။',
    audioTooLarge:'ဖိုင်က 25MB ထက် ကြီးနေပါတယ်။', audioTooLong:'အသံဖိုင်က ၅ မိနစ်ထက် ရှည်နေပါတယ်။ Credits မဖြတ်ပါ။',
    audioBadFile:'MP3 / WAV / M4A / OGG / WebM audio ဖိုင်ပဲ ရွေးပေးပါ။',
    audioDecodeFail:'ဒီဖိုင်ကို ဖွင့်မရပါ။ တခြား audio ဖိုင် စမ်းကြည့်ပါ။ Credits မဖြတ်ပါ။',
    audioFailedRefund:'❌ အသံ ပြင်မရပါ။ Credits ပြန်အမ်းပြီးပါပြီ။',
    audioMicDenied:'Mic သုံးခွင့် မရပါ။ Telegram / browser settings မှာ microphone permission ဖွင့်ပြီး ထပ်စမ်းပါ၊ ဒါမှမဟုတ် audio ဖိုင် upload လုပ်ပါ။',
    heroTitle:'Unlock the AI tools', heroSub:'AI tool ၁၀ မျိုး — Caption, Script, Marketing ကို မြန်မာလို လွယ်ကူစွာ ဖန်တီးပါ',
    tryNow:'စမ်းသုံးကြည့်မယ်', popular:'လူကြိုက်များ AI Tools', viewAll:'အားလုံးကြည့်ရန်',
    freeCredits:'🎁 အခမဲ့ Credits ရယူရန်', contactAdmin:'👤 Admin ကို ဆက်သွယ်ရန်',
    contactAdminSub:'@player00h — အကူအညီ လိုရင် message ပို့ပါ',
    catCaption:'Caption', catScript:'Script', catMarketing:'Marketing', catTranslator:'ဘာသာပြန်', catIdeas:'Ideas',
    toolsHeadline:'Experience AI the Myanmar Way', allTools:'AI Tools အားလုံး (10)',
    videoShort:'AI Video', audioShort:'AI Audio Enhancer' },
  en: { home:'Home', tools:'AI Tools', referral:'Referral', wallet:'Wallet', profile:'Profile',
    hello:'Welcome back 👋', credits:'AI Credits', todayGen:'Generated today', todayUsed:'Credits used today',
    featured:'⭐ Featured AI Tools', seeAll:'See all', recent:'🕘 Recent Activity',
    noRecent:'Your recent activity will appear here. Try your first AI tool.',
    daily:'Daily Credits', dailySub:'Claim free every day',
    watchAd:'Watch ad, earn Credits', watchAdSub:'Watch one ad to the end for +3 Credits (max 15/day)',
    tadsWatchAd:'Watch TADS ad for +3 credits',
    sponsored:"🔥 Today's Special Deals", sponsoredSub:'Sponsored link (no credits)',
    adNoFill:'No ad right now. Try again later.', adBusy:'An ad is already open, please wait.',
    adError:'Ad could not be shown. Reopen inside Telegram and try again.', adDone:'Ad watched', watchAdGet:'📺 Watch ad for +3', notEnough:'Not enough credits', shareResult:'📤 Share', invite:'Invite friends', topup:'Top up credits', history:'History',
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
    videoSubNoAudio:'Create a short video from text — 16:9 only, no audio',
    videoClodNote:'ℹ️ Current provider supports 16:9 (1280×704) only, with no audio. Daily generations are limited.',
    videoPrompt:'Describe your video', videoPromptPh:'e.g. Yangon at sunset, young friends laughing outside a tea shop, cinematic camera movement…',
    ratio:'Aspect ratio', duration:'Duration', resolution:'Resolution', seconds:'seconds',
    videoCost:'Credits cost', videoGenerate:'🎬 Generate Video', videoGenerating:'Creating your video…',
    videoQueued:'⏳ Waiting in queue… auto-retrying, please wait', videoRunning:'🎬 Generating video… please wait',
    videoSuccess:'✅ Your video is ready!', videoFailed:'❌ Video failed. Your credits were refunded.',
    videoSetup:'🚧 AI Video coming soon', videoSetupSub:'Video provider setup is not finished yet. No credits will be charged right now.',
    videoMaintenance:'🛠 AI Video is under maintenance',
    videoMaintenanceSub:'It will reopen when fixed. No credits are deducted during maintenance.',
    videoMaintenanceAdmin:'🛡️ Admin test mode — you can still generate to verify the fix',
    maintenance:'🛠 The app is under maintenance',
    maintenanceSub:'Please come back shortly. Generation and payments are paused; no credits are deducted.',
    maintenanceAdmin:'🛡️ Admin test mode — you can still test during maintenance',
    videoAdminTest:'Admin test mode',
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
    audioNote:'Note — your audio is processed inside your phone browser only and never uploaded to the server. It uses RNNoise AI denoise + EQ + compressor, so very noisy recordings have limits.',
    audioTooLarge:'File is larger than 25MB.', audioTooLong:'Audio is longer than 5 minutes. No credits were charged.',
    audioBadFile:'Please choose an MP3 / WAV / M4A / OGG / WebM audio file.',
    audioDecodeFail:'Could not decode this file. Try another audio file. No credits were charged.',
    audioFailedRefund:'❌ Audio enhancement failed. Your credits were refunded.',
    audioMicDenied:'Microphone access was denied. Enable microphone permission in Telegram / browser settings and try again, or upload an audio file.',
    heroTitle:'Unlock the AI tools', heroSub:'All-in-one AI tools — captions, scripts & marketing, easy in Burmese',
    tryNow:'Try Now', popular:'Popular AI tools', viewAll:'View All',
    freeCredits:'🎁 Earn free credits', contactAdmin:'👤 Contact Admin',
    contactAdminSub:'@player00h — message us for help',
    catCaption:'Caption', catScript:'Script', catMarketing:'Marketing', catTranslator:'Translator', catIdeas:'Ideas',
    toolsHeadline:'Experience AI the Myanmar Way', allTools:'All AI tools (10)',
    videoShort:'AI Video', audioShort:'AI Audio Enhancer' },
};
const TOOL_COLORS = [
  ['#3b82f6','#1d4ed8','rgba(59,130,246,.45)'],['#f472b6','#db2777','rgba(244,114,182,.4)'],
  ['#f59e0b','#ea580c','rgba(245,158,11,.42)'],['#10b981','#047857','rgba(16,185,129,.4)'],
  ['#facc15','#f97316','rgba(250,204,21,.38)'],['#ef4444','#be123c','rgba(239,68,68,.4)'],
  ['#06b6d4','#2563eb','rgba(6,182,212,.42)'],['#38bdf8','#0369a1','rgba(56,189,248,.42)'],
  ['#22c55e','#15803d','rgba(34,197,94,.4)'],['#2dd4bf','#0f766e','rgba(45,212,191,.4)'],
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
// Whole-app maintenance flag from /api/config (MAINTENANCE_MODE=on).
const appMaintenance = () => Boolean(state.config?.maintenance);
const maintenanceNoticeHtml = () => appMaintenance()
  ? `<div class="notice" style="margin:0 0 14px"><b>${t('maintenance')}</b><br>${t('maintenanceSub')}${isAdminUser() ? `<br>${t('maintenanceAdmin')}` : ''}</div>`
  : '';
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
  if (!r.ok) { const e = new Error(data.error || ('Error ' + r.status)); e.status = r.status; e.code = data.code; e.data = data; throw e; }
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
    <div class="tool-top"><div class="ti">${esc(tool.icon)}</div>
    <div style="flex:1;min-width:0"><h3>${esc(tool.name[lang] || tool.name.en)}</h3>
    <p>${esc(tool.desc[lang] || tool.desc.en)}</p></div></div>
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
  const lang = state.user.language || 'my';
  const byId = id => tools.find(x => x.id === id);
  const scriptTool = byId('tiktok-script') || tools[0];
  const cats = [['fb-caption','catCaption'],['tiktok-script','catScript'],['marketing','catMarketing'],
    ['translator','catTranslator'],['content-ideas','catIdeas']].filter(([id]) => byId(id));
  v.innerHTML = `<div class="stagger">
    ${maintenanceNoticeHtml()}
    <div class="home-hero">
      <div class="float-cards" aria-hidden="true">
        <span class="float-card fc-a">✍️</span><span class="float-card fc-b">🎬</span>
        <span class="float-card fc-c">🌐</span><span class="float-card fc-d">💡</span>
      </div>
      <div class="hello">${t('hello')} ${esc(u.firstName || 'Friend')}${u.lastName ? ' ' + esc(u.lastName) : ''}</div>
      <h1>${t('heroTitle')}</h1>
      <p class="hero-sub">${t('heroSub')}</p>
      <button class="try-now" id="hero-try">${t('tryNow')} ›</button>
      <div class="hero-chips">
        <span class="plan-chip ${u.plan.id==='pro'?'pro':''}">${u.plan.id==='pro'?'👑':u.plan.id==='basic'?'⭐':'🌱'} ${esc(u.plan.name)} PLAN</span>
        <button class="credit-chip" id="hero-credits" aria-label="${t('credits')}">🪙 ${u.balance}</button>
      </div>
    </div>
    <div class="feature-mosaic">
      <button class="feat feat-big" data-open-video>
        <span class="feat-badge">${videoMaintenance() ? '🛠' : t('premium')}</span>
        <span class="play">${videoMaintenance() ? '🛠' : '▶'}</span>
        <b>${t('videoShort')}</b>
        <small>${videoMaintenance() ? t('videoMaintenance') : videoSubText()}</small>
      </button>
      <div class="feat-col">
        <button class="feat feat-audio" data-open-audio>
          <span class="feat-icon">🎙️</span>
          <b>${t('audioShort')}</b>
          <small>${t('audioSub')}</small>
        </button>
        ${scriptTool ? `<button class="feat feat-tool" data-tool="${scriptTool.id}">
          <span class="feat-icon">${esc(scriptTool.icon)}</span>
          <b>${esc(scriptTool.name[lang] || scriptTool.name.en)}</b>
          <small>${esc(scriptTool.desc[lang] || scriptTool.desc.en)}</small>
        </button>` : ''}
      </div>
    </div>
    <div class="cat-row">${cats.map(([id, key]) =>
      `<button class="cat-item" data-tool="${id}"><span class="ci">${esc(byId(id).icon)}</span>${t(key)}</button>`).join('')}</div>
    <div class="section-head"><h2>${t('popular')}</h2><button id="see-all">${t('viewAll')}</button></div>
    <div class="tools-grid">${tools.slice(0,4).map(toolCard).join('')}</div>
    <div class="stats-row" style="margin-top:18px">
      <div class="stat"><div class="v">🪙 ${u.balance}</div><div class="k">${t('credits')}</div></div>
      <div class="stat"><div class="v">${me.today.generations}</div><div class="k">${t('todayGen')}</div></div>
      <div class="stat"><div class="v">${me.today.creditsUsed}</div><div class="k">${t('todayUsed')}</div></div>
    </div>
    <div class="quick">
      <button id="q-daily"><span class="qi qi-a">🎁</span>${t('daily')}</button>
      <button id="q-tools"><span class="qi qi-b">🤖</span>${t('tools')}</button>
      <button id="q-invite"><span class="qi qi-c">📨</span>${t('referral')}</button>
      <button id="q-topup"><span class="qi qi-d">💳</span>${t('wallet')}</button>
    </div>
    <div class="section-head"><h2>${t('freeCredits')}</h2></div>
    ${watchAdCardHtml()}
    ${tadsAdCardHtml()}
    ${sponsoredCardHtml()}
    ${feedbackCardHtml()}
    <div class="section-head"><h2>${t('recent')}</h2></div>
    <div class="card">${me.recent.length ? me.recent.map(r => {
      const tool = tools.find(x => x.id === r.tool_id);
      return `<div class="row"><div class="ri">${esc(tool?.icon || '✨')}</div>
        <div class="rt"><b>${esc(tool?.name[state.user.language] || r.tool_id)}</b><span>${esc(r.input)}…</span></div>
        <span class="amt minus">-${r.credits_used} 🪙</span></div>`;
    }).join('') : `<div class="empty"><span class="ei">🌟</span>${t('noRecent')}</div>`}</div>
    ${contactCardHtml()}
    ${creatorCredit()}
  </div>`;
  bindTools(v);
  bindWatchAdButtons(v);
  bindTadsAdButtons(v);
  bindSponsoredButtons(v);
  bindFeedbackButtons(v);
  bindVideoButtons(v);
  bindAudioButtons(v);
  bindContactButtons(v);
  $('#hero-try').onclick = () => go('tools');
  $('#hero-credits').onclick = () => go('wallet');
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
// ---------- AI Video (CLōD primary, Agnes, MiniMax fallback) ----------
// Resolution/ratio options and pricing come from /api/config
// (provider-dependent: CLōD = 720P + 16:9 only + no audio,
// Agnes = 720P only, MiniMax = 480P/768P); these are offline fallbacks.
const VIDEO_CREDITS_PER_SEC = { '480P': 10, '720P': 10, '768P': 16 };
const videoResolutions = () => {
  const fromConfig = state.config?.videoResolutions;
  return Array.isArray(fromConfig) && fromConfig.length ? fromConfig : ['720P'];
};
const videoMinCost = () => Math.min(...videoResolutions().map(r =>
  (state.config?.videoCreditsPerSec?.[r] || VIDEO_CREDITS_PER_SEC[r] || 10) * 5));
// Maintenance flag from /api/config (server default ON). Non-admins see
// the notice and cannot generate; admins can still test-generate.
const videoMaintenance = () => Boolean(state.config?.videoMaintenance);
const videoProviderName = () => state.config?.videoProvider || null;
const videoRatios = () => {
  const fromConfig = state.config?.videoRatios;
  return Array.isArray(fromConfig) && fromConfig.length ? fromConfig : ['9:16', '16:9', '1:1'];
};
const videoHasAudio = () => state.config?.videoHasAudio !== false;
const videoSubText = () => (videoHasAudio() ? t('videoSub') : t('videoSubNoAudio'));
const videoCardHtml = () => `
  <button class="video-card" data-open-video>
    <span class="vc-icon">${videoMaintenance() ? '🛠' : '🎬'}</span>
    <span class="vc-text"><b>${t('videoTitle')} <span class="premium-tag">${t('premium')}</span></b>
    <small>${videoMaintenance() ? t('videoMaintenance') : videoSubText()}</small></span>
    <span class="cost">${videoMaintenance() && !isAdminUser() ? '🛠' : isAdminUser() ? t('adminFree') : `🪙 ${videoMinCost()}+ ${t('videoFrom')}`}</span><span class="arrow">›</span>
  </button>`;
function bindVideoButtons(root) {
  root.querySelectorAll('[data-open-video]').forEach(b => b.onclick = () => { haptic(); openVideoTool(); });
}
const safeVideoUrl = u => (/^https?:\/\//i.test(u || '') ? u : '');
function openVideoTool() {
  const configured = Boolean(state.config?.videoConfigured);
  const maintenance = videoMaintenance();
  const admin = isAdminUser();
  // During maintenance only admins may generate (live-test the fix);
  // everyone else sees the notice with the generate action disabled.
  const canGenerate = configured && (!maintenance || admin);
  const resolutions = videoResolutions();
  const ratios = videoRatios();
  let ratio = ratios.includes('9:16') ? '9:16' : ratios[0], duration = 5, busy = false, cancelled = false;
  let resolution = resolutions.includes('768P') ? '768P' : resolutions[resolutions.length - 1];
  const cost = () => isAdminUser() ? 0 : (state.config?.videoCreditsPerSec?.[resolution] || VIDEO_CREDITS_PER_SEC[resolution]) * duration;
  const sheet = openSheet(`
    <h2>${t('videoTitle')} <span class="premium-tag">${t('premium')}</span></h2>
    <p class="sub" style="margin-bottom:2px">${videoSubText()}</p>
    ${videoProviderName() === 'clod' ? `<div class="notice" style="margin-top:12px">${t('videoClodNote')}</div>` : ''}
    ${maintenance ? `<div class="notice" style="margin-top:12px"><b>${t('videoMaintenance')}</b><br>${t('videoMaintenanceSub')}${admin && configured ? `<br>${t('videoMaintenanceAdmin')}` : ''}</div>`
      : configured ? '' : `<div class="notice" style="margin-top:12px"><b>${t('videoSetup')}</b><br>${t('videoSetupSub')}</div>`}
    <label class="fl">${t('videoPrompt')}</label>
    <textarea class="ta" id="video-prompt" maxlength="2000" placeholder="${esc(t('videoPromptPh'))}" ${canGenerate ? '' : 'disabled'}></textarea>
    <label class="fl">${t('ratio')}</label>
    <div class="seg" id="video-ratio">
      ${ratios.map(r => `<button data-v="${r}" class="${r===ratio?'on':''}" ${canGenerate ? '' : 'disabled'}>${r}</button>`).join('')}
    </div>
    <label class="fl">${t('duration')}</label>
    <div class="seg" id="video-duration">
      ${[5].map(d => `<button data-v="${d}" class="${d===duration?'on':''}" ${canGenerate ? '' : 'disabled'}>${d} ${t('seconds')}</button>`).join('')}
    </div>
    <label class="fl">${t('resolution')}</label>
    <div class="seg" id="video-resolution">
      ${resolutions.map(r => `<button data-v="${esc(r)}" class="${r===resolution?'on':''}" ${canGenerate ? '' : 'disabled'}>${esc(r)}</button>`).join('')}
    </div>
    <div class="kv" style="margin-top:14px"><span>${t('balance')}</span><b>🪙 <span id="video-balance">${state.user.balance}</span></b></div>
    <div class="kv"><span>${t('videoCost')}</span><b style="color:#fde68a"><span id="video-cost">${costLabel(cost())}</span></b></div>
    <button class="btn" id="video-gen" style="margin-top:16px" ${canGenerate ? '' : 'disabled'}>${maintenance && !admin ? t('videoMaintenance') : configured ? `${t('videoGenerate')} · ${maintenance && admin ? t('videoAdminTest') : costLabel(cost())}` : t('videoSetup')}</button>
    <div id="video-out" style="margin-top:16px"></div>
    <div class="section-head"><h2>${t('recentVideos')}</h2></div>
    <div class="card" id="video-recent"><div class="empty">${t('loading')}</div></div>`);
  sheetCleanup = () => { cancelled = true; };
  const paintCost = () => {
    sheet.querySelector('#video-cost').textContent = costLabel(cost());
    if (canGenerate && !busy) sheet.querySelector('#video-gen').innerHTML =
      `${t('videoGenerate')} · ${maintenance && admin ? t('videoAdminTest') : costLabel(cost())}`;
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
    for (let attempt = 0; attempt < 140 && !cancelled; attempt++) {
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
    if (busy || !canGenerate) return;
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
      if (!cancelled) { btn.disabled = !canGenerate; paintCost(); }
    }
  };
  loadRecent();
}
// ---------- AI Audio Enhancer (RNNoise WASM + browser DSP, no upload) ----------
// Neural denoise: RNNoise (BSD-3-Clause) compiled to WebAssembly, embedded base64
// in this file (134KB, from @katana-video/web-denoise, MIT; see
// /THIRD_PARTY_NOTICES.md). Runs entirely on the phone; if the WASM fails to
// load, falls back to the DSP chain (noise gate + EQ + compressor +
// normalization). The audio file never leaves the phone; the server only
// charges/refunds credits.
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
  light:    { hp: 70,  mud: 0,    presence: 2.5, deess: -1.5, compThr: -18, compRatio: 2.5, makeup: 1.15, gateThrDb: -42, gateFloor: 0.45, rnWet: 0.6 },
  balanced: { hp: 85,  mud: -1.5, presence: 4,   deess: -2.5, compThr: -20, compRatio: 3.5, makeup: 1.35, gateThrDb: -38, gateFloor: 0.25, rnWet: 0.85 },
  strong:   { hp: 100, mud: -3,   presence: 5.5, deess: -3.5, compThr: -24, compRatio: 5,   makeup: 1.6,  gateThrDb: -34, gateFloor: 0.08, rnWet: 1 },
};
// --- RNNoise neural denoise (48kHz mono, 480-sample hops) ---
// RNNoise WASM embedded as base64 (deploy pipeline is text-only).
const RNNOISE_WASM_B64 =
  'AGFzbQEAAAABaBJgAX8AYAN/f38AYAABf2AAAGADf39/AX1gAXwBfGABfwF/YAN/fn8Bf2ACf38AYAR/f39/AGAFf39/f38AYAN/f38BfGAAAXxgAnx8AXxg' +
  'Anx/AX9gA3x8fwF8YAJ8fwF8YAJ/fwF/AikBFndhc2lfc25hcHNob3RfcHJldmlldzEOY2xvY2tfdGltZV9nZXQABwMeHQMCAAQDCAkBCgEBCwECBAAMDQ4P' +
  'BRAFBgARBgACBAUBcAECAgUGAQGAAoACBggBfwFBgPUJCwe9AQwGbWVtb3J5AgAEZnJlZQAZBm1hbGxvYwAYCHJuX2JlbmNoAAwKcm5fZGVub2lzZQANCXJu' +
  'X2NyZWF0ZQAOCnJuX3Byb2Nlc3MADwpybl9kZXN0cm95ABAZX19pbmRpcmVjdF9mdW5jdGlvbl90YWJsZQEAC19pbml0aWFsaXplAAEZX2Vtc2NyaXB0ZW5f' +
  'c3RhY2tfcmVzdG9yZQAcHGVtc2NyaXB0ZW5fc3RhY2tfZ2V0X2N1cnJlbnQAHQkHAQBBAQsBAQwBBwq1zwIdAwABC0sBAX9BAUG8kAEQGiIAQZgQNgKskAEg' +
  'AEEEQaAQKAIAEBo2ArCQASAAQQRBqBAoAgAQGjYCtJABIABBBEGwECgCABAaNgK4kAEgAAshACAAKAKwkAEQGSAAKAK0kAEQGSAAKAK4kAEQGSAAEBkLzH4F' +
  'EX8Lext9CHwCfiMAQeCtAmsiAyQAIANBEGpBAEGED/wLACADQYCAgPwDNgIQIANBADYCDCAAKgLQjwEhHyAAKgLMjwEhIQNAIAAgAiAEQQJ0IgVqKgIAIiC7' +
  'IjsgICAhkiIjuyI6RAAAAGA73++/oqC2IiA4AtCPASAAIDpEAAAAQJPv/z+iIDsgO6ChIB+7oLYiITgCzI8BIAUgA0GQEmoiBmogIzgCACAgIR8gBEEBaiIE' +
  'QeADRw0ACyADQZAhaiAAQYAP/AoAACADQZAwaiAGQYAP/AoAACAAIAZBgA/8CgAAEAVBACEEA0AgBEECdCIFIANBkCFqaiICIAX9AAL80gUiFCAC/QAEAP3m' +
  'Af0LBABBACAEa0ECdCADakGAP2oiAiAUIBT9DQwNDg8ICQoLBAUGBwABAgMgAv0ABAD95gH9CwQAIARBBGoiBEHgA0cNAAsQBUEAIQQDQCADQeDxAWoiBiAE' +
  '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' +
  'IANBkN0AaiAHQQV0aiEKIAZBAnQiCLMhIiADQeCXAWoiBiACQQJ0aiIJKgIAIR8gBEECdCAGaiIHKgIAISFBACEEA0AgBLMgIpUiIyAKIARBA3RqIgYqAgQi' +
  'ICAglCAGKgIAIiAgIJSSIiCUIB+SIR9DAACAPyAjkyAglCAhkiEhIARBAWoiBCAIRw0ACyAHICE4AgAgCSAfOAIACyACQRVHDQALIAMgAyoC4JcBIh8gH5I4' +
  'AuCXASADIAMqArSYASIfIB+SOAK0mAFBACECIANBwLkBakEAQaQL/AsAIAMgAyoCgBK7IAMqArCYAbtEOoww4o55RT6go5+2OALQlwEgAyAD/V0DsBH9XyAD' +
  '/V0D4JcB/V/9DDqMMOKOeUU+Ooww4o55RT798AH98wH97wEiFP0hALb9EyAU/SEBtv0gASADQbARakEIcv1dAwD9XyADQeCXAWpBCHL9XQMA/V/9DDqMMOKO' +
  'eUU+Ooww4o55RT798AH98wH97wEiFP0hALb9IAIgFP0hAbb9IAP9CwSAlwEgAyADQcARav1dAwD9XyADQfCXAWr9XQMA/V/9DDqMMOKOeUU+Ooww4o55RT79' +
  '8AH98wH97wEiFP0hALb9EyAU/SEBtv0gASADQcgRav1dAwD9XyADQfiXAWr9XQMA/V/9DDqMMOKOeUU+Ooww4o55RT798AH98wH97wEiFP0hALb9IAIgFP0h' +
  'Abb9IAP9CwSQlwEgAyADQdARav1dAwD9XyADQYCYAWr9XQMA/V/9DDqMMOKOeUU+Ooww4o55RT798AH98wH97wEiFP0hALb9EyAU/SEBtv0gASADQdgRav1d' +
  'AwD9XyADQYiYAWr9XQMA/V/9DDqMMOKOeUU+Ooww4o55RT798AH98wH97wEiFP0hALb9IAIgFP0hAbb9IAP9CwSglwEgAyADQeARav1dAwD9XyADQZCYAWr9' +
  'XQMA/V/9DDqMMOKOeUU+Ooww4o55RT798AH98wH97wEiFP0hALb9EyAU/SEBtv0gASADQegRav1dAwD9XyADQZiYAWr9XQMA/V/9DDqMMOKOeUU+Ooww4o55' +
  'RT798AH98wH97wEiFP0hALb9IAIgFP0hAbb9IAP9CwSwlwEgAyADQfARav1dAwD9XyADQaCYAWr9XQMA/V/9DDqMMOKOeUU+Ooww4o55RT798AH98wH97wEi' +
  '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' +
  'fz+b/38/m/9/P5v/fz+s/38/rP9/P73/fz+9/38/vf9/P87/fz/O/38/zv9/P87/fz/O/38/3v9/P97/fz/e/38/3v9/P97/fz/e/38/7/9/P+//fz/v/38/' +
  '7/9/P+//fz/v/38/7/9/P+//fz/v/38/7/9/P+//fz/v/38/7/9/PwAAgD8AAIA/AACAPwAAgD8AAIA/AACAPwAAgD8AAIA/AACAPwAAgD8AAIA/UAgAAHAI' +
  'AAAqAAAAGAAAAAAAAABgDAAAsAwAAHATAAAYAAAAGAAAAAIAAAAwGgAAwBoAAGBNAABaAAAAMAAAAAIAAABgaAAAgGkAAMDpAAByAAAAYAAAAAIAAADAVQEA' +
  '4FUBAGAAAAAWAAAAAQAAACBeAQAwXgEAGAAAAAEAAAABAAAAGAAAAJQHAAAYAAAAqAcAADAAAADABwAAYAAAANgHAAAWAAAA8AcAAAEAAAAECABB0BALhpsF' +
  'Jvp/f3/VgU5/BX97f3+AtIIcf33if6fsAAAAAAAAAAD2AP0B+PoD8wEA/fn7/Qb/+gD6/P/+AQH5AhUK++wYFyUI/iH6Fg3+MggNAfEe9h4AAwUbAQT9KTgj' +
  '/jHzCw3+0QXwxPFN7xr9DusT++3zAAoOCR/z1/YEFhLQ+vY+/e7yDBrkAw4Z8+0GBST9v/QAH/n3ZfwaEBH09A7c/QXxFQIe/Sb8AfoH+Q4m6uL9+QPZuoIZ' +
  'Il696t9T0YoERiEZPoC0io8x9Jzujt8rID0o95YCJJzY+xS1Pc33fuXMBejrgo70D2r+SYMyDYgjIwTDHYQGy7uDQKcklZn5G3lFTd0jX4PPYdPV6Rfkv4oC' +
  'CIIbn1wFN1IRx40lCJbSKf4V1Ai3xtkiWaFfi3jGH3sB4JOSPIjVtgVbGhVyUq2CexbwvRmtLjDeh4TB3fcfUnsG/XVd/vPcfJD6mvvf8Sy7genY3qtEU/8o' +
  'CFR2xsmae8nyhSzB8hUjEBiC844jFNw992EiE+CTTJhjiS2DzeT4u/h906NxZ9euNAd+ANhoN8YRhKPGCNMBOIVs0elzfxG883Su1C1DiJvxg3iPEdC3fsCq' +
  'iu1w/77lwnmqxjJZ2rVfkQyPArwCoodb+wBPK/nuTyPaLwHTU85mIDegD4a7LeVbwuIuoRa4n/8Ohhx/PYJ5CUSIMcRaAytENiL2HBXoyhaP9FL+7/d/CHSk' +
  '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' ;
let rnnoiseModulePromise = null;
function loadRnnoise() {
  if (!rnnoiseModulePromise) {
    rnnoiseModulePromise = (async () => {
      const bin = atob(RNNOISE_WASM_B64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new WebAssembly.Module(bytes);
    })().catch(e => { rnnoiseModulePromise = null; throw e; });
  }
  return rnnoiseModulePromise;
}
// Returns a denoised mono AudioBuffer at 48kHz, or null on any failure
// (caller falls back to DSP-only). Wet/dry blend by preset strength.
async function rnnoiseDenoise(buffer, wet) {
  const module = await loadRnnoise();
  // Mix down + resample to 48kHz mono (RNNoise native rate).
  const frames = Math.ceil(buffer.duration * 48000);
  const mixCtx = new OfflineAudioContext(1, frames, 48000);
  const src = mixCtx.createBufferSource();
  src.buffer = buffer;
  src.connect(mixCtx.destination);
  src.start();
  const mono = (await mixCtx.startRendering()).getChannelData(0);
  const imports = {};
  for (const im of WebAssembly.Module.imports(module)) {
    const mod = imports[im.module] ??= {};
    if (im.kind === 'function') mod[im.name] = () => 0;
    else if (im.kind === 'memory') mod[im.name] = new WebAssembly.Memory({ initial: 256 });
    else if (im.kind === 'table') mod[im.name] = new WebAssembly.Table({ initial: 0, element: 'anyfunc' });
    else if (im.kind === 'global') mod[im.name] = new WebAssembly.Global({ value: 'i32', mutable: false }, 0);
  }
  const ex = new WebAssembly.Instance(module, imports).exports;
  if (typeof ex._initialize === 'function') ex._initialize();
  const HOP = 480, DELAY = 480; // kernel lead-in, trimmed for alignment
  const inPtr = ex.malloc(HOP * 4), outPtr = ex.malloc(HOP * 4);
  const state = ex.rn_create();
  if (!state) throw new Error('rn_create failed');
  const out = new Float32Array(mono.length + HOP);
  for (let pos = 0; pos < mono.length; pos += HOP) {
    let heap = new Float32Array(ex.memory.buffer);
    for (let i = 0; i < HOP; i++) {
      const v = mono[pos + i] || 0;
      heap[(inPtr >> 2) + i] = (v - v === 0 ? v : 0) * 32768; // int16 magnitude
    }
    ex.rn_process(state, inPtr, outPtr);
    heap = new Float32Array(ex.memory.buffer);
    for (let i = 0; i < HOP; i++) {
      const v = heap[(outPtr >> 2) + i] / 32768;
      out[pos + i] = v - v === 0 ? v : 0;
    }
    if ((pos / HOP) % 500 === 499) await new Promise(r => setTimeout(r, 0)); // keep UI alive on long files
  }
  if (typeof ex.rn_destroy === 'function') ex.rn_destroy(state);
  const resultCtx = new OfflineAudioContext(1, mono.length, 48000);
  const result = resultCtx.createBuffer(1, mono.length, 48000);
  const data = result.getChannelData(0);
  for (let i = 0; i < mono.length; i++) data[i] = mono[i] * (1 - wet) + out[i + DELAY] * wet;
  return result;
}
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
  // Neural denoise first; any WASM failure falls back to DSP-only.
  let input = buffer;
  try { input = await rnnoiseDenoise(buffer, preset.rnWet) || buffer; } catch { input = buffer; }
  const channels = Math.min(2, input.numberOfChannels);
  const sampleRate = Math.min(44100, input.sampleRate);
  const ctx = new OfflineAudioContext(channels, Math.ceil(input.duration * sampleRate), sampleRate);
  const source = ctx.createBufferSource();
  source.buffer = input;
  const gate = ctx.createGain();
  const { curve, hopSeconds } = audioGateCurve(input, preset);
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
  const lang = state.user.language || 'my';
  v.innerHTML = `<div class="stagger">
    <h1 class="page" style="font-size:29px;max-width:92%">${t('toolsHeadline')}</h1>
    <p class="sub">${t('toolsSub')}</p>
    ${maintenanceNoticeHtml()}
    ${state.config && !state.config.aiConfigured ? `<div class="notice">⚙️ ${t('setupNeeded')}: AI_API_KEY</div>` : ''}
    <div class="duo-cards">
      ${videoCardHtml()}
      ${audioCardHtml()}
    </div>
    <div class="tool-chips">${tools.map(tool =>
      `<button class="chip-tool" data-tool="${tool.id}"><span class="ci">${esc(tool.icon)}</span><span>${esc(tool.name[lang] || tool.name.en)}</span></button>`).join('')}</div>
    <div class="section-head" style="margin-top:6px"><h2>${t('allTools')}</h2></div>
    <div class="tools-grid">${tools.map(toolCard).join('')}</div>
    ${contactCardHtml()}
    ${creatorCredit()}
  </div>`;
  bindTools(v);
  bindVideoButtons(v);
  bindAudioButtons(v);
  bindContactButtons(v);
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
      sessionGenCount += 1;
      if (initMiniAd() && sessionGenCount % 3 === 0) { try { miniAd.show({ type: 'interstitial' }).catch(() => {}); } catch {} }
      sheet.querySelector('#tool-out').innerHTML = `
        <label class="fl">${t('result')} · 🪙 ${state.user.balance}</label>
        <div class="result">${esc(lastOutput)}</div>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn" id="out-copy">${t('copy')}</button>
          <button class="btn ghost" id="out-share">${t('shareResult')}</button>
          <button class="btn ghost" id="out-regen">${t('regen')} · ${costLabel(tool.cost)}</button>
        </div>`;
      sheet.querySelector('#out-copy').onclick = () => copyText(lastOutput);
      sheet.querySelector('#out-share').onclick = () => shareToTelegram(lastOutput + '\n\n— MYANMAR AI HUB 🇲🇲✨', botLink());
      sheet.querySelector('#out-regen').onclick = generate;
      sheet.querySelector('#tool-out').scrollIntoView({ behavior:'smooth', block:'nearest' });
    } catch (e) {
      const insufficient = e.code === 'INSUFFICIENT_CREDITS' || e.status === 402;
      sheet.querySelector('#tool-out').innerHTML = `<div class="notice" style="margin:0">⚠️ ${esc(insufficient ? t('notEnough') : e.message)}</div>`
        + (insufficient ? `<button class="btn" data-watch-ad style="margin-top:12px">${t('watchAdGet')}</button>` : '');
      if (insufficient) bindWatchAdButtons(sheet.querySelector('#tool-out'));
      toast(insufficient ? t('notEnough') : e.message, 'err');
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
      <button class="btn" data-watch-ad style="margin-top:10px;background:rgba(255,255,255,.16);box-shadow:none;border:1px solid rgba(255,255,255,.35)">📺 ${t('watchAd')} (+3)</button>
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
  bindWatchAdButtons(v);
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
      shareToTelegram('MYANMAR AI HUB — Premium AI Tools 🇲🇲✨ AI tool ၁၀ မျိုး အခမဲ့ credits နဲ့ စမ်းသုံးကြည့်ပါ။', r.link);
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
        <div style="font-size:18px;font-weight:900">MYANMAR <span style="color:#38bdf8">AI HUB</span></div>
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
    ${contactCardHtml()}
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
  bindContactButtons(v);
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
      <p style="color:#cbd5e1;line-height:1.75;margin:0 0 18px"><b style="color:#fff">${esc(title)}</b><br>${esc(sub)}</p>
      ${extra}
      <div class="creator-credit" style="margin-top:20px">✨ Creator by HTET MYET AUNG</div>
    </div></div>`;
}
async function boot() {
  try {
    const initData = tg?.initData || '';
    const startParam = tg?.initDataUnsafe?.start_param || new URLSearchParams(location.search).get('startapp') || '';
    // Fast path (inside Telegram): config + auth in parallel instead of
    // two sequential round trips before first paint.
    const configPromise = api('/api/config');
    const authPromise = initData
      ? api('/api/auth/telegram', { method:'POST', body: { initData, startParam } })
      : null;
    if (authPromise) authPromise.catch(() => {}); // handled again at await below
    state.config = await configPromise;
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
    const auth = authPromise ? await authPromise
      : await api('/api/auth/telegram', { method:'POST', body: authBody });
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
