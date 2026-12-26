/* stage.js … 人生の舞台（Google Earth Studio などの映像を年表に紐づける） */
(function () {
  'use strict';
  var esc = UI.esc, $ = UI.$, Stage = window.Stage = {}, cur = 0, blobUrl = '';

  /* 映像URLを、埋め込みできる形に直す */
  Stage.parse = function (raw) {
    var u; try { u = new URL(String(raw || '').trim()); } catch (e) { return null; }
    if (u.protocol !== 'https:') return null;
    var h = u.hostname.replace(/^(www|m)\./, ''), m;
    if (h === 'youtu.be') m = u.pathname.slice(1).split('/')[0];
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com') m = u.searchParams.get('v') || (u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/) || [])[1];
    if (m && /^[\w-]{6,20}$/.test(m)) return { kind: 'iframe', src: 'https://www.youtube-nocookie.com/embed/' + m + '?rel=0&playsinline=1' };
    if (h === 'drive.google.com') {
      m = (u.pathname.match(/\/file\/d\/([\w-]+)/) || [])[1] || u.searchParams.get('id');
      if (m && /^[\w-]{10,}$/.test(m)) return { kind: 'iframe', src: 'https://drive.google.com/file/d/' + m + '/preview', drive: true };
    }
    if (/\.(mp4|webm|mov)$/i.test(u.pathname)) return { kind: 'video', src: u.href };
    return null;
  };
  function geo(s) { var m = String(s || '').match(/^\s*(-?\d+(?:\.\d+)?)\s*[,、 ]\s*(-?\d+(?:\.\d+)?)\s*$/); return m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180 ? { lat: Number(m[1]), lng: Number(m[2]) } : null; }
  function earthUrl(s) { var g = geo(s.geo); return 'https://earth.google.com/web/search/' + encodeURIComponent(g ? g.lat + ',' + g.lng : s.place || s.title); }
  function list(plan) { return plan.stages.map(function (s, i) { return { s: s, i: i }; }).sort(function (a, b) { return Number(a.s.year) - Number(b.s.year); }); }

  Stage.html = function (plan, shared) {
    var L = list(plan);
    var h = '<section class="band stage-view"><h3>人生の舞台</h3><p>今の家、子どもの学校、いつか住みたい町。Google Earth Studioで作った空からの映像を、年表の年に結びつけて眺められます。</p>';
    if (L.length) {
      if (!plan.stages[cur]) cur = L[0].i;
      h += '<div id="player" class="player"></div><ol class="stage-list">' + L.map(function (x) {
        return '<li><button type="button" class="stage-item" data-st="' + x.i + '" aria-pressed="' + (x.i === cur) + '"><span>' + esc(x.s.year) + '年' + (plan.self.age !== '' ? '（' + (Number(plan.self.age) + Number(x.s.year) - plan.basic.startYear) + '歳）' : '') + '</span><b>' + esc(x.s.title) + '</b><small>' + esc(x.s.place) + '</small></button>' +
          (shared ? '' : '<button type="button" class="btn-text" data-edit="' + x.i + '">直す</button>') + '</li>';
      }).join('') + '</ol>';
    } else h += '<p class="empty">まだ映像がありません。' + (shared ? '' : '最初の1本を追加してください。') + '</p>';
    if (!shared) h += '<p class="actions"><button type="button" class="btn" id="st-add">映像を追加する</button>' + (plan.stages.some(function (s) { return geo(s.geo); }) ? '<button type="button" class="btn btn-quiet" id="st-kml">場所をKMLで書き出す</button>' : '') + '</p>' +
      '<details class="howto"><summary>Google Earth Studioで映像を作る手順</summary><ol><li><a href="https://earth.google.com/studio/" target="_blank" rel="noopener">Google Earth Studio</a>をパソコンのChromeで開き、新しいプロジェクトを作ります（Googleアカウントと利用申請が必要です）。</li><li>家や町を検索し、テンプレートの「Orbit」「Fly To」などを選びます。いくつかの場所をつなぐときは、ここで書き出したKMLを読み込むと目印になります。</li><li>書き出した動画をGoogleドライブかYouTube（限定公開）に置き、そのURLをここに貼ります。「Google Earth」の権利表示は消さないでください。</li><li>ドライブの動画をほかの人に見せるときは、ドライブ側で「リンクを知っている全員」に共有してください。</li></ol></details>';
    return h + '</section>';
  };
  function play(plan, shareToken) {
    var box = $('#player'), s = plan.stages[cur]; if (!box || !s) return;
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = ''; }
    var v = Stage.parse(s.url), media = document.createElement('div'); media.className = 'media';
    if (v && v.kind === 'iframe') {
      var f = document.createElement('iframe'); f.src = v.src; f.title = s.title + 'の映像'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; media.appendChild(f);
    } else if (v) { media.appendChild(video(v.src)); }
    else if (s.fileId) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = '保存した映像を再生する'; media.appendChild(b);
      b.addEventListener('click', function () { UI.busy(b, '読み込んでいます', function () { return API.call('getFile', { fileId: s.fileId, shareToken: shareToken }).then(function (r) { blobUrl = URL.createObjectURL(new Blob([UI.fromBase64(r.data)], { type: r.mime })); var el = video(blobUrl); media.replaceChildren(el); el.play().catch(function () {}); }); }); });
    } else media.innerHTML = '<p>映像はまだありません。</p>';
    box.replaceChildren(media);
    box.insertAdjacentHTML('beforeend', '<p class="player-cap"><b>' + esc(s.title) + '</b> ' + esc(s.note) + ' <a href="' + esc(earthUrl(s)) + '" target="_blank" rel="noopener">Google Earthで見る</a></p>');
  }
  function video(src) { var e = document.createElement('video'); e.src = src; e.controls = true; e.playsInline = true; e.preload = 'metadata'; return e; }

  Stage.bind = function (root, plan, shareToken) {
    play(plan, shareToken);
    UI.$$('[data-st]', root).forEach(function (b) { b.addEventListener('click', function () { cur = Number(b.dataset.st); UI.$$('[data-st]', root).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); play(plan, shareToken); }); });
    UI.$$('[data-edit]', root).forEach(function (b) { b.addEventListener('click', function () { edit(plan, Number(b.dataset.edit)); }); });
    if ($('#st-add')) $('#st-add').addEventListener('click', function () { edit(plan, -1); });
    if ($('#st-kml')) $('#st-kml').addEventListener('click', function () { UI.download((plan.title || 'みとおし') + '_場所.kml', 'application/vnd.google-earth.kml+xml', Stage.kml(plan)); });
  };
  Stage.kml = function (plan) {
    var pts = list(plan).map(function (x) { return Object.assign({ s: x.s }, geo(x.s.geo)); }).filter(function (p) { return p.lat !== undefined; });
    return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + esc(plan.title) + '</name>' +
      pts.map(function (p) { return '<Placemark><name>' + esc(p.s.year + '年 ' + p.s.title) + '</name><Point><coordinates>' + p.lng + ',' + p.lat + ',0</coordinates></Point></Placemark>'; }).join('') +
      (pts.length > 1 ? '<Placemark><name>人生のルート</name><LineString><tessellate>1</tessellate><coordinates>' + pts.map(function (p) { return p.lng + ',' + p.lat + ',0'; }).join(' ') + '</coordinates></LineString></Placemark>' : '') + '</Document></kml>';
  };
  function edit(plan, i) {
    var s = i >= 0 ? plan.stages[i] : { title: '', year: plan.basic.startYear, place: '', geo: '', url: '', note: '', fileId: '' }, fileId = s.fileId || '';
    function f(id, label, v, o) { return '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" value="' + esc(v) + '" ' + (o || 'maxlength="60"') + '></div>'; }
    var m = UI.modal(i >= 0 ? '映像を直す' : '映像を追加する', '<form id="st-f">' + f('st-t', '名前', s.title, 'maxlength="40" required placeholder="例：新しい家のまわり"') + f('st-y', '年表の年', s.year, 'type="number" min="1980" max="2150" required') + f('st-p', '場所', s.place) + f('st-g', '緯度,経度（分かれば）', s.geo, 'maxlength="60" placeholder="35.6812,139.7671"') +
      f('st-u', '映像のURL（YouTube・Googleドライブ・mp4）', s.url, 'maxlength="500" inputmode="url" placeholder="https://"') +
      (API.token ? '<p class="help" id="st-fs">' + (fileId ? '保存した映像があります。' : 'または20MBまでの動画ファイルを保存できます。') + '</p><label class="btn btn-quiet" id="st-up"><input type="file" accept="video/mp4,video/webm,video/quicktime" class="vh">動画ファイルを選ぶ</label>' : '') +
      f('st-n', 'ひとこと', s.note, 'maxlength="100"') + '<div class="actions"><button class="btn">' + (i >= 0 ? '変更する' : '追加する') + '</button>' + (i >= 0 ? '<button type="button" class="btn-text danger" id="st-del">削除する</button>' : '') + '</div></form>');
    var up = $('#st-up input', m);
    if (up) up.addEventListener('change', function () {
      var file = up.files[0]; if (!file) return;
      if (!App.head) { UI.toast('先に「保存する」を押してから、動画を選んでください。', 'error'); up.value = ''; return; }
      if (file.size > 20 * 1048576) { UI.toast('動画は20MBまでです。大きいものはドライブかYouTubeのURLを貼ってください。', 'error'); up.value = ''; return; }
      var note = $('#st-fs', m); note.textContent = '保存しています。';
      UI.toBase64(file).then(function (d) { return API.call('uploadFile', { kind: 'video', mime: file.type, name: file.name, data: d, planId: App.head.planId }); })
        .then(function (r) { fileId = r.fileId; note.textContent = '「' + r.name + '」を保存しました。'; }).catch(function (e) { note.textContent = ''; UI.toast(e.message, 'error'); });
    });
    $('#st-f', m).addEventListener('submit', function (e) {
      e.preventDefault();
      var url = $('#st-u', m).value.trim(), g = $('#st-g', m).value.trim();
      if (url && !Stage.parse(url)) { UI.toast('このURLは再生できません。YouTube、Googleドライブの動画、またはhttpsのmp4を使ってください。', 'error'); return; }
      if (g && !geo(g)) { UI.toast('緯度と経度は「35.6812,139.7671」の形で入れてください。', 'error'); return; }
      var o = { title: $('#st-t', m).value, year: Number($('#st-y', m).value), place: $('#st-p', m).value, geo: g, url: url, note: $('#st-n', m).value, fileId: fileId };
      if (i >= 0) { plan.stages[i] = o; cur = i; } else { plan.stages.push(o); cur = plan.stages.length - 1; }
      m.close(); App.changed(); App.renderTab();
    });
    if ($('#st-del', m)) $('#st-del', m).addEventListener('click', function () { plan.stages.splice(i, 1); cur = 0; m.close(); App.changed(); App.renderTab(); });
  }
})();
