/* ★ 2026-12-01 寺方本人：報到全部改點選、不用相機（「用點選的比較合適大家」）。這支只剩一件事：
 *   手機上快取的舊 ckscan.html 載到這支新的 ckscan.js 時，不開相機、不讀網址 # 的交接碼，把畫面換成「報到改用點選」說明；
 *   網址 # 後面的東西（舊的一次性交接碼）清掉，免得截圖帶出去；這個分頁存過的通行證（sessionStorage）一併清掉。 */
(function(){
  try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (e){}
  try { sessionStorage.clear(); } catch (e){}
  if (document.getElementById('ckoff')) return;   // 新版頁面本身就是說明
  var h = '<main style="max-width:640px;margin:0 auto;padding:16px;font:18px/1.7 -apple-system,\'PingFang TC\',sans-serif">' +
    '<h1 style="font-size:23px">報到改用點選了</h1>' +
    '<p>信眾：在自己的手機上打開建寺網站「已經報名了？查自己的安排」，輸入電話 → 點自己的名字 → 按「報到」。</p>' +
    '<p>櫃台：回後台「報到處理」，輸入電話或姓名搜尋後點選。</p>' +
    '<p><a href="https://building.baoyan.org.tw/#ground" style="display:inline-flex;align-items:center;min-height:48px">到建寺網站查自己的安排</a></p></main>';
  document.body.innerHTML = h;
})();
