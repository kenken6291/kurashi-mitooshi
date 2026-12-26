/* api.js … GASとの通信。Content-Type を text/plain にして CORS の事前確認を避ける */
(function () {
  'use strict';
  var KEY = 'mitooshi_token';
  function box(kind) { try { return window[kind]; } catch (e) { return null; } }
  var API = window.API = {
    token: null,
    configured: function () { return /^https?:\/\/[^\s]+$/.test(APP_CONFIG.GAS_URL) && APP_CONFIG.GAS_URL.indexOf('ここに') < 0; },
    load: function () {
      var a = box('sessionStorage'), b = box('localStorage');
      try { API.token = (a && a.getItem(KEY)) || (b && b.getItem(KEY)) || null; } catch (e) { API.token = null; }
      return API.token;
    },
    remember: function (token, keep) {
      API.forget(); API.token = token;
      try { box(keep ? 'localStorage' : 'sessionStorage').setItem(KEY, token); } catch (e) { /* 保存できない場合はこの画面の間だけ有効 */ }
    },
    forget: function () {
      API.token = null;
      ['localStorage', 'sessionStorage'].forEach(function (k) { try { box(k).removeItem(KEY); } catch (e) { /* なし */ } });
    },
    call: function (action, body) {
      if (!API.configured()) return Promise.reject(new Error('config.js の GAS_URL がまだ設定されていません。'));
      return fetch(APP_CONFIG.GAS_URL, {
        method: 'POST', redirect: 'follow', credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({}, body || {}, { action: action, token: API.token }))
      }).catch(function () { throw new Error('通信できませんでした。電波の状態を確認してください。'); })
        .then(function (r) { return r.text(); })
        .then(function (t) {
          var j;
          try { j = JSON.parse(t); } catch (e) { throw new Error('サーバーから正しい返事がありません。GASの公開設定（アクセスできるユーザー：全員）を確認してください。'); }
          if (j.ok) return j.data;
          var er = new Error(j.error || '問題が起きました。'); er.code = j.code;
          if (j.code === 'AUTH' && API.token) { API.forget(); if (window.App) App.sessionEnded(); }
          if (j.code === 'MUST_CHANGE' && window.App) { er.silent = true; App.forceChange(); }
          throw er;
        });
    }
  };
})();
