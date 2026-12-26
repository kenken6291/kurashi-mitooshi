/* voice.js … 途中で切れない音声入力と、Gemini TTS の読み上げ */
(function () {
  'use strict';
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  var Voice = window.Voice = { supported: !!Rec, canRecord: !!(navigator.mediaDevices && window.MediaRecorder) };
  var active = null;

  /* 聞き取り結果の並びを1本の文にする。
   * Androidでは「今日」「今日は」「今日は学校」と途中経過が確定扱いで重なるため、前の続きなら置き換える */
  Voice.mergeResults = function (list) {
    var out = [];
    list.forEach(function (s) {
      s = s.trim(); if (!s) return;
      var last = out[out.length - 1];
      if (last !== undefined && s.indexOf(last) === 0) out[out.length - 1] = s;
      else if (last !== undefined && last.indexOf(s) === 0) return;
      else out.push(s);
    });
    return out.join('');
  };

  /* 継続聞き取り。ブラウザが無音で終了しても、stop() されるまで自動で再開し続ける */
  Voice.listen = function (cb) {
    if (active) active.stop();
    var wanted = true, committed = '', session = '', interim = '', rec = null, quick = 0, startedAt = 0, timer = null, lock = null;
    function emit() { cb.onText(committed + session, interim); }
    function commit() { committed += session; session = ''; interim = ''; }
    function wake() {
      if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(function (l) { if (wanted) lock = l; else l.release(); }).catch(function () {});
    }
    function begin() {
      if (!wanted) return;
      rec = new Rec();
      rec.lang = 'ja-JP'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      startedAt = Date.now();
      rec.onresult = function (e) {
        var fin = [], tmp = '';
        for (var i = 0; i < e.results.length; i++) { if (e.results[i].isFinal) fin.push(e.results[i][0].transcript); else tmp += e.results[i][0].transcript; }
        session = Voice.mergeResults(fin); interim = tmp; quick = 0; emit();
      };
      rec.onerror = function (e) {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { finish('マイクの使用が許可されていません。ブラウザの設定で許可してください。'); }
        else if (e.error === 'audio-capture') finish('マイクが見つかりませんでした。');
        // no-speech（無音）・network・aborted は onend で再開する
      };
      rec.onend = function () {
        if (interim) { session = Voice.mergeResults([session, interim]); }   // 確定前に切れた言葉も残す
        commit(); emit();
        if (!wanted) return;
        quick = Date.now() - startedAt < 1500 ? quick + 1 : 0;
        if (quick >= 8) { finish('聞き取りを続けられませんでした。「録音して文字にする」をお試しください。'); return; }
        timer = setTimeout(begin, Math.min(250 * Math.pow(1.6, quick), 4000));
      };
      try { rec.start(); } catch (x) { timer = setTimeout(begin, 500); }
    }
    function finish(message) {
      if (!wanted) return;
      wanted = false; clearTimeout(timer); active = null;
      if (lock) lock.release().catch(function () {});
      document.removeEventListener('visibilitychange', wake);
      if (rec) { try { rec.stop(); } catch (x) { /* 停止済み */ } }
      setTimeout(function () { cb.onEnd(message || ''); }, 350);              // 最後の確定結果を待つ
    }
    active = { stop: function () { finish(''); } };
    document.addEventListener('visibilitychange', wake); wake(); begin();
    return active;
  };

  /* 録音 → Gemini で文字起こし（音声認識が使えない端末向け）。無音でも止めない */
  Voice.record = function (cb) {
    if (active) active.stop();
    var handle = { stop: function () {} };
    active = handle;
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0];
      var mr = new MediaRecorder(stream, Object.assign({ audioBitsPerSecond: 32000 }, type ? { mimeType: type } : {})), parts = [];
      mr.ondataavailable = function (e) { if (e.data.size) parts.push(e.data); };
      mr.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        if (active === handle) active = null;
        cb.onWorking();
        var blob = new Blob(parts, { type: mr.mimeType });
        UI.toBase64(blob).then(function (d) { return API.call('aiTranscribe', { mime: blob.type || 'audio/webm', data: d }); })
          .then(function (r) { cb.onText(r.text); cb.onEnd(''); }).catch(function (e) { cb.onEnd(e.message); });
      };
      handle.stop = function () { if (mr.state !== 'inactive') mr.stop(); };
      mr.start(1000);
    }).catch(function () { active = null; cb.onEnd('マイクの使用が許可されていません。ブラウザの設定で許可してください。'); });
    return handle;
  };
  Voice.stop = function () { if (active) active.stop(); };

  /* 入力欄に付けるマイク。container内の [data-mic] / [data-rec] を textarea につなぐ */
  Voice.buttons = function (id) {
    var h = '<div class="mic-row" data-for="' + id + '">';
    if (Voice.supported) h += '<button type="button" class="btn btn-quiet" data-mic>声で入力する</button>';
    if (Voice.canRecord) h += '<button type="button" class="btn btn-quiet" data-rec>録音して文字にする</button>';
    return h + '<span class="mic-state" role="status"></span></div>';
  };
  Voice.bind = function (root) {
    UI.$$('.mic-row', root).forEach(function (row) {
      var ta = document.getElementById(row.dataset.for), st = UI.$('.mic-state', row), mic = UI.$('[data-mic]', row), rec = UI.$('[data-rec]', row), h = null;
      function reset(msg) {
        h = null; row.classList.remove('is-live'); st.textContent = '';
        if (mic) { mic.textContent = '声で入力する'; mic.disabled = false; }
        if (rec) { rec.textContent = '録音して文字にする'; rec.disabled = false; }
        if (msg) UI.toast(msg, 'error');
      }
      function put(base, text) { ta.value = (base ? base.replace(/\s+$/, '') + '\n' : '') + text; ta.scrollTop = ta.scrollHeight; ta.dispatchEvent(new Event('input', { bubbles: true })); }
      if (mic) mic.addEventListener('click', function () {
        if (h) { h.stop(); return; }
        Player.stop();
        var base = ta.value;
        row.classList.add('is-live'); mic.textContent = '聞き取りを終える'; if (rec) rec.disabled = true;
        st.textContent = '聞いています。間が空いても終わりません。';
        h = Voice.listen({ onText: function (f, i) { if (f || i) put(base, f + i); }, onEnd: reset });
      });
      if (rec) rec.addEventListener('click', function () {
        if (h) { h.stop(); return; }
        if (!API.token) { UI.toast('録音の文字起こしは、ログインすると使えます。', 'error'); return; }
        Player.stop();
        var base = ta.value;
        row.classList.add('is-live'); rec.textContent = '録音を終える'; if (mic) mic.disabled = true;
        st.textContent = '録音しています。';
        h = Voice.record({ onWorking: function () { rec.disabled = true; st.textContent = '文字に起こしています。'; }, onText: function (t) { put(base, t); }, onEnd: reset });
      });
    });
  };

  /* ---------- 読み上げ ---------- */
  var Player = window.Player = { audio: null, run: 0 };
  Player.chunks = function (text) {
    var parts = String(text).replace(/\s*\n\s*/g, '\n').match(/[^。！？\n]+[。！？\n]*/g) || [], out = [], cur = '';
    parts.forEach(function (p) {
      while (p.length > 500) { out.push((cur + p.slice(0, 500)).trim()); cur = ''; p = p.slice(500); }
      if (cur && (cur + p).length > (out.length ? 260 : 110)) { out.push(cur.trim()); cur = ''; }  // 最初は短くして早く鳴らす
      cur += p;
    });
    if (cur.trim()) out.push(cur.trim());
    return out.filter(Boolean);
  };
  /* ヘッダーのないPCM(L16)が返ってきたときはWAVにする */
  Player.toBlob = function (mime, b64) {
    var pcm = UI.fromBase64(b64);
    if (!/l16|pcm/i.test(mime)) return new Blob([pcm], { type: mime.split(';')[0].replace('AUDIO_WAV', 'audio/wav') });
    var rate = Number((mime.match(/rate=(\d+)/i) || [])[1]) || 24000, v = new DataView(new ArrayBuffer(44));
    function s(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
    s(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, pcm.length, true);
    return new Blob([v.buffer, pcm], { type: 'audio/wav' });
  };
  Player.stop = function () {
    Player.run++;
    if (Player.audio) { Player.audio.pause(); Player.audio.onended = null; Player.audio.removeAttribute('src'); }
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (Player.done) { var d = Player.done; Player.done = null; d(); }
  };
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  /* 押した瞬間に音声要素を起こしておく（スマホの自動再生制限への対策） */
  Player.unlock = function () { Player.stop(); Player.audio = Player.audio || new Audio(); Player.audio.src = SILENT; Player.audio.play().catch(function () {}); };
  Player.speak = function (text, onState, onDone) {
    Player.unlock();
    var run = ++Player.run, list = Player.chunks(text), jobs = [], a = Player.audio;
    Player.done = onDone;
    function fetchAt(i) {
      if (i < list.length && !jobs[i]) { jobs[i] = API.call('aiSpeak', { text: list[i] }).then(function (r) { return Player.toBlob(r.mime, r.data); }); jobs[i].catch(function () {}); }
      return jobs[i];
    }
    function end() { if (run === Player.run) Player.stop(); }
    function device(from) {                                                     // Geminiが使えないときは端末の声で続ける
      if (!window.speechSynthesis) { UI.toast('読み上げに失敗しました。', 'error'); end(); return; }
      var u = new SpeechSynthesisUtterance(list.slice(from).join('')); u.lang = 'ja-JP';
      u.onend = u.onerror = end; onState('端末の声で読み上げています'); speechSynthesis.speak(u);
    }
    function play(i) {
      if (run !== Player.run) return;
      if (i >= list.length) { end(); return; }
      onState(i ? '読み上げています' : '声を準備しています');
      fetchAt(i).then(function (blob) {
        if (run !== Player.run) return;
        fetchAt(i + 1);
        var url = URL.createObjectURL(blob);
        a.onended = function () { URL.revokeObjectURL(url); play(i + 1); };
        a.src = url; onState('読み上げています');
        return a.play();
      }).catch(function () { if (run === Player.run) { a.onended = null; device(i); } });
    }
    play(0);
  };
  /* 読み上げボタン共通の動き */
  Player.toggle = function (btn, getText) {
    if (btn.dataset.playing) { Player.stop(); return; }
    var label = btn.textContent, my;
    Player.unlock(); my = Player.run;
    btn.dataset.playing = '1'; btn.textContent = '準備しています（押すと中止）';
    function reset() { delete btn.dataset.playing; btn.textContent = label; }
    Player.done = reset;
    Promise.resolve().then(getText).then(function (t) {
      if (my !== Player.run) return;
      Player.done = null;
      Player.speak(t, function (s) { btn.textContent = s + '（押すと停止）'; }, reset);
    }).catch(function (e) { if (my === Player.run) { Player.stop(); UI.toast(e.message, 'error'); } });
  };
})();
