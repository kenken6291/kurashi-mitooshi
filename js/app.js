/* app.js … 画面の切り替えと、開いているみとおしの管理 */
(function () {
  'use strict';
  var esc = UI.esc, $ = UI.$, timer = null;
  var App = window.App = { user: null, plan: null, head: null, dirty: false, view: '', tab: 'result', demo: false, shared: null, res: null };

  App.reset = function () { App.user = null; App.plan = null; App.head = null; App.dirty = false; App.demo = false; App.shared = null; App.res = null; App.view = ''; App.tab = 'result'; Assist.reset(); Player.stop(); Voice.stop(); };
  function shareParam() { return new URLSearchParams(location.search).get('s'); }
  function clearParam() { history.replaceState(null, '', location.pathname); }

  /* ---------- 起動・ログイン ---------- */
  App.start = function () {
    API.load();
    if (shareParam()) { App.openShared(shareParam()); return; }
    if (!API.token) { Auth.login(); return; }
    $('#main').innerHTML = '<p class="loading">読み込んでいます。</p>';
    API.call('me').then(App.signedIn).catch(function (e) { if (e.code !== 'AUTH' && !e.silent) { Auth.login(); UI.toast(e.message, 'error'); } });
  };
  App.signedIn = function (user) {
    App.reset(); App.user = user;
    if (user.mustChange) { Auth.force(); return; }
    if (shareParam()) { App.openShared(shareParam()); return; }
    App.go('home'); Guide.first();
  };
  App.forceChange = function () { if (Auth.view !== 'force' || App.view) { App.view = ''; Auth.force(); } };
  App.sessionEnded = function () {
    // 未保存の入力を失わないよう、ログインの後に戻せるように残しておく
    App.rescue = App.dirty && App.plan ? { plan: App.plan, head: App.head } : null;
    App.reset(); Auth.login('ログインの有効期限が切れました。もう一度ログインしてください。' + (App.rescue ? '保存していない入力は、ログイン後に戻せます。' : ''));
  };
  App.logout = function () {
    guard().then(function (ok) { if (!ok) return; var t = API.token; if (t) API.call('logout').catch(function () {}); API.forget(); App.rescue = null; App.reset(); Auth.login('ログアウトしました。'); });
  };
  App.startDemo = function () { App.reset(); App.demo = true; App.plan = Engine.defaultPlan(); App.showPlan('result'); Guide.first(); };
  App.leaveDemo = function (to) { App.rescue = App.plan ? { plan: App.plan, head: null } : null; App.reset(); Auth[to || 'login'](); };

  function guard() {
    if (!App.dirty || App.demo) return Promise.resolve(true);
    return UI.confirm('保存していない変更があります', 'このまま移動すると、変更した内容は消えます。', '保存せずに移動する', true).then(function (y) { if (y) App.dirty = false; return y; });
  }
  window.addEventListener('beforeunload', function (e) { if (App.dirty && !App.demo) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- ヘッダー ---------- */
  App.header = function () {
    var t = $('#top'); t.hidden = false;
    var items = App.demo ? [] : App.user ? [['home', 'みとおし'], ['shares', '公開の管理'], ['settings', '設定']].concat(App.user.isAdmin ? [['admin', '管理']] : []) : [];
    t.innerHTML = '<div class="top-in"><button type="button" class="brand" data-nav="' + (App.demo || !App.user ? 'gate' : 'home') + '">' + esc(APP_CONFIG.APP_NAME) + '</button><nav aria-label="メニュー">' + items.map(function (i) { return '<button type="button" data-nav="' + i[0] + '"' + (App.view === i[0] || (i[0] === 'home' && App.view === 'plan') ? ' aria-current="page"' : '') + '>' + i[1] + '</button>'; }).join('') +
      '<button type="button" data-nav="guide">使い方</button>' + (App.user ? '<button type="button" data-nav="logout">ログアウト</button>' : '<button type="button" data-nav="gate">ログイン</button>') + '</nav></div>';
    UI.$$('[data-nav]', t).forEach(function (b) { b.addEventListener('click', function () { App.go(b.dataset.nav); }); });
  };
  App.go = function (view) {
    if (view === 'guide') { Guide.open(); return; }
    if (view === 'logout') { App.logout(); return; }
    if (view === 'gate') { if (App.demo) App.leaveDemo('login'); else { App.reset(); Auth.login(App.pendingShare ? 'ログインすると、共有されたみとおしを確認できます。' : ''); } return; }
    guard().then(function (ok) {
      if (!ok) return;
      Player.stop(); Voice.stop(); App.shared = null; App.view = view; App.header(); window.scrollTo(0, 0);
      if (shareParam()) clearParam();
      if (view === 'home') home(); else if (view === 'shares') Share.manage(); else if (view === 'settings') Settings.show(); else if (view === 'admin') Settings.admin();
      $('#main').focus({ preventScroll: true });
    });
  };

  /* ---------- 一覧 ---------- */
  function home() {
    var main = $('#main');
    main.innerHTML = '<div class="page"><h1>' + esc(App.user.nickname) + 'さんのみとおし</h1><p>読み込んでいます。</p></div>';
    API.call('listPlans').then(function (r) {
      if (App.view !== 'home') return;
      main.innerHTML = '<div class="page"><h1>' + esc(App.user.nickname) + 'さんのみとおし</h1>' + (App.rescue ? '<div class="note"><p>保存していない入力「' + esc(App.rescue.plan.title) + '」があります。</p><button type="button" class="btn" id="rescue">続きを開く</button></div>' : '') +
        '<p class="actions"><button type="button" class="btn" id="new">新しいみとおしを作る</button><label class="btn btn-quiet"><input type="file" id="load" accept="application/json,.json" class="vh">控えから読み込む</label></p>' +
        (r.own.length ? '<ul class="plan-list">' + r.own.map(function (p) { return '<li><button type="button" class="plan-open" data-id="' + p.planId + '"><b>' + esc(p.title) + '</b><small>' + UI.date(p.updatedAt) + ' に保存</small></button><span class="vis vis-' + p.visibility + '">' + Share.VIS[p.visibility][0] + '</span><button type="button" class="btn btn-quiet" data-share="' + p.planId + '">共有する</button><button type="button" class="btn-text danger" data-rm="' + p.planId + '">削除</button></li>'; }).join('') + '</ul>' : '<p class="empty">まだありません。初めの値が入った状態から、数字を直すだけで作れます。</p>') +
        '<h2>共有してもらったみとおし</h2>' + (r.shared.length ? '<ul class="plan-list">' + r.shared.map(function (p) { return '<li><button type="button" class="plan-open" data-tok="' + p.shareToken + '"><b>' + esc(p.title) + '</b><small>' + esc(p.owner) + 'さん　' + UI.date(p.updatedAt) + '</small></button></li>'; }).join('') + '</ul>' : '<p class="empty">家族や友人があなたのメールアドレスを指定すると、ここに出ます。</p>') + '</div>';
      var by = function (id) { return r.own.filter(function (p) { return p.planId === id; })[0]; };
      if ($('#rescue')) $('#rescue').addEventListener('click', function () { var x = App.rescue; App.rescue = null; App.plan = Engine.normalize(x.plan); App.head = x.head; App.dirty = true; App.showPlan('input'); });
      $('#new').addEventListener('click', function () { Assist.reset(); App.plan = Engine.defaultPlan(); App.head = null; App.dirty = true; App.showPlan('input'); });
      $('#load').addEventListener('change', function () {
        var f = this.files[0]; if (!f) return;
        f.text().then(function (t) { var o = JSON.parse(t); if (!o || !o.basic || !o.self) throw new Error(); Assist.reset(); App.plan = Engine.normalize(o); App.plan.stages.forEach(function (s) { s.fileId = ''; }); App.head = null; App.dirty = true; App.showPlan('result'); UI.toast('控えを読み込みました。「保存する」で残せます。'); }).catch(function () { UI.toast('このファイルは読み込めません。このアプリで保存した控え（.json）を選んでください。', 'error'); });
      });
      UI.$$('[data-id]', main).forEach(function (b) { b.addEventListener('click', function () { b.disabled = true; API.call('getPlan', { planId: b.dataset.id }).then(function (x) { Assist.reset(); App.plan = Engine.normalize(x.plan); delete x.plan; App.head = x; App.dirty = false; App.showPlan('result'); }).catch(function (e) { b.disabled = false; UI.toast(e.message, 'error'); }); }); });
      UI.$$('[data-tok]', main).forEach(function (b) { b.addEventListener('click', function () { App.openShared(b.dataset.tok); }); });
      UI.$$('[data-share]', main).forEach(function (b) { b.addEventListener('click', function () { Share.open(by(b.dataset.share), function () { home(); }); }); });
      UI.$$('[data-rm]', main).forEach(function (b) { b.addEventListener('click', function () { UI.confirm('「' + by(b.dataset.rm).title + '」を削除しますか', '共有した相手も見られなくなります。元に戻せません。', '削除する', true).then(function (y) { if (y) API.call('deletePlan', { planId: b.dataset.rm }).then(function () { UI.toast('削除しました。'); home(); }).catch(function (e) { UI.toast(e.message, 'error'); }); }); }); });
    }).catch(function (e) { if (!e.silent) { UI.toast(e.message, 'error'); } });
  }

  /* ---------- みとおし ---------- */
  var TABS = [['result', '結果'], ['input', '入力'], ['read', '写真・声'], ['chat', '相談'], ['stage', '映像']];
  App.showPlan = function (tab) {
    App.view = 'plan'; App.shared = null; App.header();
    $('#main').innerHTML = '<div class="plan-bar"><div class="plan-bar-in"><div class="plan-title"><h1 id="p-title"></h1><p id="p-now" role="status"></p></div><div class="plan-act">' +
      (App.demo ? '<button type="button" class="btn" id="to-reg">登録して保存する</button>' : '<button type="button" class="btn" id="save">保存する</button><button type="button" class="btn btn-quiet" id="share">共有する</button>') +
      '<button type="button" class="btn-text" id="backup">控えを保存</button></div></div><div class="tabs" role="tablist" aria-label="みとおしの画面">' + TABS.map(function (t) { return '<button type="button" role="tab" id="tab-' + t[0] + '" aria-controls="panel" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div></div>' +
      (App.demo ? '<p class="demo-note">お試し中です。画面を閉じると入力は消えます。</p>' : '') + '<div id="panel" class="page" role="tabpanel" tabindex="-1"></div>';
    if ($('#save')) $('#save').addEventListener('click', function () { UI.busy(this, '保存しています', function () { return App.save(); }); });
    if ($('#share')) $('#share').addEventListener('click', function () {
      if (App.dirty || !App.head) { UI.busy(this, '保存しています', function () { return App.save().then(function (ok) { if (ok) Share.open(App.head, App.headChanged); }); }); } else Share.open(App.head, App.headChanged);
    });
    if ($('#to-reg')) $('#to-reg').addEventListener('click', function () { App.leaveDemo('register'); });
    $('#backup').addEventListener('click', backup);
    App.recalc(); App.setTab(tab || 'result'); window.scrollTo(0, 0);
  };
  function backup() {
    var body = JSON.stringify(App.plan, null, 1), name = (App.plan.title || 'みとおし') + '_控え.json';
    if (App.demo) { UI.download(name, 'application/json', body); return; }
    var m = UI.modal('控えを保存する', '<p>今の内容をファイルに残します。「みとおし」の一覧から読み込めます。</p><div class="actions"><button type="button" class="btn" id="b-dl">この端末に保存する</button><button type="button" class="btn btn-quiet" id="b-dr">Googleドライブに保存する</button></div>');
    $('#b-dl', m).addEventListener('click', function () { UI.download(name, 'application/json', body); m.close(); });
    $('#b-dr', m).addEventListener('click', function () {
      if (!App.head) { UI.toast('先に「保存する」を押してください。', 'error'); return; }
      UI.busy(this, '保存しています', function () { return UI.toBase64(new Blob([body])).then(function (d) { return API.call('uploadFile', { kind: 'data', mime: 'application/json', data: d, name: name, planId: App.head.planId }); }).then(function () { m.close(); UI.toast('Googleドライブに保存しました。「設定」から開けます。'); }); });
    });
  }
  App.recalc = function () {
    App.res = Engine.runAll(App.plan);
    if (!$('#p-title') || App.shared) return;
    $('#p-title').textContent = App.plan.title || '無題のみとおし';
    var v = PlanResult.verdict(App.res.adopted), n = $('#p-now');
    n.textContent = PlanResult.short(App.res.adopted) + (App.dirty && !App.demo ? '　未保存' : ''); n.className = v.ok ? '' : 'is-short';
  };
  App.changed = function () { App.dirty = true; clearTimeout(timer); timer = setTimeout(function () { if (App.plan) App.recalc(); }, 120); };
  App.setTab = function (tab) {
    Player.stop(); Voice.stop(); App.tab = tab; App.renderTab();
    if ($('.plan-bar')) { var top = $('.plan-bar').offsetTop; if (window.scrollY > top) window.scrollTo(0, top); }
  };
  App.renderTab = function () {
    clearTimeout(timer); App.recalc();
    UI.$$('.tabs [data-tab]').forEach(function (b) { var on = b.dataset.tab === App.tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    var old = $('#panel'), el = old.cloneNode(false); old.replaceWith(el);            // 前の画面のイベントを残さない
    el.setAttribute('aria-labelledby', 'tab-' + App.tab);
    var p = App.plan, s = App.shared;
    if (App.tab === 'result') { el.innerHTML = PlanResult.html(p, App.res, !!s); PlanResult.bind(el, p, App.res); }
    if (App.tab === 'input') { el.innerHTML = PlanInput.html(); PlanInput.bind(el); }
    if (App.tab === 'read') { el.innerHTML = Assist.readHtml(); Assist.bindRead(el); }
    if (App.tab === 'chat') { el.innerHTML = Assist.chatHtml(); Assist.bindChat(el); }
    if (App.tab === 'stage') { el.innerHTML = Stage.html(p, !!s); Stage.bind(el, p, s ? s.token : App.head && App.head.shareToken); }
  };
  App.save = function (force) {
    var sent = JSON.stringify(App.plan);
    return API.call('savePlan', { planId: App.head && App.head.planId, baseUpdatedAt: App.head && App.head.updatedAt, plan: JSON.parse(sent), force: !!force }).then(function (h) {
      App.head = h; App.dirty = JSON.stringify(App.plan) !== sent; App.recalc(); UI.toast('保存しました。'); return true;
    }).catch(function (e) {
      if (e.code !== 'CONFLICT') throw e;
      return UI.confirm('別の端末で先に保存されています', '今の画面の内容で上書きしますか。先に保存された内容は消えます。', '上書きする', true).then(function (y) { return y ? App.save(true) : false; });
    });
  };
  App.headChanged = function (h) { if (App.head && App.head.planId === h.planId) App.head = h; };

  /* ---------- 共有されたみとおし（見るだけ） ---------- */
  App.openShared = function (token) {
    $('#main').innerHTML = '<p class="loading">読み込んでいます。</p>';
    API.call('getShared', { shareToken: token }).then(function (r) {
      App.pendingShare = null;
      // ログイン済みの端末でリンクを開いた場合、メニューも出せるよう会員情報を取る
      return (API.token && !App.user ? API.call('me').then(function (u) { App.user = u; }).catch(function () {}) : Promise.resolve()).then(function () { return r; });
    }).then(function (r) {
      App.view = 'shared'; App.demo = false; App.dirty = false; App.head = null; App.plan = Engine.normalize(r.plan); App.shared = { token: token }; App.header();
      $('#main').innerHTML = '<div class="plan-bar"><div class="plan-bar-in"><div class="plan-title"><h1>' + esc(r.title) + '</h1><p>' + esc(r.owner) + 'さんが共有しています　' + UI.date(r.updatedAt) + ' 時点</p></div></div><div class="tabs" role="tablist"><button type="button" role="tab" id="tab-result" aria-controls="panel" data-tab="result">結果</button><button type="button" role="tab" id="tab-stage" aria-controls="panel" data-tab="stage">映像</button></div></div><div id="panel" class="page" role="tabpanel"></div>';
      App.setTab('result'); window.scrollTo(0, 0);
    }).catch(function (e) {
      if (e.code === 'AUTH' || e.silent) return;
      App.pendingShare = token;
      if (e.code === 'NEED_LOGIN') { App.reset(); Auth.login(e.message); return; }
      App.view = 'shared'; App.header();
      $('#main').innerHTML = '<div class="page"><h1>開けませんでした</h1><p>' + esc(e.message) + '</p><p><button type="button" class="btn" id="back">最初の画面へ</button></p></div>';
      $('#back').addEventListener('click', function () { clearParam(); if (App.user) App.go('home'); else App.start(); });
    });
  };

  /* ---------- 共通のイベント ---------- */
  document.addEventListener('click', function (e) { var t = e.target.closest('[data-tab]'); if (t && $('#panel')) App.setTab(t.dataset.tab); });
  document.addEventListener('keydown', function (e) {
    var t = e.target.closest && e.target.closest('[role=tab]'); if (!t || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    var all = UI.$$('[role=tab]'), i = (all.indexOf(t) + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length;
    App.setTab(all[i].dataset.tab); all[i].focus();
  });
  var rw = window.innerWidth, rt;
  window.addEventListener('resize', function () {
    if (window.innerWidth === rw) return; rw = window.innerWidth; clearTimeout(rt);
    rt = setTimeout(function () { if (App.plan && App.tab === 'result' && $('#c-timeline')) PlanResult.draw(App.plan, App.res); else Auth.redraw(); }, 150);
  });
  document.addEventListener('DOMContentLoaded', App.start);
})();
