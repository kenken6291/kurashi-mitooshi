/* assist.js … 写真・声からの登録、AIへの相談 */
(function () {
  'use strict';
  var esc = UI.esc, $ = UI.$, Assist = window.Assist = { chat: [], found: null };
  Assist.reset = function () { Assist.chat = []; Assist.found = null; };

  function needLogin(what) { return '<section class="band"><h3>' + what + 'は、会員登録すると使えます</h3><p>写真や文章はAI（Gemini）で処理します。登録は無料です。</p><p><button type="button" class="btn" id="go-register">会員登録をする</button></p></section>'; }
  function bindNeed(root) { var b = $('#go-register', root); if (b) b.addEventListener('click', function () { App.leaveDemo('register'); }); }

  /* ---------- 写真・声 ---------- */
  Assist.readHtml = function () {
    if (!API.token) return needLogin('写真・声からの登録');
    return '<div class="read-view"><section class="band"><h3>写真から登録する</h3><p>教育費の案内、修繕計画表、給与明細、ねんきん定期便などを撮ると、年と金額を読み取ります。</p>' +
      '<p class="note">写真は読み取りのためGoogleのGeminiへ送られます。氏名・住所・番号は隠して撮るのがおすすめです。</p>' +
      '<div class="actions"><label class="btn"><input type="file" id="cam" accept="image/*" capture="environment" class="vh">カメラで撮る</label><label class="btn btn-quiet"><input type="file" id="pic" accept="image/*,application/pdf" class="vh">写真・PDFを選ぶ</label></div>' +
      '<div id="preview" class="preview"></div><div class="field"><label for="hint">補足（あれば）</label><input id="hint" maxlength="300" placeholder="例：長男の私立中学の案内です"></div>' +
      '<label class="check"><input type="checkbox" id="auto-add"> <span>確認せずに、読み取ったらそのまま登録する<small>外しておくと、登録の前に内容を直せます</small></span></label>' +
      '<label class="check"><input type="checkbox" id="keep-pic"> <span>写真をGoogleドライブに残す<small>自分だけが見られます。「設定」からいつでも削除できます</small></span></label>' +
      '<button type="button" class="btn btn-wide" id="read-pic" disabled>この写真を読み取る</button></section>' +
      '<section class="band"><h3>声や文章から登録する</h3><div class="field"><label for="say">内容</label><textarea id="say" rows="5" maxlength="5000" placeholder="例：2031年に車を250万円で買い替えて、そのあと8年ごと。2035年に夫婦で海外旅行、80万円。"></textarea></div>' + Voice.buttons('say') +
      '<button type="button" class="btn btn-wide" id="read-say">この内容を読み取る</button></section></div><section class="band" id="found" hidden></section>';
  };
  Assist.bindRead = function (root) {
    bindNeed(root); if (!API.token) return;
    Voice.bind(root);
    var file = null, btn = $('#read-pic');
    $('#auto-add').checked = UI.store.get('mitooshi_auto') === '1';
    $('#auto-add').addEventListener('change', function () { UI.store.set('mitooshi_auto', this.checked ? '1' : '0'); });
    ['#cam', '#pic'].forEach(function (s) {
      $(s).addEventListener('change', function () {
        file = this.files[0] || null; this.value = ''; btn.disabled = !file; if (!file) return;
        var pv = $('#preview');
        if (/^image\//.test(file.type)) { var im = new Image(), u = URL.createObjectURL(file); im.alt = '選んだ写真'; im.onload = function () { URL.revokeObjectURL(u); }; im.src = u; pv.replaceChildren(im); }
        else pv.textContent = file.name;
      });
    });
    btn.addEventListener('click', function () {
      UI.busy(btn, '読み取っています', function () {
        var keep = $('#keep-pic').checked, name = file.name || '写真';
        return UI.shrinkImage(file).then(function (im) {
          return API.call('aiReadImage', { mime: im.mime, data: im.data, hint: $('#hint').value }).then(function (r) {
            got(r, 'photo');
            if (!keep) return;
            if (!App.head) { UI.toast('写真を残すには、先に「保存する」を押してください。', 'error'); return; }
            return API.call('uploadFile', { kind: 'image', mime: im.mime, data: im.data, name: name.replace(/\.[^.]+$/, '') + (im.mime === 'application/pdf' ? '.pdf' : '.jpg'), planId: App.head.planId }).then(function () { UI.toast('写真をGoogleドライブに残しました。'); });
          });
        });
      });
    });
    $('#read-say').addEventListener('click', function () {
      Voice.stop();
      UI.busy(this, '読み取っています', function () { return API.call('aiReadText', { text: $('#say').value }).then(function (r) { got(r, 'voice'); }); });
    });
    if (Assist.found) showFound();
  };
  function got(r, source) {
    r.source = source; Assist.found = r;
    if ($('#auto-add') && $('#auto-add').checked) {
      var bad = r.events.filter(function (e) { return !e.year; });
      var c = register(r.events.filter(function (e) { return e.year; }), r.settings, source);
      Assist.found = bad.length || r.unclear.length ? Object.assign({}, r, { events: bad, settings: [] }) : null;
      UI.toast(c + '件を登録しました。');
      if (!Assist.found) { $('#found').hidden = true; return; }
    }
    showFound();
  }
  function register(events, settings, source) {
    events.forEach(function (e) { App.plan.events.push({ year: Number(e.year), name: e.name, amount: Number(e.amount), type: e.type, every: Number(e.every) || 0, until: Number(e.until) || (Number(e.every) ? Number(e.year) + 50 : 0), source: source }); });
    settings.forEach(function (s) {
      PlanInput.set(App.plan, s.key, Number(s.value));
      if (/^spouse\./.test(s.key)) App.plan.spouseOn = true;
      if (/^loan\./.test(s.key)) App.plan.loan.on = true;
      if (/reserveMonthly|managementMonthly/.test(s.key)) App.plan.housing.type = 'condo';
    });
    if (events.length + settings.length) App.changed();
    return events.length + settings.length;
  }
  function showFound() {
    var r = Assist.found, el = $('#found'), none = !r.events.length && !r.settings.length;
    el.hidden = false;
    el.innerHTML = '<h3>読み取った内容' + (r.docType ? '（' + esc(r.docType) + '）' : '') + '</h3>' + (r.summary ? '<p>' + esc(r.summary) + '</p>' : '') +
      (r.unclear.length ? '<div class="note note-warn"><b>確認してください</b><ul>' + r.unclear.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') +
      (none ? '<p>登録できる年や金額は見つかりませんでした。</p>' : '<p class="help">元の書類と見比べて、違うところは直してください。</p>') +
      r.settings.map(function (s, i) { return '<div class="cand"><label class="check"><input type="checkbox" data-s="' + i + '" checked> <span><b>' + esc(s.label) + '</b><small>今の値：' + esc(PlanInput.get(App.plan, s.key)) + (s.note ? '　根拠：' + esc(s.note) : '') + '</small></span></label><input type="number" step="any" min="0" data-sv="' + i + '" value="' + s.value + '" aria-label="' + esc(s.label) + '"></div>'; }).join('') +
      r.events.map(function (e, i) {
        return '<div class="cand cand-ev"><label class="check"><input type="checkbox" data-e="' + i + '"' + (e.year ? ' checked' : '') + '> <span class="vh2">登録する</span></label><div class="grid">' +
          '<div class="field"><label for="e' + i + 'n">内容</label><input id="e' + i + 'n" value="' + esc(e.name) + '" maxlength="30"></div><div class="field"><label for="e' + i + 'y">年' + (e.year ? '' : '（読み取れませんでした）') + '</label><input id="e' + i + 'y" type="number" value="' + (e.year || '') + '"></div>' +
          '<div class="field"><label for="e' + i + 'a">金額（万円）</label><input id="e' + i + 'a" type="number" step="any" min="0" value="' + e.amount + '"></div><div class="field"><label for="e' + i + 't">種類</label><select id="e' + i + 't"><option value="expense">出ていくお金</option><option value="income"' + (e.type === 'income' ? ' selected' : '') + '>入ってくるお金</option></select></div></div>' +
          '<p class="help">' + (e.every ? e.every + '年ごとに繰り返し' + (e.until ? '（' + e.until + '年まで）' : '') + '　' : '') + (e.note ? '根拠：' + esc(e.note) : '') + '</p></div>';
      }).join('') + '<p class="actions">' + (none ? '' : '<button type="button" class="btn" id="add-found">選んだものを登録する</button>') + '<button type="button" class="btn btn-quiet" id="drop-found">閉じる</button></p>';
    r.events.forEach(function (_, i) { $('#e' + i + 'y').addEventListener('input', function () { $('[data-e="' + i + '"]').checked = !!this.value; }); });
    $('#drop-found').addEventListener('click', function () { Assist.found = null; el.hidden = true; });
    if (!none) $('#add-found').addEventListener('click', function () {
      var ev = [], st = [], bad = false;
      r.events.forEach(function (e, i) {
        if (!$('[data-e="' + i + '"]').checked) return;
        var y = Number($('#e' + i + 'y').value); if (!(y >= 1980 && y <= 2150)) bad = true;
        ev.push({ name: $('#e' + i + 'n').value || '名称なし', year: y, amount: $('#e' + i + 'a').value, type: $('#e' + i + 't').value, every: e.every, until: e.until });
      });
      r.settings.forEach(function (s, i) { if ($('[data-s="' + i + '"]').checked) st.push({ key: s.key, value: $('[data-sv="' + i + '"]').value }); });
      if (bad) { UI.toast('年を西暦4桁で入力してください。', 'error'); return; }
      if (!ev.length && !st.length) { UI.toast('登録するものを選んでください。', 'error'); return; }
      var c = register(ev, st, r.source); Assist.found = null; el.hidden = true;
      UI.toast(c + '件を登録しました。「保存する」で残せます。');
    });
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  /* ---------- モードと思考レベル ---------- */
  Assist.MODES = [
    ['auto', '自動モード', 'ユーザーのニーズに適応'],
    ['daily', '日々の暮らしをサポート（New）', 'ヘリウム'],
    ['deep', '詳細な分析', 'Neon'],
    ['code', 'コードと複雑な作業', 'Carbon']
  ];
  Assist.LEVELS = [['low', '低', '高速かつ効率的'], ['standard', '標準', 'バランスを取って詳しく'], ['high', '高', '徹底的に詳しく']];
  var LOCK = '<svg class="lock" viewBox="0 0 20 20" role="img" aria-label="鍵付き"><rect x="4" y="9" width="12" height="8" rx="1.5"/><path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9"/></svg>';
  Assist.pickerHtml = function () {
    var s = App.user.settings;
    return '<fieldset class="pick"><legend>モード</legend>' + Assist.MODES.map(function (m) {
      var locked = m[0] === 'code' && !App.user.carbonAllowed;
      return '<label class="opt"><input type="radio" name="mode" value="' + m[0] + '"' + (s.mode === m[0] ? ' checked' : '') + (locked ? ' disabled' : '') + '><span><b>' + m[1] + (m[0] === 'code' ? LOCK : '') + '</b><small>' + m[2] + (locked ? '（管理者が許可すると選べます）' : '') + '</small></span></label>';
    }).join('') + '</fieldset><fieldset class="pick"><legend>思考レベル</legend>' + Assist.LEVELS.map(function (l) {
      return '<label class="opt"><input type="radio" name="level" value="' + l[0] + '"' + (s.level === l[0] ? ' checked' : '') + '><span><b>' + l[1] + '</b><small>' + l[2] + '</small></span></label>';
    }).join('') + '</fieldset>';
  };
  Assist.bindPicker = function (root, done) {
    UI.$$('[name=mode],[name=level]', root).forEach(function (r) {
      r.addEventListener('change', function () {
        var ch = {}; ch[r.name] = r.value;
        API.call('saveSettings', { settings: ch }).then(function (u) { App.user = u; UI.toast('AIの設定を変更しました。'); if (done) done(); }).catch(function (e) {
          UI.toast(e.message, 'error'); UI.$$('[name=' + r.name + ']', root).forEach(function (x) { x.checked = x.value === App.user.settings[r.name]; });
        });
      });
    });
  };
  function current() {
    var s = App.user.settings;
    return Assist.MODES.filter(function (m) { return m[0] === s.mode; })[0][1].replace('（New）', '') + '、思考レベル ' + Assist.LEVELS.filter(function (l) { return l[0] === s.level; })[0][1];
  }

  /* ---------- 相談 ---------- */
  var QUICK = ['お金が一番きびしくなるのはいつ？', '変動金利と固定金利、うちの場合の違いは？', '教育費の山を越えるために、今からできることは？', '年金を70歳まで待つとどんな点に注意が必要？'];
  Assist.chatHtml = function () {
    if (!API.token) return needLogin('AIへの相談');
    return '<section class="band chat-view"><h3>この試算について相談する</h3><p class="help">入力した数字と計算結果をAI（Gemini）へ送ります。家族の呼び名とメモは送りません。答えは参考情報で、間違うことがあります。</p>' +
      '<details class="ai-mode"><summary>AIの設定：<span id="ai-now">' + esc(current()) + '</span></summary>' + Assist.pickerHtml() + '</details><div id="log" class="log" aria-live="polite"></div>' +
      '<div class="quick">' + QUICK.map(function (q) { return '<button type="button" class="chip">' + q + '</button>'; }).join('') + '</div>' +
      '<div class="field"><label for="ask">相談したいこと</label><textarea id="ask" rows="3" maxlength="2000"></textarea></div>' + Voice.buttons('ask') + '<button type="button" class="btn btn-wide" id="send">相談する</button></section>';
  };
  function drawLog() {
    var el = $('#log'); if (!el) return;
    el.innerHTML = Assist.chat.map(function (m, i) {
      return m.role === 'user' ? '<div class="msg me"><p>' + esc(m.text) + '</p></div>' :
        '<div class="msg ai"><p>' + esc(m.text) + '</p><div class="msg-foot"><button type="button" class="btn-text" data-say="' + i + '">声で聞く</button><small>' + esc(m.model) + '</small></div></div>';
    }).join('');
    UI.$$('[data-say]', el).forEach(function (b) { b.addEventListener('click', function () { Player.toggle(b, function () { return Assist.chat[Number(b.dataset.say)].text; }); }); });
  }
  Assist.bindChat = function (root) {
    bindNeed(root); if (!API.token) return;
    Voice.bind(root); drawLog();
    Assist.bindPicker(root, function () { $('#ai-now').textContent = current(); });
    UI.$$('.chip', root).forEach(function (c) { c.addEventListener('click', function () { $('#ask').value = c.textContent; $('#send').click(); }); });
    $('#send').addEventListener('click', function () {
      var q = $('#ask').value.trim(); if (!q) { $('#ask').focus(); return; }
      Voice.stop();
      UI.busy(this, '考えています', function () {
        return API.call('aiAdvice', { question: q, summary: PlanResult.summaryText(App.plan), history: Assist.chat.map(function (m) { return { role: m.role, text: m.text }; }) }).then(function (r) {
          Assist.chat.push({ role: 'user', text: q }, { role: 'model', text: r.text, model: r.model });
          if ($('#ask')) $('#ask').value = '';
          drawLog(); var l = $('#log'); if (l && l.lastElementChild) l.lastElementChild.previousElementSibling.scrollIntoView({ block: 'start' });
        });
      });
    });
  };
})();
