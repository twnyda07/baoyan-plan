/* 報到 v2 前端（寺方 2026-11-07：「我也要有個人在自己手機上按一個按鈕就報到的功能」
 *   「有同行者報到時，要有讓報到者主帳號勾選同行者是否出席/一起報到的功能」）。規格：動土配房_機密/_auto/報到v2_20261107/規格.md
 *
 * 載入：建寺網站 index.html 用 <script src="/ground-data/ck2.js" defer>（套用逐人報到.py 加的）；build.mjs 會把這支複製到 ground-data/。
 * 跟頁面的介面只有兩個：
 *   GMCK2.src = {s:'p'|'q', p:'d/…'|'c/…', kek:Uint8Array}   頁面查到之後、呼叫 show() 之前設（電話不會傳進來）
 *   await GMCK2.take(list)  → true＝由這支接手畫面；false＝v.json 沒有 ckv:2（或這支壞了）→ 頁面照舊版畫
 *
 * 做的事（照規格 §3-A、§2）：
 *   · 一筆一張卡、一人一行勾選框（≥44px）。這一階段應到、還沒到的人預設全勾；已到的鎖住、寫時間與來源；不用報的灰字。
 *   · 大按鈕正上方是摘要（跟著勾選即時更新）。按下 ≤0.3 秒變黃「已送出、這支手機記住了」；Firebase 回音看到自己的 op
 *     （或勾的人都出現在 pst）就變綠「✓ 已報到（工作人員看得到了）」。
 *   · 階段照時間自動判斷：時間用 v.json 回應標頭 Date 校正手機時鐘（拿不到才用手機時鐘），對 stg 時間窗，再取這筆「有人應到」的階段。
 *     同時兩個階段都符合 → 照時間窗順序取第一個，按鈕下方一行「不是這個？改成〇〇報到」。都不符合 → 不出按鈕。
 *   · 送出：no-cors 直送 Google 表單一行 v2|鍵值|tk|階段|序-h,…|op|ISO|來源（2.5）。先存進 localStorage gm_ckq（連 op 一起），
 *     送不出去每 5 秒自動重送，**重送 op 與整行一字不變**（後端靠 op 冪等）。
 *   · Firebase /pub/r/<id>（2.7）：打開時讀一次；送出後每 10 秒加 0～3 秒隨機錯開（各支手機不擠同一秒）；分頁在背景、或全部已確認就立刻停。
 *     ★ 12-16 寺方「照建議」：Firebase 免費方案同時連線上限 100；原本前 2 分鐘每 3 秒、之後每 15 秒、確認後再看 30 秒 → 千支手機同時在問會超過。
 *     讀不到就照舊顯示黃色，不報錯。
 *   · 記住我：預設不勾；勾了只存「檔名＋解密金鑰」（gm_me，電話推不回來），不存電話；「忘記這支手機」清掉 gm_me 與已送達的暫存。
 * ★ gm_ckq 裡 v2 的項目一律帶 sent:true：那是給舊版頁面（快取在手機上的）看的擋箭牌，舊版的 5 秒重送只送 sent 為假的項目，
 *   才不會把 v2 項目當 v1 送出去。v2 自己的狀態看 s（'q' 還沒送到、's' 已送出、'c' 已確認）。
 * ★ 報到狀態不放進靜態檔（Pages 每小時推送額度）；這支也不會寫任何東西到網站。
 * ★ 2026-11-18 回報系統二層（寺方本人 14:0x：「勾選有二層：1是小組長勾選，2是自己勾，二項資料要交叉比對」）：
 *   每張卡下面多一塊「上車／入住回報（自己勾）」：選趟次（v.json 的 brp，預設今天第一個還沒勾的）→ 一人一行勾 → 摘要確認 → 送出。
 *   送同一張表單一行 brp|鍵值|tk|趟次|序-h,…|op|手機時間|來源|u（按錯了取消＝x）；後端每分鐘併入回報系統紀錄，小組長畫面與動土後台交叉比對。
 *   暫存另放 localStorage gm_brq（不放進 gm_ckq：舊版頁面會把 gm_ckq 裡 sent 為假的東西當 v1 重送）。這不是報到：
 *   跟報到重疊的趟次（12/25 晚入住＝in、12/26 早上上車＝b26am，brp 項目帶 ck）不另外出鈕，按上面的報到就算本人勾。
 *   v.json 沒有 brp → 這一塊不出現（舊後端照舊）。只放自己這一筆的人（遮過的名字），不顯示任何別人的資料。
 * ★ 2026-12-01 寺方本人「全部報到改點選、不用掃描」「（電話查行程頁）要顯示同行者的名字」「每個人在自己的手機上按自己的報到」：
 *   查到之後先出「請點您自己的名字」：這支電話（或舊小卡連結）底下的**每一位**（含同行者、無名位）一人一顆大按鈕；
 *   點了誰就只看那一位（那一筆報名的分院／飯店／房號／車次／小組，同行者列名字，不列電話、證件、生日）；只有一位就直接進去。
 *   報到照舊一人一行勾，但**預設只勾自己**（同一筆的家人要一起報就自己勾）；送出前一樣有摘要確認頁、op 冪等。
 *   沒開放時寫「12/25 上午 11 點開始報到」；按完寫「已報到 ✓ 時間」。v.json 的 open 是 false（小卡還沒公告）就算資料帶了房號也不畫。
 * ★ 2026-12-08 寺方本人 16:5x「個人報到按錯了…設定成可以重新報到，在那一段報到沒有關閉之前都可以重新報到，系統只讀最新的」
 *   「飯店報到那段設定關閉報到時間是25日晚上10點」：
 *   · 報到那一段下面「重新報到（按錯了要改）」：本人自己報的／這支手機送的人可以重勾（工作人員確認過的鎖住），沒勾的＝取消之前那一次。
 *     送同一張表單一行 v2|…|r:序-h,…（第 9 欄；一個都沒勾時第 5 欄寫 x）；後端以最新一次為準，舊紀錄留在報到處理紀錄但不採用。
 *   · 這支手機的畫面也只看每一位最新的那一次（K.lastIt）；重新報到只認後台回音 op 才算確認。
 *   · 飯店入住報到的時間窗由後台 v.json stg 給（in 到 12/25 22:00）；關了以後寫「這一段報到已於 12/25 晚上 10 點關閉，請洽工作人員」，送出前也再看一次時間窗。
 * 只用 ES2017 以內（舊手機 Safari 12 也能跑）。 */
(function(W){
'use strict';
var D = W.document, C = W.GMCK2 = W.GMCK2 || {};
/* 正式網頁上 GMCK2 一開始不存在，下面三個就是預設值；測試會在載入前先放一個 GMCK2（假 Firebase 網址、較短的節奏）。 */
C.FBU = C.FBU || 'https://baoyan-dongtu-live-default-rtdb.asia-southeast1.firebasedatabase.app';
C.B = C.B || '/ground-data/';
/* 節奏（毫秒）：送出後每 poll（10 秒）加 0～jitter（3 秒）隨機錯開；全部確認就停（★ 12-16）；暫存每 5 秒重送 */
C.T = Object.assign({ poll:10000, slow:30000, jitter:3000, resend:5000, sendTimeout:10000, fbTimeout:4000, ready:8000, mid:300000, stale:600000, stgTick:30000, reconf:120000, okKeep:600000 }, C.T || {});
var SRC_L = { '自':'自己報到', '櫃':'櫃台', '組':'小組長', '紙':'紙本' };
var Q_KEY = 'gm_ckq', ME_KEY = 'gm_me', KEEP_MS = 72 * 3600e3, BQ_KEY = 'gm_brq';

/* ==================== 純函式（不碰畫面，node 測試直接叫） ==================== */
var K = C.core = {};
K.sg = function(s){ return String(s == null ? '' : s).split(',').map(function(x){ return x.trim(); }).filter(Boolean); };
K.esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); };
/** 時間窗裡、現在開著的階段代碼（照 stg 順序） */
K.openCodes = function(stg, ms){
  var out = []; (stg || []).forEach(function(w){ var a = Date.parse(w.f), b = Date.parse(w.t); if (a && b && ms >= a && ms < b) out.push(w.c); }); return out;
};
K.stgLabel = function(stg, c){ for (var i = 0; i < (stg || []).length; i++) if (stg[i].c === c) return stg[i].l || c; return c; };
/** 按鈕／標題用：「入住」→「入住報到」，「會場報到」不再疊一次 */
K.act = function(stg, c){ var l = K.stgLabel(stg, c); return /報到$/.test(l) ? l : l + '報到'; };
/** 這一筆有人應到的階段 */
K.dueIn = function(rec, c){ return (rec.ps || []).some(function(p){ return K.sg(p.sg).indexOf(c) >= 0; }); };
/** 這一筆現在要報哪一段 → {cur, alts, why}；why：'closed' 都不在時間窗內、'nodue' 時間窗開著但這筆沒有人要報 */
K.pick = function(rec, stg, ms){
  var open = K.openCodes(stg, ms), due = open.filter(function(c){ return K.dueIn(rec, c); });
  if (!open.length) return { cur:'', alts:[], why:'closed' };
  if (!due.length) return { cur:'', alts:[], why:'nodue' };
  return { cur:due[0], alts:due.slice(1), why:'' };
};
/** ★ 寺方 11-16：開放時間做成設定（後端 PPL_STG_DEF_／指令碼屬性 ck_stg → v.json 的 stg），畫面上的「幾點開放」由設定算出來，不寫死。
 *  台北時間的「12/25 上午 11 點」；整點 00:00 寫「12/26 當天」；有分鐘寫「上午 10 點 30 分」。 */
K.whenTxt = function(iso){ var ms = Date.parse(iso); if (!ms) return '';
  var d = new Date(ms + 8 * 3600e3), M = d.getUTCMonth() + 1, D0 = d.getUTCDate(), h = d.getUTCHours(), m = d.getUTCMinutes(), day = M + '/' + D0;
  if (!h && !m) return day + ' 當天';
  var part = h < 6 ? '凌晨' : h < 12 ? '上午' : h === 12 ? '中午' : h < 18 ? '下午' : '晚上', hh = h > 12 ? h - 12 : h;
  return day + ' ' + part + ' ' + hh + ' 點' + (m ? ' ' + m + ' 分' : ''); };
/** 這一筆之後還會開的階段（這一筆有人應到的；一個都沒有就看全部），照開放時間排 */
K.nextOpen = function(rec, stg, ms){
  var L = (stg || []).filter(function(w){ var a = Date.parse(w.f); return a && a > ms; });
  var mine = L.filter(function(w){ return K.dueIn(rec, w.c); });
  return (mine.length ? mine : L).slice().sort(function(a, b){ return Date.parse(a.f) - Date.parse(b.f); });
};
/** 沒開的時候畫面寫什麼：pre＝還沒開（可以試按）；main 一句話；more 其他階段 */
K.closedMsg = function(rec, stg, ms){
  var N = K.nextOpen(rec, stg, ms);
  if (!N.length) return { pre:false, main:'報到時間已結束，請洽櫃台', more:'' };   // ★ 12-05 寺方交辦用字
  var more = N.slice(1).map(function(w){ return (w.l || w.c) + '：' + K.whenTxt(w.f) + '開放'; }).join('；');
  return { pre:true, code:N[0].c, main:K.whenTxt(N[0].f) + '開始報到', more:more };
};
/** ★ 12-05 時間窗關著時也列出已報到過的段：['入住報到 12/25 15:02（自己報到）', …]；fi 有給只看那一位（照 K.state：Firebase 已到／這支手機送過） */
K.doneList = function(rec, stg, live, items, fi){
  var out = [], SL = { '自':'自己報到', '櫃':'櫃台', '組':'小組長', '紙':'紙本' };
  (stg || []).forEach(function(w){ var hit = null;
    (rec.ps || []).forEach(function(p){ if (hit || (fi != null && p.i !== fi)) return; var s = K.state(rec, p, w.c, live, items);
      if (s.k === 'done' || s.ldr) hit = K.act(stg, w.c) + ' ' + s.hm + (SL[s.src] ? '（' + SL[s.src] + '）' : ''); });   // ★ 12-20 綠框只列後台有紀錄的；還沒確認的改由 K.past 出黃框／紅框
    if (hit) out.push(hit); });
  return out;
};
/** 摘要確認頁：勾了誰（要報到）、沒勾誰（這一段應到、還沒到、沒勾） */
K.confirmInfo = function(rec, c, checked, live, items){
  var ps = rec.ps || [], due = ps.filter(function(p){ return K.state(rec, p, c, live, items).k === 'due'; });
  var on = due.filter(function(p){ return checked.indexOf(p.i) >= 0; }), miss = due.filter(function(p){ return checked.indexOf(p.i) < 0 && !K.state(rec, p, c, live, items).ldr; });
  return { on:on.map(K.short), miss:miss.map(K.short), ids:on.map(function(p){ return p.i; }) };
};
/** Firebase pst 的一個階段：'0:15:02:自,2:15:40:櫃,3:15:50:自:f' → {0:{hm:'15:02',src:'自'}, …, 3:{…, cf:1}}
 *  ★ 12-22 T043：第五段 f＝自助報到、工作人員確認過（後台 pplLiveAll_ 帶；後台 rdf_off 寫 t043 就不帶＝回到改之前） */
K.pst = function(s){
  var o = {}; String(s == null ? '' : s).split(',').forEach(function(x){ var a = x.split(':'); if (a.length >= 4 && /^\d+$/.test(a[0])){ o[+a[0]] = { hm:a[1] + ':' + a[2], src:a[3] }; if (a[4] === 'f') o[+a[0]].cf = 1; } }); return o;
};
/** ★ 12-22 T043：後台這一位的紀錄 → done 狀態（工作人員確認過的帶 cf） */
K.done = function(g){ var o = { k:'done', hm:g.hm, src:g.src }; if (g.cf) o.cf = 1; return o; };
/** 這一位在這一段的狀態：done 已到（Firebase）／pend 這支手機送過、還沒確認／chk 後端收到了但這一位沒寫進去（例如報名資料剛改過，
 *  後端放進「待櫃台確認」）／due 要報／na 這一段不用報 */
/* ★ 12-16 D06：飯店入住、12/26 早上上車＝按報到就算「本人勾」。小組長先代勾（來源「組」）而本人這支手機還沒按過 → 照舊出鈕（按了後台回 dup、記本人勾） */
K.SELF_LDR = { 'in':1, 'b26am':1 };
K.state = function(rec, p, c, live, items){
  var it = K.lastIt(rec, p.i, c, items), due = K.sg(p.sg).indexOf(c) >= 0;
  /* ★ 12-20 這次還沒讀到後台紀錄（剛打開、讀不到）時，用上次確認時記下的那一份（it.ar）；fl＝真的還沒送到過（送到過、補送又斷網的不算） */
  var got = live ? K.pst(live.pst ? live.pst[c] : '')[p.i] : (it && it.s === 'c' && it.ar ? it.ar[p.i] : null), fl = !!(it && it.s === 'q' && it.fail);
  /* ★ 寺方本人 12-08 16:5x 重新報到「系統只讀最新的」：這支手機對這一位最新的一次是「取消」 */
  if (it && (it.rm || []).indexOf(p.i) >= 0){
    if (it.s !== 'c') return due ? { k:'due', un:1, hm:it.hm, s:it.s, fail:fl } : { k:'na', other:K.sg(p.sg), un:1 };   // 還沒到後台：照這一次（已取消）
    if (got) return K.done(got);   // 後台確認過了：照即時那一份（工作人員確認過的不會被取消）
    return due ? { k:'due' } : { k:'na', other:K.sg(p.sg) };
  }
  if (got && got.src === '組' && !it && due && K.SELF_LDR[c]) return { k:'due', ldr:1, hm:got.hm, src:got.src };
  if (got){ if (it && it.re && it.s !== 'c') return { k:'pend', hm:it.hm, s:it.s, fail:fl, re:1 }; return K.done(got); }
  /* ★ 12-22 T181：這支手機確認過到了、後來後台變空（櫃台撤銷）→ 可重新報到，不再說「報名資料在您查詢後有更動」（K.T181＝開關，見 ck2 t181On） */
  if (it && it.s === 'c' && K.T181 && (it.rv || []).indexOf(p.i) >= 0) return due ? { k:'due', rv:1, hm:it.hm } : { k:'na', other:K.sg(p.sg), rv:1 };
  if (K.moved(it, live, items)) return due ? { k:'due', ot:1, hm:it.hm } : { k:'na', other:K.sg(p.sg) };   // ★ 12-22 T001：後來別支手機／櫃台改過、後台現在沒有這一位＝回到可再勾（以最新的為準）
  if (it) return it.s === 'c' && (live || it.ar) ? { k:'chk', hm:it.hm } : { k:'pend', hm:it.hm, s:it.s, fail:fl };   // ★ 12-20 舊版留下的確認（沒有 ar）又還沒讀到後台：不猜，當還在等
  if (due) return { k:'due' };
  return { k:'na', other:K.sg(p.sg) };
};
/** ★ 12-22 開關：後台 rdf_off 寫了這個字，Firebase 那一份會帶 rx（'t001,t042'）＝這一題回到改之前 */
K.off = function(live, w){ return !!(live && live.rx && String(live.rx).split(',').indexOf(w) >= 0); };
/** ★ 12-22 T001（寺方 12-08「系統只讀最新的」）：這支手機這一次已確認，而後台這一筆在它之後又有別人的操作（別支手機重新報到、櫃台）。
 *  這時後台沒有的人＝被後來的操作改掉，不是「待櫃台確認」。這支手機自己的其他 op 不算。最近操作照後台給的順序（最近 20 個）；自己的 op 已經被擠出去＝後面一定還有別的。 */
K.moved = function(it, live, items){
  if (!it || it.s !== 'c' || !live || K.off(live, 't001')) return false;
  var o = live.ops || [], j = o.indexOf(it.op), mine = {};
  (items || []).forEach(function(x){ if (x.k === it.k && x.op) mine[x.op] = 1; }); mine[it.op] = 1;
  if (!o.slice(j + 1).some(function(x){ return !mine[x]; })) return false;
  /* ★ 12-22 審查後：ops 不分段、不分人，還要有「這一段」被別人改過的證據才算——這一次送的人裡，
     ①確認時後台有（it.ar0；舊的沒有 ar0 才看 it.ar）、現在沒有，或 ②後台時間比按下晚 1 分鐘以上、來源自己報、沒有工作人員確認（別支手機在這一段重新報到會把時間改掉）。
     ★ 12-22 D4b：it.ar 每次讀到後台就換成現況（fbRead），拿它比「現在沒有」永遠不成立，所以①改看確認時留下的 ar0。
     同一筆別段、別人的操作不算（T035 的「請到櫃台確認」照舊）。 */
  var g = K.pst(live.pst ? live.pst[it.st] : ''), mn = function(h){ var a = String(h || '').split(':'); return a[0] * 60 + (+a[1]); }, t0 = mn(it.hm);
  return (it.ids || []).some(function(i){ var x = g[i]; return ((it.ar0 || it.ar || {})[i] && !x) || (x && x.src === '自' && !x.cf && mn(x.hm) > t0 + 1); });
};
/** ★ 12-08 這支手機對這一筆、這一段、這一位最新的那一次送出（勾 ids 或取消 rm；後送的蓋前面的）。沒有回 null */
K.lastIt = function(rec, i, c, items){ var best = null;
  (items || []).forEach(function(it){ if (it.k !== rec.k || it.st !== c) return; if ((it.ids || []).indexOf(i) < 0 && (it.rm || []).indexOf(i) < 0) return;
    if (!best || (it.at0 || 0) >= (best.at0 || 0)) best = it; });
  return best; };
/** ★ 12-08 重新報到：這一位可以改嗎（這一段本人自己報的、或這支手機送的）。工作人員（櫃台／小組長／紙本）確認過的不能自己改
 *  ★ 12-22 T043：自己報的、工作人員已經確認（cf）＝也鎖住 */
K.canRedo = function(s){ return !!s && ((s.k === 'done' && s.src === '自' && !s.cf) || s.k === 'pend' || s.k === 'chk'); };
/** ★ 12-22 T043：工作人員確認過、這裡不能改（櫃台／小組長／紙本，或自己報的已經確認） */
K.locked = function(s){ return !!s && s.k === 'done' && (s.src !== '自' || !!s.cf); };
/** ★ 12-22 T043 補（主線第五十九窗 #8 B）：這一段要報到的人全部都被工作人員確認鎖住了（沒有一位能自己重新報到）。
 *  這時「按錯了？可以重新報到」說了做不到的事 → 藏起來（只藏、不加新字）。不用報到的（na）不算；一位都沒有要報的不算。 */
K.allLocked = function(rec, c, live, items){ var L = (rec.ps || []).map(function(p){ return K.state(rec, p, c, live, items); }).filter(function(s){ return s.k !== 'na'; });
  return L.length > 0 && L.every(K.locked); };
