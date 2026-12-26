/* plan-input.js … 入力画面 */
(function () {
  'use strict';
  var esc = UI.esc, PI = window.PlanInput = {}, open = { basic: true };

  PI.get = function (o, path) { return path.split('.').reduce(function (a, k) { return a === undefined || a === null ? undefined : a[k]; }, o); };
  PI.set = function (o, path, v) {
    var ks = path.split('.'), last = ks.pop(), t = ks.reduce(function (a, k) { return a[k]; }, o);
    if (t) t[last] = v;
  };
  function P() { return App.plan; }
  function id(path) { return 'i-' + path.replace(/\./g, '-'); }

  /* 数値欄 */
  function n(path, label, unit, o) {
    o = o || {}; var i = id(path), v = PI.get(P(), path);
    return '<div class="field' + (o.wide ? ' f-wide' : '') + '"><label for="' + i + '">' + label + '</label><div class="unit"><input id="' + i + '" data-p="' + path + '" data-t="num" type="number" inputmode="decimal" step="' + (o.step || 'any') + '" min="' + (o.min === undefined ? 0 : o.min) + '"' + (o.max !== undefined ? ' max="' + o.max + '"' : '') + ' value="' + esc(v) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.re ? ' data-re' : '') + '><span>' + (unit || '') + '</span></div>' + (o.help ? '<p class="help">' + o.help + '</p>' : '') + '</div>';
  }
  function t(path, label, o) {
    o = o || {}; var i = id(path);
    return '<div class="field' + (o.wide ? ' f-wide' : '') + '"><label for="' + i + '">' + label + '</label><input id="' + i + '" data-p="' + path + '" value="' + esc(PI.get(P(), path)) + '" maxlength="' + (o.max || 30) + '">' + (o.help ? '<p class="help">' + o.help + '</p>' : '') + '</div>';
  }
  function sel(path, label, opts, o) {
    o = o || {}; var i = id(path), v = String(PI.get(P(), path));
    return '<div class="field' + (o.wide ? ' f-wide' : '') + '"><label for="' + i + '">' + label + '</label><select id="' + i + '" data-p="' + path + '" data-t="' + (o.t || 'str') + '"' + (o.re ? ' data-re' : '') + '>' + opts.map(function (q) {
      return '<option value="' + esc(q[0]) + '"' + (String(q[0]) === v ? ' selected' : '') + '>' + esc(q[1]) + '</option>';
    }).join('') + '</select>' + (o.help ? '<p class="help">' + o.help + '</p>' : '') + '</div>';
  }
  function chk(path, label, o) {
    o = o || {};
    return '<label class="check f-wide"><input type="checkbox" data-p="' + path + '" data-t="bool"' + (PI.get(P(), path) ? ' checked' : '') + (o.re === false ? '' : ' data-re') + '> <span>' + label + (o.help ? '<small>' + o.help + '</small>' : '') + '</span></label>';
  }
  function sec(key, title, sum, body) {
    return '<details class="sec" data-sec="' + key + '"' + (open[key] ? ' open' : '') + '><summary><span>' + title + '</span><em>' + esc(sum) + '</em></summary><div class="sec-body">' + body + '</div></details>';
  }
  function grid(h) { return '<div class="grid">' + h + '</div>'; }
  function del(list, i, label) { return '<button type="button" class="btn-text danger" data-del="' + list + '" data-i="' + i + '">' + (label || '削除する') + '</button>'; }
  function add(kind, label) { return '<button type="button" class="btn btn-quiet" data-add="' + kind + '">' + label + '</button>'; }

  var STAGES = [['kinder', '幼稚園に入る年'], ['elem', '小学校に上がる年'], ['junior', '中学校に上がる年'], ['high', '高校に上がる年'], ['univ', '高校を出た年']];
  function when(k, i) {
    var p = P()[k], j = p.jobs[i], from = Engine.jobStart(j, P()), birth = P().basic.startYear - Engine.num(p.age);
    if (from === null) return '始まる年が決まっていません。子どもか年を選んでください。';
    var next = j.keep ? null : Engine.jobPlan(p, P()).filter(function (x) { return !x.job.keep && x.from > from; })[0];
    var to = birth + Engine.num(j.endAge, 99) - 1; if (next) to = Math.min(to, next.from - 1);
    if (to < from) return from + '年（' + (from - birth) + '歳）からですが、終わりの年齢が先に来るため計算に入りません。';
    return from + '年（' + (from - birth) + '歳）から' + (to - birth >= 98 ? 'ずっと' : to + '年（' + (to - birth) + '歳）まで');
  }
  function jobs(k) {
    var p = P()[k], kids = P().children;
    return '<h4>途中からの働き方</h4><p class="help">パートを始めた、転職した、仕事を離れたなど。それまで働いていなければ「今の年収」を0にしてください。</p><div class="rows">' + p.jobs.map(function (j, i) {
      var q = k + '.jobs.' + i;
      return '<div class="row-card">' + grid(t(q + '.name', '内容', { max: 12 }) +
        sel(q + '.mode', 'いつからを決める方法', [['child', '子どもの進学に合わせる'], ['year', '年を入れる']], { re: true }) +
        (j.mode === 'child' ? (kids.length ? sel(q + '.child', 'どの子', kids.map(function (c, n) { return [n, c.name || '第' + (n + 1) + '子']; }), { t: 'num' }) + sel(q + '.stage', 'いつから', STAGES) : '<p class="help">先に「子どもの教育費と独立」で子どもを追加してください。</p>') : n(q + '.year', '始まる年', '年', { min: 1980, max: 2150 })) +
        n(q + '.salary', '年収（額面）', '万円', { help: '月8万円なら96です。働いていない期間は0。' }) + n(q + '.raise', '毎年の昇給率', '%', { min: -20 }) + n(q + '.endAge', '何歳になるまで', '歳', { max: 110 }) +
        sel(q + '.keep', 'それまでの仕事', [['false', '終わりにして、これに変わる'], ['true', '続けながら、これを足す']], { t: 'boolstr' }) +
        chk(q + '.dependent', '扶養の範囲内で働く', { re: false, help: '税と社会保険料をほとんど引かず、手取り98%で計算します。' })) +
        '<p class="job-when" data-when="' + k + ',' + i + '" role="status">' + esc(when(k, i)) + '</p>' + del(k + '.jobs', i) + '</div>';
    }).join('') + '</div><p class="actions">' + (p.jobs.length < 10 ? add('job:' + k, 'パートなどの働き方を追加する') + add('gap:' + k, '働いていない期間を追加する') : '') + '</p>';
  }
  function person(k, who) {
    var p = P()[k];
    return grid(t(k + '.label', '呼び名') + n(k + '.age', P().basic.startYear + '年に迎える年齢', '歳', { max: 100 }) +
        n(k + '.salary', '今の年収（額面）', '万円', { help: '源泉徴収票の「支払金額」にあたる額です。' }) +
        n(k + '.netRate', '手取りの割合', '%', { max: 100, ph: '自動 約' + Math.round(Engine.autoNetRate(Engine.num(p.salary)) * 100), help: '空欄なら年収に応じた目安で計算します。' })) +
      jobs(k) +
      '<h4>昇給と役職定年</h4>' + grid(n(k + '.raise', '毎年の昇給率', '%', { min: -20 }) + n(k + '.raiseEndAge', '昇給が止まる年齢', '歳') +
        chk(k + '.yakuteiOn', '役職定年で年収が下がる') + (p.yakuteiOn ? n(k + '.yakuteiAge', '役職定年の年齢', '歳') + n(k + '.yakuteiCut', '下がる割合', '%', { max: 100 }) : '')) +
      '<h4>定年と再雇用</h4>' + grid(n(k + '.retireAge', '定年の年齢', '歳') + n(k + '.retirementPay', '退職金（手取り）', '万円', { help: '定年の年に受け取ります。途中で仕事を変えるときは、その年に受け取ります。なければ0。' }) +
        chk(k + '.rehireOn', '定年後も再雇用などで働く') + (p.rehireOn ? n(k + '.rehireCut', '定年直前より下がる割合', '%', { max: 100 }) + n(k + '.rehireEndAge', '何歳になるまで働くか', '歳', { help: '65と入れると、64歳までの収入になります。' }) : '')) +
      '<h4>年金</h4>' + grid(n(k + '.pensionAnnual', '65歳から受け取る公的年金', '万円/年', { help: 'ねんきん定期便・ねんきんネットの見込額です。' }) +
        n(k + '.pensionStartAge', '受け取り始める年齢', '歳', { min: 60, max: 75, help: '繰上げは1か月0.4%減、繰下げは0.7%増で計算します。' }) +
        n(k + '.corpPension', '企業年金・個人年金', '万円/年') + n(k + '.corpStartAge', '企業年金の開始年齢', '歳') + n(k + '.corpYears', '企業年金を受け取る年数', '年', { help: '終身なら50と入れてください。' }));
  }

  function rates() {
    var b = P().basic;
    return '<h4>預金の利子・利回りが変わる年</h4><p class="help">預金の金利が上がったときなどに、何年から何％になったかを入れます。次に変わる年まで同じ利回りが続きます。</p><div class="rows">' + b.returnSteps.map(function (s, i) {
      var q = 'basic.returnSteps.' + i;
      return '<div class="row-card">' + grid(n(q + '.year', '変わる年', '年', { min: 1980, max: 2150 }) + n(q + '.rate', 'その年からの利回り（税引き後）', '%', { min: -20 })) + del('basic.returnSteps', i) + '</div>';
    }).join('') + '</div>' + (b.returnSteps.length < 20 ? add('rate', '利回りが変わる年を追加する') : '') + '<p class="job-when" data-rates role="status">' + esc(rateText()) + '</p>';
  }
  function rateText() {
    var b = P().basic, end = b.startYear + b.endAge - Engine.num(P().self.age), out = [], last = null;
    for (var y = b.startYear; y <= end; y++) { var v = Engine.returnRateAt(b, y); if (v !== last) { out.push(y + '年から' + v + '%'); last = v; } }
    return b.returnSteps.length ? out.join('、') : '';
  }
  function payoff() {
    var p = P(), y = Engine.payoffYear(p); if (y === null) return '';
    var sc = Engine.compareLoans(p).filter(function (l) { return l.key === Engine.adoptedKey(p); })[0].schedule, hit = sc.years.filter(function (x) { return x.payoff > 0; })[0];
    if (!hit) return y + '年には返済中の残りがないため、一括返済は計算に入りません。年と返済期間を確認してください。';
    return y + '年（' + (y - p.basic.startYear + Engine.num(p.self.age)) + '歳）の年末に、残りの約' + UI.man(hit.payoff / 10000) + 'をまとめて返します。';
  }
  function loan() {
    var L = P().loan;
    var h = chk('loan.on', '住宅ローンを入れて計算する');
    if (!L.on) return h;
    h += grid(n('loan.principal', '借入額（返済中なら今の残高）', '万円') + n('loan.years', '返済期間（返済中なら残り年数）', '年', { max: 50 }) +
      n('loan.startYear', '返済を始める年（返済中なら今年）', '年', { min: 1980, max: 2100 }) + sel('loan.method', '返し方', [['level', '元利均等（毎月の額が同じ）'], ['principal', '元金均等（だんだん減る）']])) +
      '<h4>金利</h4>' + grid(n('loan.fixedRate', '固定金利', '%', { max: 20 }) + n('loan.variableRate', '変動金利（今の金利）', '%', { max: 20 }) +
        chk('loan.rule5', '変動金利に「5年ルール・125%ルール」がある', { re: false, help: '毎月の返済額の見直しは5年ごと、上がっても1.25倍まで。利息が増えた分の元金の減りは遅くなります。適用のない銀行もあります。' })) +
      '<h4>変動金利の上がり方</h4><p class="help">複数の見方を同時に比べます（5つまで）。</p><div class="rows">' + L.scenarios.map(function (s, i) {
        var q = 'loan.scenarios.' + i;
        return '<div class="row-card">' + grid(t(q + '.name', '名前', { max: 20 }) + n(q + '.every', '何年ごとに上がるか', '年', { min: 1 }) + n(q + '.rise', '1回の上がり幅', '%', { min: -5 }) + n(q + '.max', '上限の金利', '%')) + (L.scenarios.length > 1 ? del('loan.scenarios', i) : '') + '</div>';
      }).join('') + '</div>' + (L.scenarios.length < 5 ? add('scenario', '上がり方を追加する') : '') +
      '<h4>計算に使う金利</h4>' + grid(sel('loan.adopt', '資産のみとおしに使うのは', [['variable', '変動金利'], ['fixed', '固定金利']], { re: true }) +
        (L.adopt === 'variable' ? sel('loan.adoptScenario', '変動金利の上がり方', L.scenarios.map(function (s, i) { return [i, s.name]; }), { t: 'num' }) : '')) +
      '<h4>繰上返済</h4><div class="rows">' + L.prepay.map(function (p, i) {
        var q = 'loan.prepay.' + i;
        return '<div class="row-card">' + grid(n(q + '.year', '返済する年（年末）', '年', { min: 1980, max: 2150 }) + n(q + '.amount', '金額', '万円') + sel(q + '.type', '効果', [['term', '期間を短くする'], ['payment', '毎月の額を減らす']])) + del('loan.prepay', i) + '</div>';
      }).join('') + '</div>' + add('prepay', '繰上返済を追加する') +
      '<h4>残りの一括返済</h4>' + grid(sel('loan.payoffMode', '残りをまとめて返す時期', [['none', '一括返済しない'], ['retire', '本人の定年の年'], ['year', '年を入れる']], { re: true, help: '金額は、その時点の残高から自動で計算します。' }) + (L.payoffMode === 'year' ? n('loan.payoffYear', '一括返済する年（年末）', '年', { min: 1980, max: 2150 }) : '')) +
      (L.payoffMode === 'none' ? '' : '<p class="job-when" data-payoff role="status">' + esc(payoff()) + '</p>') +
      '<h4>住宅ローン控除</h4>' + grid(n('loan.deduction', '戻ってくる税金の見込み', '万円/年', { help: '年末調整や確定申告の実績額を入れてください。' }) + n('loan.deductionYears', '返済開始から控除を受ける年数', '年'));
    return h;
  }

  function costOpts(prefix, extra) {
    return Object.keys(P().costs).filter(function (k) { return k.indexOf(prefix) === 0; }).map(function (k) { return [k, P().costs[k].label]; }).concat(extra || []);
  }
  function living(i) {
    var c = P().children[i], m = Engine.num(c.livingMonthly), out = Engine.leaveYear(c, P().costs), y0 = P().basic.startYear, s = [];
    if (!m) return (out ? out + '年に独立します。' : '') + '生活費は変わりません。減る額を入れると計算に入ります。';
    if (c.birthYear > y0) s.push(c.birthYear + '年（誕生）から月' + m + '万円増える');
    if (out && out > y0) s.push(out + '年（独立）から月' + m + '万円減る');
    return s.length ? '生活費は' + s.join('、') + '計算です。' : '期間中の生活費は変わりません。';
  }
  function children() {
    return '<div class="rows">' + P().children.map(function (c, i) {
      var q = 'children.' + i;
      return '<div class="row-card">' + grid(t(q + '.name', '呼び名', { max: 12 }) + n(q + '.birthYear', '生まれた年（予定も可）', '年', { min: 1980, max: 2100 }) +
        sel(q + '.birthMonth', '生まれた時期', [[4, '4月〜12月'], [1, '1月〜3月（早生まれ）']], { t: 'num' }) +
        sel(q + '.kinder', '3〜5歳', costOpts('kinder', [['none', '費用をかけない']])) + sel(q + '.elem', '小学校', costOpts('elem')) + sel(q + '.junior', '中学校', costOpts('junior')) + sel(q + '.high', '高校', costOpts('high')) +
        sel(q + '.univ', '高校のあと', costOpts('univ', [['vocational', '専門学校'], ['none', '進学しない']]), { re: true }) +
        sel(q + '.outside', '塾・習い事', [['none', 'なし'], ['half', '平均の半分'], ['average', '全国平均くらい'], ['heavy', '手厚く（平均の1.6倍）']]) +
        chk(q + '.nursery', '0〜2歳で保育園などを使う', { re: false }) + (c.univ !== 'none' && c.univ !== 'vocational' ? chk(q + '.grad', '大学院へ進む', { re: false }) : '') +
        (c.univ !== 'none' ? chk(q + '.away', '自宅を出て通う（仕送り）') + (c.away ? n(q + '.awayAnnual', '仕送り', '万円/年') : '') : '')) +
        '<h4>平均とは別にかける習い事など</h4>' + grid(n(q + '.lessonMonthly', '月額', '万円') + n(q + '.lessonFrom', '始める年齢', '歳') + n(q + '.lessonTo', '終える年齢', '歳')) +
        '<h4>独立と生活費</h4>' + grid(sel(q + '.leaveMode', '家を出て独立する時期', [['school', '最後の学校を出た年'], ['year', '年を入れる'], ['none', '独立しない（同居を続ける）']], { re: true }) + (c.leaveMode === 'year' ? n(q + '.leaveYear', '独立する年', '年', { min: 1980, max: 2150 }) : '') +
          n(q + '.livingMonthly', 'この子の分の生活費', '万円/月', { help: '食費・日用品・携帯代など。独立すると、この額が毎月の生活費から減ります。' })) + '<p class="job-when" data-living="' + i + '" role="status">' + esc(living(i)) + '</p>' +
        del('children', i, 'この子を削除する') + '</div>';
    }).join('') + '</div>' + (P().children.length < 8 ? add('child', '子どもを追加する') : '');
  }
  function costTable() {
    return '<p class="help">1年あたりの金額です。学校からの案内などに合わせて直せます。幼稚園〜高校は文部科学省「令和7年度 子供の学習費調査」、大学は国立の標準額と「令和7年度 私立大学等の学生納付金等調査」をもとにした目安、保育園・専門学校・大学院は仮の値です。授業料の支援制度で実際の負担は変わります。</p>' +
      '<div class="table-wrap"><table class="edit-table"><thead><tr><th scope="col">区分</th><th scope="col">学校の費用</th><th scope="col">塾・習い事</th><th scope="col">入学時</th></tr></thead><tbody>' +
      Object.keys(P().costs).map(function (k) {
        var c = P().costs[k];
        function cell(f, nm) { return c[f] === undefined ? '<td class="dim">なし</td>' : '<td><input type="number" inputmode="decimal" step="any" min="0" data-p="costs.' + k + '.' + f + '" data-t="num" value="' + esc(c[f]) + '" aria-label="' + esc(c.label + ' ' + nm) + '（万円）"></td>'; }
        return '<tr><th scope="row">' + esc(c.label) + '</th>' + cell('school', '学校の費用') + cell('outside', '塾・習い事') + cell('entry', '入学時') + '</tr>';
      }).join('') + '</tbody></table></div>' + add('resetCosts', '金額を初めの値に戻す');
  }
  function housing() {
    var H = P().housing;
    var h = grid(sel('housing.type', '建物', [['condo', 'マンション'], ['house', '戸建て'], ['none', '賃貸・修繕費なし']], { re: true }) + n('housing.taxAnnual', '固定資産税など', '万円/年', { help: '賃貸の家賃は「毎月の生活費」に含めてください。' }));
    if (H.type === 'condo') {
      h += '<h4>修繕積立金（段階的に上がる場合）</h4>' + grid(n('housing.managementMonthly', '管理費', '万円/月') + n('housing.reserveMonthly', '今の修繕積立金', '万円/月') + n('housing.reserveEvery', '何年ごとに上がるか', '年', { min: 1 }) + n('housing.reserveRise', '1回に上がる割合', '%') + n('housing.reserveMax', '上限（なければ0）', '万円/月')) +
        '<h4>一時金</h4><div class="rows">' + H.lumpSums.map(function (l, i) { return '<div class="row-card">' + grid(n('housing.lumpSums.' + i + '.year', '年', '年', { min: 1980, max: 2150 }) + n('housing.lumpSums.' + i + '.amount', '金額', '万円')) + del('housing.lumpSums', i) + '</div>'; }).join('') + '</div>' + add('lump', '一時金を追加する');
    } else if (H.type === 'house') {
      h += '<h4>定期的な修繕</h4><div class="rows">' + H.items.map(function (it, i) { var q = 'housing.items.' + i; return '<div class="row-card">' + grid(t(q + '.name', '内容') + n(q + '.cost', '費用', '万円') + n(q + '.next', '次に行う年', '年', { min: 1980, max: 2150 }) + n(q + '.cycle', '何年ごとか', '年', { help: '1回だけなら0' })) + del('housing.items', i) + '</div>'; }).join('') + '</div>' + add('repair', '修繕を追加する');
    }
    return h;
  }
  var SRC = { photo: '写真から', voice: '文章・声から' };
  function events() {
    return '<p class="help">車の買い替え、旅行、親の介護、相続など。写真や声からの登録は「写真・声」の画面でできます。</p><div class="rows">' + P().events.map(function (e, i) {
      var q = 'events.' + i;
      return '<div class="row-card">' + (SRC[e.source] ? '<p class="tag">' + SRC[e.source] + '</p>' : '') + grid(t(q + '.name', '内容') + n(q + '.year', '年', '年', { min: 1980, max: 2150 }) + n(q + '.amount', '金額', '万円') + sel(q + '.type', '種類', [['expense', '出ていくお金'], ['income', '入ってくるお金']]) + n(q + '.every', '何年ごとに繰り返すか', '年', { help: '1回だけなら0' }) + (Number(e.every) > 0 ? n(q + '.until', 'いつまで', '年', { max: 2200 }) : '')) + del('events', i) + '</div>';
    }).join('') + '</div>' + add('event', '出来事を追加する');
  }

  function more(q) { return q.jobs.length ? '、途中から ' + q.jobs.map(function (j) { return j.name; }).join('・') : ''; }

  PI.html = function () {
    var p = P(), b = p.basic, L = p.loan;
    return '<div class="input-view">' +
      sec('basic', '基本と生活費', '貯蓄 ' + UI.man(b.savings) + '、生活費 月' + UI.man(b.livingMonthly, 1).replace('.0', ''), grid(t('title', 'みとおしの名前', { max: 60, wide: true }) + n('basic.startYear', '始まりの年', '年', { min: 1980, max: 2100 }) + n('basic.endAge', '本人が何歳になるまで見るか', '歳', { min: 50, max: 110 }) +
        n('basic.savings', '今の貯蓄・運用資産', '万円') + n('basic.livingMonthly', '毎月の生活費', '万円', { help: '始まりの年の家族全員の分です。ローン・教育費・修繕費・固定資産税は含めません。' }) + n('basic.retiredLivingRate', '仕事を終えた後の生活費', '%', { help: '今を100としたときの割合です。' }) +
        n('basic.returnRate', '預金・運用の利回り（始まりの年から）', '%', { min: -20, help: '貯蓄全体の平均で、税引き後の割合です。預金の利子は約20%が税金なので、0.2%なら0.16が目安です。' }) + n('basic.inflation', '物価の上昇率', '%', { min: -10 })) + rates()) +
      sec('self', '本人の収入', '年収 ' + UI.man(p.self.salary) + '、定年 ' + p.self.retireAge + '歳' + more(p.self), person('self')) +
      sec('spouse', '配偶者の収入', p.spouseOn ? '年収 ' + UI.man(p.spouse.salary) + more(p.spouse) : '入れていません', chk('spouseOn', '配偶者を入れて計算する') + (p.spouseOn ? person('spouse') : '')) +
      sec('loan', '住宅ローン', L.on ? UI.man(L.principal) + '、' + L.years + '年' : '入れていません', loan()) +
      sec('children', '子どもの教育費と独立', p.children.length + '人', children()) +
      sec('costs', '教育費の単価表', '金額を直せます', costTable()) +
      sec('housing', '建物の修繕と維持', { condo: 'マンション', house: '戸建て', none: '修繕費なし' }[p.housing.type], housing()) +
      sec('events', 'そのほかの出来事', p.events.length + '件', events()) +
      sec('memo', '自分用のメモ', p.memo ? '記入あり' : 'なし', '<div class="field"><label for="memo">メモ</label><textarea id="memo" rows="5" maxlength="2000" data-p="memo">' + esc(p.memo) + '</textarea><p class="help">共有した相手には表示されません。</p></div>' + Voice.buttons('memo')) + '</div>';
  };

  PI.bind = function (root) {
    Voice.bind(root);
    UI.$$('details.sec', root).forEach(function (d) { d.addEventListener('toggle', function () { open[d.dataset.sec] = d.open; }); });
    function read(el) {
      if (el.dataset.t === 'bool') return el.checked;
      if (el.dataset.t === 'boolstr') return el.value === 'true';
      if (el.dataset.t === 'num') return el.value === '' ? '' : Number(el.value);
      return el.value;
    }
    root.addEventListener('input', function (e) {
      var el = e.target; if (!el.dataset.p || el.type === 'checkbox' || el.tagName === 'SELECT') return;
      PI.set(P(), el.dataset.p, read(el)); App.changed(); whens(root);
    });
    root.addEventListener('change', function (e) {
      var el = e.target; if (!el.dataset.p) return;
      PI.set(P(), el.dataset.p, read(el)); App.changed(); whens(root);
      if (el.dataset.re !== undefined || /\.every$/.test(el.dataset.p)) rerender(el.dataset.p);
    });
    root.addEventListener('click', function (e) {
      var a = e.target.closest('[data-add]'), d = e.target.closest('[data-del]');
      if (d && d.dataset.del === 'children') dropChild(Number(d.dataset.i));
      if (d) { PI.get(P(), d.dataset.del).splice(Number(d.dataset.i), 1); if (d.dataset.del === 'loan.scenarios') P().loan.adoptScenario = Math.min(P().loan.adoptScenario, P().loan.scenarios.length - 1); App.changed(); rerender(); }
      if (a) { addItem(a.dataset.add); }
    });
  };
  function whens(root) {
    UI.$$('[data-when]', root).forEach(function (el) { var a = el.dataset.when.split(','); el.textContent = when(a[0], Number(a[1])); });
    UI.$$('[data-rates]', root).forEach(function (el) { el.textContent = rateText(); });
    UI.$$('[data-payoff]', root).forEach(function (el) { el.textContent = payoff(); });
    UI.$$('[data-living]', root).forEach(function (el) { el.textContent = living(Number(el.dataset.living)); });
  }
  /* 子どもを消したときは、その子に合わせた働き方を同じ年の指定に置き換える */
  function dropChild(i) {
    ['self', 'spouse'].forEach(function (k) {
      P()[k].jobs.forEach(function (j) {
        if (j.mode !== 'child') return;
        if (j.child === i) { j.year = Engine.jobStart(j, P()); j.mode = 'year'; j.child = 0; } else if (j.child > i) j.child--;
      });
    });
  }
  function rerender(focusPath) {
    UI.$$('details.sec').forEach(function (d) { open[d.dataset.sec] = d.open; });   // 開閉の状態を描き直す直前に控える
    var y = window.scrollY; App.renderTab();
    window.scrollTo(0, y);
    var el = focusPath && UI.$('[data-p="' + focusPath + '"]'); if (el) el.focus({ preventScroll: true });
  }
  function addItem(kind) {
    var p = P(), y = Math.max(p.basic.startYear, new Date().getFullYear()), list = null;
    if (/^(job|gap):/.test(kind)) { var who = kind.slice(4); list = who + '.jobs'; p[who].jobs.push(Engine.defaultJob(kind.slice(0, 3), p)); }
    if (kind === 'rate') {
      list = 'basic.returnSteps'; var st = p.basic.returnSteps, prev = st[st.length - 1];
      st.push({ year: prev ? Engine.num(prev.year) + 1 : p.basic.startYear < 2023 ? 2023 : y + 1, rate: prev ? prev.rate : p.basic.returnRate });
    }
    if (kind === 'scenario') { list = 'loan.scenarios'; p.loan.scenarios.push({ name: '別の上がり方', rise: 0.25, every: 2, max: 3 }); }
    if (kind === 'prepay') { list = 'loan.prepay'; p.loan.prepay.push({ year: y + 5, amount: 100, type: 'term' }); }
    if (kind === 'child') { list = 'children'; p.children.push(Engine.defaultChild('第' + (p.children.length + 1) + '子', y)); }
    if (kind === 'lump') { list = 'housing.lumpSums'; p.housing.lumpSums.push({ year: y + 10, amount: 50 }); }
    if (kind === 'repair') { list = 'housing.items'; p.housing.items.push({ name: '修繕', cost: 50, cycle: 10, next: y + 10 }); }
    if (kind === 'event') { list = 'events'; p.events.push({ year: y + 1, name: '新しい出来事', amount: 50, type: 'expense', every: 0, until: 0, source: 'manual' }); }
    if (kind === 'resetCosts') p.costs = Engine.clone(Engine.DEFAULT_COSTS);
    App.changed();
    if (!list) { rerender(); return; }
    rerender();
    var i = PI.get(p, list).length - 1, el = UI.$('[data-p^="' + list + '.' + i + '."]');
    if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); if (el.select) el.select(); }
  }
})();
