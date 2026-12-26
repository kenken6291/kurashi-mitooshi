/* ui.js … 画面づくりの共通部品 */
(function () {
  'use strict';
  var UI = window.UI = {};

  UI.$ = function (s, r) { return (r || document).querySelector(s); };
  UI.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  UI.esc = function (v) {
    return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  /* 万円の表示 */
  UI.man = function (v, digits) {
    var n = Number(v) || 0, d = digits === undefined ? 0 : digits;
    var s = n.toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d });
    return (s === '-0' ? '0' : s) + '万円';
  };
  UI.num = function (v) { var s = Math.round(v).toLocaleString('ja-JP'); return s === '-0' ? '0' : s; };
  UI.date = function (iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric' }) + ' ' + d.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
  };

  UI.toast = function (msg, kind) {
    var el = document.createElement('p');
    el.className = 'toast' + (kind === 'error' ? ' toast-error' : '');
    el.textContent = msg;
    // モーダルが開いていると後ろに隠れるので、その中に出す
    var m = UI.$('#modal'), host = m.open ? m : UI.$('#toasts');
    if (m.open) el.classList.add('toast-in-modal');
    UI.$$('.toast').forEach(function (t) { t.remove(); });                  // 新しいお知らせだけを出す
    host.appendChild(el);
    setTimeout(function () { el.remove(); }, kind === 'error' ? 7000 : 3500);
  };

  /* モーダル */
  var onClose = null;
  UI.modal = function (title, html, opt) {
    var m = UI.$('#modal');
    if (m.open) { onClose = null; m.close(); }
    m.className = 'modal' + (opt && opt.wide ? ' modal-wide' : '');
    m.innerHTML = '<div class="modal-head"><h2 id="modal-title">' + UI.esc(title) + '</h2>' +
      '<button type="button" class="btn-text" data-close>閉じる</button></div><div class="modal-body">' + html + '</div>';
    m.showModal();
    onClose = opt && opt.onClose || null;
    return m;
  };
  UI.closeModal = function () { var m = UI.$('#modal'); if (m.open) m.close(); };
  document.addEventListener('DOMContentLoaded', function () {
    var m = UI.$('#modal');
    m.addEventListener('close', function () { var f = onClose; onClose = null; if (f) f(); });
    m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-close]')) m.close(); });
  });
  UI.confirm = function (title, text, yes, danger) {
    return new Promise(function (resolve) {
      var ans = false;
      var m = UI.modal(title, '<p>' + UI.esc(text) + '</p><div class="actions"><button type="button" class="btn ' + (danger ? 'btn-danger' : '') + '" data-yes>' + UI.esc(yes) + '</button><button type="button" class="btn btn-quiet" data-close>やめる</button></div>', { onClose: function () { resolve(ans); } });
      UI.$('[data-yes]', m).addEventListener('click', function () { ans = true; m.close(); });
    });
  };

  /* ボタンを押している間の「処理中」表示とエラー表示をまとめる */
  UI.busy = function (btn, label, fn) {
    if (btn && btn.disabled) return Promise.resolve();
    var old = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = label; }
    return Promise.resolve().then(fn).catch(function (e) {
      if (e && e.silent) return;
      UI.toast(e && e.message || '問題が起きました。', 'error');
    }).then(function (r) {
      if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = old; }
      return r;
    });
  };

  /* パスワード欄（表示／非表示の切り替えアイコン付き） */
  var EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 20 20 4"/></svg>';
  UI.password = function (id, label, autocomplete, help) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><div class="pw">' +
      '<input id="' + id + '" name="' + id + '" type="password" autocomplete="' + autocomplete + '" autocapitalize="off" spellcheck="false" required maxlength="100"' + (help ? ' aria-describedby="' + id + '-h"' : '') + '>' +
      '<button type="button" class="pw-eye" data-eye="' + id + '" aria-label="パスワードを表示" aria-pressed="false">' + EYE + '</button></div>' +
      (help ? '<p class="help" id="' + id + '-h">' + help + '</p>' : '') + '</div>';
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-eye]');
    if (!b) return;
    var i = document.getElementById(b.dataset.eye), show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    b.setAttribute('aria-pressed', String(show));
    b.setAttribute('aria-label', show ? 'パスワードを隠す' : 'パスワードを表示');
  });

  UI.copy = function (text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, ng) {
      var t = document.createElement('textarea');
      t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      (UI.$('#modal').open ? UI.$('#modal') : document.body).appendChild(t); t.select();
      var done = document.execCommand('copy'); t.remove();
      done ? ok() : ng(new Error('コピーできませんでした。URLを長押しして選んでください。'));
    });
  };
  UI.download = function (name, mime, content) {
    var url = URL.createObjectURL(new Blob([content], { type: mime })), a = document.createElement('a');
    a.href = url; a.download = name.replace(/[\\/:*?"<>|]/g, '_'); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  };
  UI.store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 保存できない環境では何もしない */ } }
  };
  UI.toBase64 = function (blob) {
    return new Promise(function (ok, ng) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { ng(new Error('ファイルを読み取れませんでした。')); };
      r.readAsDataURL(blob);
    });
  };
  UI.fromBase64 = function (b64) {
    var s = atob(b64), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  };
  /* 写真を縮小してJPEGにする（向きはブラウザが補正） */
  UI.shrinkImage = function (file) {
    if (file.type === 'application/pdf') {
      if (file.size > 15 * 1048576) return Promise.reject(new Error('PDFは15MBまでにしてください。'));
      return UI.toBase64(file).then(function (d) { return { mime: 'application/pdf', data: d }; });
    }
    return new Promise(function (ok, ng) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, APP_CONFIG.IMAGE_MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok({ mime: 'image/jpeg', data: c.toDataURL('image/jpeg', APP_CONFIG.IMAGE_QUALITY).split(',')[1] });
      };
      img.onerror = function () { URL.revokeObjectURL(url); ng(new Error('この写真は開けませんでした。JPEGかPNGで試してください。')); };
      img.src = url;
    });
  };
})();