/** ★ 12-08 重新報到：一開始勾誰＝現在算報到的人（本人自己報的／這支手機送的） */
K.redoDefaults = function(rec, c, live, items){ return (rec.ps || []).filter(function(p){ return K.canRedo(K.state(rec, p, c, live, items)); }).map(function(p){ return p.i; }); };
/** ★ 12-08 重新報到的摘要：on＝這次報到（可以重報的＋還沒報的，有勾）、rm＝之前報過、這次沒勾（取消）、lock＝工作人員確認過（不能自己改） */
K.redoInfo = function(rec, c, checked, live, items){
  var on = [], rm = [], lock = [];
  (rec.ps || []).forEach(function(p){ var s = K.state(rec, p, c, live, items), ck = checked.indexOf(p.i) >= 0;
    if (K.locked(s)){ lock.push(p); return; }
    if (K.canRedo(s)){ if (ck) on.push(p); else rm.push(p); return; }
    if (s.k === 'due' && ck) on.push(p); });
  return { on:on.map(K.short), rm:rm.map(K.short), lock:lock.map(K.short), ids:on.map(function(p){ return p.i; }), rmIds:rm.map(function(p){ return p.i; }) };
};
/** ★ 12-08 這一筆最近關掉的那一段（這一位有要報、還沒報到；沒有回 null）：「這一段報到已於 12/25 晚上 10 點關閉，請洽工作人員」 */
K.shutMsg = function(rec, stg, ms, live, items, fi){
  var L = (stg || []).filter(function(w){ var b = Date.parse(w.t); return b && b <= ms; }).sort(function(a, b){ return Date.parse(b.t) - Date.parse(a.t); });
  for (var j = 0; j < L.length; j++){ var w = L[j], ps = (rec.ps || []).filter(function(p){ return (fi == null || p.i === fi) && K.sg(p.sg).indexOf(w.c) >= 0; });
    if (!ps.length) continue;
    if (ps.every(function(p){ var s = K.state(rec, p, w.c, live, items); return s.k === 'done' || s.ldr || s.k === 'pend' || s.k === 'chk'; })) return null;
    return { code:w.c, main:K.act(stg, w.c) + '：這一段報到已於 ' + K.whenTxt(w.t) + '關閉，請洽工作人員' }; }
  return null; };
/** 預設要勾的人：這一階段應到、還沒到（也還沒送過）的人 */
K.defaults = function(rec, c, live, items){
  return (rec.ps || []).filter(function(p){ var s = K.state(rec, p, c, live, items); return s.k === 'due' && !s.un && !s.ot && !s.rv; }).map(function(p){ return p.i; });   // ★ 12-22 T181 第三版：被撤銷的人（rv）重開頁面也不預先勾，要本人自己勾
};
K.role = function(p){ return p.i === 0 ? '本人' : '同行者'; };
/* ---- ★ 12-01 點自己的名字（純函式） ---- */
/** 這支電話底下的每一位：[{ri 第幾筆, k, i, nm 顯示名, sub 小字（本人／某某的同行者；同名的加「第 N 筆報名」）}] */
K.people = function(list){
  var out = [], cnt = {};
  /* ★ 12-07 21:5x 報名者本人可以單獨取消（ps 沒有序 0）：「誰的同行者」找序 0，沒有就用這一筆的報名者姓名（r.n），不可以拿第一位當報名者 */
  (list || []).forEach(function(r, ri){ var own = (r.ps || []).filter(function(p){ return p.i === 0; })[0], ownN = (own && own.n) || r.n || '';
    (r.ps || []).forEach(function(p){ out.push({ ri:ri, k:r.k, i:p.i, nm:K.who(p), sub:r.vo ? '志工' : p.i === 0 ? '報名者本人' : (ownN ? ownN + ' 的同行者' : '同行者') }); }); });
  out.forEach(function(x){ cnt[x.nm] = (cnt[x.nm] || 0) + 1; });
  out.forEach(function(x){ if (cnt[x.nm] > 1 && (list || []).length > 1) x.sub += '（第 ' + (x.ri + 1) + ' 筆報名）'; });
  return out;
};
/** 不可以出現在畫面上的東西（電話、證件、生日這類連續數字／英數）拿掉：同行者欄是報名表原文（遮過名字），保險再刷一次 */
K.scrub = function(s){ return String(s == null ? '' : s).replace(/[A-Za-z]?\d[\d\s\-－–\/.()（）+＋]{5,}\d(\s*(生|出生))?/g, '').replace(/[、，,；;]\s*(?=[、，,；;]|$)/g, '').replace(/[（(]\s*[）)]/g, '').replace(/\s{2,}/g, ' ').trim(); };
/** 同行者那一列：點的是報名者本人 → 報名表原文 mt（含稱謂，遮過名字）；點的是同行者 → 同一筆其他人的名字（報名者標「報名者」，不推稱謂）。 */
K.mates = function(rec, fi){
  var ps = rec.ps || [];
  if (!ps.length || fi == null || fi === 0){ var m = K.scrub(rec.mt); if (m || !ps.length) return m || '無'; }
  var o = ps.filter(function(p){ return p.i !== fi; }), named = o.filter(function(p){ return !p.nb && p.n; }).map(function(p){ return p.i === 0 ? p.n + '（報名者）' : p.n; }), nb = o.length - named.length;
  var s = named.join('、') + (nb ? (named.length ? '；' : '') + '另有 ' + nb + ' 位未填姓名' : '');
  return K.scrub(s) || '無';
};
/** ★ 12-02 紙本小卡全部格（build.mjs 的 rec.cd）：點的那一位自己那一張 → {t:[[欄,值]…], b:[…]}；沒有（或小卡還沒公告）回 null。
 *  上段照小卡順序、同房安排依據接在「飯店房間」後面；下段＝各段交通＋攜帶物品＋結緣品（小卡原本的順序）。 */
K.cardOf = function(rec, fi){ var cd = rec && rec.cd; if (!cd) return null; var c = cd[fi == null ? 0 : fi]; if (!c || !(c.t || c.b)) return null;
  var t = [], i; for (i = 0; i < (c.t || []).length; i++){ t.push(c.t[i]); if (c.t[i][0] === '飯店房間' && rec.rb) t.push(['同房安排依據', rec.rb]); }
  return { t:t, b:(c.b || []).slice() }; };
/** ★ 12-02 B：這一筆有小卡（cd）、小卡已公告，但這一位沒有自己的卡 → true（網頁改寫「去哪裡查」，不退回舊欄位） */
K.noCard = function(rec, fi, cfg){ return !!(rec && rec.cd && !(cfg && cfg.open === false) && !K.cardOf(rec, fi)); };
K.noCardMsg = function(rec, fi){ var p = (rec && rec.ps || []).filter(function(x){ return x.i === fi; })[0];
  return p && p.nb ? '這一位報名時沒有寫名字，還沒有個人小卡；請洽您的分院。'
    : '這一位的個人小卡在他（她）自己的報名資料裡，請用本人報名時的電話查詢；查不到請洽您的分院。'; };
/** 預設要勾的人：fi（點的那一位）有給就只勾他（他這一段應到、還沒到才勾）；沒給＝舊行為（應到、還沒到的全勾） */
K.defFor = function(rec, c, live, items, fi){ var d = K.defaults(rec, c, live, items); return fi == null ? d : d.filter(function(i){ return i === fi; }); };
/** ★ 12-03 寺方本人「但不要遮字」：網站檔（build.mjs）印全名，但 Firebase 即時那一份（後台 pplAttachLive_）的名字還是遮一字的。
 *  即時那一份的名字＝網站檔全名遮一字之後的樣子 → 留全名（只換名字，報到狀態照即時那一份）；對不上＝照即時那一份（不猜）。遮法同後台 phMaskName_。 */
K.mask = function(n){ n = String(n == null ? '' : n).trim(); if (!n) return '';
  if (/[A-Za-z]/.test(n)) return n.split(/\s+/).map(function(w){ return w ? w.charAt(0) + '***' : ''; }).join(' ');
  var a = Array.from ? Array.from(n) : n.split(''); if (a.length === 1) return n; if (a.length === 2) return a[0] + '○';
  return a[0] + new Array(a.length - 1).join('○') + a[a.length - 1]; };
K.keepNames = function(rec, o){
  if (!rec || !o) return o; var st = {};
  (rec.ps || []).forEach(function(p){ if (p && p.n) st[p.i] = p.n; });
  if (o.n && rec.n && o.n !== rec.n && K.mask(rec.n) === o.n) o.n = rec.n;
  (o.ps || []).forEach(function(p){ var s = p && st[p.i]; if (s && p.n && p.n !== s && K.mask(s) === p.n) p.n = s; });
  return o; };
K.who = function(p){ return p.n ? p.n : (p.i === 0 ? '本人' : '同行者') + '第 ' + (p.i + 1) + ' 位（報名表沒寫名字）'; };
K.short = function(p){ return p.n ? p.n : '第 ' + (p.i + 1) + ' 位'; };
/** 按鈕正上方的摘要：「這次報到：共 3 位（王○明、王○華、林○玉）　未到：1 位（陳○華）」 */
K.summary = function(rec, c, checked, live, items){
  var ps = rec.ps || [], on = ps.filter(function(p){ return checked.indexOf(p.i) >= 0 && K.state(rec, p, c, live, items).k === 'due'; });
  var miss = ps.filter(function(p){ return checked.indexOf(p.i) < 0 && K.state(rec, p, c, live, items).k === 'due' && !K.state(rec, p, c, live, items).ldr; });
  /* ★ 12-09 寺方「照建議」S5：「王大明＋1 位」長輩會看成 1 位 → 寫總數＋名字：「共 2 位（王大明、王美華）」；名字最多 5 個，多的寫「…」 */
  var s = on.length ? '這次報到：共 ' + on.length + ' 位（' + on.slice(0, 5).map(K.short).join('、') + (on.length > 5 ? '…' : '') + '）' : '這次報到：還沒勾任何人';
  if (miss.length) s += '　未到：' + miss.length + ' 位（' + miss.slice(0, 3).map(K.short).join('、') + (miss.length > 3 ? '…' : '') + '）';
  return s;
};
/** 台北時間 ISO（2026-12-25T15:02:11.204+08:00） */
K.iso = function(ms){ var d = new Date(ms + 8 * 3600e3), z = function(n, w){ return ('000' + n).slice(-(w || 2)); };
  return d.getUTCFullYear() + '-' + z(d.getUTCMonth() + 1) + '-' + z(d.getUTCDate()) + 'T' + z(d.getUTCHours()) + ':' + z(d.getUTCMinutes()) + ':' + z(d.getUTCSeconds()) + '.' + z(d.getUTCMilliseconds(), 3) + '+08:00'; };
K.hm = function(ms){ return K.iso(ms).slice(11, 16); };
/** ★ 12-16 A03：截止前按下、斷網晚送的寬限（同後台 SELFCK_LATE_MS_） */
K.LATE_MS = 30 * 60 * 1000;
/** ★ 12-20 這一次最晚什麼時候送到，後台還會收（同後台 selfCkLateOk_：截止前送到；或按下後 30 分內送到）。看不到按下的時間就用截止後 30 分。沒有這一段回 0 */
K.dl = function(stg, it){ var w = (stg || []).filter(function(x){ return x.c === it.st; })[0], e = w ? Date.parse(w.t) : 0, p = Date.parse(String(it.line || '').split('|')[6] || '');
  return !e ? 0 : p ? Math.min(Math.max(e, p + K.LATE_MS), e + K.LATE_MS) : e + K.LATE_MS; };
/** ★ 12-20「12/25 晚上 10 點 20 分還連不上」的時間；好幾次就用最早的那一個 */
K.dlTxt = function(stg, its){ var L = its.map(function(it){ return K.dl(stg, it); }).filter(Boolean); return L.length ? K.whenTxt(K.iso(Math.min.apply(null, L))).replace('當天', '凌晨 0 點') : '截止時'; };
/** ★ 12-16 A03：這支手機網路不通、還沒送出的（s:'q' 且 fail）→ 'late' 截止已過 30 分（送到也只會進待確認，請到櫃台）／'q' 還在寬限或還沒截止。沒有回 ''。 */
K.qState = function(stg, items, key, ms){
  var q = (items || []).filter(function(it){ return it.k === key && it.s === 'q' && it.fail && (it.ids || []).length; });
  if (!q.length) return '';
  return q.some(function(it){ var d = K.dl(stg, it); return d && ms > d; }) ? 'late' : 'q';   // ★ 12-20 照後台的規則算（K.dl）
};
/** ★ 12-20 第三版：送出多久了 → 0 剛送出／1 滿 5 分鐘（寫「還在確認」）／2 滿 10 分鐘，或已經過了後台還會收的時間 d（請到櫃台） */
K.age = function(n, d, ms){ var t = C.T; return n > t.stale || (d && ms > d) ? 2 : n > Math.min(t.mid, t.stale) ? 1 : 0; };
/** ★ 12-20 後台對這一次、這一位的紀錄：有到＝{hm,src}、沒有＝null、還不知道＝undefined。這次還沒讀到後台就看上次確認時記下的 it.ar */
K.got = function(it, i, live){ return live ? (K.pst(live.pst ? live.pst[it.st] : '')[i] || null) : it.ar ? (it.ar[i] || null) : undefined; };
K.arOf = function(it, live){ var o = {}; (it.ids || []).concat(it.rm || []).forEach(function(i){ var g = K.got(it, i, live); if (g) o[i] = g; }); return o; };
/** ★ 12-20 畫面上正在報的那一段（c）以外，這支手機送過、後台還沒確認的 → [{c 哪一段, kd, nm:[名字（幾點按下）], its}]，紅的排前面。
 *  紅：late 一直沒送出去、已經來不及｜over 送到時已經來不及（後台會放進待確認）｜lost 截止了、送出超過 10 分鐘（或過了後台還會收的時間）還沒確認｜q 網路不通還沒送出
 *  黃：stale 還沒截止、超過 10 分鐘沒確認｜mid 5～10 分鐘，還在確認｜chk 後台收到了、要到櫃台確認｜look 還沒讀到後台紀錄｜wait 剛送出
 *  讀取失敗（bl）時，送出過、還沒確認的改成 blindr（紅，截止又超過 10 分鐘）／blind（黃）：只說現在看不到結果，不說沒成功、不叫人去櫃台
 *  off＝手機時鐘校正；rd＝這一筆已經試著讀過後台（還沒試過就先不出紅，免得一打開先閃紅） */
