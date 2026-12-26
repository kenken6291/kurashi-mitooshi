/* plan-result.js … 結果画面（年表・資産・収支・ローン比較・一覧表） */
(function () {
  'use strict';
  var esc = UI.esc, man = UI.man, PR = window.PlanResult = {};
  var CATS = [['living', '生活費'], ['loan', '住宅ローン'], ['education', '教育費'], ['repair', '修繕費'], ['housing', '管理費・固定資産税'], ['event', 'そのほかの出来事']];
  var INK = '#12302f';
  /* 折れ線グラフに出せる項目。色は上の棒グラフとそろえる */
  var LINES = [['income', '収入', INK], ['expense', '支出', '#6a4ce2']].concat(CATS.map(function (c, i) { return [c[0], c[1], Charts.COLORS[i]]; }), [['net', '収支', '#ec4647'], ['interest', '利子・運用益', '#8a6d3b']]);
  var shownLines = { income: true, expense: true, living: true, loan: true, education: true };

  PR.verdict = function (sim) {
    var s = sim.summary;
    if (s.shortYear !== null) return { ok: false, text: s.shortYear + '年、' + s.shortAge + '歳でお金が足りなくなる見込みです' };
    return { ok: true, text: s.endAge + '歳まで資金は続く見込みです' };
  };
  PR.short = function (sim) {
    var s = sim.summary;
    return s.shortYear !== null ? s.shortAge + '歳（' + s.shortYear + '年）に不足' : s.endAge + '歳で ' + man(s.endAsset) + ' 残る';
  };
  function yen(v) { return Math.round(v).toLocaleString('ja-JP') + '円'; }

  PR.html = function (plan, res, shared) {
    var a = res.adopted, s = a.summary, v = PR.verdict(a), fixed = res.loans[0].schedule, paid = a.rows.filter(function (r) { return r.payoff > 0; })[0];
    var h = '<div class="result-view">';
    h += '<section class="verdict' + (v.ok ? '' : ' is-short') + '"><h2>' + esc(v.text) + '</h2><p>' +
      (plan.loan.on ? '住宅ローンは「' + esc(a.name) + '」で計算しています。' : '住宅ローンは入れていません。') +
      (v.ok ? '一番少なくなるのは' + s.minYear + '年（' + s.minAge + '歳）の' + man(s.minAsset) + 'です。' : (shared ? '' : '生活費、教育費、退職の時期を変えて、足りなくなる年がどう動くか試してください。')) + '</p>' +
      (shared ? '' : '<p class="actions">' + (API.token ? '<button type="button" class="btn" id="speak-result">結果の解説を声で聞く</button>' : '') + '<button type="button" class="btn btn-quiet" data-tab="input">条件を変える</button></p><p class="narration" id="narration" hidden></p>') + '</section>';

    h += '<section class="band"><h3>くらしの年表と資産の動き</h3><div id="c-timeline" class="timeline"></div><div id="c-asset"></div>' +
      Charts.legend(res.sims.map(function (q, i) { return { name: q.name + (q.key === a.key ? '（計算に使用）' : ''), color: Charts.COLORS[i], line: true }; })) +
      '<dl class="facts"><div><dt>' + s.endAge + '歳のときの資産</dt><dd>' + man(s.endAsset) + '</dd></div>' +
      '<div><dt>教育費が一番かかる年</dt><dd>' + (s.eduPeak > 0 ? s.eduPeakYear + '年に' + man(s.eduPeak) : 'なし') + '</dd></div>' +
      (paid ? '<div><dt>ローンの一括返済（' + paid.year + '年末）</dt><dd>' + man(paid.payoff) + '</dd></div>' : '<div><dt>定年の年末のローン残高</dt><dd>' + (s.balanceAtRetire === null ? '対象外' : man(s.balanceAtRetire)) + '</dd></div>') +
      '<div><dt>修繕費の合計</dt><dd>' + man(s.totals.repair) + '</dd></div></dl></section>';

    h += '<section class="band"><h3>毎年の収入と支出</h3><p class="help">棒が支出、線が手取り収入です。棒が線を超える年は貯蓄を取り崩します。</p><div id="c-flow"></div>' +
      Charts.legend(CATS.map(function (c, i) { return { name: c[1], color: Charts.COLORS[i] }; }).concat([{ name: '手取り収入', color: INK, line: true }])) + '</section>';

    if (plan.loan.on && fixed.years.length) {
      h += '<section class="band"><h3>変動金利と固定金利の比較</h3><div class="table-wrap"><table><thead><tr><th scope="col">金利</th><th scope="col">最初の月額</th><th scope="col">最大の月額</th><th scope="col">総返済額</th><th scope="col">うち利息</th><th scope="col">固定との差</th><th scope="col">完済</th></tr></thead><tbody>' +
        res.loans.map(function (l, i) {
          var c = l.schedule, d = c.totalPaid - fixed.totalPaid, last = c.years[c.years.length - 1];
          return '<tr' + (l.key === a.key ? ' class="is-on"' : '') + '><th scope="row"><span class="key key-line" style="background:' + Charts.COLORS[i] + '"></span>' + esc(l.name) + '</th><td>' + yen(c.firstMonthly) + '</td><td>' + yen(c.maxMonthly) + '</td><td>' + man(c.totalPaid / 10000) + '</td><td>' + man(c.totalInterest / 10000) + '</td><td>' + (i === 0 ? '基準' : (d > 0 ? '＋' : '−') + man(Math.abs(d) / 10000)) + '</td><td>' + last.year + '年' + (c.finalLump > 0 ? '<br><strong class="warn">最終回に' + man(c.finalLump / 10000) + 'の一括返済</strong>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div><h4>毎月の返済額</h4><div id="c-loan"></div>' + prepayNote(plan, res) + '</section>';
    }

    h += '<section class="band"><h3>年ごとの一覧</h3><p class="help">単位は万円です。グラフをなぞるか押すと、その年の金額が出ます。</p>' +
      '<h4>収入と支出の折れ線グラフ</h4><fieldset class="line-pick"><legend>表示する項目</legend>' + LINES.map(function (l) { return '<label><input type="checkbox" data-line="' + l[0] + '"' + (shownLines[l[0]] ? ' checked' : '') + '><span class="key key-line" style="background:' + l[2] + '"></span>' + l[1] + '</label>'; }).join('') + '</fieldset><div id="c-items"></div>' +
      '<h4>資産とローン残高の折れ線グラフ</h4><div id="c-stock"></div>' + Charts.legend([{ name: '資産', color: Charts.COLORS[2], line: true }].concat(plan.loan.on ? [{ name: 'ローン残高', color: Charts.COLORS[1], line: true }] : [])) +
      '<h4>表</h4><div class="table-wrap table-tall"><table class="year-table"><thead><tr><th scope="col">年</th><th scope="col">年齢</th><th scope="col">収入</th><th scope="col">支出</th>' + CATS.map(function (c) { return '<th scope="col">' + c[1] + '</th>'; }).join('') + '<th scope="col">収支</th><th scope="col">利子・運用益</th><th scope="col">資産</th><th scope="col">ローン残高</th><th scope="col">出来事</th></tr></thead><tbody>' +
      a.rows.map(function (r) {
        return '<tr' + (r.asset < 0 ? ' class="is-minus"' : '') + '><th scope="row">' + r.year + '</th><td>' + r.age + (r.spouseAge !== null ? '／' + r.spouseAge : '') + '</td><td>' + UI.num(r.income) + '</td><td>' + UI.num(r.expense) + '</td>' + CATS.map(function (c) { return '<td>' + UI.num(r[c[0]]) + '</td>'; }).join('') + '<td>' + UI.num(r.net) + '</td><td>' + man(r.interest, 1).replace('万円', '') + '</td><td>' + UI.num(r.asset) + '</td><td>' + UI.num(r.loanBalance) + '</td><td class="txt">' + esc(r.notes.join('、')) + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="actions"><button type="button" class="btn btn-quiet" id="csv">表をCSVで保存する</button><button type="button" class="btn btn-quiet" id="print">印刷・PDFにする</button></p></section>';

    h += '<section class="band assume"><h3>この計算の前提</h3><ul><li>1年単位の概算です。ローンは1月に返済開始、繰上返済と一括返済は12月末、進学と途中からの働き方は、始まる年の1年分をまとめて計上します。</li><li>手取りは税と社会保険料をまとめた目安の割合で計算します。扶養、各種控除、児童手当、授業料の支援、在職老齢年金、退職金の税は反映していません。</li><li>生活費・教育費・管理費・戸建ての修繕費は物価の上昇率に合わせて増やします。年収・年金・固定資産税・出来事の金額は増やしません。</li><li>子どもの分の生活費は、始まりの年より後に生まれた子は誕生の年から加え、独立した年から引きます。結婚や住宅の援助は「そのほかの出来事」に入れてください。</li><li>利子・運用益は、前の年末の資産に、その年の利回りをかけて計算します。資産がマイナスの年は0です。表の「収支」には含めず、資産に加えます。</li><li>住宅ローン金利の上がり方は仮の設定で、予測ではありません。結果は将来を保証するものではありません。</li></ul></section></div>';
    return h;
  };

  function prepayNote(plan, res) {
    if (!plan.loan.prepay.length && Engine.payoffYear(plan) === null) return '';
    var no = Engine.clone(plan); no.loan.prepay = []; no.loan.payoffMode = 'none';
    var key = res.adopted.key, f = function (list) { return list.filter(function (l) { return l.key === key; })[0].schedule; };
    var x = f(res.loans), y = f(Engine.compareLoans(no)), m = y.endMonth - x.endMonth;
    if (y.totalInterest - x.totalInterest < 1) return '';
    return '<p class="note">' + (Engine.payoffYear(plan) === null ? '繰上返済' : plan.loan.prepay.length ? '繰上返済と一括返済' : '一括返済') + 'により、「' + esc(res.adopted.name) + '」では利息が' + man((y.totalInterest - x.totalInterest) / 10000, 1) + '減り、' + (m > 0 ? '返済が' + (m >= 12 ? Math.floor(m / 12) + '年' : '') + (m % 12 ? m % 12 + 'か月' : '') + '早く終わります。' : '返済の終わりは変わりません。') + '</p>';
  }

  PR.draw = function (plan, res) {
    var a = res.adopted, years = a.rows.map(function (r) { return r.year; }), ages = a.rows.map(function (r) { return r.age; }), notes = a.rows.map(function (r) { return r.notes; });
    var $ = UI.$;
    if (!$('#c-timeline')) return;
    Charts.timeline($('#c-timeline'), plan, a);
    Charts.line($('#c-asset'), { years: years, ages: ages, notes: notes, unit: '万円', label: '資産残高の推移。左右の矢印キーで年を選べます', fmt: man,
      series: res.sims.map(function (s, i) { return { name: s.name, color: Charts.COLORS[i], strong: s.key === a.key, values: s.rows.map(function (r) { return r.asset; }) }; }) });
    Charts.stack($('#c-flow'), { years: years, ages: ages, notes: notes, label: '年ごとの収入と支出。左右の矢印キーで年を選べます',
      line: { name: '手取り収入', color: INK, values: a.rows.map(function (r) { return r.income; }) },
      series: CATS.map(function (c, i) { return { name: c[1], color: Charts.COLORS[i], values: a.rows.map(function (r) { return r[c[0]]; }) }; }) });
    drawItems(a);
    function col(k) { return a.rows.map(function (r) { return r[k]; }); }
    Charts.line($('#c-stock'), { years: years, ages: ages, notes: notes, unit: '万円', height: 260, label: '資産とローン残高の推移。左右の矢印キーで年を選べます', fmt: man,
      series: [{ name: '資産', color: Charts.COLORS[2], strong: true, values: col('asset') }].concat(plan.loan.on ? [{ name: 'ローン残高', color: Charts.COLORS[1], values: col('loanBalance') }] : []) });
    if ($('#c-loan')) {
      var n = Math.max.apply(null, res.loans.map(function (l) { return l.schedule.years.length; })), ly = [];
      for (var i = 0; i < n; i++) ly.push(res.loans[0].schedule.years[0].year + i);
      Charts.line($('#c-loan'), { years: ly, unit: '万円', height: 240, label: '毎月の返済額の推移', fmt: function (v) { return man(v, 2); },
        series: res.loans.map(function (l, k) { return { name: l.name, color: Charts.COLORS[k], strong: l.key === a.key, values: ly.map(function (_, j) { var y = l.schedule.years[j]; return y ? y.monthly / 10000 : null; }) }; }) });
    }
  };

  function drawItems(a) {
    var on = LINES.filter(function (l) { return shownLines[l[0]]; }), box = UI.$('#c-items');
    if (!on.length) { box.innerHTML = '<p class="empty">表示する項目を選んでください。</p>'; return; }
    Charts.line(box, { years: a.rows.map(function (r) { return r.year; }), ages: a.rows.map(function (r) { return r.age; }), notes: a.rows.map(function (r) { return r.notes; }), unit: '万円', height: 340, label: '選んだ項目の年ごとの推移。左右の矢印キーで年を選べます', fmt: man,
      series: on.map(function (l) { return { name: l[1], color: l[2], strong: l[0] === 'income' || l[0] === 'expense', values: a.rows.map(function (r) { return r[l[0]]; }) }; }) });
  }

  PR.bind = function (root, plan, res) {
    PR.draw(plan, res);
    UI.$$('[data-line]', root).forEach(function (c) { c.addEventListener('change', function () { shownLines[c.dataset.line] = c.checked; drawItems(res.adopted); }); });
    UI.$('#csv', root).addEventListener('click', function () { UI.download((plan.title || 'みとおし') + '.csv', 'text/csv', PR.csv(res.adopted)); });
    UI.$('#print', root).addEventListener('click', function () { window.print(); });
    var sp = UI.$('#speak-result', root);
    if (sp) sp.addEventListener('click', function () {
      Player.toggle(sp, function () {
        return API.call('aiNarration', { summary: PR.summaryText(plan, res) }).then(function (r) {
          var n = UI.$('#narration'); if (n) { n.hidden = false; n.textContent = r.text; }
          return r.text;
        });
      });
    });
  };

  PR.csv = function (sim) {
    function q(v) { v = String(v); if (/^[=+\-@\t]/.test(v) && isNaN(Number(v))) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    var head = ['年', '本人の年齢', '配偶者の年齢', '給与(手取り)', '退職金', '年金(手取り)', 'その他収入', '収入合計'].concat(CATS.map(function (c) { return c[1]; }), ['支出合計', '収支', '利子・運用益', '資産', 'ローン残高', '出来事']);
    return '\ufeff' + [head].concat(sim.rows.map(function (r) {
      function f(v) { return Math.round(v * 10) / 10; }
      return [r.year, r.age, r.spouseAge === null ? '' : r.spouseAge, f(r.salary), f(r.retirement), f(r.pension), f(r.other), f(r.income)].concat(CATS.map(function (c) { return f(r[c[0]]); }), [f(r.expense), f(r.net), Math.round(r.interest * 100) / 100, f(r.asset), f(r.loanBalance), r.notes.join('、')]);
    })).map(function (l) { return l.map(q).join(','); }).join('\r\n');
  };

  /* AIに渡す要約。呼び名とメモは送らず「本人」「第1子」に置き換える */
  PR.summaryText = function (plan) {
    var p = Engine.clone(plan);
    p.self.label = '本人'; p.spouse.label = '配偶者'; p.children.forEach(function (c, i) { c.name = '第' + (i + 1) + '子'; });
    var res = Engine.runAll(p), a = res.adopted, s = a.summary, L = [];
    L.push('結論：' + PR.verdict(a).text + '。最少の資産は' + s.minYear + '年（' + s.minAge + '歳）の' + man(s.minAsset) + '。' + s.endAge + '歳時点は' + man(s.endAsset) + '。');
    L.push('前提：貯蓄' + man(p.basic.savings) + '、生活費 月' + p.basic.livingMonthly + '万円（退職後' + p.basic.retiredLivingRate + '%）、預金・運用の利回り' + p.basic.returnRate + '%' + p.basic.returnSteps.map(function (s) { return '→' + s.year + '年から' + s.rate + '%'; }).join('') + '（期間の利子・運用益の合計' + man(s.totals.interest) + '）、物価' + p.basic.inflation + '%。');
    [p.self].concat(p.spouseOn ? [p.spouse] : []).forEach(function (q) {
      L.push(q.label + '：' + q.age + '歳、年収' + man(q.salary) + '、昇給' + q.raise + '%' + (q.yakuteiOn ? '、' + q.yakuteiAge + '歳で役職定年（' + q.yakuteiCut + '%減）' : '') + '、' + q.retireAge + '歳定年、退職金' + man(q.retirementPay) + (q.rehireOn ? '、再雇用（' + q.rehireCut + '%減、' + q.rehireEndAge + '歳になるまで）' : '') + '、年金は65歳基準で年' + man(q.pensionAnnual) + 'を' + q.pensionStartAge + '歳から。');
      Engine.jobPlan(q, p).forEach(function (x) { L.push('・' + q.label + 'の途中からの働き方「' + x.job.name + '」：' + x.from + '年から' + x.job.endAge + '歳になるまで、年収' + man(x.job.salary) + (x.job.keep ? '（それまでの仕事に加えて）' : '（それまでの仕事から変わる）') + (x.job.dependent ? '、扶養の範囲内' : '')); });
    });
    if (p.loan.on) {
      L.push('住宅ローン：' + man(p.loan.principal) + '、' + p.loan.years + '年、計算に使う金利は「' + a.name + '」。');
      res.loans.forEach(function (l) { var c = l.schedule; if (c.years.length) L.push('・' + l.name + '：最初の月額' + yen(c.firstMonthly) + '、最大' + yen(c.maxMonthly) + '、総返済' + man(c.totalPaid / 10000) + '、利息' + man(c.totalInterest / 10000) + '、完済' + c.years[c.years.length - 1].year + '年' + (c.finalLump ? '、最終回に一括' + man(c.finalLump / 10000) : '')); });
      res.sims.forEach(function (q) { L.push('・資産への影響「' + q.name + '」：' + PR.short(q)); });
      var po = a.rows.filter(function (r) { return r.payoff > 0; })[0];
      if (po) L.push('一括返済：' + po.year + '年末に残り' + man(po.payoff) + 'を完済');
      if (p.loan.prepay.length) L.push('繰上返済：' + p.loan.prepay.map(function (q) { return q.year + '年 ' + man(q.amount) + (q.type === 'term' ? '（期間短縮）' : '（返済額軽減）'); }).join('、'));
    }
    p.children.forEach(function (c) { L.push(c.name + '：' + Engine.schoolEntryYear(c) + '年小学校入学。' + ['elem', 'junior', 'high', 'univ'].map(function (k) { return p.costs[c[k]] ? p.costs[c[k]].label : '進学なし'; }).join('→') + (Engine.leaveYear(c, p.costs) ? '。' + Engine.leaveYear(c, p.costs) + '年に独立し、生活費が月' + c.livingMonthly + '万円減る' : '。独立の予定なし')); });
    L.push('期間合計：生活費' + man(s.totals.living) + '、教育費' + man(s.totals.education) + '（最大' + s.eduPeakYear + '年 ' + man(s.eduPeak) + '）、修繕費' + man(s.totals.repair) + '、ローン' + man(s.totals.loan) + '。');
    L.push('年ごと（年 年齢 収入 支出 収支 資産 出来事、万円）');
    a.rows.forEach(function (r) { L.push([r.year, r.age, UI.num(r.income), UI.num(r.expense), UI.num(r.net), UI.num(r.asset), r.notes.join('・')].join(' ')); });
    return L.join('\n').slice(0, 13500);
  };
})();
