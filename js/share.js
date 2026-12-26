/* share.js … 公開範囲・指定した会員・LINE共有・公開相手の一覧管理 */
(function () {
  'use strict';
  var esc = UI.esc, $ = UI.$, Share = window.Share = {};
  Share.VIS = {
    private: ['非公開', '自分だけが見られます'],
    link: ['リンクを知っている人全員', '会員でない人も、URLを開けば見られます'],
    members: ['登録会員', 'ログイン中のすべての会員が見られます'],
    selected: ['指定した登録会員', '選んだ家族や友人だけが、ログインして見られます']
  };
  Share.url = function (head) { return location.origin + location.pathname + '?s=' + encodeURIComponent(head.shareToken); };
  function lineUrl(head) { return 'https://line.me/R/share?text=' + encodeURIComponent('「' + head.title + '」のみとおしを共有します。\n' + Share.url(head)); }

  /* 1つのみとおしの共有画面 */
  Share.open = function (head, onChange) {
    UI.modal('「' + head.title + '」を共有する', '<p>読み込んでいます。</p>');
    API.call('listShares').then(function (r) { draw(r.plans.filter(function (p) { return p.planId === head.planId; })[0] || head, r.shares.filter(function (s) { return s.planId === head.planId; }), onChange); })
      .catch(function (e) { UI.closeModal(); if (!e.silent) UI.toast(e.message, 'error'); });
  };
  function draw(head, shares, onChange) {
    var pub = head.visibility !== 'private';
    var m = UI.modal('「' + head.title + '」を共有する',
      '<fieldset class="pick"><legend>だれに公開しますか</legend>' + Object.keys(Share.VIS).map(function (k) { return '<label class="opt"><input type="radio" name="vis" value="' + k + '"' + (head.visibility === k ? ' checked' : '') + '><span><b>' + Share.VIS[k][0] + '</b><small>' + Share.VIS[k][1] + '</small></span></label>'; }).join('') + '</fieldset>' +
      (pub ? '<p class="note note-warn">公開すると、年収や貯蓄など入力した数字も相手に見えます（自分用のメモは見えません）。</p>' : '') +
      (head.visibility === 'selected' ? '<div class="people"><h3>公開する相手</h3>' + peopleHtml(shares) + addHtml() + '</div>' : '') +
      (pub ? '<div class="share-url"><label for="s-url">共有用URL</label><input id="s-url" readonly value="' + esc(Share.url(head)) + '"><div class="actions"><a class="btn btn-line" href="' + esc(lineUrl(head)) + '" target="_blank" rel="noopener">LINEで送る</a><button type="button" class="btn btn-quiet" id="s-copy">URLをコピーする</button>' +
        (navigator.share ? '<button type="button" class="btn btn-quiet" id="s-more">ほかの方法で送る</button>' : '') + '</div><button type="button" class="btn-text" id="s-renew">URLを新しくする（前のURLは使えなくなります）</button></div>' : '<p class="note">公開範囲を選ぶと、共有用URLとLINEで送るボタンが出ます。</p>'));
    function re(h, s) { if (onChange) onChange(h); draw(h, s, onChange); }
    UI.$$('[name=vis]', m).forEach(function (r) {
      r.addEventListener('change', function () {
        API.call('setVisibility', { planId: head.planId, visibility: r.value }).then(function (h) { re(h, shares); UI.toast(h.visibility === 'private' ? '非公開にしました。' : '「' + Share.VIS[h.visibility][0] + '」に公開しました。'); })
          .catch(function (e) { UI.toast(e.message, 'error'); draw(head, shares, onChange); });
      });
    });
    bindPeople(m, shares, function (s) { re(head, s); });
    var af = $('#p-add', m);
    if (af) af.addEventListener('submit', function (e) {
      e.preventDefault();
      var label = $('#p-label', m).value, mails = $('#p-mail', m).value.split(/[,、\s]+/).filter(Boolean);
      UI.busy($('button', af), '追加しています', function () { return API.call('addShare', { planId: head.planId, setSelected: true, people: mails.map(function (x) { return { email: x, label: label }; }) }).then(function (r) { re(r.plan, r.shares); UI.toast('公開する相手に追加しました。'); }); });
    });
    if (!pub) return;
    $('#s-url', m).addEventListener('focus', function () { this.select(); });
    $('#s-copy', m).addEventListener('click', function () { UI.copy(Share.url(head)).then(function () { UI.toast('URLをコピーしました。'); }).catch(function (e) { UI.toast(e.message, 'error'); }); });
    if ($('#s-more', m)) $('#s-more', m).addEventListener('click', function () { navigator.share({ title: head.title, text: '「' + head.title + '」のみとおしを共有します。', url: Share.url(head) }).catch(function () {}); });
    $('#s-renew', m).addEventListener('click', function () { UI.busy(this, '新しくしています', function () { return API.call('renewShareToken', { planId: head.planId }).then(function (h) { re(h, shares); UI.toast('URLを新しくしました。'); }); }); });
  }
  function peopleHtml(shares) {
    if (!shares.length) return '<p class="empty">まだ相手がいません。</p>';
    return '<ul class="people-list">' + shares.map(function (s) {
      return '<li' + (s.active ? '' : ' class="is-off"') + '><span><b>' + esc(s.label || s.email) + '</b>' + (s.label ? '<small>' + esc(s.email) + '</small>' : '') + '</span><button type="button" class="switch" role="switch" aria-checked="' + s.active + '" data-sw="' + s.shareId + '" aria-label="' + esc(s.label || s.email) + 'さんへの公開"><i></i><em>' + (s.active ? '公開中' : '停止中') + '</em></button><button type="button" class="btn-text danger" data-rm="' + s.shareId + '">外す</button></li>';
    }).join('') + '</ul>';
  }
  function addHtml() {
    return '<form id="p-add" class="add-person"><div class="field"><label for="p-mail">相手のメールアドレス</label><textarea id="p-mail" rows="2" required inputmode="email" autocapitalize="off"></textarea><p class="help">複数なら改行かカンマで区切ります。相手がこのアドレスで会員登録し、ログインすると見られます。</p></div><div class="field"><label for="p-label">呼び名（任意）</label><input id="p-label" maxlength="30" placeholder="例：長女"></div><button class="btn btn-quiet">相手を追加する</button></form>';
  }
  function bindPeople(root, shares, done) {
    UI.$$('[data-sw]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var s = shares.filter(function (x) { return x.shareId === b.dataset.sw; })[0]; b.disabled = true;
        API.call('updateShare', { shareId: s.shareId, active: !s.active }).then(function (r) { s.active = r.active; done(shares); UI.toast((s.label || s.email) + 'さんへの公開を' + (r.active ? '再開しました。' : '止めました。')); }).catch(function (e) { b.disabled = false; UI.toast(e.message, 'error'); });
      });
    });
    UI.$$('[data-rm]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        UI.busy(b, '外しています', function () { return API.call('removeShare', { shareId: b.dataset.rm }).then(function () { done(shares.filter(function (x) { return x.shareId !== b.dataset.rm; })); UI.toast('公開する相手から外しました。'); }); });
      });
    });
  }

  /* すべてのみとおしの公開状況をまとめて管理する画面 */
  Share.manage = function () {
    var main = $('#main'); main.innerHTML = '<div class="page"><h1>公開の管理</h1><p>読み込んでいます。</p></div>';
    API.call('listShares').then(function (r) { if (App.view === 'shares') drawManage(r); }).catch(function (e) { if (!e.silent) UI.toast(e.message, 'error'); });
  };
  function drawManage(r) {
    var main = $('#main');
    main.innerHTML = '<div class="page"><h1>公開の管理</h1><p>だれに何を見せているかを、ここでまとめて変えられます。</p>' + (r.plans.length ? r.plans.map(function (p) {
      var s = r.shares.filter(function (x) { return x.planId === p.planId; });
      return '<section class="band" data-plan="' + p.planId + '"><div class="band-head"><h2>' + esc(p.title) + '</h2><button type="button" class="btn btn-quiet" data-open="' + p.planId + '">共有・相手の追加</button></div><div class="field"><label for="v-' + p.planId + '">公開範囲</label><select id="v-' + p.planId + '" data-vis="' + p.planId + '">' + Object.keys(Share.VIS).map(function (k) { return '<option value="' + k + '"' + (p.visibility === k ? ' selected' : '') + '>' + Share.VIS[k][0] + '</option>'; }).join('') + '</select></div>' +
        (s.length && p.visibility !== 'selected' ? '<p class="help">下の相手への個別の公開は、公開範囲が「指定した登録会員」のときに働きます。</p>' : '') + (s.length || p.visibility === 'selected' ? peopleHtml(s) : '') + '</section>';
    }).join('') : '<p class="empty">保存したみとおしがまだありません。</p>') + '</div>';
    r.plans.forEach(function (p) {
      var box = $('[data-plan="' + p.planId + '"]', main);
      bindPeople(box, r.shares.filter(function (x) { return x.planId === p.planId; }), function (s) { r.shares = r.shares.filter(function (x) { return x.planId !== p.planId; }).concat(s); drawManage(r); });
    });
    UI.$$('[data-vis]', main).forEach(function (sel) {
      sel.addEventListener('change', function () { API.call('setVisibility', { planId: sel.dataset.vis, visibility: sel.value }).then(function (h) { r.plans = r.plans.map(function (p) { return p.planId === h.planId ? h : p; }); App.headChanged(h); drawManage(r); UI.toast('公開範囲を変更しました。'); }).catch(function (e) { UI.toast(e.message, 'error'); Share.manage(); }); });
    });
    UI.$$('[data-open]', main).forEach(function (b) { b.addEventListener('click', function () { Share.open(r.plans.filter(function (p) { return p.planId === b.dataset.open; })[0], function (h) { App.headChanged(h); }); $('#modal').addEventListener('close', function f() { if (!$('#modal').open) { $('#modal').removeEventListener('close', f); setTimeout(function () { if (!$('#modal').open && App.view === 'shares') Share.manage(); }, 50); } }); }); });
  }
})();