K.PAST = ['late', 'over', 'lost', 'blindr', 'q', 'stale', 'chk', 'rv', 'blind', 'look', 'mid', 'wait'];
K.past = function(rec, stg, live, items, c, ms, off, rd, bl){
  var out = [];
  (stg || []).forEach(function(w){ if (w.c === c) return; var shut = ms >= Date.parse(w.t);
    var add = function(kd, it, ids, rm){ if (!ids.length && !rm.length) return;
      var x = out.filter(function(y){ return y.c === w.c && y.kd === kd; })[0]; if (!x){ x = { c:w.c, kd:kd, nm:[], its:[] }; out.push(x); }
      x.its.push(it); ids.concat(rm).forEach(function(i){ var p = (rec.ps || []).filter(function(q){ return q.i === i; })[0];
        x.nm.push((p ? K.short(p) : '第 ' + (i + 1) + ' 位') + '（' + (rm.indexOf(i) >= 0 ? '取消，' : '') + (it.hm || '') + ' 按下）'); }); };
    (items || []).forEach(function(it){ if (it.k !== rec.k || it.st !== w.c) return;
      var own = function(i){ return K.lastIt(rec, i, w.c, items) === it; }, ids = (it.ids || []).filter(own), rm = (it.rm || []).filter(own), d = K.dl(stg, it), at, kd;
      if (it.s === 'c'){ var isRv = function(i){ return K.T181 && (it.rv || []).indexOf(i) >= 0; }, mv = K.moved(it, live, items);   // ★ 12-22 T181＋T001（整合：先看撤銷旗標 rv，再看被後來操作改掉 mv）
        add('rv', it, ids.filter(function(i){ return K.got(it, i, live) === null && isRv(i); }), []);
        add('chk', it, ids.filter(function(i){ return K.got(it, i, live) === null && !isRv(i) && !mv; }), []); add(bl ? 'blind' : 'look', it, ids.filter(function(i){ return K.got(it, i, live) === undefined; }), []); return; }
      ids = ids.filter(function(i){ return !K.got(it, i, live); });   // 後台已經有到的不用再提醒（★ 12-20 第四版：重新報到的也一樣）
      if (it.s === 'q') kd = shut && d && ms > d ? 'late' : it.fail ? 'q' : 'wait';
      else { at = (it.sentAt || it.at0 || 0) + (off || 0); kd = K.age(ms - at, d, ms); kd = shut && d && at > d ? 'over' : kd === 2 ? (shut ? 'lost' : 'stale') : kd ? 'mid' : 'wait'; if (!rd && kd !== 'wait') kd = 'look'; if (bl && kd !== 'over') kd = kd === 'lost' ? 'blindr' : 'blind'; }
      add(kd, it, ids, rm); }); });
  return out.sort(function(a, b){ return K.PAST.indexOf(a.kd) - K.PAST.indexOf(b.kd); });
};
/** op：10 字 [A-Za-z0-9]（rnd 給一串 0～255 的亂數） */
K.op = function(rnd){ var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' + '01234' + '56789', s = '', i;   /* 分成兩段寫：連續 9 碼數字會被個資提交檢查當成電話 */ for (i = 0; i < 10; i++) s += A[rnd[i] % 62]; return s; };
/** 表單一行（規格 2.5）。欄位不合法就丟錯（寧可不送，也不送一行後端讀不懂的） */
K.line = function(rec, c, ids, op, iso, src, rm){
  var by = {}; (rec.ps || []).forEach(function(p){ by[p.i] = p; });
  var hx = function(i){ if (!by[i] || !/^[\w-]{6}$/.test(by[i].h)) throw new Error('勾選的人對不到'); return i + '-' + by[i].h; };
  var sel = ids.slice().sort(function(a, b){ return a - b; }).map(hx), re = Array.isArray(rm), rs = re ? rm.slice().sort(function(a, b){ return a - b; }).map(hx) : [];
  if (!sel.length && !rs.length) throw new Error('沒有勾任何人');
  if (rs.some(function(x){ return sel.indexOf(x) >= 0; })) throw new Error('同一位又勾又取消');
  /* ★ 12-08 重新報到：第 9 欄 r（＋:這次沒勾、要取消之前那一次的人）；一個都沒勾時第 5 欄寫 x（後端 selfCkParse_ 認得） */
  var a = ['v2', rec.k, rec.tk, c, sel.length ? sel.join(',') : 'x', op, iso, src];
  if (re) a.push('r' + (rs.length ? ':' + rs.join(',') : ''));
  a.forEach(function(x){ if (!x || /[|\n]/.test(String(x))) throw new Error('欄位不合法'); });
  if (!/^[A-Za-z0-9]{10}$/.test(op) || 'qpm'.indexOf(src) < 0 || src.length !== 1) throw new Error('欄位不合法');
  return a.join('|');
};
/** 手機時鐘要加多少（Date 標頭是整秒，取中點再補半秒）；標頭不對回 null */
K.clockOff = function(dateHdr, t0, t1){ var s = Date.parse(dateHdr || ''); return s ? Math.round(s + 500 - (t0 + t1) / 2) : null; };
/** 這次送出算不算已確認：看到自己的 op 在 ops，或勾的人都在 pst */
K.confirmed = function(it, live){
  if (!live) return false;
  if ((live.ops || []).indexOf(it.op) >= 0) return true;
  if (it.ld) return false;   /* ★ 12-16 D06 ld：組長先勾過的，pst 本來就有，要等自己的 op 回音 */
    // ★ 12-08 重新報到：一定要等後台回音（勾的人之前就在 pst 裡）
  if (it.re) return !K.off(live, 't042') && K.reMatch(it, live);   // ★ 12-22 T042：自己的 op 被擠出最近 20 個操作時，改看 pst 有沒有對上這一次
  var g = K.pst(live.pst ? live.pst[it.st] : '');
  return it.ids.length > 0 && it.ids.every(function(i){ return !!g[i]; });
};
/** ★ 12-22 T042：重新報到這一次，後台 pst 已經對上了嗎——勾的人都在、來源是自己報、時間不早於按下的時間（後台重新報到會把時間改成這一次）；
 *  要取消的人都不在了。看不到自己的 op（一筆報名操作很多，被擠出最近 20 個）時用這個判斷，不必改後台 op 保存方式。 */
K.reMatch = function(it, live){
  var g = K.pst(live && live.pst ? live.pst[it.st] : ''), ids = it.ids || [], rm = it.rm || [], hm = String(it.hm || '');
  if (!hm || (!ids.length && !rm.length)) return false;
  return ids.every(function(i){ return g[i] && g[i].src === '自' && g[i].hm >= hm; }) && rm.every(function(i){ return !g[i]; });
};
/** 下一次讀 Firebase 要等多久（0＝停） */
/* ★ 12-16 寺方「照建議」（Firebase 免費方案同時連線上限 100）：每 T.poll 加 0～T.jitter 隨機錯開；全部確認（變綠）就回 0＝立刻停。
   o.rnd 給測試用（0～1）；沒給就用 Math.random()。 */
/* ★ 12-22 T181 第三版（非作者審必修 5）：撤銷後的字句集中在這裡，寺方裁示後只換這兩句。
   後台變空的原因手機分不出是櫃台、小組長還是紙本撤銷（Firebase 即時紀錄只少了這一位，沒有誰撤銷），也可能是報名資料有更動，所以先用不指名原因的中性說法。 */
K.RV = { h:'這幾位目前沒有報到紀錄', why:'可能是工作人員取消了報到、有人用另一支手機重新報到時沒勾到這幾位，或報名資料有更動。' };
K.pollDelay = function(o, T){
  T = T || C.T;
  if (o.hidden || !o.items || o.allOk) return 0;
  var x = (typeof o.rnd === 'number') ? o.rnd : Math.random();
  return (o.slow ? T.slow : T.poll) + Math.floor(Math.min(Math.max(x, 0), 1) * T.jitter);
};

/* ---- 回報系統二層：本人勾（純函式） ---- */
/** 表單一行：brp|鍵值|tk|趟次|序-h,…|op|手機時間|來源|u或x。欄位不合法就丟錯（同 K.line）。 */
K.brpLine = function(rec, c, ids, op, iso, src, mark){
  var by = {}; (rec.ps || []).forEach(function(p){ by[p.i] = p; });
  var sel = ids.slice().sort(function(a, b){ return a - b; }).map(function(i){ if (!by[i] || !/^[\w-]{6}$/.test(by[i].h)) throw new Error('勾選的人對不到'); return i + '-' + by[i].h; });
  if (!sel.length) throw new Error('沒有勾任何人');
  var a = ['brp', rec.k, rec.tk, c, sel.join(','), op, iso, src, mark];
  a.forEach(function(x){ if (!x || /[|\n]/.test(String(x))) throw new Error('欄位不合法'); });
  if (!/^[A-Za-z0-9]{10}$/.test(op) || 'qpm'.indexOf(src) < 0 || src.length !== 1 || (mark !== 'u' && mark !== 'x') || !/^[a-z0-9]{2,6}$/.test(c)) throw new Error('欄位不合法');
  return a.join('|');
};
/** ★ 12-01 B（寺方本人 11:33「每個人用自己手機按自己的報到」）：新的大「報到」鈕在時段內（stg 任一段開著、這一筆有人應到）→ 回報區整塊不出 */
K.brpHide = function(rec, stg, ms){ return !!K.pick(rec, stg, ms).cur; };
/** ★ 12-09 寺方「照建議」S6：報到大鈕字。0 位時寫「請先勾選要報到的人」（灰色「入住報到（0 位）」長輩以為還要按） */
K.goTxt = function(act, n){ return n ? act + '（' + n + ' 位）' : '請先勾選要報到的人'; };
/** ★ 12-09 寺方「照建議」S3：前一段報到已關閉、下一段還沒開（12/25 22:00～12/26 00:00）＝不出「試按報到」、不出「告訴小組長」那一塊
 *  （長輩會以為還能報到）。只看時間表 stg，不看人。 */
K.lull = function(stg, ms){ var L = stg || [], cl = L.some(function(w){ var b = Date.parse(w.t); return b && b <= ms; });
  return cl && !L.some(function(w){ var a = Date.parse(w.f), b = Date.parse(w.t); return a && a <= ms && !(b && b <= ms); }) && L.some(function(w){ var a = Date.parse(w.f); return a && a > ms; }); };
/** 回報區按鈕字（淺色細框）：入住類（h:1）「回報已入住」，其他「回報已上車」 */
K.brpBtn = function(S){ return '告訴小組長：' + (S && S.h ? '我已入住' : '我已上車'); };   // ★ 12-08 寺方「全部照建議」第 6 項：原本「回報已上車（給小組長對照）」太像報到鈕
/** 自助頁要出的趟次：跟報到重疊的（帶 ck）不出（按報到就算本人勾） */
K.brpList = function(brp){ return (brp || []).filter(function(x){ return x && x.c && !x.ck; }); };
/** ★ 12-07 Q46（寺方本人 12-07 裁示）：這一筆裡搭 12/25 去程火車的人（小卡「12/25 去程」寫「…站 HH:MM 集合」；「不搭（自行前往）」、
 *  沒有小卡、小卡還沒公告＝不算）→ 序號陣列。只看資料，不猜。 */
K.t25Who = function(rec){
  var cd = rec && rec.cd, out = []; if (!cd) return out;
  (rec.ps || []).forEach(function(p){ var c = cd[p.i]; if (!c || !c.b) return;
    c.b.forEach(function(x){ if (String(x[0] || '').indexOf('12/25 去程') === 0 && /集合/.test(String(x[1] || '')) && !/不搭/.test(String(x[1] || '')) && out.indexOf(p.i) < 0) out.push(p.i); }); });
  return out;
};
/** ★ 12-07 Q46：12/25 去程火車上車報到先出（11:00 入住開放後到去程火車截止 16:50 之前）。
 *  回 null（照舊）或 {S:去程那一趟, lead:true＝火車還有人沒勾（火車鈕是深色主鈕、入住報到放第二顆淺色）}。
 *  條件：入住報到開放了（原本會把回報區整塊藏起來＝K.brpHide；11:00 前畫面不變）、v.json 有 t25 這一趟、今天就是那一天、還沒截止、
 *  回報收件時間窗開著、這一筆有人搭去程火車。 */
K.trainFirst = function(rec, stg, brp, brpw, ms, bitems){
  if (!K.brpHide(rec, stg, ms)) return null;
  var S = K.brpList(brp).filter(function(x){ return x.c === 't25'; })[0];
  if (!S || K.brpEnded(S, ms) || S.d !== K.md(ms) || !K.brpOpen(brpw, ms)) return null;
  var who = K.t25Who(rec); if (!who.length) return null;
  var m = K.brpMine(bitems, rec.k, 't25');
  return { S:S, lead:who.some(function(i){ return !(m[i] && m[i].m === 'u'); }) };
};
/** ★ 12-07 Q46：去程火車那一顆的字 */
K.t25Btn = function(n){ return '去程火車上車報到' + (n ? '（' + n + ' 位）' : ''); };
/** 台北日期「12/25」 */
K.md = function(ms){ var d = new Date(ms + 8 * 3600e3); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate(); };
/** 這支手機對這一筆、這一趟送過的：{序: {m:'u'|'x', hm, s}}（後送的蓋前面的） */
K.brpMine = function(bitems, k, c){ var o = {}; (bitems || []).slice().sort(function(a, b){ return (a.at0 || 0) - (b.at0 || 0); }).forEach(function(it){
  if (it.k !== k || it.st !== c) return; it.ids.forEach(function(i){ o[i] = { m:it.mark, hm:it.hm, s:it.s, fail:!!it.fail }; }); }); return o; };
/** 預設趟次：今天（台北）第一個還有人沒勾的；今天沒有就下一個日期的第一個；都過了就最後一個 */
/** ★ 12-05 寺方本人 15:0x 各段截止：這一趟過了截止嗎（v.json brp 的 e＝截止毫秒；沒給＝不看） */
K.brpEnded = function(S, ms){ return !!(S && S.e && ms >= S.e); };
K.brpPick = function(list, ms, rec, bitems){
  if (!list.length) return '';
  var live = list.filter(function(x){ return !K.brpEnded(x, ms); }); if (live.length) list = live;   // ★ 12-05 預設不選已截止的趟次
  var today = K.md(ms), dn = function(x){ var a = String(x.d || '').split('/'); return (+a[0] || 0) * 100 + (+a[1] || 0); }, t = dn({ d:today });
  var open = function(x){ var m = K.brpMine(bitems, rec.k, x.c); return (rec.ps || []).some(function(p){ return !(m[p.i] && m[p.i].m === 'u'); }); };
  var td = list.filter(function(x){ return x.d === today; });
  if (td.length){ var f = td.filter(open)[0]; return (f || td[td.length - 1]).c; }
  var nx = list.filter(function(x){ return dn(x) > t; });
  return (nx.length ? nx[0] : list[list.length - 1]).c;
};
/** 收件時間窗內嗎（brpw＝[開始, 結束]；沒給就當開著） */
K.brpOpen = function(w, ms){ if (!w || w.length !== 2) return true; var a = Date.parse(w[0]), b = Date.parse(w[1]); return !(a && ms < a) && !(b && ms >= b); };

/* ==================== 瀏覽器端 ==================== */
if (!D) return;
var te = new TextEncoder(), CFG = null, OFF = 0, CARDS = [], SRC = null, POLL = null, OKSINCE = 0, RS = null, ACTIVE_GEN = 0;
var ALL = [], FOCUS = null;   // ★ 12-01：ALL＝這次查到的全部筆；FOCUS＝{ri, k, i} 點了誰（null＝還在「請點您自己的名字」）
C.active = false;
C.isHidden = function(){ return !!D.hidden; };
C.now = function(){ return Date.now() + OFF; };
function $(i){ return D.getElementById(i); }
function b64u(s){ s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), function(c){ return c.charCodeAt(0); }); }
function u2b(b){ var s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function hex(b){ return Array.from(b).map(function(x){ return ('0' + x.toString(16)).slice(-2); }).join(''); }
async function open_(k, blob){ var raw = b64u(blob), kk = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name:'AES-GCM', iv:raw.slice(0, 12) }, kk, raw.slice(12)))); }
/* ★ 12-16 BUG-1（寺方本人 08:39「全部是電話登入…100 種情境」）：手機不給存（私密瀏覽、擋網站資料、空間滿）時，原本存不進去就丟掉，
   送出後畫面讀不回剛送的那一筆 → 退回「請先勾選」、看不到已送出，斷網時暫存也全沒了。
   改成：存不進去的放在這一頁的記憶體（MEMS；頁面開著就記得、照樣每 5 秒重送），並在報到那一塊提示「不要關掉這一頁」。
   讀的時候 MEMS 有就以 MEMS 為準（那是最後一次寫、而且沒寫進手機的值）；之後寫進手機成功就把 MEMS 那一格拿掉。 */
var MEMS = {};
C.memOnly = false;
function lsGet(k, d){ try { if (Object.prototype.hasOwnProperty.call(MEMS, k)) return MEMS[k] == null ? d : JSON.parse(MEMS[k]); var v = W.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e){ return d; } }
function lsSet(k, v){ var s = v == null ? null : JSON.stringify(v);
  try { if (s == null) W.localStorage.removeItem(k); else W.localStorage.setItem(k, s); delete MEMS[k]; }
  catch (e){ MEMS[k] = s; if (s != null) C.memOnly = true; } }
function withTimeout(ms){ var ac = new AbortController(); setTimeout(function(){ ac.abort(); }, ms); return ac.signal; }

/* ---- v.json：表單設定、ckv、stg、校時 ---- */
/* ★ 12-16 電話登入清查（寺方本人 12-16「全部是電話登入…100 種情境」）：原本只抓一次 v.json（8 秒逾時、不重試），抓不到整頁就退回舊版報到
   （整筆一個「實到人數」、沒有確認頁、排隊的報到不重送）。改成：抓不到先用這支手機上一次抓到的那一份（表單網址與時段都是公開設定）；
   沒有上一次的，就隔 1.5、3、6 秒再抓（共 4 次）。抓到就存起來給下一次用。 */
var V_KEY = 'gm_ck2v';
C.ready = (async function(){
  var W8 = [0, 1500, 3000, 6000], i, last = null;
  for (i = 0; i < W8.length; i++){
    if (W8[i]) await new Promise(function(res){ setTimeout(res, W8[i]); });
    try {
      var t0 = Date.now(), r = await fetch(C.B + 'v.json?t=' + t0, { cache:'no-store', signal:withTimeout(C.T.ready) }), t1 = Date.now();
      if (r.ok){
        var v = await r.json(), off = K.clockOff(r.headers.get('Date'), t0, t1);
        if (off != null) OFF = off;
        CFG = v; if (v && v.ckv === 2) lsSet(V_KEY, v); return v;
      }
    } catch (e){}
    if (i === 0){ last = lsGet(V_KEY, null); if (last && last.ckv === 2 && Array.isArray(last.stg) && last.form && last.entry){ CFG = last; C.vOld = true; return last; } }
  }
  return null;
})();
C.on = function(){ return !!(CFG && CFG.ckv === 2 && Array.isArray(CFG.stg) && CFG.form && CFG.entry); };

/* ---- 暫存（gm_ckq 裡的 v2 項目） ---- */
function items(){ var q = lsGet(Q_KEY, {}), out = [], k; for (k in q) if (k.indexOf('v2:') === 0 && q[k] && q[k].v === 2) out.push(q[k]); return out; }
function putItem(it){ var q = lsGet(Q_KEY, {}), k, now = Date.now();
  for (k in q) if (k.indexOf('v2:') === 0 && q[k] && now - (q[k].at0 || 0) > KEEP_MS) delete q[k];
  q['v2:' + it.op] = it; lsSet(Q_KEY, q); }
function dropItems(fn){ var q = lsGet(Q_KEY, {}), k; for (k in q) if (k.indexOf('v2:') === 0 && fn(q[k])) delete q[k]; lsSet(Q_KEY, q); }

/* ---- 送表單 ---- */
async function send(it){
  var body = new URLSearchParams(); body.set(CFG.entry, it.line);
  await fetch(CFG.form, { method:'POST', mode:'no-cors', body:body, signal:withTimeout(C.T.sendTimeout) });
}
/* ---- ★ 12-08 信眾查詢紀錄（寺方本人 19:2x「要，開始做」；後台 模組_信眾查詢紀錄.gs） ----
   查到、畫面顯示之後送一行 q1|鍵值|tk|入口|裝置 到同一張自助報到表單：no-cors、keepalive、不等回應、失敗不理（使用者完全無感）。
   不送電話、姓名。同一筆報名、同一個入口 1 分鐘內只送一次（gm_qlog）。 */
var QL_KEY = 'gm_qlog', QL_MS = 60000;
function qDev(){ var n = W.navigator || {}, u = String(n.userAgent || ''), tp = n.maxTouchPoints || 0;
  if (/iPad/.test(u) || (/Macintosh/.test(u) && tp > 1)) return 't';
  if (/iPhone|iPod/.test(u)) return 'pi';
  if (/Android/.test(u)) return /Mobile/.test(u) ? 'pa' : 't';
  if (/Windows NT|Macintosh|X11|CrOS/.test(u)) return 'd';
  return 'o'; }
function qLog(recs, s){
  try {
    if (!CFG || !CFG.form || !CFG.entry || !Array.isArray(recs)) return 0;
    var src = (s === 'q' || s === 'm') ? s : 'p', now = Date.now(), seen = lsGet(QL_KEY, {}) || {}, dv = qDev(), n = 0, k;
    for (k in seen) if (!(now - seen[k] < QL_MS)) delete seen[k];
    recs.forEach(function(r){
      if (!r || !r.k || !r.tk) return;
      var id = r.k + '|' + src; if (seen[id]) return; seen[id] = now; n++;
      var body = new URLSearchParams(); body.set(CFG.entry, ['q1', r.k, r.tk, src, dv].join('|'));
      try { var pr = fetch(CFG.form, { method:'POST', mode:'no-cors', body:body, keepalive:true }); if (pr && pr.catch) pr.catch(function(){}); } catch (e){}
    });
    lsSet(QL_KEY, seen);
    return n;
  } catch (e){ return 0; }
}
var INFLIGHT = {};   // 正在送的 op（記憶體裡）：重送迴圈不要在第一次還沒送完時又送一次（會多一筆一模一樣的表單回覆）
async function trySend(it){
  if (INFLIGHT[it.op]) return; INFLIGHT[it.op] = 1;
  var was = it.s === 's' && it.sentAt;   // ★ 12-16：送出後沒確認的自動補送（見 resendLoop）不重設送出時間（「超過 10 分鐘請到櫃台」照第一次送出算）
  try { await send(it); it.s = 's'; it.fail = 0; if (!was) it.sentAt = Date.now(); } catch (e){ it.fail = (it.fail || 0) + 1; }
  finally { delete INFLIGHT[it.op]; }
  var cur = items().filter(function(x){ return x.op === it.op; })[0];
  if (cur && cur.s === 'c') return;   // 送的這段時間已經被 Firebase 確認了，不要倒退
  putItem(it);
}
async function resendLoop(){
  if (!C.on()) return;
  var L = items().filter(function(x){ return x.s === 'q' && !INFLIGHT[x.op]; }), ch = false;
  for (var i = 0; i < L.length; i++){ await trySend(L[i]); ch = true; }   /* ★ 原封不動送 L[i].line：op、時間、勾選都不換 */
  /* ★ 12-16 電話登入清查：送表單是 no-cors，看不到回應——被 429 限流、5xx 也當成送出了，之後只等確認、不再送。
     送出後 2 分鐘還沒確認，就把同一行（同一個操作編號，後台照編號只算一次）再送一次；之後 4、8 分鐘各再一次，最多 3 次。 */
  var L2 = items().filter(function(x){ var n = x.rs || 0; return x.s === 's' && !INFLIGHT[x.op] && n < 3 && x.sentAt && Date.now() - x.sentAt > C.T.reconf * Math.pow(2, n); });
  for (var j = 0; j < L2.length; j++){ L2[j].rs = (L2[j].rs || 0) + 1; putItem(L2[j]); await trySend(L2[j]); }
  if (await bResend()) ch = true;
  if (ch && C.active) render();
}

/* ---- 本人勾的暫存（gm_brq，跟報到的 gm_ckq 分開）與送出 ---- */
function bItems(){ var q = lsGet(BQ_KEY, {}), out = [], k; for (k in q) if (q[k] && q[k].op) out.push(q[k]); return out; }
function bPut(it){ var q = lsGet(BQ_KEY, {}), k, now = Date.now(); for (k in q) if (q[k] && now - (q[k].at0 || 0) > KEEP_MS) delete q[k]; q[it.op] = it; lsSet(BQ_KEY, q); }
async function bTrySend(it){
  if (INFLIGHT[it.op]) return; INFLIGHT[it.op] = 1;
  try { await send(it); it.s = 's'; it.fail = 0; it.sentAt = Date.now(); } catch (e){ it.fail = (it.fail || 0) + 1; }
  finally { delete INFLIGHT[it.op]; }
  bPut(it);
}
async function bResend(){
  if (!C.on()) return false;
  var L = bItems().filter(function(x){ return x.s === 'q' && !INFLIGHT[x.op]; });
  for (var i = 0; i < L.length; i++) await bTrySend(L[i]);   /* ★ 原封不動送 line：op、時間、勾選都不換（後端靠 me-op 冪等） */
  return L.length > 0;
}

/* ---- Firebase 回音 ---- */
async function fbKey(tk){ var a = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('fb-id|' + tk))), b = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('fb-key|' + tk)));
  return { id:hex(a.slice(0, 16)), kek:b }; }
