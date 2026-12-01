/* 報到 v2 掃碼專用頁（寺方本人 2026-11-08 16:4x「拍照掃描是出現點選資料匣，不是相機鏡頭」）。
 * 頂層頁一打開就開後鏡頭即時掃（getUserMedia＋BarcodeDetector；沒有就 jsQR），掃到 → 問後台「這一家」→ 預設勾應到未到 → 按一次報到（三秒版）→ 最終結果。
 * 身分：網址 # 後面的一次性交接碼（後台「報到處理」按鈕發）或信箱＋通行碼；通行證只放在這個分頁（sessionStorage，關掉分頁就忘）。
 * 後台網址（Apps Script exec，不是秘密）記在這支手機（localStorage cks_u）。呼叫一律 POST、本文 JSON（text/plain，不觸發跨網域預檢）。 */
(function(){
'use strict';
var $ = function(id){ return document.getElementById(id); };
var S = {u:'', t:'', by:'', can:0, fam:null, stream:null, loop:0, det:null, jsqr:false, busy:false, scanning:false, last:'', lastAt:0, back:0};
var STG = {'入住':'in', '上車':'b26am', 's26':'s26'}, STGN = {'in':'入住', 'b26am':'上車', 's26':'會場報到'};
var SRC = {'自':'自己按', '櫃':'櫃台', '組':'小組長', '紙':'紙本'};
var JSQR_URLS = ['/vendor/jsQR-1.4.0.js', 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js'];   // ★ 11-22 先載建寺網站自己的 jsQR 1.4.0（site/vendor），載不到才用 jsdelivr
function ss(k, v){ try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e){} return null; }
function ls(k, v){ try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e){} return null; }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]; }); }
function msg(t, cls){ var m = $('msg'); if (!m) return; m.textContent = t || ''; m.className = cls || ''; }
/* 一次只顯示一塊：出現這一家時鏡頭那塊收起來（手機上不必往下捲就看得到勾選與報到鈕），回到掃碼再出來 */
function show(v){ ['vLogin', 'vScan', 'vFam'].forEach(function(x){ var e = $(x); if (e) e.classList.toggle('hide', x !== v); }); try { window.scrollTo(0, 0); } catch (e){} }
function opId(){ var a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', s = '', i, r = new Uint8Array(10); try { crypto.getRandomValues(r); } catch (e){ for (i = 0; i < 10; i++) r[i] = Math.floor(Math.random() * 256); } for (i = 0; i < 10; i++) s += a.charAt(r[i] % 62); return s; }
/** 小卡 QR 裡的代碼（同後台 ckdQr：網址裡 q= 後面、至少 20 字） */
function qrCode(q){ q = String(q || ''); var i = q.indexOf('q='), c = '', j, ch, pre; if (i < 0) return ''; pre = i > 0 ? q.charAt(i - 1) : '';
  if (i > 0 && pre !== '#' && pre !== '?' && pre !== '&') return '';
  for (j = i + 2; j < q.length; j++){ ch = q.charAt(j); if (/[A-Za-z0-9_-]/.test(ch)) c += ch; else break; } return c.length >= 20 ? c : ''; }
function defStage(){ var d = new Date(), y = d.getFullYear(), m = d.getMonth(), day = d.getDate(); return (y > 2026 || (y === 2026 && (m > 11 || (m === 11 && day >= 26)))) ? '上車' : '入住'; }

/* ---------- 後台 ---------- */
function api(b, ms){
  if (!S.u) return Promise.resolve({ok:false, msg:'不知道後台網址：請從後台「報到處理」按「開啟掃碼專用頁」打開這一頁'});
  var ctl = (typeof AbortController === 'function') ? new AbortController() : null, to = setTimeout(function(){ if (ctl) ctl.abort(); }, ms || 20000);
  return fetch(S.u + '?p=cks', {method:'POST', body:JSON.stringify(b), redirect:'follow', signal:ctl ? ctl.signal : undefined})
    .then(function(r){ return r.json(); })
    .catch(function(){ return {ok:false, net:1, msg:'連不上後台（網路不穩或逾時），請再試一次'}; })
    .then(function(x){ clearTimeout(to); if (x && x.denied){ ss('cks_t', null); S.t = ''; } return x || {ok:false, msg:'後台沒有回應'}; });
}

/* ---------- 登入 ---------- */
function gotWho(r){ S.t = r.t; S.by = r.by || ''; S.can = r.can ? 1 : 0; ss('cks_t', S.t); ss('cks_by', S.by); ss('cks_can', String(S.can));
  $('who').textContent = S.by + (S.can ? '' : '（只能看）'); show('vScan'); camStart(); }
function login(){
  var e = $('em').value.trim(), p = $('pin').value.trim(), m = $('lmsg');
  if (!e || !p){ m.textContent = '請輸入信箱和通行碼'; return; }
  $('lgb').disabled = true; m.textContent = '登入中…';
  api({a:'login', e:e, pin:p}).then(function(r){ $('lgb').disabled = false; $('pin').value = '';
    if (r && r.ok) gotWho(r); else m.textContent = (r && r.msg) || '登入失敗，請再試一次'; });
}
function logout(){ camStop(); ['cks_t', 'cks_by', 'cks_can'].forEach(function(k){ ss(k, null); }); S.t = ''; $('who').textContent = ''; show('vLogin'); }

/* ---------- 鏡頭 ---------- */
function inApp(){ var u = navigator.userAgent || ''; return /Line\/|FBAN|FBAV|Instagram|MicroMessenger|WhatsApp/i.test(u); }
function camErr(e){
  var n = e && e.name || '', ios = /iPhone|iPad|iPod/.test(navigator.userAgent || '');
  if (inApp()) return '這個 App 內建的瀏覽器不能開相機。請按右上角「⋯」→「用 Safari／Chrome 開啟」，再掃一次。';
  if (!window.isSecureContext) return '這個網址不是安全連線（https），瀏覽器不讓開相機。請用後台的按鈕重新打開。';
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError')
    return ios ? '這支 iPhone 不讓網頁用相機。請到「設定 › Safari › 相機」選「允許」（或網址列左邊「大小」›「網站設定」› 相機 › 允許），再按「重新開鏡頭」。'
               : '這支手機不讓網頁用相機。請按網址列左邊的鎖頭 › 權限 › 相機 › 允許，再按「重新開鏡頭」。';
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return '找不到相機。可以在下面輸入完整電話或姓名查。';
  if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return '相機正在被別的 App 用（例如相機、LINE 視訊）。請先關掉那個 App，再按「重新開鏡頭」。';
  return '開不了相機（' + (n || '不明原因') + '）。可以在下面輸入完整電話或姓名查。';
}
function camStop(){ S.scanning = false; if (S.loop){ clearTimeout(S.loop); S.loop = 0; } if (S.stream){ try { S.stream.getTracks().forEach(function(t){ t.stop(); }); } catch (e){} S.stream = null; } var v = $('vid'); if (v) try { v.srcObject = null; } catch (e1){} }
function loadJsqr(){
  if (typeof window.jsQR === 'function') return Promise.resolve(true);
  return new Promise(function(res){ (function ld(i){ if (i >= JSQR_URLS.length){ res(false); return; } var s = document.createElement('script'); s.src = JSQR_URLS[i]; s.onload = function(){ if (typeof window.jsQR === 'function') res(true); else ld(i + 1); }; s.onerror = function(){ ld(i + 1); }; document.head.appendChild(s); })(0); });
}
function camStart(){
  camStop(); msg('正在開鏡頭…');
  if (inApp() || !window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ msg(camErr({}), 'bad'); return Promise.resolve(false); }
  return navigator.mediaDevices.getUserMedia({audio:false, video:{facingMode:{ideal:'environment'}, width:{ideal:1280}, height:{ideal:720}}})
    .then(function(st){
      S.stream = st; var v = $('vid'); v.setAttribute('playsinline', ''); v.muted = true; v.srcObject = st;
      return Promise.resolve(v.play()).catch(function(){}).then(function(){ return setupDet(); }).then(function(ok){
        if (!ok){ msg('這支手機讀不了 QR（解碼工具載不下來，可能是網路不通）。請在下面輸入完整電話或姓名。', 'bad'); return false; }
        S.scanning = true; msg('把小卡上的 QR 對準框框'); tick(); return true; });
    })
    .catch(function(e){ msg(camErr(e), 'bad'); return false; });
}
function setupDet(){
  if (S.det || S.jsqr) return Promise.resolve(true);
  if ('BarcodeDetector' in window){
    try {
      var fm = (typeof BarcodeDetector.getSupportedFormats === 'function') ? BarcodeDetector.getSupportedFormats() : Promise.resolve(['qr_code']);
      return Promise.resolve(fm).then(function(f){ if (f && f.indexOf('qr_code') >= 0){ S.det = new BarcodeDetector({formats:['qr_code']}); return true; } return loadJsqr().then(function(ok){ S.jsqr = ok; return ok; }); })
        .catch(function(){ return loadJsqr().then(function(ok){ S.jsqr = ok; return ok; }); });
    } catch (e){}
  }
  return loadJsqr().then(function(ok){ S.jsqr = ok; return ok; });
}
var CV = null;
function tick(){
  if (!S.scanning) return;
  var v = $('vid');
  var next = function(){ if (S.scanning) S.loop = setTimeout(tick, 160); };
  if (!v || v.readyState < 2){ next(); return; }
  if (S.det){ S.det.detect(v).then(function(rs){ if (rs && rs.length) gotText(rs[0].rawValue); else next(); }).catch(next); return; }
  try {
    var w = v.videoWidth, h = v.videoHeight, k = Math.min(1, 720 / Math.max(w, h)); if (!w || !h){ next(); return; }
    CV = CV || document.createElement('canvas'); CV.width = Math.round(w * k); CV.height = Math.round(h * k);
    var g = CV.getContext('2d', {willReadFrequently:true}); g.drawImage(v, 0, 0, CV.width, CV.height);
    var im = g.getImageData(0, 0, CV.width, CV.height), r = window.jsQR(im.data, im.width, im.height, {inversionAttempts:'dontInvert'});
    if (r && r.data) gotText(r.data); else next();
  } catch (e){ next(); }
}
function gotText(t){
  var now = Date.now(), code = qrCode(t);
  if (t === S.last && now - S.lastAt < 2500){ S.loop = setTimeout(tick, 300); return; }   // 同一張卡還對著鏡頭：不重查
  S.last = t; S.lastAt = now;
  if (!code){
    msg(/^BY\|VOL/.test(t) ? '這是志工的通知單 QR，不是報名小卡。' : '這不是報到小卡的 QR。請掃小卡，或輸入完整電話或姓名。', 'warn');
    S.loop = setTimeout(tick, 800); return; }
  S.scanning = false; try { navigator.vibrate && navigator.vibrate(60); } catch (e){}
  look({c:code});
}

/* ---------- 這一家 ---------- */
function look(q){
  msg('查詢中…'); S.fam = null;
  var b = {a:'look', t:S.t}; for (var k in q) b[k] = q[k];
  return api(b).then(function(r){
    if (!r.ok){ if (!S.t){ logout(); $('lmsg').textContent = r.msg || ''; return; } msg(r.msg || '查不到', 'bad'); resume(2500); return; }
    if (r.many){ renderMany(r.many, q); return; }
    S.fam = r.f; renderFam(); });
}
function lookQ(){ var q = $('q').value.trim(); if (!q){ msg('請輸入完整電話或姓名', 'warn'); return; } S.scanning = false; look({q:q}); }
function stageCode(){ return STG[$('stg').value] || 'in'; }
function arrived(f, i, c){ var x = f.pp && f.pp[String(i)] && f.pp[String(i)][c]; return x || null; }
function renderMany(L, q){
  var h = '<p class="big">這支電話有 ' + L.length + ' 筆報名，請選一筆</p>';
  L.forEach(function(x){ h += '<button class="g" style="width:100%;margin:4px 0;text-align:left" data-k="' + esc(x.k) + '">' + esc(x.nm) + '</button>'; });
  h += '<button class="g" onclick="CKS.next()" style="width:100%">回到掃碼</button>';
  var e = $('vFam'); e.innerHTML = h; show('vFam');
  Array.prototype.forEach.call(e.querySelectorAll('button[data-k]'), function(b){ b.onclick = function(){ var o = {}; for (var k in q) o[k] = q[k]; o.k = b.getAttribute('data-k'); look(o); }; });
}
function renderFam(){
  var f = S.fam, c = stageCode(), h = '', n = 0;
  h += '<p class="big">' + esc(f.nm) + '<span class="sub">　' + esc(f.br || '') + '</span></p>';
  h += '<p class="sub">' + esc(f.rm || '') + (f.veh ? '　車 ' + esc(f.veh) : '') + '　階段：<b>' + esc(STGN[c]) + '</b></p>';
  f.ps.forEach(function(p){
    var i = p[0], nm = p[1] || (f.k + ' 第 ' + (i + 1) + ' 位（報名表沒寫名字）'), sg = String(p[4] || '').split(','), a = arrived(f, i, c), exp = sg.indexOf(c) >= 0;
    var st = a ? (a[3] ? '已報到 ' + String(a[3]).slice(11, 16) : '自己按過 ' + String(a[0]).slice(11, 16)) + '（' + (SRC[a[1]] || '') + '）' : (exp ? '' : '這一段原本不用報到');
    var on = !a ? exp : (!a[3]), dis = !!(a && a[3]);
    if (on && !dis) n++;
    h += '<label class="p"><input type="checkbox" data-i="' + i + '" data-h="' + esc(p[3]) + '"' + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '><span class="nm">' + esc(nm) + '</span><span class="st">' + esc(st) + '</span></label>';
  });
  h += '<div id="sum" class="sub" style="margin-top:8px"></div>';
  h += '<button id="go" onclick="CKS.go()"' + (S.can ? '' : ' disabled') + '>報到</button>';
  if (!S.can) h += '<p class="sub">您的權限只能查看，不能報到。</p>';
  h += '<div id="res" class="res" role="status" aria-live="polite"></div>';
  h += '<button class="g" onclick="CKS.next()" style="width:100%;margin-top:8px">下一位（回到掃碼）</button>';
  var e = $('vFam'); e.innerHTML = h; show('vFam'); msg('');
  Array.prototype.forEach.call(e.querySelectorAll('input[type=checkbox]'), function(x){ x.onchange = sum; }); sum();
  try { $('go').focus(); } catch (e1){}
}
function sel(){ return Array.prototype.filter.call($('vFam').querySelectorAll('input[type=checkbox]'), function(x){ return x.checked && !x.disabled; }); }
function sum(){ var L = sel(), g = $('go'); if (!g) return; g.textContent = L.length ? '報到 ' + L.length + ' 位' : '沒有勾選要報到的人'; g.disabled = !S.can || !L.length || S.busy;
  $('sum').textContent = L.length ? '這次報到：' + L.map(function(x){ return x.parentNode.querySelector('.nm').textContent; }).join('、') : ''; }
function go(){
  if (S.busy || !S.fam) return;
  var L = sel(); if (!L.length) return;
  S.busy = true; sum();
  var t0 = Date.now(), id = opId(), op = {id:id, t:'in', key:S.fam.k, stage:$('stg').value, pids:L.map(function(x){ return x.getAttribute('data-i') + '-' + x.getAttribute('data-h'); }), dev:'掃碼頁'};
  var res = $('res'); res.className = 'res'; res.textContent = '送出中…';
  var tries = 0, wait = [500, 1000, 2000, 3000, 5000];
  (function send(){
    api({a:'in', t:S.t, ops:[op]}).then(function(r){
      if (r && r.busy && tries < wait.length){ setTimeout(send, wait[tries++]); return; }   // 同一個動作編號重送（不會做兩次）
      S.busy = false;
      var x = r && r.res && r.res[0], ms = Date.now() - t0;
      if (!r || !r.ok || !x){ res.className = 'res bad'; res.textContent = (r && r.msg) || '沒有存進去，請再按一次'; sum(); return; }
      var per = (x.per || []).map(function(p){ return p.msg; }).filter(function(m){ return !!m; });
      if (x.code === 'done'){ res.className = 'res ok big'; res.textContent = '✓ ' + x.msg; }
      else if (x.code === 'dup'){ res.className = 'res warn big'; res.textContent = '已經報過了'; }
      else { res.className = 'res ' + (x.ok ? 'warn' : 'bad') + ' big'; res.textContent = x.msg || '沒有寫入'; }
      if (per.length){ var d = document.createElement('div'); d.className = 'sub'; d.textContent = per.join('；'); res.appendChild(d); }
      var t = document.createElement('div'); t.className = 'sub'; t.textContent = '（' + (ms / 1000).toFixed(1) + ' 秒）'; res.appendChild(t);
      if (r.pp && r.pp[S.fam.k]) S.fam.pp = r.pp[S.fam.k];
      Array.prototype.forEach.call($('vFam').querySelectorAll('input[type=checkbox]'), function(xx){ xx.disabled = true; });
      $('go').disabled = true;
      if (x.code === 'done' || x.code === 'dup') resume(3000);
    });
  })();
}
function resume(ms){ if (S.back) clearTimeout(S.back); S.back = setTimeout(next, ms || 0); }
function next(){ if (S.back){ clearTimeout(S.back); S.back = 0; } S.fam = null; S.busy = false; $('vFam').innerHTML = ''; show('vScan'); $('q').value = ''; S.last = ''; if (S.stream){ S.scanning = true; msg('把小卡上的 QR 對準框框'); tick(); } else camStart(); }

/* ---------- 開始 ---------- */
function init(){
  var hs = String(location.hash || '').replace(/^#/, ''), P = {};
  hs.split('&').forEach(function(kv){ var i = kv.indexOf('='); if (i > 0) P[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
  if (hs) try { history.replaceState(null, '', location.pathname + location.search); } catch (e){}   // 網址的 # 那段馬上清掉（不留在畫面、書籤、分享）
  if (P.u && /^https:\/\/script\.google(usercontent)?\.com\//.test(P.u)) ls('cks_u', P.u);
  S.u = ls('cks_u') || '';
  var st = ss('cks_stg') || defStage(); $('stg').value = st; $('stg').onchange = function(){ ss('cks_stg', $('stg').value); if (S.fam) renderFam(); };
  document.addEventListener('visibilitychange', function(){ if (document.hidden) camStop(); else if (S.t && !S.fam) camStart(); });
  if (P.c){
    show('vScan'); msg('登入中…');
    api({a:'x', c:P.c}).then(function(r){ if (r && r.ok) gotWho(r); else { show('vLogin'); $('lmsg').textContent = (r && r.msg) || '登入失敗'; } });
    return;
  }
  S.t = ss('cks_t') || '';
  if (S.t){ S.by = ss('cks_by') || ''; S.can = ss('cks_can') === '1' ? 1 : 0; $('who').textContent = S.by + (S.can ? '' : '（只能看）'); show('vScan'); camStart(); }
  else { show('vLogin'); if (!S.u) $('lmsg').textContent = '這支手機還不知道後台網址：請從後台「報到處理」按「開啟掃碼專用頁」打開這一頁（之後就記住了）。'; }
}
window.CKS = {login:login, logout:logout, camStart:camStart, lookQ:lookQ, go:go, next:next, _qrCode:qrCode, _camErr:camErr, _got:gotText, _S:S};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
