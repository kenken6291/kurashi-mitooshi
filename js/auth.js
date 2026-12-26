/* auth.js … ログイン・会員登録・仮パスワード・パスワード変更 */
(function () {
  'use strict';
  var esc = UI.esc, $ = UI.$, Auth = window.Auth = {};

  var AGREE = [
    ['notice', '注意書き', '試算は入力した内容と一定の仮定による概算です。税・社会保険・金利・制度の変更、病気や失業などは反映しきれません。年収や家族構成などの大切な情報を保存するため、パスワードの管理と公開範囲の設定にご注意ください。'],
    ['disclaimer', '免責事項', '試算結果、AIの回答、写真の読み取り結果の正確さ・完全さは保証しません。金融・税務・法律の助言ではありません。利用や利用できないことで生じた損害について、運営者は責任を負いません。'],
    ['selfResponsibility', '自己責任での利用', '住宅購入、借り入れ、繰上返済、進学、退職などの判断は、金融機関や専門家に確認のうえ、自分の責任で行います。'],
    ['dispute', '当事者間での解決', 'みとおしの共有や公開をきっかけに利用者どうしで問題が起きたときは、当事者の間で解決します。運営者は仲裁を行いません。']
  ];

  function shell(inner, intro) {
    return '<div class="gate"><section class="gate-intro"><p class="brand-mark">' + esc(APP_CONFIG.APP_NAME) + '</p>' +
      '<h1>ローンも学費も老後も、ひとつの年表で。</h1>' +
      '<p class="lead">住宅ローン、子どもの教育費、家の修繕、役職定年から年金まで。別々に考えていたお金を重ねて、足りなくなる年を先に見つけます。</p>' +
      '<div class="gate-demo" aria-hidden="true"><div id="gate-tl"></div></div>' +
      (intro || '') + '</section><section class="gate-form">' + inner +
      '<p class="version">バージョン ' + esc(APP_CONFIG.VERSION) + (APP_CONFIG.ENV === 'staging' ? '（テスト環境）' : '') + '</p></section></div>';
  }
  function drawDemo() {
    var el = $('#gate-tl'); if (!el) return;
    var p = Engine.defaultPlan(); Charts.timeline(el, p, Engine.runAll(p).adopted);
  }
  function mount(html, view) {
    $('#top').hidden = true;
    $('#main').innerHTML = shell(html, '<p><button type="button" class="btn btn-quiet" id="try-demo">登録せずに試してみる</button></p>');
    Auth.view = view; drawDemo();
    $('#try-demo').addEventListener('click', function () { App.startDemo(); });
    UI.$$('[data-go]').forEach(function (b) { b.addEventListener('click', function () { Auth[b.dataset.go](); }); });
    window.scrollTo(0, 0);
  }
  Auth.redraw = drawDemo;

  Auth.login = function (note) {
    mount('<h2>ログイン</h2>' + (typeof note === 'string' && note ? '<p class="note">' + esc(note) + '</p>' : '') +
      (API.configured() ? '' : '<p class="note note-warn">config.js の GAS_URL が未設定です。設定するまでは「登録せずに試してみる」だけ使えます。</p>') +
      '<form id="f-login"><div class="field"><label for="email">メールアドレス</label><input id="email" type="email" autocomplete="username" inputmode="email" required maxlength="200"></div>' +
      UI.password('password', 'パスワード（仮パスワードも可）', 'current-password') +
      '<label class="check"><input type="checkbox" id="keep" checked> <span>この端末でログインしたままにする<small>共用の端末では外してください</small></span></label>' +
      '<button class="btn btn-wide">ログインする</button></form>' +
      '<p class="gate-links"><button type="button" class="btn-text" data-go="forgot">パスワードを忘れた場合</button><button type="button" class="btn-text" data-go="register">会員登録をする</button></p>', 'login');
    $('#f-login').addEventListener('submit', function (e) {
      e.preventDefault();
      UI.busy($('button.btn-wide', e.target), 'ログインしています', function () {
        return API.call('login', { email: $('#email').value, password: $('#password').value }).then(function (r) {
          API.remember(r.token, $('#keep').checked); App.signedIn(r.user);
        });
      });
    });
  };

  Auth.register = function () {
    mount('<h2>会員登録</h2><p>登録すると、仮パスワードがメールで届きます。</p><form id="f-reg">' +
      '<div class="field"><label for="nickname">ニックネーム</label><input id="nickname" autocomplete="nickname" required maxlength="30"><p class="help">みとおしを共有した相手に表示されます。</p></div>' +
      '<div class="field"><label for="email">メールアドレス</label><input id="email" type="email" autocomplete="email" inputmode="email" required maxlength="200"></div>' +
      '<fieldset class="agree"><legend>次の4つに同意すると登録できます</legend>' + AGREE.map(function (a) {
        return '<label class="check"><input type="checkbox" name="agree" value="' + a[0] + '"> <span><b>' + a[1] + '</b>' + a[2] + '</span></label>';
      }).join('') + '</fieldset><button class="btn btn-wide" id="reg-btn" disabled>同意して登録する</button><p class="help" id="reg-left" role="status"></p></form>' +
      '<p class="gate-links"><button type="button" class="btn-text" data-go="login">ログイン画面へ戻る</button></p>', 'register');
    var boxes = UI.$$('[name=agree]');
    function sync() {
      var left = boxes.filter(function (b) { return !b.checked; }).length;
      $('#reg-btn').disabled = left > 0;
      $('#reg-left').textContent = left ? '同意が必要な項目があと' + left + 'つあります。' : '';
    }
    boxes.forEach(function (b) { b.addEventListener('change', sync); }); sync();
    $('#f-reg').addEventListener('submit', function (e) {
      e.preventDefault();
      var email = $('#email').value, ag = {};
      boxes.forEach(function (b) { ag[b.value] = b.checked; });
      UI.busy($('#reg-btn'), '登録しています', function () {
        return API.call('register', { email: email, nickname: $('#nickname').value, agreements: ag }).then(function () {
          Auth.login(email + ' にメールを送りました。届いた仮パスワードでログインしてください。見当たらないときは迷惑メールもご確認ください。');
          $('#email').value = email;
        });
      });
    });
  };

  Auth.forgot = function () {
    mount('<h2>仮パスワードの再発行</h2><p>登録したメールアドレスに、24時間使える仮パスワードを送ります。</p><form id="f-forgot">' +
      '<div class="field"><label for="email">メールアドレス</label><input id="email" type="email" autocomplete="username" inputmode="email" required maxlength="200"></div>' +
      '<button class="btn btn-wide">仮パスワードを送る</button></form><p class="gate-links"><button type="button" class="btn-text" data-go="login">ログイン画面へ戻る</button></p>', 'forgot');
    $('#f-forgot').addEventListener('submit', function (e) {
      e.preventDefault();
      var email = $('#email').value;
      UI.busy($('button.btn-wide', e.target), '送っています', function () {
        return API.call('forgotPassword', { email: email }).then(function () {
          Auth.login('登録があるメールアドレスの場合、仮パスワードを送りました。メールをご確認ください。'); $('#email').value = email;
        });
      });
    });
  };

  /* forced=true は初回ログイン・再発行後の強制変更 */
  Auth.passwordForm = function (forced) {
    return '<form id="f-pw">' + (forced ? '' : UI.password('cur', '今のパスワード', 'current-password')) +
      UI.password('new1', '新しいパスワード', 'new-password', '8文字以上で、英字と数字を両方入れてください。') +
      UI.password('new2', '新しいパスワード（確認）', 'new-password') +
      '<button class="btn btn-wide">パスワードを変更する</button></form>';
  };
  Auth.bindPasswordForm = function (done) {
    $('#f-pw').addEventListener('submit', function (e) {
      e.preventDefault();
      var a = $('#new1').value, b = $('#new2').value;
      if (a !== b) { UI.toast('確認用のパスワードが一致していません。', 'error'); return; }
      UI.busy($('button.btn-wide', e.target), '変更しています', function () {
        return API.call('changePassword', { currentPassword: $('#cur') ? $('#cur').value : '', newPassword: a }).then(function (u) {
          UI.toast('パスワードを変更しました。'); done(u);
        });
      });
    });
  };
  Auth.force = function () {
    mount('<h2>新しいパスワードを決める</h2><p>仮パスワードでログインしています。続けるには、自分だけのパスワードに変更してください。</p>' + Auth.passwordForm(true) +
      '<p class="gate-links"><button type="button" class="btn-text" id="force-out">ログアウトする</button></p>', 'force');
    $('#try-demo').parentNode.remove();
    Auth.bindPasswordForm(function (u) { App.signedIn(u); });
    $('#force-out').addEventListener('click', function () { App.logout(); });
  };
})();