/* ★ 12-20 手上的後台紀錄是不是 1 分鐘內讀到的（手機放口袋再拿出來時不是）：不是就先寫「正在查」，讀到了才可以說沒收到、請到櫃台 */
function fbNew(cd){ return Date.now() - (cd.okR || 0) < 60000; }
async function fbRead(gen, only){   // ★ 12-22 T028 only＝這一輪只讀這幾張（輪詢用，dueCards()）；沒給＝照舊讀全部 CARDS
  var ch = false;
  for (var i = 0; i < (only || CARDS).length; i++){ var cd = (only || CARDS)[i], rok = 0;   // ★ 12-20 rok＝這次真的讀到了（讀到「沒有這一筆」也算；斷線、逾時、伺服器錯、內容打不開＝讀取失敗）
    try {
      if (!cd.fk) cd.fk = await fbKey(cd.rec.tk);
      var r = await fetch(C.FBU + '/pub/r/' + cd.fk.id + '.json', { cache:'no-store', signal:withTimeout(C.T.fbTimeout) });
      if (!r.ok) continue;
      var b = await r.json(); if (b === null) rok = 1; if (!b || !b.c) continue;
      var o = await open_(cd.fk.kek, b.c); rok = 1; if (gen !== ACTIVE_GEN) return;
      if (!o || o.k !== cd.rec.k) continue;
      if (cd.live && (o.pat || 0) < (cd.live.pat || 0)) continue;   // 舊的不蓋新的
      var s = JSON.stringify(o);
      if (s !== cd.liveS){ cd.liveS = s; cd.live = o; ch = true;
        K.keepNames(cd.rec, o);   // ★ 12-03 即時那一份的遮罩名不蓋掉網站檔的全名
        ['br', 'ho', 'rm', 'bus', 'gp', 'ld', 'n'].forEach(function(f){ if (f in o) cd.rec[f] = o[f]; });
        if (Array.isArray(o.ps) && o.ps.length) cd.rec.ps = o.ps; }
    } catch (e){}   /* Firebase 不通：照舊顯示黃色，不報錯 */
    finally {   /* ★ 12-20 rd＝試著讀過了，K.past 才可以出紅框；bl＝讀取失敗、而且超過 1 分鐘都沒讀到過（偶爾斷一次不算）→ 字句改「現在看不到報到結果」 */
      var f0 = fbNew(cd); if (rok) cd.okR = Date.now();
      var bl = rok || Date.now() - (cd.okR || 0) < 60000 ? 0 : 1;
      if (!cd.rd || bl !== cd.bl || f0 !== fbNew(cd)){ cd.rd = 1; cd.bl = bl; ch = true; } }
  }
  /* 確認：看到自己的 op，或勾的人都到了 */
  var L = items(), cc = false;
  L.forEach(function(it){ var cd = CARDS.filter(function(x){ return x.rec.k === it.k; })[0], ar;
    /* ★ 12-20 ar＝後台紀錄裡這一次的人誰到了（記在手機，下次打開還沒連上後台時也不會認錯） */
    if (it.s === 'c' && it.ar && !it.ar0) it.ar0 = it.ar;   // ★ 12-22 D4b（T001）：ar 被換成現況之前，先留一份確認時的（K.moved 證據①看它；之後不再蓋）
    if (it.s === 'c'){ if (cd && cd.live){ ar = K.arOf(it, cd.live); if (JSON.stringify(ar) !== JSON.stringify(it.ar)){ if (K.T181) rvMark(it, ar); it.ar = ar; putItem(it); cc = true; } } return; }
    if (cd && K.confirmed(it, cd.live)){ it.s = 'c'; it.okAt = Date.now(); it.ar = K.arOf(it, cd.live); putItem(it); cc = true; }
    else if (it.s === 's'){ ar = K.age(Date.now() - (it.sentAt || it.at0 || 0), K.dl(CFG && CFG.stg, it), C.now()); if (ar > (it.stl || 0)){ it.stl = ar; putItem(it); cc = true; } } });   // 剛過 5 分鐘、10 分鐘：各重畫一次換字
  if (ch || cc) render();
}
function myItems(){ return items().filter(function(it){ return CARDS.some(function(cd){ return cd.rec.k === it.k; }); }); }
/* ★ 12-20 舊版留下、還不知道後台寫了什麼的：讀到為止 */
function itOk(it){ return it.s === 'c' && (it.ar || CARDS.some(function(cd){ return cd.rec.k === it.k && cd.live; })); }
/* ★ 12-20 第三版：有回音、但畫面正請他到櫃台確認的（有人沒到、或要取消的還在）→ 每 30 秒續問，櫃台處理好會自己變（只在 itOk 之後問） */
function itSlow(it, mine){ var cd = CARDS.filter(function(x){ return x.rec.k === it.k; })[0], own = function(i){ return K.lastIt(cd.rec, i, it.st, mine) === it; };
  return (it.ids || []).some(function(i){ return own(i) && K.got(it, i, cd.live) === null; }) || (it.rm || []).some(function(i){ var g = K.got(it, i, cd.live); return own(i) && g && !(g.hm > it.hm); }); }
/* ★ 12-22 T028（攻擊測試；主線第五十三窗派工）：輪詢每一輪只讀「還有沒確認項目」的卡（跟 pollState 同一套判斷，逐卡算）。
   原本每輪讀全部 CARDS：送出後按「回名單（換一位看）」，5 張卡每輪讀 5 次（只有 1 筆待確認），Firebase 讀取量放大 5 倍。
   第一次打開（C.take）、回到前景（C.kick）照舊全讀。
   開關：後台指令碼屬性 rdf_off 寫 t028（或 1）→ v.json 的 off 有 't028' → 回到改之前（每輪讀全部）。
   v.json 沒有 off、off 不是字串陣列、這次用的是手機存的舊 v.json（抓不到新的）→ 一律照改之前（寧可多讀，不可漏讀）。 */
function t028On(){ var o = CFG && CFG.off; return !!(CFG && !C.vOld && Array.isArray(o) && o.every(function(x){ return typeof x === 'string'; }) && o.indexOf('t028') < 0); }
C.t028On = t028On;
/* ★ 12-22 T181（攻擊測試；主線第五十四窗派工）：櫃台撤銷後，手機上的綠色「已報到」要 10～13 秒內回黃、可重新報到。
   原本全部確認（變綠）就停止輪詢，撤銷後一直綠，重開才變，而且寫錯原因（chk「報名資料在您查詢後有更動」）。
   改：①變綠後 C.T.okKeep（10 分鐘）內照 T.poll＋jitter（10～13 秒）續讀「有已確認項目」的卡（T028 開時只讀這幾張），之後停（回到前景照舊全讀一次）；
   ②讀到原本到了、現在後台變空的人，記在 it.rv → 畫面改說 K.RV 的字句（第三版改中性說法，不指名櫃台），這幾位可重新報到。
   開關：rdf_off 寫 t181（或 1）→ v.json off 有 't181' → 回到改之前；沒有 off、格式錯、用手機存的舊 v.json → 也回到改之前。 */
function t181On(){ var o = CFG && CFG.off; return !!(CFG && !C.vOld && Array.isArray(o) && o.every(function(x){ return typeof x === 'string'; }) && o.indexOf('t181') < 0); }
C.t181On = t181On;
function rvMark(it, ar){ var o = it.ar || {}, rv = (it.rv || []).filter(function(i){ return !ar[i]; });
  (it.ids || []).forEach(function(i){ if (o[i] && !ar[i] && rv.indexOf(i) < 0) rv.push(i); }); it.rv = rv; }   // 只看勾的人（取消的 rm 變空＝取消成功，不算撤銷）
/** 變綠後續讀哪幾張：T028 開＝有這支手機確認過項目的卡；T028 關＝null（讀全部） */
function greenCards(){ if (!t028On()) return null; var mine = myItems(), d = CARDS.filter(function(cd){ return !cd.okR || mine.some(function(it){ return it.k === cd.rec.k; }); }); return d.length ? d : null; }   // ★ 12-22 T028 第三版：從沒讀過的卡（!cd.rd，例如回名單重建的）也讀一次
function greenKeep(st){ return !!(K.T181 && st.items && st.allOk && !st.hidden && st.okSince && Date.now() - st.okSince < C.T.okKeep); }
/** 這一輪要讀哪幾張卡；null＝讀全部（開關關、讀不到開關、或算出來一張都沒有時，寧可多讀） */
/* ★ 12-22 T028 第三版（非作者審必修 1）：①從沒讀過的卡（!cd.rd：回名單重建的卡 live＝null）也讀，每張只多讀一次（讀過 rd＝1 就不再因此讀）；
   ②T181 開時，別張還在待確認期間，已轉綠的卡（cd.gS＝這個頁面上它第一次轉綠的時間）在 okKeep 內照樣續讀，櫃台撤銷才看得到。 */
function dueCards(){
  if (!t028On()) return null;
  var mine = myItems(), now = Date.now(), d = CARDS.filter(function(cd){
    if (!cd.okR) return true;   // ★ 第四版：看「成功讀到過」（okR），讀失敗的下一輪再補，不是只試一次
    var its = mine.filter(function(it){ return it.k === cd.rec.k; });
    if (!its.length){ cd.gS = 0; return false; }
    if (its.some(function(it){ return !itOk(it) || itSlow(it, mine); })){ cd.gS = 0; return true; }
    if (!cd.gS) cd.gS = now;
    return !!(K.T181 && now - cd.gS < C.T.okKeep); });
  return d.length ? d : null;
}
function pollState(){
  var mine = myItems();
  var allOk = mine.length > 0 && mine.every(itOk);
  var slow = allOk && mine.some(function(it){ return itSlow(it, mine); });
  if (!allOk) OKSINCE = 0; else if (!OKSINCE) OKSINCE = Date.now();
  var last = 0; mine.forEach(function(it){ last = Math.max(last, it.at0 || 0); });
  return { hidden:C.isHidden(), items:mine.length, allOk:allOk && !slow, slow:slow, okSince:OKSINCE, lastSend:last, now:Date.now() };
}
function schedule(gen){
  if (POLL){ clearTimeout(POLL); POLL = null; }
  var st = pollState(), d = K.pollDelay(st), g = !d && greenKeep(st);
  if (g) d = K.pollDelay({ items:1 });   // ★ 12-22 T181：變綠後 okKeep 內照 10～13 秒續讀
  if (!d) return;
  POLL = setTimeout(async function(){ POLL = null; if (gen !== ACTIVE_GEN) return; await fbRead(gen, g ? greenCards() : dueCards()); if (gen === ACTIVE_GEN) schedule(gen); }, d);   // ★ 12-22 T028／T181
}
C.kick = function(){ var g = ACTIVE_GEN; fbRead(g).then(function(){ if (g === ACTIVE_GEN) schedule(g); }); };

/* ---- 畫面 ---- */
var CSS = '.ck2{--ck-bg:#FBF8F1;--ck-ink:#2B2722;--ck-mute:#6E665A;--ck-line:#DCD3C2;--ck-acc:#7A5A2E;--ck-y:#FFF3C9;--ck-yi:#6B4E00;--ck-g:#E2F0E3;--ck-gi:#1E5A2C;--ck-gb:#5E9C69;--ck-r:#F8E3E0;--ck-ri:#8A2E22;--ck-btn:#4A4036;--ck-btni:#FBF8F1}' +
  '@media (prefers-color-scheme:dark){.ck2{--ck-bg:#1F1D1A;--ck-ink:#ECE6DA;--ck-mute:#B4AB9C;--ck-line:#3E3A33;--ck-acc:#D7B98A;--ck-y:#3A3112;--ck-yi:#F2DB8E;--ck-g:#16301C;--ck-gi:#A8DDB3;--ck-gb:#4F8A5B;--ck-r:#3A1E1A;--ck-ri:#F3B4AA;--ck-btn:#D8CDB8;--ck-btni:#1F1D1A}}' +
  '.ck2card{margin:12px 0 0;padding:16px;border-radius:12px;background:var(--ck-bg);color:var(--ck-ink);border:1px solid var(--ck-line);font-size:17px;line-height:1.6;text-align:left}' +
  '.ck2card small{display:block;color:var(--ck-mute);font-size:16px}.ck2nm{font-size:22px;font-weight:700;margin:0 0 6px}' +
  '.ck2r{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px dashed var(--ck-line)}.ck2r span{color:var(--ck-mute);flex:0 0 auto;white-space:nowrap}.ck2r b{font-weight:600;text-align:right}' +
  '.ck2tt{text-align:center;color:var(--ck-acc);font-weight:700;letter-spacing:.08em;line-height:1.6;margin:0 0 10px;padding-bottom:8px;border-bottom:1px solid var(--ck-line)}.ck2tt span{display:inline-block;white-space:nowrap}' +
  '.ck2r.long{display:block}.ck2r.long b{display:block;text-align:left;margin-top:4px;line-height:1.6}' +
  '.ck2cxoff{opacity:.45;cursor:not-allowed}.ck2cxdl,.ck2 p.ck2cxdl{margin:6px 0 0;text-align:center;font-size:16px;font-weight:700;color:var(--ck-ri)}' +
  '.ck2cx{display:flex;align-items:center;justify-content:center;min-height:52px;margin-top:12px;padding:6px 10px;text-align:center;border-radius:12px;border:1px solid var(--ck-ri);color:var(--ck-ri);font-size:17px;text-decoration:none}' +
  '.ck2 .ck2multi{margin:10px 0 0;background:var(--ck-bg);color:var(--ck-ink);border:1px solid var(--ck-line);font-weight:700}' +
  '.ck2sec{margin-top:12px;padding-top:12px;border-top:2px solid var(--ck-line)}.ck2stg{font-weight:700;font-size:18px;margin-bottom:6px;color:var(--ck-acc)}' +
  '.ck2p{display:flex;align-items:center;gap:12px;min-height:56px;padding:6px 4px;border-bottom:1px solid var(--ck-line);cursor:pointer}' +
  '.ck2p input{width:30px;height:30px;flex:0 0 30px;margin:7px;accent-color:var(--ck-btn)}.ck2p .ck2w{flex:1 1 auto}.ck2p .ck2w em{font-style:normal;color:var(--ck-mute);font-size:16px;margin-right:6px}' +
  '.ck2p .ck2s{display:block;font-size:16px;line-height:1.5}.ck2p.done .ck2s{color:var(--ck-gi);font-weight:700}.ck2p.pend .ck2s{color:var(--ck-yi)}.ck2p.na{color:var(--ck-mute);cursor:default}' +
  '.ck2p.nt .ck2s{color:var(--ck-ink);font-weight:400}.ck2p.nq .ck2s{color:var(--ck-ri);font-weight:700}.ck2p.done,.ck2p.pend{cursor:default}.ck2lock{width:44px;flex:0 0 44px;text-align:center;font-size:22px}' +
  '.ck2sum{margin:12px 0 8px;padding:10px 12px;border-radius:10px;background:transparent;border:1px solid var(--ck-line);font-weight:600}' +
  '.ck2go{display:block;width:100%;min-height:60px;margin:0;border:0;border-radius:12px;background:var(--ck-btn);color:var(--ck-btni);font-size:20px;font-weight:700;cursor:pointer}' +
  '.ck2go.ck2pre{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 12px;background:transparent;color:var(--ck-btn);border:2px dashed var(--ck-btn);line-height:1.35}.ck2go.ck2pre .l1{font-size:20px}.ck2go.ck2pre .l2{font-size:16px;font-weight:600;color:var(--ck-mute)}.ck2go.ck2end{border-style:solid;border-color:var(--ck-line);color:var(--ck-mute)}' +
  '.ck2bar .ck2sum.ck2tap{background:var(--ck-y);color:var(--ck-yi);border-radius:8px;font-weight:600}' +
  '.ck2go:disabled{opacity:.4;cursor:not-allowed}.ck2alt{display:inline-flex;align-items:center;min-height:44px;margin-top:6px;color:var(--ck-acc);font-size:16px;text-decoration:underline;background:none;border:0;padding:0 2px;cursor:pointer}' +
  '.ck2how{display:block;width:100%;min-height:44px;margin:4px 0 2px;padding:8px 4px;border:0;background:transparent;color:var(--ck-btn);font-size:16px;font-weight:700;text-decoration:underline;text-underline-offset:3px;text-align:left;cursor:pointer}' +
  '.ck2jump{display:block;width:100%;min-height:48px;margin:10px 0 4px;padding:10px 14px;border-radius:12px;border:2px solid var(--ck-btn);background:var(--ck-bg,#fffdf8);color:var(--ck-btn);font-size:18px;font-weight:700;cursor:pointer}' +
  '.ck2fine2{margin:6px 0 0;color:var(--ck-mute);font-size:16px}.ck2nw{white-space:nowrap}.ck2bar[hidden],.ck2b[hidden]{display:none!important}' +
  '.ck2 p.ck2fine{margin:10px 0 0;color:var(--ck-mute);font-size:16px;line-height:1.6}' +   /* 首頁 .gmine p 會蓋顏色，這裡要比它具體 */
  '.ck2b{margin:0 0 10px;padding:12px 14px;border-radius:10px;font-size:17px;line-height:1.6}.ck2b b{display:block;font-size:19px}' +
  '.ck2b.y{background:var(--ck-y);color:var(--ck-yi)}.ck2b.g{background:var(--ck-g);color:var(--ck-gi);border:2px solid var(--ck-gb)}.ck2b.r{background:var(--ck-r);color:var(--ck-ri)}.ck2b.n{border:1px solid var(--ck-line);color:var(--ck-mute)}' +
  '.ck2tools{margin:14px 0 0;padding:12px 16px;border-radius:12px;background:var(--ck-bg);color:var(--ck-ink);border:1px solid var(--ck-line);font-size:16px}' +
  '.ck2me{display:flex;align-items:center;gap:10px;min-height:48px;cursor:pointer}.ck2me input{width:30px;height:30px;flex:0 0 30px;margin:7px;accent-color:var(--ck-btn)}' +
  '.ck2btn2{min-height:44px;padding:0 14px;margin:6px 8px 0 0;border-radius:10px;border:1px solid var(--ck-line);background:transparent;color:var(--ck-ink);font-size:16px;cursor:pointer}' +
  /* ★ 11-16 摘要確認頁、試按 */
  '.ck2cf{margin-top:4px;padding:14px;border-radius:12px;border:2px solid var(--ck-acc)}.ck2cft{font-size:19px;font-weight:700;margin:0 0 8px}' +
  '.ck2cfl{padding:8px 0;border-bottom:1px dashed var(--ck-line)}.ck2cfl span{display:block;color:var(--ck-mute);font-size:16px}.ck2cfl b{font-size:19px;font-weight:700;word-break:break-all}.ck2cfl.miss b{font-weight:600;color:var(--ck-ri)}' +
  '.ck2cfb{display:flex;flex-direction:column;gap:10px;margin-top:14px}.ck2back{display:block;width:100%;min-height:52px;border-radius:12px;border:1px solid var(--ck-line);background:transparent;color:var(--ck-ink);font-size:18px;cursor:pointer}' +
  '.ck2b.t{background:transparent;border:2px dashed var(--ck-acc);color:var(--ck-ink)}.ck2b.t b{color:var(--ck-acc)}' +
  '.ck2try{display:block;width:100%;min-height:52px;margin-top:4px;border-radius:12px;border:2px dashed var(--ck-acc);background:transparent;color:var(--ck-acc);font-size:18px;font-weight:700;cursor:pointer}' +
  /* ★ 11-18 回報系統二層：本人勾 */
  '.ck2brp .ck2sel{display:block;width:100%;min-height:48px;font-size:17px;padding:6px 10px;margin:4px 0 8px;border-radius:10px;border:1px solid var(--ck-line);background:var(--ck-bg);color:var(--ck-ink)}' +
  '.ck2brp .ck2lb{display:block;color:var(--ck-mute);font-size:16px}' +
  '.ck2bgo{display:block;width:100%;min-height:52px;margin:6px 0 0;border-radius:12px;border:1.5px solid var(--ck-acc);background:transparent;color:var(--ck-acc);font-size:17px;font-weight:600;padding:6px 10px;cursor:pointer}.ck2bgo:disabled{opacity:.4;cursor:not-allowed}' +
  '.ck2bgo.ck2bgo1{min-height:60px;border:0;background:var(--ck-btn);color:var(--ck-btni);font-size:20px;font-weight:700}.ck2bgo.ck2bgo1:disabled{opacity:.4}' +   /* ★ 12-07 Q46 去程火車深色大鈕 */
  '.ck2bar.ck2bar2{position:static;margin:12px 0 0;padding:0;border-top:0;box-shadow:none;background:transparent}.ck2go.ck2go2{background:transparent;color:var(--ck-btn);border:2px solid var(--ck-btn)}.ck2go.ck2go2:disabled{opacity:.4}.ck2go.ck2two{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px 12px;line-height:1.3}.ck2go .ck2g2{font-size:16px;font-weight:600;opacity:.9}' +   /* ★ 12-07 Q46 入住報到第二顆 */
  /* ★ 12-01 點自己的名字 */
  '.ck2who{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;width:100%;min-height:64px;margin:10px 0 0;padding:8px 16px;border-radius:12px;border:2px solid var(--ck-acc);background:transparent;color:var(--ck-ink);font-size:21px;font-weight:700;text-align:left;cursor:pointer}' +
  '.ck2who small{font-size:16px;font-weight:400;color:var(--ck-mute);margin-top:2px}.ck2who:active{background:var(--ck-y)}' +
  '.ck2 .ck2swap{margin:12px 0 0;background:var(--ck-bg)}.ck2card small.ck2role{margin:-4px 0 8px}' +
  /* ★ 12-02 UI/UX（寺方本人核准）：①摘要＋大鈕黏在螢幕底部（家人多也不會捲出畫面；含 iPhone 底部安全區）②目前在第幾步＋回上一步 */
  '.ck2bar{position:-webkit-sticky;position:sticky;bottom:0;z-index:5;margin:12px -16px 0;padding:8px 16px 10px;padding-bottom:calc(10px + env(safe-area-inset-bottom));background:var(--ck-bg);border-top:1px solid var(--ck-line);box-shadow:0 -8px 14px -10px rgba(0,0,0,.35)}' +
  '.ck2bar .ck2sum{margin:0 0 8px;padding:6px 10px;font-size:16px;line-height:1.5;max-height:25vh;overflow-y:auto;box-sizing:border-box}.ck2p{scroll-margin-bottom:150px}' +
  '.ck2where{display:block;margin:12px 0 0;color:var(--by-sky,#B6CDF0);font-size:16px;line-height:1.5}.ck2where b{color:var(--by-gold-bright,#F0CE8C);font-weight:700;margin:0 2px 0 6px}' +
  '.ck2 .ck2where + .ck2back{margin-top:6px}' +
  /* ★ 12-02 紙本小卡全部格：上段（身份…鏟土梯次）、下段（各段交通）；字 ≥17px、每格可換行 */
  '.ck2h{margin:14px 0 2px;padding-top:10px;border-top:2px solid var(--ck-line);font-size:17px;font-weight:700;color:var(--ck-acc);letter-spacing:.04em}' +
  '.ck2b.ck2nocd{margin:12px 0 0;border:2px solid var(--ck-acc);color:var(--ck-ink);font-size:18px;line-height:1.7}' +   /* ★ 12-02 B */
  '.ck2r.seg{display:block}.ck2r.seg span{display:block;color:var(--ck-acc);font-weight:700;white-space:normal}.ck2r.seg b{display:block;text-align:left;margin-top:2px;line-height:1.65;word-break:break-word}' +
  '.ck2prtb{display:block;width:100%;min-height:48px;margin:14px 0 0;border:1.5px solid var(--ck-acc);border-radius:10px;background:transparent;color:var(--ck-acc);font-size:17px;font-weight:700;cursor:pointer}#ck2prt{display:none}' +
  '@media print{body.ck2prt>*:not(#ck2prt){display:none!important}body.ck2prt #ck2prt{display:block!important}#ck2prt .ck2{--ck-bg:#fff;--ck-ink:#000;--ck-mute:#444;--ck-line:#999;--ck-acc:#5A4320}#ck2prt .ck2card{border:0;margin:0 0 12px;padding:0;background:#fff;color:#000;font-size:13pt;break-after:page}#ck2prt .ck2card:last-child{break-after:auto}#ck2prt .ck2r{break-inside:avoid}}';
