/* settings.js … 設定（AI・声・パスワード変更・保存ファイル・退会）と管理者画面 */
(function () {
  'use strict';
  var esc = UI.esc, $ = UI.$, Settings = window.Settings = {};
  var VOICES = [['Kore', 'はっきりした声'], ['Aoede', '軽やかな声'], ['Leda', '若々しい声'], ['Charon', '落ち着いた低めの声'], ['Puck', '明るい声'], ['Orus', '力強い声']];
  var KIND = { image: '写真・PDF', audio: '音声', video: '映像', data: '控えのデータ' };

  Settings.show = function () {
    var u = App.user;
    $('#main').innerHTML = '<div class="page"><h1>設定</h1>' +
      '<section class="band"><h2>AIのモードと思考レベル</h2><p class="help">「詳細な分析」と「コードと複雑な作業」は、有料のAPIキーが必要です。使えないときは自動でヘリウムが答えます。</p><div id="picker">' + Assist.pickerHtml() + '</div>' +
      '<div class="field"><label for="voice">読み上げの声</label><select id="voice">' + VOICES.map(function (v) { return '<option value="' + v[0] + '"' + (u.settings.voice === v[0] ? ' selected' : '') + '>' + v[1] + '（' + v[0] + '）</option>'; }).join('') + '</select></div><button type="button" class="btn btn-quiet" id="voice-test">この声を聞いてみる</button></section>' +
      '<section class="band" id="pw-sec"><h2>パスワード変更</h2>' + Auth.passwordForm(false) + '</section>' +
      '<section class="band"><h2>ニックネーム</h2><form id="f-nick"><div class="field"><label for="nick">共有した相手に表示されます</label><input id="nick" maxlength="30" required value="' + esc(u.nickname) + '"></div><button class="btn btn-quiet">ニックネームを変える</button></form></section>' +
      '<section class="band"><h2>Googleドライブに保存したファイル</h2><div id="files"><p>読み込んでいます。</p></div></section>' +
      '<section class="band"><h2>退会</h2><p>保存したみとおし、公開の設定、ファイルをすべて消します。元に戻せません。</p><button type="button" class="btn-text danger" id="quit">退会の手続きをする</button></section>' +
      '<p class="version">画面 ' + esc(APP_CONFIG.VERSION) + '／サーバー ' + esc(u.version) + '</p></div>';
    Assist.bindPicker($('#picker'));
    $('#voice').addEventListener('change', function () { API.call('saveSettings', { settings: { voice: this.value } }).then(function (r) { App.user = r; UI.toast('声を変更しました。'); }).catch(function (e) { UI.toast(e.message, 'error'); }); });
    $('#voice-test').addEventListener('click', function () { Player.toggle(this, function () { return 'こんにちは。これからのお金の見通しを、いっしょに確かめていきましょう。'; }); });
    Auth.bindPasswordForm(function (r) { App.user = r; $('#f-pw').reset(); });
    $('#f-nick').addEventListener('submit', function (e) { e.preventDefault(); UI.busy($('button', this), '変更しています', function () { return API.call('saveSettings', { nickname: $('#nick').value }).then(function (r) { App.user = r; App.header(); UI.toast('ニックネームを変更しました。'); }); }); });
    $('#quit').addEventListener('click', quit);
    files();
  };
  function files() {
    API.call('listFiles').then(function (list) {
      var el = $('#files'); if (!el) return;
      el.innerHTML = list.length ? '<ul class="file-list">' + list.map(function (f) { return '<li><span><b>' + esc(f.name) + '</b><small>' + KIND[f.kind] + '　' + (f.size / 1048576).toFixed(1) + 'MB　' + UI.date(f.createdAt) + '</small></span><button type="button" class="btn-text" data-get="' + f.fileId + '">開く</button><button type="button" class="btn-text danger" data-fd="' + f.fileId + '">削除</button></li>'; }).join('') + '</ul>' : '<p class="empty">保存したファイルはありません。</p>';
      UI.$$('[data-get]', el).forEach(function (b) { b.addEventListener('click', function () { UI.busy(b, '読み込み中', function () { return API.call('getFile', { fileId: b.dataset.get }).then(function (r) { UI.download(r.name, r.mime, UI.fromBase64(r.data)); }); }); }); });
      UI.$$('[data-fd]', el).forEach(function (b) { b.addEventListener('click', function () { UI.confirm('ファイルを削除しますか', 'Googleドライブのゴミ箱に移します。', '削除する', true).then(function (y) { if (y) API.call('deleteFile', { fileId: b.dataset.fd }).then(function () { UI.toast('削除しました。'); files(); }).catch(function (e) { UI.toast(e.message, 'error'); }); }); }); });
    }).catch(function (e) { if ($('#files')) $('#files').textContent = e.message; });
  }
  function quit() {
    var m = UI.modal('退会する', '<p>すべてのデータを消します。元に戻せません。続けるにはパスワードを入力してください。</p><form id="f-quit">' + UI.password('quit-pw', 'パスワード', 'current-password') + '<button class="btn btn-danger">データを消して退会する</button></form>');
    $('#f-quit', m).addEventListener('submit', function (e) { e.preventDefault(); UI.busy($('.btn-danger', m), '消しています', function () { return API.call('deleteAccount', { password: $('#quit-pw', m).value }).then(function () { UI.closeModal(); API.forget(); App.reset(); Auth.login('退会しました。ご利用ありがとうございました。'); }); }); });
  }

  /* 管理者画面（表示の可否も中身もGAS側で判定） */
  Settings.admin = function () {
    $('#main').innerHTML = '<div class="page"><h1>管理</h1><p>読み込んでいます。</p></div>';
    API.call('adminOverview').then(function (r) {
      if (App.view !== 'admin') return;
      $('#main').innerHTML = '<div class="page"><h1>管理</h1><section class="band"><h2>APIキーとメール</h2><ul class="file-list">' + r.keys.map(function (k) { return '<li><span><b>第' + k.no + '優先のキー</b><small>' + (!k.set ? '未設定' : k.resting.length ? '休止中：' + esc(k.resting.join('、')) : '使えます') + '</small></span></li>'; }).join('') + '</ul><p>今日あと' + r.mailQuota + '通のメールを送れます。</p></section>' +
        '<section class="band"><h2>会員（' + r.users.length + '人）</h2><div class="table-wrap"><table><thead><tr><th scope="col">ニックネーム</th><th scope="col">メール</th><th scope="col">状態</th><th scope="col">みとおし</th><th scope="col">最終ログイン</th><th scope="col">操作</th></tr></thead><tbody>' + r.users.map(function (u) { return '<tr><th scope="row">' + esc(u.nickname) + '</th><td class="txt">' + esc(u.email) + '</td><td>' + (u.status !== 'active' ? '停止中' : u.registered ? '利用中' : '仮登録') + '</td><td>' + u.plans + '</td><td>' + UI.date(u.lastLoginAt) + '</td><td><button type="button" class="btn-text' + (u.status === 'active' ? ' danger' : '') + '" data-u="' + u.userId + '" data-on="' + (u.status !== 'active') + '">' + (u.status === 'active' ? '停止する' : '再開する') + '</button></td></tr>'; }).join('') + '</tbody></table></div></section>' +
        '<section class="band"><h2>AIの利用記録（新しい40件）</h2><div class="table-wrap"><table><thead><tr><th scope="col">日時</th><th scope="col">用途</th><th scope="col">モデル</th><th scope="col">キー</th><th scope="col">結果</th></tr></thead><tbody>' + r.log.map(function (l) { return '<tr><td>' + UI.date(l.at) + '</td><td class="txt">' + esc(l.action) + '</td><td class="txt">' + esc(l.model) + '</td><td>第' + esc(l.keyNo) + '</td><td class="txt">' + esc(l.status) + '</td></tr>'; }).join('') + '</tbody></table></div></section></div>';
      UI.$$('[data-u]').forEach(function (b) { b.addEventListener('click', function () { var on = b.dataset.on === 'true'; UI.confirm(on ? '利用を再開しますか' : '利用を停止しますか', on ? 'この会員はまたログインできるようになります。' : 'この会員はすぐにログアウトされ、公開中のみとおしも見られなくなります。', on ? '再開する' : '停止する', !on).then(function (y) { if (y) API.call('adminSetStatus', { userId: b.dataset.u, active: on }).then(Settings.admin).catch(function (e) { UI.toast(e.message, 'error'); }); }); }); });
    }).catch(function (e) { if (!e.silent) UI.toast(e.message, 'error'); });
  };
})();
