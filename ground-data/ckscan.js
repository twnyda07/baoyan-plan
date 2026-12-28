/* 12-28 活動已圓滿，查詢已關閉。手機上快取的舊 ckscan.html 載到這支時：不開相機、清掉網址 # 後面的舊交接碼與這個分頁存過的通行證，畫面換成關閉說明。 */
(function(){
  try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (e){}
  try { sessionStorage.clear(); } catch (e){}
  if (document.getElementById('ckoff')) return;
  document.body.innerHTML = '<main style="max-width:640px;margin:0 auto;padding:16px;font:18px/1.7 -apple-system,\'PingFang TC\',sans-serif">' +
    '<h1 style="font-size:23px">活動已圓滿，查詢已關閉</h1><p>感恩大家的護持與參與。如有需要，請聯絡您的分院窗口。</p>' +
    '<p><a href="https://building.baoyan.org.tw/" style="display:inline-flex;align-items:center;min-height:48px">回建寺網站首頁</a></p></main>';
})();