function css(){ if ($('ck2css')) return; var s = D.createElement('style'); s.id = 'ck2css'; s.textContent = CSS; D.head.appendChild(s); }
function srcL(s){ return SRC_L[s] || s || ''; }
/* 卡片＝報到那一塊（cardMain）＋回報系統本人勾那一塊（brpHTML，放在卡片最下面） */
/* ★ 12-01 換新版上線前補齊舊版卡片有的東西（不可因為換版就不見）：小卡標題 tt、同行 mt、同房安排依據 rb、取消報名 cx（12/5（六）23:59 截止，後台同一時間關；寺方 12-01 由 12/10 改 12/5）。 */
/* ★ 寺方本人 12-03 20:5x：取消截止改 12/10 23:59（取代 12-01 的 12/5）。CX_END＝第一個「關閉」時刻（12/11 00:00:00 台北）；後台（模組_自助取消.gs SC_CLOSE_MS_）同一刻起拒收——真正擋的是後台。
   截止前：取消鈕下一行「12/10（四）23:59 截止」；截止後：灰色不可按＋「線上取消已於 12/10（四）23:59 截止，如需取消請聯絡所屬分院。」（列印不印這兩樣） */
var CX_END = Date.parse('2026-12-11T00:00:00+08:00'), CX_TXT = '12/10（四）23:59';
var CX_MSG = '線上取消已於 ' + CX_TXT + ' 截止，如需取消請聯絡所屬分院。';
function ttHTML(r){ return r.tt ? '<div class="ck2tt">' + K.esc(r.tt).split('\u3000').map(function(x){ return '<span>' + x + '</span>'; }).join('\u3000') + '</div>' : ''; }
function cxHTML(r){
  if (C.now() >= CX_END) return '<span class="ck2cx ck2cxoff" role="button" aria-disabled="true">線上取消已截止</span><p class="ck2cxdl">' + K.esc(CX_MSG) + '</p>';
  return (r.cx && /^https:\/\/script\.google\.com\//.test(r.cx)) ? '<a class="ck2cx" href="' + K.esc(r.cx) + '" target="_blank" rel="noopener nofollow">不能來了？取消報名（也可以只取消幾位同行者）</a><p class="ck2cxdl">' + K.esc(CX_TXT) + ' 截止</p>' : ''; }
function tfOf(cd){ return (!CFG || cd.trial || cd.rec.vo || (CFG && CFG.open === false)) ? null : K.trainFirst(cd.rec, CFG.stg, CFG.brp, CFG.brpw, C.now(), bItems()); }
/* ★ 12-07 Q46：12/25 11:00～16:50 搭去程火車的人：火車那一塊放在入住報到上面（深色大鈕），入住報到放第二顆（淺色、不黏底）；16:50 起照舊 */
function cardHTML(cd, ci){ var tf = tfOf(cd); cd.tf = tf; var m = cardMain(cd, ci, tf ? brpHTML(cd, ci, tf) : ''); return jumpIn(m.slice(0, m.length - 6), cd, ci, tf) + (tf ? '' : brpHTML(cd, ci)) + cxHTML(cd.rec) + '</div>'; }
/* ★ 12-08 寺方「全部照建議」第 4 項：點名字後第一屏只有小卡，報到鈕在很下面 → 卡片頂端加「跳到報到」（現在有東西可以按才出） */
function jumpIn(m, cd, ci, tf){
  var t = '', l = '';
  if (tf && tf.lead){ t = 'ck2brp' + ci; l = '去程火車上車報到'; }
  /* ★ 12-08 驗證：全部已到（只剩「重新報到」）或「現在不用再按」時沒東西可按，不出 */
  else if ((m.indexOf('data-a="go"') >= 0 || m.indexOf('data-a="ok"') >= 0) && !/data-st="unhint">/.test(m)){ t = 'ck2s' + ci; l = K.act(CFG.stg, cd.code) || '報到'; }
  return m.replace('<!--ck2jump-->', t ? '<button type="button" class="ck2jump" data-a="jump" data-t="' + t + '">↓ 跳到報到（' + K.esc(l) + '）</button>' : '');
}
function bLabel(c){ var x = (CFG.brp || []).filter(function(y){ return y.c === c; })[0]; return x || { c:c, l:c }; }
function brpHTML(cd, ci, tf){
  var list = K.brpList(CFG && CFG.brp);
  if (!list.length || cd.trial || cd.rec.vo) return '';
  if (!tf && K.brpHide(cd.rec, CFG.stg, C.now())) return '';
  if (!tf && K.lull(CFG.stg, C.now())) return '';   // ★ 12-09 S3：入住報到 22:00 關了、12/26 00:00 還沒開＝不出「告訴小組長：我已上車」   // ★ 12-01 B：新的大「報到」鈕在時段內＝整塊不出（畫面上一次只有一顆深色大鈕）
  var r = cd.rec, now = C.now(), BI = bItems(), h = '<div class="ck2sec ck2brp' + (tf ? ' ck2tf' : '') + '" id="ck2brp' + ci + '"><div class="ck2stg">' + (tf ? (tf.lead ? '① 現在先按：' : '① ') + '去程火車上車報到' : '上車／入住回報（自己勾，給小組長對照）') + '</div>';
  if (tf && !cd.bs) cd.bs = 't25';   // ★ 12-07 Q46：火車先出＝預設就是去程火車
  var cov = (CFG.brp || []).filter(function(x){ return x.ck; }).map(function(x){ return x.l; });
  if (!K.brpOpen(CFG.brpw, now)){
    return h + '<div class="ck2b n">' + K.esc(K.whenTxt(CFG.brpw[0]).replace(' 當天', '') || '12/24') + ' 起開放。到時候上了車、進了飯店，在這裡勾「我已上車／我已入住」。</div></div>';
  }
  if (!cd.bs || !list.some(function(x){ return x.c === cd.bs; })){ cd.bs = K.brpPick(list, now, r, BI); cd.bchk = null; cd.bcf = ''; }
  var c = cd.bs, S = bLabel(c), act = S.h ? '已入住' : '已上車', mine = K.brpMine(BI, r.k, c);
  if (!cd.bchk) cd.bchk = (r.ps || []).filter(function(p){ return !(mine[p.i] && mine[p.i].m === 'u'); }).map(function(p){ return p.i; });
  h += '<label class="ck2lb" for="ck2bs' + ci + '">趟次</label><select class="ck2sel" id="ck2bs' + ci + '" data-a="bst" data-c="' + ci + '">' +
    list.map(function(x){ return '<option value="' + K.esc(x.c) + '"' + (x.c === c ? ' selected' : '') + '>' + K.esc(x.l) + (K.brpEnded(x, now) ? '（已截止）' : '') + '</option>'; }).join('') + '</select>';
  /* ★ 12-05 寺方本人 15:0x「每段行程結束後就截止報到」：這一趟過了截止＝不畫勾選、不送任何東西（後端也擋） */
  if (K.brpEnded(S, now)) return h + bNote(r, c, S, now, act) + '<div class="ck2b n" data-st="bend"><b>報到時間已結束，請洽櫃台</b>「' + K.esc(S.l) + '」已截止，不能再勾。</div></div>';
  var nm = function(ids){ return ids.map(function(i){ var p = (r.ps || []).filter(function(x){ return x.i === i; })[0]; return p ? K.short(p) : '第 ' + (i + 1) + ' 位'; }).join('、'); };
  var on = (r.ps || []).filter(function(p){ return mine[p.i] && mine[p.i].m === 'u'; });
  if (cd.bcf){
    var ids = cd.bcf === 'x' ? on.map(function(p){ return p.i; }) : cd.bchk.filter(function(i){ return !(mine[i] && mine[i].m === 'u'); });
    var miss = (r.ps || []).filter(function(p){ return ids.indexOf(p.i) < 0 && !(mine[p.i] && mine[p.i].m === 'u'); }).map(K.short);
    if (ids.length){
      h += '<div class="ck2cf" id="ck2bcf' + ci + '" data-st="bconfirm"><div class="ck2cft">請再確認一次：' + K.esc(S.l) + '</div>' +
        '<div class="ck2cfl"><span>' + (cd.bcf === 'x' ? '取消這幾位的勾選（按錯了）' : '這幾位' + act) + '</span><b>' + K.esc(nm(ids)) + '</b>（共 ' + ids.length + ' 位）</div>' +
        (cd.bcf === 'u' ? '<div class="ck2cfl' + (miss.length ? ' miss' : '') + '"><span>沒勾（小組長那邊會顯示「本人還沒勾」）</span><b>' + (miss.length ? K.esc(miss.join('、')) : '沒有，全部都勾了') + '</b></div>' : '') +
        '<div class="ck2cfb"><button type="button" class="ck2go" id="ck2bok' + ci + '" data-a="bok" data-c="' + ci + '">確定送出</button>' +
        '<button type="button" class="ck2back" data-a="bback" data-c="' + ci + '">回上頁（改勾選）</button></div></div>';
      return h + '</div>';
    }
    cd.bcf = '';
  }
  h += bNote(r, c, S, now, act);   // ★ 12-20
  (r.ps || []).forEach(function(p){
    var m = mine[p.i], id = 'ck2b_' + ci + '_' + p.i, W = '<span class="ck2w"><em>' + K.role(p) + '</em>' + K.esc(K.who(p));
    if (m && m.m === 'u') h += '<div class="ck2p done nt' + (m.s === 'q' && m.fail ? ' nq' : '') + '" data-i="' + p.i + '"><span class="ck2lock" aria-hidden="true">' + (m.s !== 'q' ? '' : m.fail ? '！' : '…') + '</span>' + W + '<span class="ck2s">' + act + '（' + K.esc(m.hm) + ' 勾的）：' + (m.s !== 'q' ? '已送給小組長' : m.fail ? '還沒送出，有網路會自動再送' : '正在送出') + '</span></span></div>';   // ★ 12-20 沒有回音可以確認：不用綠、不用 ✓
    else h += '<label class="ck2p due" for="' + id + '"><input type="checkbox" id="' + id + '" data-a="bt" data-c="' + ci + '" data-i="' + p.i + '"' + (cd.bchk.indexOf(p.i) >= 0 ? ' checked' : '') + '>' + W + '</span></label>';
  });
  var n = cd.bchk.filter(function(i){ return !(mine[i] && mine[i].m === 'u'); }).length;
  if (on.length < (r.ps || []).length) h += '<button type="button" class="ck2bgo' + (tf && c === 't25' ? ' ck2bgo1' : '') + '" id="ck2bgo' + ci + '" data-a="bgo" data-c="' + ci + '"' + (n ? '' : ' disabled') + '>' + K.esc(bBtnTxt(cd, n)) + '</button>';   // ★ 12-01 B：淺色細框（不是深色實心）
  if (on.length) h += '<button type="button" class="ck2back" style="margin-top:10px" data-a="bundo" data-c="' + ci + '">按錯了，取消剛剛的勾選</button>';
  if (tf && c === 't25') h += '<p class="ck2fine">上了火車就勾、按上面這顆，小組長那邊 1～2 分鐘內會看到。報名者可以一起替同行者勾（同一筆報名）。</p>';
  else h += '<p class="ck2fine">這是給小組長對照用的，不是報到；勾了就算。' + (cov.length ? K.esc(cov.join('、')) + '：到時候按「報到」就算您自己勾了。' : '') + '報名者可以一起替同行者勾（同一筆報名）。</p>';
  return h + '</div>';
}
/* ★ 12-20 主線裁決：「告訴小組長」這一塊後台沒有回音，只分「還沒送出／正在送／已送給小組長」，不用綠、不用 ✓、不叫人去櫃台。
   這一趟截止後才送到或還沒送到（後台照收到的時間擋，不會寫進去）→ 請他直接跟小組長說 */
function bNote(r, c, S, now, act){
  var BI = bItems(), g = { q:[], w:[], s:[], z:[] }, end = K.brpEnded(S, now), box = function(cl, st, t, L, x){ return L.length ? '<div class="ck2b ' + cl + '" data-st="' + st + '"><b>' + K.esc(t) + '</b>' + L.map(function(n){ return '<span class="ck2nw">' + K.esc(n) + '</span>'; }).join('、') + '<br>' + x + '</div>' : ''; };
  (r.ps || []).forEach(function(p){ var it = null;
    BI.forEach(function(x){ if (x.k === r.k && x.st === c && x.ids.indexOf(p.i) >= 0 && (!it || (x.at0 || 0) >= (it.at0 || 0))) it = x; });
    if (!it) return;
    var kd = it.s === 'q' ? (end ? 'z' : it.fail ? 'q' : 'w') : S.e && (it.sentAt || 0) + OFF >= S.e ? 'z' : 's', un = it.mark !== 'u';
    if (un && (kd === 's' || kd === 'w')) return;
    g[kd].push(K.short(p) + (un ? '（取消）' : '') + ' ' + it.hm); });
  return box('r', 'bz', '沒有趕上截止，小組長那邊看不到', g.z, '請直接跟小組長說一聲。') +
    box('r', 'bq', '還沒送出，有網路會自動再送', g.q, '這支手機已經記下來，不用再按。') +
    box(g.w.length ? 'y' : 'n', 'bs', (g.w.length ? '正在送給小組長：' : '已送給小組長：') + act, g.s.concat(g.w), '不用再按。'); }
function bRefresh(ci){
  var cd = CARDS[ci]; if (!cd || !cd.bs) return; var b = $('ck2bgo' + ci); if (!b) return;
  var mine = K.brpMine(bItems(), cd.rec.k, cd.bs), n = cd.bchk.filter(function(i){ return !(mine[i] && mine[i].m === 'u'); }).length;
  b.textContent = bBtnTxt(cd, n); b.disabled = !n;
}
function bBtnTxt(cd, n){ return cd.tf && cd.bs === 't25' ? K.t25Btn(n) : K.brpBtn(bLabel(cd.bs)); }
function bSend(ci){
  var cd = CARDS[ci]; if (!cd || cd.bbusy || !cd.bcf) return;
  var r = cd.rec, c = cd.bs, mark = cd.bcf, mine = K.brpMine(bItems(), r.k, c);
  if (K.brpEnded(bLabel(c), C.now())){ cd.bcf = ''; render(); return; }   // ★ 12-05 確認頁停太久、過了截止：不送
  var ids = mark === 'x' ? (r.ps || []).filter(function(p){ return mine[p.i] && mine[p.i].m === 'u'; }).map(function(p){ return p.i; }) : cd.bchk.filter(function(i){ return !(mine[i] && mine[i].m === 'u'); });
  cd.bcf = '';
  if (!ids.length){ render(); return; }
  cd.bbusy = true; var b = $('ck2bok' + ci); if (b) b.disabled = true;
  var ms = C.now(), op = K.op(rnd()), line;
  try { line = K.brpLine(r, c, ids, op, K.iso(ms), (SRC && SRC.s) || 'p', mark); }
  catch (e){ cd.bbusy = false; render(); return; }
  var it = { k:r.k, st:c, ids:ids, mark:mark, op:op, line:line, at0:Date.now(), hm:K.hm(ms), s:'q', fail:0 };
  bPut(it);                                       /* 先存：送不出去也不會丟 */
  cd.bchk = mark === 'x' ? ids.slice() : cd.bchk.filter(function(i){ return ids.indexOf(i) < 0; });
  cd.bbusy = false; render();                     /* 樂觀：立刻顯示「已送出」 */
  bTrySend(it).then(function(){ if (C.active) render(); });
}
/* ★ 12-20 沒確認的框（綠框只在後台有紀錄時才出）。a＝哪一段報到、n＝名字、by＝最晚幾點 */
var MEM_BOX = '<div class="ck2b y" data-st="mem" role="note"><b>這支手機不能存資料（例如用私密瀏覽）</b>請先不要關掉這一頁，看到綠色「工作人員看得到了」再關。</div>';
/* ★ 12-20 第三版：所有「請到櫃台出示這個畫面」都用這一個，只改這一行（試按那一句是講領小卡，意思不同，沒有併進來） */
var DESK = '請先告訴小組長；小組長沒辦法時，再到櫃台報姓名';   // ★ 寺方 12-20 22:36：「先告訴小組長，沒辦法才到櫃台報姓名」
/* ★ 12-20 主線裁決：讀不到後台紀錄時，不說沒成功、不催去櫃台；先照常做、告訴小組長 */
function usual(c){ return '請先照常' + ({ 'in':'入住', 'b26am':'上車' }[c] || '進場'); }
function blindTxt(c){ return '這支手機已經送出，不用再按。' + usual(c) + '，並告訴小組長。看得到結果時，這裡會自動更新。'; }
function pastBox(kd, a, n, by, c){
  var SHOW = DESK + '，工作人員會幫您確認。', T = {
    blindr:['r', 'blind', '：現在看不到報到結果', blindTxt(c)],
    blind:['y', 'blind', '：現在看不到報到結果', blindTxt(c)],
    late:['r', 'qlate', '還沒完成：網路一直不通，報到已經截止', '這支手機有記下您按下的時間，' + SHOW],
    over:['r', 'over', '還沒完成：報到截止以後才送到', SHOW],
    lost:['r', 'lost', '還沒完成：還沒收到工作人員的確認', '報到時間已經過了，' + SHOW],
    q:['r', 'q', '還沒完成：網路不通', '記在這支手機，還沒送出。連上網會自動送出，不用再按。到 ' + by + '還連不上，' + DESK + '。'],
    stale:['y', 'stale', '：送出超過 10 分鐘，還沒收到工作人員的確認', SHOW.replace('。', '，不用再按一次。')],
    chk:['y', 'chk', '：請到櫃台確認這幾位', '工作人員收到了，但報名資料在您查詢後有更動，要當面確認一下。'],
    rv:['y', 'rv', '：' + K.RV.h, K.RV.why + '還要報到的話，到這一段再報一次；有疑問請到櫃台。'],   // ★ 12-22 T181（字句見 K.RV）
    mid:['y', 'mid', '：還在確認', '已送出，不用再按。' + usual(c) + '，確認好了這裡會自動更新。'],
    look:['y', 'look', '：正在查工作人員那邊的紀錄', '請等一下，這裡會自動更新。不用再按。'],
    wait:['y', 's', '：已送出，等工作人員確認（約 1～2 分鐘）', '不用再按。請先留著這個畫面，確認好了這裡會自動更新。'] }[kd];
  return '<div class="ck2b ' + T[0] + '" data-st="' + T[1] + '" data-past="1"><b>' + K.esc(a + T[2]) + '</b>' + K.esc(n) + '<br>' + K.esc(T[3]) + '</div>'; }
function pastHTML(cd, c, L){ var P = K.past(cd.rec, CFG.stg, cd.live, L, c, C.now(), OFF, cd.bl || fbNew(cd), cd.bl);
  return P.map(function(x){ return pastBox(x.kd, K.act(CFG.stg, x.c), x.nm.join('、'), K.dlTxt(CFG.stg, x.its), x.c); }).join('') + (C.memOnly && P.some(function(x){ return x.kd !== 'chk'; }) ? MEM_BOX : ''); }
function cardMain(cd, ci, pre){
  var r = cd.rec, L = items(), h = '<div class="ck2card" id="ck2c' + ci + '">' + (CARDS.length > 1 ? '<small>第 ' + (ci + 1) + ' 筆（共 ' + CARDS.length + ' 筆）</small>' : '') +
    ttHTML(r) + focusHead(r) + '<!--ck2jump-->', fi = (FOCUS && FOCUS.k === r.k) ? FOCUS.i : null, rows = [['所屬分院', r.br], ['同行者', K.mates(r, fi)]], card = ('rm' in r) && !(CFG && CFG.open === false);   // ★ 12-01 小卡還沒公告（v.json open:false）＝就算資料帶了房號也不畫
  var pc = !(CFG && CFG.open === false) ? K.cardOf(r, fi == null ? 0 : fi) : null;   // ★ 12-02 紙本小卡全部格（點的那一位自己那一張）
  var rowH = function(x){ return '<div class="ck2r' + (x[2] === 2 ? ' seg' : x[2] || /\n/.test(String(x[1] || '')) ? ' long' : '') + (x[0] === '同房安排依據' ? ' ck2rb' : '') + '"><span>' + x[0] + '</span><b>' + K.esc(x[1] || '—').replace(/\n/g, '<br>') + '</b></div>'; };
  if (pc){
    h += rows.map(rowH).join('') + pc.t.map(function(x){ return rowH([x[0], x[1], x[0] === '同房安排依據' ? 1 : 0]); }).join('');
    if (pc.b.length) h += '<div class="ck2h">交通與攜帶物品</div>' + pc.b.map(function(x){ return rowH([x[0], x[1], 2]); }).join('');
    h += '<button type="button" class="ck2prtb" data-a="prt" data-c="' + ci + '">列印這張小卡</button>';   // ★ 12-03 寺方「列印也是完整版」：只印這張卡（prtMake）
  } else if (K.noCard(r, fi == null ? 0 : fi, CFG)){   // ★ 12-02 B：這一筆有小卡、只有這一位沒有 → 講清楚去哪裡查，不畫本人那一行的房號車次（會看錯）
    h += rows.map(rowH).join('') + '<div class="ck2b ck2nocd" role="note">' + K.esc(K.noCardMsg(r, fi == null ? 0 : fi)) + '</div>';
  } else {
    if (card) rows = rows.concat([['飯店', r.ho], ['房號', r.rm]], r.rb ? [['同房安排依據', r.rb, 1]] : [], [['車次', r.bus], ['小組', r.gp], ['組長', r.ld]]);
    h += rows.map(rowH).join('');
    if (!card) h += '<small>小組、車次、房號尚未公布，公布後在這裡就查得到。</small>';
  }
  if (r.vo) return h + '</div>';   // ★ 12-02 志工卡（沒有動土報名）：只看小卡，不在這裡報到
  var now = C.now(), pk = K.pick(r, CFG.stg, now), cm = pk.why === 'closed' ? K.closedMsg(r, CFG.stg, now) : null;
  /* ★ 11-16 試按：還沒開放時，可以把整個流程按一遍；最後只顯示「這是試按」，不存、不送（不叫 putItem／trySend） */
  var lull = K.lull(CFG.stg, now);   // ★ 12-09 S3
  var trial = !!(cm && cm.pre && !lull && cd.trial && K.nextOpen(r, CFG.stg, now).some(function(w){ return w.c === cd.trial; }));
  if (!trial && (cd.trial || cd.tdone)){ cd.trial = ''; cd.tdone = null; cd.cf = false; }   // 開放了（或試按的階段過了）：自動離開試按
  var c = trial ? cd.trial : (cd.code && (cd.code === pk.cur || pk.alts.indexOf(cd.code) >= 0) ? cd.code : pk.cur);
  if (c !== cd.code){ cd.checked = c ? defOf(cd, c, L) : []; cd.touched = false; cd.cf = false; cd.redo = false; cd.rcf = false; }   // 時間窗換了（例如過了午夜）：重算預設
  cd.code = c;
  if (pre) h += pre;   // ★ 12-07 Q46：火車那一塊放在入住報到上面
  h += '<div class="ck2sec ck2sep" id="ck2s' + ci + '"></div>';
  if (typeof window.ghvOpen === 'function' && document.getElementById('ghv2')) h += '<button type="button" class="ck2how" data-a="howto">不會按？看影片 ▶</button>';   // ★ 12-08 主線交辦：報到區加「不會按？看影片」＝打開首頁的片2（個人報到）；別的頁沒有片2就不畫   // ★ 12-02 報到這一段不再包一層：黏底的 .ck2bar 的容器要是整張卡（只包報到段的話，停在卡片頂時大鈕會被卡在這一段的頂端、露不出來）
  h += pastHTML(cd, c, L);   // ★ 12-20 別段還沒確認的先講（時間窗關了、下一段開了都看得到），放在綠框上面
  if (!c){
    /* ★ 12-05 寺方本人「輸入自己的號碼後，進入後即可有一個按鈕是報到」：沒開放／已結束也一定看得到報到大鈕。
       還沒開放＝「未開放」樣式，按了只在按鈕上方講一句人話、不送任何東西；已結束＝寫「報到時間已結束，請洽櫃台」；
       之前已報到過的段（Firebase 或這支手機送過）先列出來，不會因為時間窗關了就看不到 ✓。 */
    var dn = K.doneList(r, CFG.stg, cd.live, L, fi);
    if (dn.length) h += '<div class="ck2b g" data-st="done"><b>已報到 ✓</b>' + dn.map(function(x){ return K.esc(x); }).join('<br>') + '</div>';
    /* ★ 寺方本人 12-08 16:5x 飯店報到 12/25 晚上 10 點關閉：剛關掉、這一位還沒報到的那一段講清楚（全部結束後照舊「報到時間已結束，請洽櫃台」） */
    var sh = cm && cm.pre ? K.shutMsg(r, CFG.stg, now, cd.live, L, fi) : null;
    if (sh) h += '<div class="ck2b r" data-st="shut" role="note"><b>' + K.esc(sh.main) + '</b>工作人員可以幫您補報到或更正。</div>';
    if (cm){
      var tap = cd.preTap && Date.now() - cd.preTap < 60000, nx = K.nextOpen(r, CFG.stg, now);
      if (cm.pre){
        h += '<div class="ck2b n" data-st="closed"><b>' + K.esc(cm.main) + '</b>' + nx.map(function(w){ return K.esc(K.act(CFG.stg, w.c) + '：' + K.whenTxt(w.f) + '開放'); }).join('<br>') + '</div>' +
          '<div class="ck2bar" id="ck2bar' + ci + '"><div class="ck2sum' + (tap ? ' ck2tap' : '') + '" id="ck2pm' + ci + '" role="status" aria-live="polite">' +
          (tap ? '現在還不能報到，剛剛那一下沒有送出任何東西。' + K.esc(cm.main) + '，到時候打開這一頁再按一次就好。' : '報到還沒開放：' + K.esc(cm.main)) + '</div>' +
          '<button type="button" class="ck2go ck2pre" id="ck2pre' + ci + '" data-a="pre" data-c="' + ci + '" aria-disabled="true" aria-describedby="ck2pm' + ci + '"><span class="l1">' + K.esc(K.act(CFG.stg, cm.code)) + '</span><span class="l2">尚未開放．' + K.esc(K.whenTxt(nx.length ? nx[0].f : '')) + '起可以按</span></button></div>' +
          (lull ? '' : '<button type="button" class="ck2try" id="ck2try' + ci + '" data-a="try" data-c="' + ci + '" data-code="' + K.esc(cm.code) + '">試按報到（測試，不會送出）</button>' +
          '<p class="ck2fine">可以先練習一次：畫面流程跟當天一模一樣，最後不會送出、不會記錄，也不會算成已報到。正式開放後這顆測試鈕會自動不見。</p>');   // ★ 12-09 S3：入住報到關了以後不出試按
      } else {
        h += '<div class="ck2bar" id="ck2bar' + ci + '"><div class="ck2sum' + (tap ? ' ck2tap' : '') + '" id="ck2pm' + ci + '" role="status" aria-live="polite">' +
          (tap ? '自助報到已經結束，剛剛那一下沒有送出任何東西。要報到或更正，請到櫃台找工作人員。' : '自助報到的時間已經過了。') + '</div>' +
          '<button type="button" class="ck2go ck2pre ck2end" id="ck2pre' + ci + '" data-a="pre" data-c="' + ci + '" aria-disabled="true" aria-describedby="ck2pm' + ci + '"><span class="l1">' + K.esc(cm.main) + '</span></button></div>';
      }
    } else h += '<div class="ck2b n">今天這一筆不需要自助報到；有疑問請洽櫃台。</div>';
    return h + '</div>';
  }
  if (trial){
    h += '<div class="ck2b t" data-st="trial"><b>測試中、不會送出、不會記錄</b>這是練習；正式報到：' + K.esc(cm.main) + '。<br><button type="button" class="ck2btn2" data-a="tend" data-c="' + ci + '">結束測試</button></div>';
    if (cd.tdone){
      var td = cd.tdone;
      h += '<div class="ck2stg">' + K.esc(K.act(CFG.stg, c)) + '（測試）</div><div class="ck2b t" data-st="tdone"><b>✓ 測試成功：當天按這顆就完成報到，領小卡請到櫃台出示這個畫面</b>剛剛測試的：' + K.esc(td.on.join('、')) + '（共 ' + td.on.length + ' 位）' +
        (td.miss.length ? '；沒勾：' + K.esc(td.miss.join('、')) : '') + '。<br>這是測試，沒有送出、沒有記錄，還不算報到。' + K.esc(cm.main) + '，到時候請再按一次正式報到。</div>' +
        '<button type="button" class="ck2back" data-a="tagain" data-c="' + ci + '">再測試一次</button>' +
        '<button type="button" class="ck2back" style="margin-top:10px" data-a="tend" data-c="' + ci + '">結束測試</button>';
      return h + '</div>';
    }
  }
  if (!trial && cd.redo) return h + redoHTML(cd, ci, c, L, sec0(pre, cd), tfOn(pre, cd)) + '</div>';
  if (cd.cf){
    var inf = K.confirmInfo(r, c, cd.checked, cd.live, L);
    if (inf.on.length){
      h += '<div class="ck2cf" id="ck2cf' + ci + '" data-st="confirm"><div class="ck2cft">請再確認一次：' + K.esc(K.act(CFG.stg, c)) + (trial ? '（測試）' : '') + '</div>' +
        '<div class="ck2cfl"><span>這幾位報到</span><b>' + K.esc(inf.on.join('、')) + '</b>（共 ' + inf.on.length + ' 位）</div>' +
        '<div class="ck2cfl' + (inf.miss.length ? ' miss' : '') + '"><span>沒勾（這次不報到）</span><b>' + (inf.miss.length ? K.esc(inf.miss.join('、')) : '沒有，全部都勾了') + '</b></div>' +
        '<div class="ck2cfb"><button type="button" class="ck2go" id="ck2ok' + ci + '" data-a="ok" data-c="' + ci + '">' + (trial ? '確定（測試，不會送出）' : '確定送出') + '</button>' +
        '<button type="button" class="ck2back" id="ck2back' + ci + '" data-a="back" data-c="' + ci + '">回上頁（改勾選）</button></div>' +
        '<p class="ck2fine">' + (trial ? '這是測試：按「確定」也不會送出、不會記錄。' : '送出後就記錄了；沒勾的人之後到了，還可以在這一頁再補報。') + '</p></div>';
      return h + '</div>';
    }
    cd.cf = false;   // 確認的這段時間大家都被別人報到了：回到一般畫面
  }
  var lab = K.stgLabel(CFG.stg, c), mine = L.filter(function(it){ return it.k === r.k && it.st === c; });
  var sec = !!(pre && cd.tf && cd.tf.lead);   // ★ 12-07 Q46：火車還有人沒勾＝入住報到是第二顆（淺色、不黏底）
  h += '<div class="ck2stg">' + (tfOn(pre, cd) ? '② 到了飯店再按：' : '') + K.esc(K.act(CFG.stg, c)) + '</div>';   // ★ 12-09 寺方「火車那一區還在畫面上時，入住報到那一區一直寫著「② 到了飯店再按」」：看火車區在不在，不看火車勾完沒（★ 12-20 補回）
  /* 狀態橫幅：綠＝已確認、黃＝已送出、紅底＝網路不通暫存中 */
  /* ★ 12-08 重新報到「只讀最新的」：每一位只看這支手機對他最新的那一次；被後來那一次蓋掉的不再列 */
  mine = mine.map(function(it){ var cur = (it.ids || []).filter(function(i){ return K.lastIt(r, i, c, L) === it; }), crm = (it.rm || []).filter(function(i){ return K.lastIt(r, i, c, L) === it; });
    return (cur.length || crm.length) ? Object.assign({}, it, { ids:cur, rm:crm }) : null; }).filter(Boolean);
  var reNow = mine.filter(function(it){ return it.re; });
  mine = mine.filter(function(it){ return it.ids.length; });
  var ok = mine.filter(function(it){ return it.s === 'c'; }), sent = mine.filter(function(it){ return it.s === 's' || (it.s === 'q' && !it.fail); }), q = mine.filter(function(it){ return it.s === 'q' && it.fail; });
  var nm = function(ids){ return ids.map(function(i){ var p = (r.ps || []).filter(function(x){ return x.i === i; })[0]; return p ? K.short(p) : '第 ' + (i + 1) + ' 位'; }).join('、'); };
  /* ★ 12-16 A03（寺方 12-16 定 30 分）：後台對「截止前按下、截止後 30 分內送到」照收（離線晚送）。超過了送到也只會進待確認 →
     截止 30 分後還送不出去，改請他到櫃台；之前照舊「連上網會自動送出」，並先講清楚 30 分這條線（不叫人再按） */
  if (q.length && K.qState(CFG.stg, q, r.k, C.now()) === 'late') h += '<div class="ck2b r" data-st="qlate"><b>網路一直不通，報到已經截止</b>這支手機有記下您按下的時間（' + K.esc(q[q.length - 1].hm) + '），' + DESK + '，工作人員會幫您確認。</div>';
  else if (q.length) h += '<div class="ck2b r" data-st="q"><b>網路不通，這支手機已經記下來</b>連上網會自動送出，不用再按。到 ' + K.esc(K.dlTxt(CFG.stg, q)) + '還連不上，' + DESK + '。</div>';   // ★ 12-20 寫出幾點（照後台的規則）　★ 12-09 寺方「照建議」S2：跟自動重送一致（每 5 秒＋一連上網就重送），不叫人再按
  if (C.memOnly && (q.length || sent.length)) h += MEM_BOX;   // ★ 12-16 BUG-1：手機存不了資料時提示先不要關這一頁
  /* ★ 複審 11-07：送出超過 C.T.stale（★ 12-20 改 10 分鐘）還沒確認（例如階段跟收件時間不符、這一筆查不到，後端放進待櫃台確認）→
     不再說「1～2 分鐘內會看到」，改請他到櫃台（不解鎖、不重送：後端可能已經收到，只是要人工確認） */
  var ageOf = function(it){ return it.s === 's' ? K.age(Date.now() - (it.sentAt || it.at0 || 0)) : 0; }, nmI = function(a){ return nm([].concat.apply([], a.map(function(it){ return it.ids; }))); };
  var old5 = sent.filter(ageOf), fresh = sent.filter(function(it){ return !ageOf(it); }), stale = sent.filter(function(it){ return ageOf(it) === 2; }), mid = old5.filter(function(it){ return ageOf(it) === 1; });   // ★ 12-20 5～10 分鐘先寫「還在確認」
  if (fresh.length) h += '<div class="ck2b y" data-st="s"><b>已送出，等工作人員確認（約 1～2 分鐘）</b>' + K.esc(nm([].concat.apply([], fresh.map(function(it){ return it.ids; })))) + (C.memOnly ? '：已送出，不用再按（這一頁開著就記得）。' : '：已送出、這支手機記住了，不用再按。') + '<br>工作人員 1～2 分鐘內會看到。</div>';   // ★ 12-16 寺方「照建議」：黃框還沒有後台回音，標題不寫「已報到 ✓」（只有綠框寫）；下面的字不改
  if (old5.length && cd.bl) h += pastBox('blind', K.act(CFG.stg, c), nmI(old5) + '（' + old5[old5.length - 1].hm + ' 送出）', '', c);   // ★ 12-20 讀取失敗
  else if (old5.length && !fbNew(cd)) h += pastBox('look', K.act(CFG.stg, c), nmI(old5), '');
  else if (mid.length) h += pastBox('mid', K.act(CFG.stg, c), nmI(mid) + '（' + mid[mid.length - 1].hm + ' 送出）', '', c);
  if (stale.length && !cd.bl && fbNew(cd)) h += '<div class="ck2b y" data-st="stale"><b>送出超過 10 分鐘，工作人員那邊還沒看到</b>' + K.esc(nm([].concat.apply([], stale.map(function(it){ return it.ids; })))) + '（' + K.esc(stale[stale.length - 1].hm) + ' 送出）<br>' + DESK + '，工作人員會幫您確認，不用再按一次。</div>';
  var okIn = [], okChk = [], okUn = [], okRv = [];   // ★ 12-20 還沒讀到後台時看上次確認時記下的（K.got）；不知道的（okUn）出黃框
  ok.forEach(function(it){ var mv = K.moved(it, cd.live, L); it.ids.forEach(function(i){ var g = K.got(it, i, cd.live); var rvI = K.T181 && (it.rv || []).indexOf(i) >= 0; if (g === null && mv && !rvI) return; (g ? okIn : g === null ? (rvI ? okRv : okChk) : okUn).push(i); }); });   // ★ 12-22 T181 okRv＋T001 被後來的操作改掉的不出「請到櫃台確認」（整合）
  if (okUn.length) h += pastBox(cd.bl ? 'blind' : 'look', K.act(CFG.stg, c), nm(okUn), '', c);
  var nmT = function(ids){ return ids.map(function(i){ var p = (r.ps || []).filter(function(x){ return x.i === i; })[0], st0 = p ? K.state(r, p, c, cd.live, L) : null; return (p ? K.short(p) : '第 ' + (i + 1) + ' 位') + (st0 && st0.hm ? ' ' + st0.hm : ''); }).join('、'); };   // ★ 12-08 第 28 項
  if (okIn.length) h += '<div class="ck2b g" data-st="c"><b>已報到 ✓（工作人員看得到了）</b>' + K.esc(lab) + '：' + nmT(okIn).split('、').map(function(x){ return '<span class="ck2nw">' + K.esc(x) + '</span>'; }).join('、') + '<br>領房卡、小卡時請出示這個畫面。</div>';
  if (cd.err) h += '<div class="ck2b r" data-st="err" role="alert"><b>' + K.esc(cd.err) + '</b>請到櫃台，工作人員會幫您報到。</div>';   // ★ 12-02 講人話；技術細節只寫 console
  var rmS = reNow.filter(function(it){ return it.rm.length; });
  /* ★ 12-20 重新報到的取消：後台確認、而且真的取消了才綠；沒送出去紅；其他黃（原本沒確認也寫「已重新報到 ✓」） */
  var rG = { g:[], k:[], q:[], t:[], m:[], w:[] }, rHm = '';
  rmS.forEach(function(it){ it.rm.forEach(function(i){ var g = it.s === 'c' ? K.got(it, i, cd.live) : 0, ag = ageOf(it); if (g && g.hm > it.hm) return;   // ★ 12-20 第三版：取消以後這一位又報到好了，不用再提醒
    var kd = g === null ? 'g' : g ? 'k' : it.s === 'q' && it.fail ? 'q' : !ag || !(cd.bl || fbNew(cd)) ? 'w' : ag === 2 || cd.bl ? 't' : 'm'; rG[kd].push(i); if (kd === 'g') rHm = it.hm; }); });
  if (rG.q.length) h += '<div class="ck2b r" data-st="redo"><b>重新報到還沒送出：網路不通</b>要取消的：' + K.esc(nm(rG.q)) + '。連上網會自動送出，不用再按。到 ' + K.esc(K.dlTxt(CFG.stg, rmS)) + '還連不上，' + DESK + '。</div>';
  if (rG.t.length && cd.bl) h += '<div class="ck2b y" data-st="redo"><b>重新報到：現在看不到結果</b>要取消的：' + K.esc(nm(rG.t)) + '。這支手機已經送出，不用再按。請告訴小組長。看得到結果時，這裡會自動更新。</div>';
  else if (rG.t.length) h += '<div class="ck2b y" data-st="redo"><b>重新報到送出超過 10 分鐘，還沒收到工作人員的確認</b>要取消的：' + K.esc(nm(rG.t)) + '。' + DESK + '，不用再按一次。</div>';
  if (rG.m.length) h += '<div class="ck2b y" data-st="redo"><b>重新報到：還在確認</b>要取消的：' + K.esc(nm(rG.m)) + '。已送出，不用再按。確認好了這裡會自動更新。</div>';
  if (rG.w.length) h += '<div class="ck2b y" data-st="redo"><b>重新報到已送出，等工作人員確認（約 1～2 分鐘）</b>要取消的：' + K.esc(nm(rG.w)) + '。</div>';
  if (rG.k.length) h += '<div class="ck2b y" data-st="redo"><b>請到櫃台確認要取消的這幾位</b>' + K.esc(nm(rG.k)) + '：工作人員收到了，但還沒有取消。</div>';
  if (rG.g.length) h += '<div class="ck2b g" data-st="redo"><b>已重新報到 ✓ ' + K.esc(rHm) + '（以這一次為準）</b>取消之前的報到：' + K.esc(nm(rG.g)) + '<br>工作人員看得到了。</div>';
  if (okRv.length) h += '<div class="ck2b y" data-st="rv"><b>' + K.esc(K.RV.h) + '</b>' + K.esc(nm(okRv)) + '：' + K.esc(K.RV.why) + '還要報到的話，在下面勾選名字、再按一次報到；有疑問請到櫃台。</div>';   // ★ 12-22 T181（字句見 K.RV）
  if (okChk.length) h += '<div class="ck2b y" data-st="chk"><b>請到櫃台確認這幾位</b>' + K.esc(nm(okChk)) + '：工作人員收到了，但報名資料在您查詢後有更動，要當面確認一下。</div>';
  /* 一人一行 */
  (r.ps || []).forEach(function(p){
    var s = K.state(r, p, c, cd.live, L), id = 'ck2_' + ci + '_' + p.i, w = '<span class="ck2w"><em>' + K.role(p) + '</em>' + K.esc(K.who(p)) + '</span>';
    var W = function(st){ return '<span class="ck2w"><em>' + K.role(p) + '</em>' + K.esc(K.who(p)) + '<span class="ck2s">' + st + '</span></span>'; };   // 狀態放在名字下面（名字不會被擠成兩行）
    if (s.k === 'done') h += '<div class="ck2p done" data-i="' + p.i + '"><span class="ck2lock" aria-hidden="true">✓</span>' + W('已報到 ✓ ' + K.esc(s.hm) + '（' + K.esc(srcL(s.src)) + (s.cf ? '，工作人員已確認' : '') + '）') + '</div>';
    else if (s.k === 'chk') h += '<div class="ck2p pend" data-i="' + p.i + '"><span class="ck2lock" aria-hidden="true">?</span>' + W('已收到，請到櫃台確認') + '</div>';
    else if (s.k === 'pend') h += '<div class="ck2p pend" data-i="' + p.i + '"><span class="ck2lock" aria-hidden="true">' + (s.fail ? '！' : '…') + '</span>' + W(s.fail ? '還沒送出（記在這支手機），連上網會自動送出' : K.esc(s.hm) + ' 已送出，等工作人員確認') + '</div>';
    else if (s.k === 'due') h += '<label class="ck2p due" data-i="' + p.i + '" for="' + id + '"><input type="checkbox" id="' + id + '" data-a="t" data-c="' + ci + '" data-i="' + p.i + '"' + (cd.checked.indexOf(p.i) >= 0 ? ' checked' : '') + '>' + (s.un ? W('已取消之前的報到（' + K.esc(s.hm || '') + ' 重新報到）') : s.ot ? W('已被改成沒報到（別支手機或工作人員），要報到請再勾') : w) + '</label>';
    else { var oc = K.openCodes(CFG.stg, C.now()), o = s.other.filter(function(x){ return x !== c && oc.indexOf(x) >= 0; }).map(function(x){ return K.stgLabel(CFG.stg, x); });
      h += '<div class="ck2p na" data-i="' + p.i + '"><span class="ck2lock" aria-hidden="true">－</span>' + W('這一段不用報到' + (o.length ? '（要報的是：' + K.esc(o.join('、')) + '）' : '') + '') + '</div>'; }
  });
  var dueN = (r.ps || []).filter(function(p){ return K.state(r, p, c, cd.live, L).k === 'due'; }).length;
  if (dueN){
    var n = cd.checked.filter(function(i){ return (r.ps || []).some(function(p){ return p.i === i && K.state(r, p, c, cd.live, L).k === 'due'; }); }).length;
    /* ★ 12-02 摘要＋大鈕包在 .ck2bar：黏在螢幕底部（position:sticky），一家人多、名單很長也看得到按鈕 */
    var unH = unHint(cd, ci, c, L, rmS);
    h += unH + '<div class="ck2bar' + (sec ? ' ck2bar2' : '') + '" id="ck2bar' + ci + '"' + (unH && !n ? ' hidden' : '') + '><div class="ck2sum" id="ck2sum' + ci + '" aria-live="polite">' + K.esc(K.summary(r, c, cd.checked, cd.live, L)) + '</div>' +
      '<button type="button" class="ck2go' + (sec ? ' ck2go2' : '') + (tfOn(pre, cd) ? ' ck2two' : '') + '" id="ck2go' + ci + '" data-a="go" data-c="' + ci + '"' + (n ? '' : ' disabled') + '>' + (tfOn(pre, cd) ? '<span class="ck2g2">② 到了飯店再按</span><span class="ck2gl">' : '') + (n && trial ? '測試．' : '') + K.esc(K.goTxt(K.act(CFG.stg, c), n)) + (tfOn(pre, cd) ? '</span>' : '') + '</button></div>';   // ★ 12-09 寺方選提案 A「鈕上加印「② 到了飯店再按」」：只改字（★ 12-20 補回）
  } else if (!ok.length && !sent.length && !q.length) h += '<div class="ck2b n">這一段大家都已經報到了。</div>';
  if (!trial) pk.alts.concat(pk.cur).filter(function(x){ return x && x !== c; }).forEach(function(x){ h += '<button type="button" class="ck2alt" data-a="alt" data-c="' + ci + '" data-code="' + x + '">不是這個？改成' + K.esc(K.act(CFG.stg, x)) + '</button>'; });
  /* ★ 寺方本人 12-08 16:5x「按錯了…在那一段報到沒有關閉之前都可以重新報到，系統只讀最新的」 */
  if (!K.allLocked(r, c, cd.live, L)) h += '<p class="ck2fine" data-st="redohint">按錯了？在這一段報到截止前，可以重新報到，以最新一次為準。</p>';   // ★ 12-22 T043 補：全部鎖住就不講
  if (!trial && (r.ps || []).some(function(p){ return K.canRedo(K.state(r, p, c, cd.live, L)); }))
    h += '<button type="button" class="ck2back" id="ck2redo' + ci + '" data-a="redo" data-c="' + ci + '">重新報到（按錯了要改）</button>';
  return h + '</div>';
}
/* ★ 12-08 寺方「全部照建議」第 27 項：重新報到把家人取消後，下面出現灰色「入住報到（0 位）」＋「未到：1 位」，長輩以為還要再按 →
   這時（一個都沒勾、要報的都是剛剛取消的人）改成一句說明；勾了人（refresh）才把大鈕叫出來 */
function unIds(cd, c, L, rmS){ var r = cd.rec, rm = [].concat.apply([], (rmS || []).map(function(it){ return it.rm || []; }));
  var due = (r.ps || []).filter(function(p){ return K.state(r, p, c, cd.live, L).k === 'due'; });
  /* ★ 12-08 驗證：取消了一位、另一位本來就還沒到 → 也是「現在不用再按」（大鈕本來就只在有勾人時出現） */
  return due.length && due.some(function(p){ var s = K.state(r, p, c, cd.live, L); return s.un || rm.indexOf(p.i) >= 0; }) ? due : null; }
function unHint(cd, ci, c, L, rmS){ var u = unIds(cd, c, L, rmS); cd.unRm = rmS || []; if (!u) return '';
  return '<div class="ck2b n" id="ck2unh' + ci + '" data-st="unhint"' + (dueIds(cd, L).length ? ' hidden' : '') + '><b>現在不用再按</b>' + K.esc(u.map(K.short).join('、')) + '到了，再勾選名字、按「' + K.esc(K.act(CFG.stg, c)) + '」就好。</div>'; }
function sec0(pre, cd){ return !!(pre && cd.tf && cd.tf.lead); }
/* ★ 12-09 火車區（①）有出現在這張卡片上＝入住區標題一直留「② 到了飯店再按：」（★ 12-20 補回） */
function tfOn(pre, cd){ return !!(pre && cd.tf); }
/* ★ 寺方本人 12-08 16:5x 重新報到：這一段（時間窗開著）裡，本人自己報的／這支手機送的人可以重勾；工作人員確認過的鎖住。
   一開始勾＝現在算報到的人；改好按「重新報到」→ 確認頁（這次報到／取消之前的報到）→ 確定送出。以最新一次為準，舊的紀錄後台留著但不採用。 */
function redoHTML(cd, ci, c, L, sec, two){
  var r = cd.rec, h = '<div class="ck2stg">' + (two ? '② 到了飯店再按：' : '') + K.esc(K.act(CFG.stg, c)) + '．重新報到</div>';
  if (!cd.rchk) cd.rchk = K.redoDefaults(r, c, cd.live, L);
  var inf = K.redoInfo(r, c, cd.rchk, cd.live, L);
  if (cd.rcf){
    if (inf.on.length || inf.rm.length){
      return h + '<div class="ck2cf" id="ck2rcf' + ci + '" data-st="rconfirm"><div class="ck2cft">請再確認一次：重新報到（以這一次為準）</div>' +
        '<div class="ck2cfl"><span>這幾位報到</span><b>' + (inf.on.length ? K.esc(inf.on.join('、')) + '</b>（共 ' + inf.on.length + ' 位）' : '沒有</b>') + '</div>' +
        '<div class="ck2cfl' + (inf.rm.length ? ' miss' : '') + '"><span>取消之前的報到</span><b>' + (inf.rm.length ? K.esc(inf.rm.join('、')) + '</b>（共 ' + inf.rm.length + ' 位）' : '沒有</b>') + '</div>' +
        (inf.lock.length ? '<div class="ck2cfl"><span>工作人員已確認（這裡不能改，要改請洽工作人員）</span><b>' + K.esc(inf.lock.join('、')) + '</b></div>' : '') +
        '<div class="ck2cfb"><button type="button" class="ck2go" id="ck2rok' + ci + '" data-a="rok" data-c="' + ci + '">確定送出</button>' +
        '<button type="button" class="ck2back" data-a="rback" data-c="' + ci + '">回上頁（改勾選）</button></div>' +
        '<p class="ck2fine">送出後以這一次為準；這一段報到截止前，還可以再重新報到。</p></div>';
    }
    cd.rcf = false;
  }
  h += '<div class="ck2b n" data-st="redo-help"><b>勾選這一次要報到的人</b>沒勾的人，之前的報到會取消，以這一次為準。</div>';
  (r.ps || []).forEach(function(p){
    var s = K.state(r, p, c, cd.live, L), id = 'ck2r_' + ci + '_' + p.i;
    var W = function(st){ return '<span class="ck2w"><em>' + K.role(p) + '</em>' + K.esc(K.who(p)) + (st ? '<span class="ck2s">' + st + '</span>' : '') + '</span>'; };
    if (K.locked(s)) h += '<div class="ck2p done" data-i="' + p.i + '"><span class="ck2lock" aria-hidden="true">✓</span>' + W('已報到 ✓ ' + K.esc(s.hm) + '（' + K.esc(s.cf ? '工作人員已' : srcL(s.src)) + '確認，要改請洽工作人員）') + '</div>';
    else if (K.canRedo(s) || s.k === 'due') h += '<label class="ck2p due" data-i="' + p.i + '" for="' + id + '"><input type="checkbox" id="' + id + '" data-a="rt" data-c="' + ci + '" data-i="' + p.i + '"' + (cd.rchk.indexOf(p.i) >= 0 ? ' checked' : '') + '>' +
      W(K.canRedo(s) ? '之前報到 ' + K.esc(s.hm || '') + '（沒勾＝取消）' : '') + '</label>';
    else h += '<div class="ck2p na" data-i="' + p.i + '"><span class="ck2lock" aria-hidden="true">－</span>' + W('這一段不用報到') + '</div>';
  });
  h += '<div class="ck2bar' + (sec ? ' ck2bar2' : '') + '" id="ck2bar' + ci + '"><div class="ck2sum" id="ck2rsum' + ci + '" aria-live="polite">' + K.esc(redoSum(inf)) + '</div>' +
    '<button type="button" class="ck2go" id="ck2rgo' + ci + '" data-a="rgo" data-c="' + ci + '"' + (inf.on.length || inf.rm.length ? '' : ' disabled') + '>重新報到（' + inf.on.length + ' 位）</button></div>' +
    '<button type="button" class="ck2back" style="margin-top:10px" data-a="rend" data-c="' + ci + '">不改了，回上頁</button>';
  return h;
}
function redoSum(inf){ return '這次報到：' + (inf.on.length ? inf.on.length + ' 位' : '沒有') + (inf.rm.length ? '　取消之前的報到：' + inf.rm.length + ' 位（' + inf.rm.slice(0, 3).join('、') + (inf.rm.length > 3 ? '…' : '') + '）' : ''); }
function rRefresh(ci){ var cd = CARDS[ci]; if (!cd) return; var inf = K.redoInfo(cd.rec, cd.code, cd.rchk || [], cd.live, items()), s = $('ck2rsum' + ci), b = $('ck2rgo' + ci);
  if (s) s.textContent = redoSum(inf); if (b){ b.textContent = '重新報到（' + inf.on.length + ' 位）'; b.disabled = !(inf.on.length || inf.rm.length); } }
/* ★ 12-01 點自己的名字 */
function focusHead(r){
  var p = FOCUS && FOCUS.k === r.k ? (r.ps || []).filter(function(x){ return x.i === FOCUS.i; })[0] : null;
  if (!p) return '<div class="ck2nm">' + K.esc(r.n) + '</div>';
  return '<div class="ck2nm">' + K.esc(K.who(p)) + '</div><small class="ck2role">' + (r.vo ? '志工' : p.i === 0 ? '報名者本人' : '同行者（報名者：' + K.esc(r.n) + '）') + '</small>';
}
function pickHTML(){
  var L = K.people(ALL), h = '<div class="ck2card ck2pick" id="ck2pick"><div class="ck2nm">請點您自己的名字</div>' +
    '<small>這支電話底下有 ' + L.length + ' 位' + (ALL.length > 1 ? '（' + ALL.length + ' 筆報名）' : '') + '。點名字就只看那一位的行程與報到。</small>';
  L.forEach(function(x, n){ h += '<button type="button" class="ck2who" id="ck2who' + n + '" data-a="pick" data-r="' + x.ri + '" data-i="' + x.i + '"><span>' + K.esc(x.nm) + '</span><small>' + K.esc(x.sub) + '</small></button>'; });
  return h + '</div>';
}
/* ★ 12-02 捲到某一塊：扣掉網站頂端 sticky 導覽列的高度（不然標題被擋住）；平滑捲動（系統設「減少動態」就直接跳）；舊 Safari 不認物件參數就退回 scrollTo(x, y) */
function goTo(el){ if (!el || !el.getBoundingClientRect) return;
  var nav = D.querySelector('nav'), nh = 0, calm = false;
  try { var ns = nav && W.getComputedStyle(nav); if (ns && /sticky|fixed/.test(ns.position)) nh = nav.getBoundingClientRect().height; } catch (x){}
  try { calm = !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (x){}
  var y = Math.max(0, Math.round(el.getBoundingClientRect().top + (W.pageYOffset || 0) - nh - 8));
  try { W.scrollTo({ top:y, behavior:calm ? 'auto' : 'smooth' }); } catch (x){ W.scrollTo(0, y); } }
C.goTo = goTo;
/* ★ 12-02 步驟提示「① 輸入電話 → ② 點自己的名字 → ③ 看安排、報到」：首頁 #gmsteps 標出目前這一步；名單／卡片上方再寫一行「目前在 ②…（共 3 步）」＋回上一步 */
var STEPS = ['輸入電話', '點自己的名字', '看安排、報到'];
C.step = function(n){ var o = $('gmsteps'); if (!o) return; o.setAttribute('data-step', String(n));
  var li = o.querySelectorAll('li'); for (var i = 0; i < li.length; i++){ li[i].className = i + 1 < n ? 'done' : i + 1 === n ? 'on' : ''; if (i + 1 === n) li[i].setAttribute('aria-current', 'step'); else li[i].removeAttribute('aria-current'); } };
function whereHTML(n){ return '<div class="ck2where" id="ck2where">目前在<b>' + '①②③'.charAt(n - 1) + ' ' + STEPS[n - 1] + '</b>（共 3 步）</div>'; }
var RE_BTN = '<button type="button" class="ck2back ck2swap" id="ck2re" data-a="re">‹ 回上一步（重新輸入電話）</button>';
function defOf(cd, c, L){ return K.defFor(cd.rec, c, cd.live, L, FOCUS && FOCUS.k === cd.rec.k ? FOCUS.i : null); }
/* ★ 12-22 R3g 整合（第四版非作者審建議①）：點名字立刻讀那一張的重試只留一條。原本同一位點三次會疊三條重試（讀失敗時讀 18 次）。
   RD1T＝目前排著的重試計時、RD1N＝第幾次點名字；換人／回名單（who）／C.stop 都清掉計時、號碼加一，舊的那條讀回來也不再動畫面。
   C.rd1Cnt 只給測試數「點名字讀了幾次」。 */
var RD1T = null, RD1N = 0; C.rd1Cnt = 0;
function rd1Stop(){ if (RD1T){ clearTimeout(RD1T); RD1T = null; } RD1N++; }
function focus(ri, i){
  var r = ALL[ri]; if (!r) return;
  rd1Stop();
  FOCUS = { ri:ri, k:r.k, i:i };
  var cd = CARDS.filter(function(x){ return x.rec.k === r.k; })[0];
  CARDS = cd ? [cd] : [];
  CARDS.forEach(function(x){ x.cf = false; x.trial = ''; x.tdone = null; var pk = K.pick(x.rec, CFG.stg, C.now()); x.code = pk.cur; x.checked = x.code ? defOf(x, x.code, items()) : []; x.touched = false; x.bchk = null; x.bcf = ''; });
  var me = lsGet(ME_KEY, null); if (me && SRC && me.p === SRC.p){ me.f = r.k + ':' + i; lsSet(ME_KEY, me); }
  render(); goTo($('gmlist'));   // ★ 12-02 捲到卡片（扣掉頂端導覽列）
  schedule(ACTIVE_GEN);
  /* ★ 12-22 T028 第三版（非作者審必修 1）：點了誰就立刻讀他那一張一次（回名單後別張不在輪詢裡，手上的可能是舊的或從沒讀過），
     讀到後還沒動過勾選才重算預設（跟 C.take 一樣），已被櫃台報到的人不會再出可按的報到鈕。開關 t028 關（或讀不到 off）＝照改之前，不多讀。 */
  /* ★ 第四版（非作者審 R3f3 建議 1）：讀失敗（okR 沒更新）就隔 T.poll 再讀，最多 6 次（約 1 分鐘），不拿舊資料讓人送 */
  /* ★ R3g 整合：重試只留一條（RD1N 號碼對不上就停）；畫面藏起來（切到別的 App）就不再重試，回來時輪詢會接手 */
  var g = ACTIVE_GEN, t0 = Date.now(), n = 0, my = RD1N;
  function rd1(){ RD1T = null; if (my !== RD1N) return; C.rd1Cnt++; fbRead(g, [cd]).then(function(){ if (g !== ACTIVE_GEN || CARDS[0] !== cd || my !== RD1N) return;
    if ((cd.okR || 0) < t0 && ++n < 6){ if (!C.isHidden()) RD1T = setTimeout(rd1, C.T.poll); return; }
    if (!cd.touched && cd.code) cd.checked = defOf(cd, cd.code, items()); render(); schedule(g); }); }
  if (cd && t028On()) rd1();
}
/* ★ 12-16 BUG-2：頁面開著不動、跨過報到時間窗（例：12/25 23:59 → 12/26 00:00 入住換上車），原本要等下一次重畫才換段。
   每 30 秒（C.T.stgTick）與切回這一頁時，看「現在開著的時間窗」有沒有變；變了就重畫（送出中不打斷，等送完下一輪再換）。 */
var STG_SIG = '';
function stgSig(){ return (CFG && Array.isArray(CFG.stg)) ? K.openCodes(CFG.stg, C.now()).join(',') + '|' + K.brpList(CFG.brp).filter(function(x){ return K.brpEnded(x, C.now()); }).length : ''; }   // ★ 12-20 也看各趟次截止：頁面開著跨過 16:50，火車那一區要收掉、換成入住報到為主（寺方 12-07 Q46）
function stgTick(){ if (!C.active || !FOCUS || C.isHidden()) return false; if (stgSig() === STG_SIG) return false;
  if (CARDS.some(function(cd){ return cd.busy || cd.bbusy; })) return false; render(); return true; }
C.stgTick = stgTick;
function render(){
  if (!C.active) return;
  STG_SIG = stgSig();
  var box = $('gmlist'); if (!box) return;
  css();
  C.step(FOCUS ? 3 : 2);
  if (!FOCUS){ var me0 = lsGet(ME_KEY, null); box.innerHTML = '<div class="ck2">' + whereHTML(2) + RE_BTN + pickHTML() + '<div class="ck2tools"><button type="button" class="ck2btn2" data-a="bye">查完了，清除畫面</button>' + (me0 && SRC && me0.p === SRC.p ? '<div class="ck2fine2">按「清除畫面」也會一併忘記這支手機。</div>' : '') + '</div></div>'; return; }
  var many = K.people(ALL).length > 1;
  var h = '<div class="ck2">' + whereHTML(3) + (many ? '<button type="button" class="ck2back ck2swap" id="ck2swap" data-a="who">‹ 回名單（換一位看）</button>' : RE_BTN) + CARDS.map(cardHTML).join('');
  var me = lsGet(ME_KEY, null);
  h += '<div class="ck2tools">';
  if (me && SRC && me.p === SRC.p && !C.memOnly) h += '<div>這支手機記住了您的報名，下次打開這一頁就直接看到。</div><button type="button" class="ck2btn2" data-a="forget">忘記這支手機</button>';
  else if (SRC && !C.memOnly) h += '<label class="ck2me"><input type="checkbox" data-a="me">記住我（這支手機下次打開就直接看到；共用手機請不要勾）</label>';
  h += '<button type="button" class="ck2btn2" data-a="bye">查完了，清除畫面</button>' + (me && SRC && me.p === SRC.p ? '<div class="ck2fine2">按「清除畫面」也會一併忘記這支手機。</div>' : '') + '</div></div>';
  box.innerHTML = h;
}
/* 只更新摘要與按鈕（勾選時不整張重畫，手指下的東西不會跳） */
function refresh(ci){
  var cd = CARDS[ci], r = cd.rec, c = cd.code, L = items(), s = $('ck2sum' + ci), b = $('ck2go' + ci);
  var n = cd.checked.filter(function(i){ return (r.ps || []).some(function(p){ return p.i === i && K.state(r, p, c, cd.live, L).k === 'due'; }); }).length;
  if (s) s.textContent = K.summary(r, c, cd.checked, cd.live, L);
  if (b){ var gl = b.querySelector('.ck2gl'); (gl || b).textContent = K.goTxt(K.act(CFG.stg, c), n); b.disabled = !n; }   // ★ 12-09 有「② 到了飯店再按」那行時只換下面那行（★ 12-20 補回）
  var uh = $('ck2unh' + ci), bar = $('ck2bar' + ci); if (uh && bar){ uh.hidden = !!n; bar.hidden = !n; }   // ★ 第 27 項：勾了人才出大鈕
}
function rnd(){ var a = new Uint8Array(10); crypto.getRandomValues(a); return a; }
function dueIds(cd, L){ var r = cd.rec, c = cd.code;
  return cd.checked.filter(function(i){ return (r.ps || []).some(function(p){ return p.i === i && K.state(r, p, c, cd.live, L).k === 'due'; }); }); }
function showCf(ci){ goTo($('ck2cf' + ci) || $('ck2c' + ci)); }
/* ★ 寺方 11-16 防呆：按大鈕先出「摘要確認頁」（這幾位報到：○○（共 N 位）；沒勾：○○ → 確定送出／回上頁），確定了才送 */
/* ★ 12-02 錯誤講人話：畫面只寫「沒辦法在手機上報到，請到櫃台」；為什麼（e.message）只寫 console（warn，不是 error） */
function errOut(cd, e){ cd.err = '這一筆的資料對不上，沒辦法在手機上報到。'; try { console.warn('[ck2] 組不出報到資料：', e && e.message); } catch (x){} }
function showErr(ci){ var e = D.querySelector('#ck2c' + ci + ' [data-st=err]'); if (e) goTo(e); }
function go(ci){
  var cd = CARDS[ci]; if (!cd || cd.busy || !cd.code) return;
  cd.err = '';
  if (!dueIds(cd, items()).length) return;
  cd.cf = true; render(); showCf(ci);
}
function ok_(ci){
  var cd = CARDS[ci]; if (!cd || cd.busy || !cd.cf) return;
  if (cd.trial) return tryDone(ci);
  cd.cf = false; send2(ci);
}
/* 試按的「確定送出」：一樣組出送出的那一行（資料有問題一樣會講），但**不存、不送**（不叫 putItem／trySend），只顯示「這是試按」 */
function tryDone(ci){
  var cd = CARDS[ci], r = cd.rec, c = cd.code, L = items(), inf = K.confirmInfo(r, c, cd.checked, cd.live, L);
  cd.cf = false;
  if (!inf.ids.length){ render(); return; }
  try { K.line(r, c, inf.ids, K.op(rnd()), K.iso(C.now()), (SRC && SRC.s) || 'p'); }
  catch (e){ errOut(cd, e); render(); showErr(ci); return; }
  cd.tdone = { on:inf.on, miss:inf.miss }; render(); showCf(ci);
}
/* ★ 12-08 送出前再看一次：這一段過了截止（例如飯店入住 12/25 22:00）就不送，畫面換成「這一段報到已於…關閉，請洽工作人員」 */
function stillOpen(c){ return K.openCodes(CFG.stg, C.now()).indexOf(c) >= 0; }
function send2(ci){
  var cd = CARDS[ci]; if (!cd || cd.busy) return;
  var r = cd.rec, c = cd.code, L = items();
  if (!stillOpen(c)){ cd.cf = false; render(); return; }
  var ids = dueIds(cd, L);
  if (!ids.length){ render(); return; }
  cd.busy = true; var b = $('ck2ok' + ci) || $('ck2go' + ci); if (b) b.disabled = true;
  var ms = C.now(), op = K.op(rnd()), line;
  try { line = K.line(r, c, ids, op, K.iso(ms), (SRC && SRC.s) || 'p'); }
  catch (e){ cd.busy = false; errOut(cd, e); render(); showErr(ci); return; }
  var it = { v:2, sent:true, k:r.k, st:c, ids:ids, op:op, line:line, at0:Date.now(), hm:K.hm(ms), s:'q', fail:0 };
  if ((r.ps || []).some(function(p){ return ids.indexOf(p.i) >= 0 && K.state(r, p, c, cd.live, L).ldr; })) it.ld = 1;
  putItem(it);                                    /* 先存：送不出去也不會丟 */
  cd.checked = cd.checked.filter(function(i){ return ids.indexOf(i) < 0; });
  render();                                       /* 樂觀：立刻變黃（已送的人鎖住，不能再按一次） */
  cd.busy = false;
  trySend(it).then(function(){ if (C.active) render(); schedule(ACTIVE_GEN); });
  schedule(ACTIVE_GEN);
}
/* ★ 寺方本人 12-08 16:5x 重新報到送出：ids＝這次報到、rm＝之前報過這次沒勾（取消）。先存再送、op 冪等，跟一般報到一樣 */
function sendRe(ci){
  var cd = CARDS[ci]; if (!cd || cd.busy || !cd.redo) return;
  var r = cd.rec, c = cd.code, L = items();
  cd.rcf = false;
  if (!c || !stillOpen(c)){ cd.redo = false; cd.rchk = null; render(); return; }
  var inf = K.redoInfo(r, c, cd.rchk || [], cd.live, L);
  if (!inf.ids.length && !inf.rmIds.length){ render(); return; }
  cd.busy = true; var b = $('ck2rok' + ci); if (b) b.disabled = true;
  var ms = C.now(), op = K.op(rnd()), line;
  try { line = K.line(r, c, inf.ids, op, K.iso(ms), (SRC && SRC.s) || 'p', inf.rmIds); }
  catch (e){ cd.busy = false; cd.redo = false; cd.rchk = null; errOut(cd, e); render(); showErr(ci); return; }
  var it = { v:2, sent:true, re:1, k:r.k, st:c, ids:inf.ids, rm:inf.rmIds, op:op, line:line, at0:Date.now(), hm:K.hm(ms), s:'q', fail:0 };
  putItem(it);
  cd.redo = false; cd.rchk = null; cd.checked = []; cd.busy = false; render();
  var bn = D.querySelector('#ck2c' + ci + ' [data-st=redo]') || D.querySelector('#ck2c' + ci + ' [data-st=s]') || $('ck2c' + ci); goTo(bn);
  trySend(it).then(function(){ if (C.active) render(); schedule(ACTIVE_GEN); });
  schedule(ACTIVE_GEN);
}
/* ★ 主線 12-09（產生器修正員第 3 輪）：寺方本人 12-09 08:4x Q10 原話「網站個人查詢照舊顯示，按『列印這張小卡』時不印這一格」
   「寺方裁示改為依大會安排，在電腦查詢頁顯示，不放在印出的個人小卡」→ 畫面照舊有「同房安排依據」；複製到 #ck2prt 時拿掉那一格（.ck2rb，rowH 標的）。 */
/* ★ 12-03 寺方本人「列印也是完整版」（主線：列印要給那張卡，不是整個首頁 29 頁）：畫面上的卡（點的那一位；沒點＝全部）複製到 body 最外層 #ck2prt，
   @media print 只印它；報到／回報／取消那幾塊與按鈕不印。按「列印這張小卡」或瀏覽器選單的列印（beforeprint）都走這一條；沒有卡＝照舊印整頁。 */
function prtMake(){
  var cs = D.querySelectorAll('#gmlist .ck2card:not(.ck2pick)'); if (!cs.length) return false;
  var box = $('ck2prt'); if (!box){ box = D.createElement('div'); box.id = 'ck2prt'; D.body.appendChild(box); }
  box.innerHTML = ''; var w = D.createElement('div'); w.className = 'ck2';
  [].forEach.call(cs, function(c){ var x = c.cloneNode(true); x.removeAttribute('id');
    [].slice.call(x.querySelectorAll('[id]')).forEach(function(e){ e.removeAttribute('id'); });
    var sc = x.querySelector('.ck2sec'); if (sc){ while (sc.nextSibling) sc.parentNode.removeChild(sc.nextSibling); sc.parentNode.removeChild(sc); }
    [].slice.call(x.querySelectorAll('button,a,.ck2where,.ck2cxoff,.ck2cxdl,.ck2rb')).forEach(function(e){ if (e.parentNode) e.parentNode.removeChild(e); });   // ★ .ck2rb＝同房安排依據（寺方本人 12-09 08:4x Q10「在電腦查詢頁顯示，不放在印出的個人小卡」）
    w.appendChild(x); });
  box.appendChild(w); D.body.classList.add('ck2prt'); return true; }
function prtDone(){ D.body.classList.remove('ck2prt'); var b = $('ck2prt'); if (b) b.innerHTML = ''; }
C.prtMake = prtMake; C.prtDone = prtDone;
function onClick(e){
  var t = e.target.closest ? e.target.closest('[data-a]') : null; if (!t || !C.active) return;
  var a = t.getAttribute('data-a'), ci = +t.getAttribute('data-c');
  if (a === 'go'){ e.preventDefault(); go(ci); }
  else if (a === 'ok'){ e.preventDefault(); ok_(ci); }
  else if (a === 'back'){ e.preventDefault(); if (CARDS[ci]){ CARDS[ci].cf = false; render(); var g0 = $('ck2go' + ci) || $('ck2c' + ci); if (g0 && g0.scrollIntoView) g0.scrollIntoView({ block:'center' }); } }
  else if (a === 'try'){ e.preventDefault(); var ct = CARDS[ci]; if (!ct) return; ct.trial = t.getAttribute('data-code'); ct.tdone = null; ct.cf = false;
    ct.code = ct.trial; ct.checked = defOf(ct, ct.code, items()); ct.touched = false; render(); showCf(ci); }
  else if (a === 'pre'){ e.preventDefault(); var cp = CARDS[ci]; if (!cp) return; cp.preTap = Date.now(); render(); var bp = $('ck2pre' + ci); if (bp && bp.focus) try { bp.focus({ preventScroll:true }); } catch (x){ bp.focus(); } }   // ★ 12-05 未開放／已結束：只講一句人話，不送任何東西
  else if (a === 'tagain'){ e.preventDefault(); var ca = CARDS[ci]; if (!ca) return; ca.tdone = null; ca.cf = false; ca.checked = defOf(ca, ca.code, items()); render(); }
  else if (a === 'tend'){ e.preventDefault(); var ce = CARDS[ci]; if (!ce) return; ce.trial = ''; ce.tdone = null; ce.cf = false; ce.code = ''; ce.checked = []; render(); }
  else if (a === 'alt'){ e.preventDefault(); var cd = CARDS[ci]; cd.code = t.getAttribute('data-code'); cd.cf = false; cd.checked = defOf(cd, cd.code, items()); render(); }
  else if (a === 'prt'){ e.preventDefault(); if (prtMake()) setTimeout(function(){ try { W.print(); } catch (x){} }, 60); }
  else if (a === 'pick'){ e.preventDefault(); focus(+t.getAttribute('data-r'), +t.getAttribute('data-i')); }
  else if (a === 'who'){ e.preventDefault(); rd1Stop(); FOCUS = null; CARDS = ALL.map(function(r){ return CARDS.filter(function(x){ return x.rec.k === r.k; })[0] || { rec:r, live:null, liveS:'', code:'', checked:[], busy:false }; }); render(); goTo($('gmlist')); }
  else if (a === 'redo'){ e.preventDefault(); var cr = CARDS[ci]; if (!cr || !cr.code) return; cr.redo = true; cr.rcf = false; cr.cf = false; cr.rchk = null; render(); goTo($('ck2c' + ci)); }
  else if (a === 'rgo'){ e.preventDefault(); var cg = CARDS[ci]; if (!cg || !cg.redo) return; cg.rcf = true; render(); goTo($('ck2rcf' + ci) || $('ck2c' + ci)); }
  else if (a === 'rok'){ e.preventDefault(); sendRe(ci); }
  else if (a === 'rback'){ e.preventDefault(); var cb0 = CARDS[ci]; if (!cb0) return; cb0.rcf = false; render(); }
  else if (a === 'rend'){ e.preventDefault(); var cn = CARDS[ci]; if (!cn) return; cn.redo = false; cn.rcf = false; cn.rchk = null; render(); goTo($('ck2c' + ci)); }
  else if (a === 'bgo'){ e.preventDefault(); var cb = CARDS[ci]; if (!cb) return; cb.bcf = 'u'; render(); goTo($('ck2bcf' + ci)); }
  else if (a === 'bundo'){ e.preventDefault(); var cu = CARDS[ci]; if (!cu) return; cu.bcf = 'x'; render(); goTo($('ck2bcf' + ci)); }
  else if (a === 'bok'){ e.preventDefault(); bSend(ci); }
  else if (a === 'bback'){ e.preventDefault(); if (CARDS[ci]){ CARDS[ci].bcf = ''; render(); } }
  else if (a === 'forget'){ e.preventDefault(); lsSet(ME_KEY, null);
    var ks = CARDS.map(function(x){ return x.rec.k; }); dropItems(function(it){ return ks.indexOf(it.k) >= 0 && it.s !== 'q'; });
    var bq = lsGet(BQ_KEY, {}), bk; for (bk in bq) if (bq[bk] && ks.indexOf(bq[bk].k) >= 0 && bq[bk].s !== 'q') delete bq[bk]; lsSet(BQ_KEY, bq); render(); }
  else if (a === 'howto'){ e.preventDefault(); if (typeof window.ghvOpen === 'function') window.ghvOpen('ghv2', t); }
  else if (a === 'jump'){ e.preventDefault(); goTo($(t.getAttribute('data-t'))); }
  else if (a === 'bye'){ e.preventDefault(); lsSet(ME_KEY, null); /* ★ 12-08 寺方「全部照建議」第 2 項：查完清除畫面＝一併忘記這支手機（借別人手機查完，下一個人打開看不到） */ C.stop(); var box = $('gmlist'); if (box) box.innerHTML = ''; C.step(1); }
  else if (a === 're'){ e.preventDefault(); C.stop(); var bx = $('gmlist'), q = $('gmp'); if (bx) bx.innerHTML = ''; C.step(1);   // ★ 12-02 回上一步：回到「① 輸入電話」
    goTo($('gmsteps') || $('gmine')); if (q) try { q.focus({ preventScroll:true }); } catch (x){ try { q.focus(); } catch (y){} } }
}
function onChange(e){
  var t = e.target; if (!t || !C.active || !t.getAttribute) return;
  var a = t.getAttribute('data-a');
  if (a === 't'){ var ci = +t.getAttribute('data-c'), i = +t.getAttribute('data-i'), cd = CARDS[ci];
    cd.checked = cd.checked.filter(function(x){ return x !== i; }); if (t.checked) cd.checked.push(i); refresh(ci); }
  else if (a === 'rt'){ var cr = +t.getAttribute('data-c'), ir = +t.getAttribute('data-i'), cx = CARDS[cr]; if (!cx || !cx.rchk) return;
    cx.rchk = cx.rchk.filter(function(x){ return x !== ir; }); if (t.checked) cx.rchk.push(ir); rRefresh(cr); }
  else if (a === 'bt'){ var cj = +t.getAttribute('data-c'), ij = +t.getAttribute('data-i'), cb = CARDS[cj]; if (!cb || !cb.bchk) return;
    cb.bchk = cb.bchk.filter(function(x){ return x !== ij; }); if (t.checked) cb.bchk.push(ij); bRefresh(cj); }
  else if (a === 'bst'){ var ck = +t.getAttribute('data-c'), cs = CARDS[ck]; if (!cs) return; cs.bs = t.value; cs.bchk = null; cs.bcf = ''; render(); }
  else if (a === 'me' && t.checked && SRC){ lsSet(ME_KEY, Object.assign({ s:SRC.s === 'q' ? 'q' : 'p', p:SRC.p, k:u2b(SRC.kek) }, FOCUS ? { f:FOCUS.k + ':' + FOCUS.i } : {})); render(); }   /* ★ 只存檔名＋金鑰（＋點的是哪一位：R鍵:序），不存電話 */
}
C.stop = function(){ ACTIVE_GEN++; rd1Stop(); C.active = false; CARDS = []; ALL = []; FOCUS = null; if (POLL){ clearTimeout(POLL); POLL = null; } };
/** 頁面查到之後交給這裡。回 false＝這一版沒開（v.json 沒有 ckv:2），頁面照舊版畫。 */
C.take = async function(list, src){
  var v = await C.ready;
  if (!v || !C.on() || !Array.isArray(list) || !list.every(function(r){ return r && Array.isArray(r.ps) && r.ps.length && r.tk; })){   // 舊資料（沒有 ps）→ 舊版
    if (C.active) C.stop(); C.src = null; return false; }
  C.stop(); ACTIVE_GEN++; C.active = true; K.T181 = t181On();   // ★ 12-22 T181
  SRC = src || C.src || null; C.src = null;
  if (SRC && 'qpm'.indexOf(SRC.s) < 0) SRC.s = 'p';
  ALL = list.slice(); FOCUS = null;
  CARDS = list.map(function(r){ return { rec:r, live:null, liveS:'', code:'', checked:[], busy:false }; });
  /* ★ 12-01 只有一位 → 直接進去；記住我記過是哪一位 → 直接進去；其他 → 先「請點您自己的名字」 */
  var PL = K.people(list), want = SRC && SRC.f ? String(SRC.f) : '', hit = PL.filter(function(x){ return x.k + ':' + x.i === want; })[0] || (PL.length === 1 ? PL[0] : null);
  if (hit){ FOCUS = { ri:hit.ri, k:hit.k, i:hit.i }; CARDS = CARDS.filter(function(cd){ return cd.rec.k === hit.k; }); }
  CARDS.forEach(function(cd){ var pk = K.pick(cd.rec, CFG.stg, C.now()); cd.code = pk.cur; cd.checked = cd.code ? defOf(cd, cd.code, items()) : []; });
  var out = $('gmout'); if (out) out.innerHTML = '';
  render();
  qLog(CARDS.map(function(cd){ return cd.rec; }), SRC ? SRC.s : 'p');   // ★ 12-08 信眾查詢紀錄：畫面畫好才送、不等回應
  goTo($('gmlist'));   // ★ 12-02 查到之後捲到「請點您自己的名字」或卡片（扣掉頂端導覽列），不是捲回說明文字
  var gen = ACTIVE_GEN;
  fbRead(gen).then(function(){
    if (gen !== ACTIVE_GEN) return;
    /* Firebase 讀到之後，已到的人要從預設勾選拿掉（還沒動過的卡才重算） */
    CARDS.forEach(function(cd){ if (!cd.touched && cd.code) cd.checked = defOf(cd, cd.code, items()); });
    render(); schedule(gen);
  });
  return true;
};
/* 勾過就不再自動重算預設 */
function markTouched(e){ var t = e.target; if (t && t.getAttribute && t.getAttribute('data-a') === 't'){ var cd = CARDS[+t.getAttribute('data-c')]; if (cd) cd.touched = true; } }

/* ---- 掛事件、自動重送、記住我自動打開 ---- */
function boot(){
  var box = $('gmlist'); if (box && !box.__ck2){ box.__ck2 = 1; box.addEventListener('click', onClick); box.addEventListener('change', markTouched, true); box.addEventListener('change', onChange); }
  if (!RS){ RS = setInterval(resendLoop, C.T.resend); C.ready.then(resendLoop); }
  W.addEventListener('online', resendLoop);
  D.addEventListener('visibilitychange', function(){ if (C.active && !C.isHidden()){ stgTick(); C.kick(); } });
  if (!W.__ck2stg){ W.__ck2stg = 1; setInterval(stgTick, C.T.stgTick); }   // ★ 12-16 BUG-2
  if (!W.__ck2prt){ W.__ck2prt = 1; W.addEventListener('beforeprint', function(){ if (!D.body.classList.contains('ck2prt')) prtMake(); }); W.addEventListener('afterprint', prtDone); }
  var me = lsGet(ME_KEY, null);
  if (me && me.p && me.k && !/[#&]q=/.test(W.location.hash || '')) (async function(){
    var v = await C.ready; if (!v || !C.on()) return;
    try { var r = await fetch(C.B + me.p + '.json?t=' + Date.now(), { cache:'no-store', signal:withTimeout(C.T.ready) });
      if (r.status === 404){ lsSet(ME_KEY, null); return; }
      if (!r.ok) return;
      var f = await r.json(), kek = b64u(me.k), list = await open_(kek, f.c);
      await C.take(list, { s:'m', p:me.p, kek:kek, f:me.f || '' });
    } catch (e){}
  })();
}
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
