/* charts.js … 年表とグラフ（外部ライブラリなしのSVG） */
(function () {
  'use strict';
  var esc = UI.esc, C = window.Charts = {};
  C.COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];
  var M = { l: 58, r: 14 };

  function niceStep(span, n) {
    var raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function scaleY(lo, hi, h, t, b) {
    if (hi === lo) hi = lo + 1;
    var st = niceStep(hi - lo, 5), a = Math.floor(lo / st) * st, z = Math.ceil(hi / st) * st, ticks = [];
    for (var v = a; v <= z + st / 1000; v += st) ticks.push(Math.abs(v) < 1e-9 ? 0 : v);
    return { ticks: ticks, y: function (v) { return t + (z - v) / (z - a) * (h - t - b); } };
  }
  function yearTicks(years, w) {
    var every = w < 420 ? 10 : 5;
    return years.filter(function (y) { return y % every === 0; });
  }
  function axis(years, ages, x, w, h, b) {
    return yearTicks(years, w).map(function (y) {
      var i = years.indexOf(y);
      return '<text class="ax" x="' + x(i) + '" y="' + (h - b + 18) + '" text-anchor="middle">' + y + '</text>' +
        (ages ? '<text class="ax ax-age" x="' + x(i) + '" y="' + (h - b + 34) + '" text-anchor="middle">' + ages[i] + '歳</text>' : '');
    }).join('');
  }
  function yAxis(s, w, unit) {
    return s.ticks.map(function (v) {
      return '<line class="' + (v === 0 ? 'zero' : 'grid') + '" x1="' + M.l + '" x2="' + (w - M.r) + '" y1="' + s.y(v) + '" y2="' + s.y(v) + '"/>' +
        '<text class="ax" x="' + (M.l - 8) + '" y="' + (s.y(v) + 4) + '" text-anchor="end">' + (Math.round(v * 100) / 100).toLocaleString('ja-JP') + '</text>';
    }).join('') + '<text class="ax" x="' + (M.l - 8) + '" y="14" text-anchor="end">' + unit + '</text>';
  }
  C.legend = function (items) {
    return '<ul class="legend">' + items.map(function (s) {
      return '<li><span class="key' + (s.line ? ' key-line' : '') + '" style="background:' + s.color + '"></span>' + esc(s.name) + '</li>';
    }).join('') + '</ul>';
  };

  /* 指・マウス・矢印キーで年を選ぶと、その年の値を出す */
  function hover(box, svg, n, xAt, tip) {
    var line = svg.querySelector('.cross'), t = box.querySelector('.tip'), cur = -1;
    function show(i) {
      cur = Math.max(0, Math.min(n - 1, i));
      var x = xAt(cur);
      line.setAttribute('x1', x); line.setAttribute('x2', x); line.style.display = '';
      t.innerHTML = tip(cur); t.hidden = false;
      var w = box.clientWidth, tw = t.offsetWidth;
      t.style.left = Math.max(0, Math.min(w - tw, x > w / 2 ? x - tw - 12 : x + 12)) + 'px';
    }
    function hide() { line.style.display = 'none'; t.hidden = true; }
    function at(e) {
      var px = e.clientX - svg.getBoundingClientRect().left, best = 0, bd = 1e9;
      for (var i = 0; i < n; i++) { var d = Math.abs(xAt(i) - px); if (d < bd) { bd = d; best = i; } }
      show(best);
    }
    svg.addEventListener('pointermove', at); svg.addEventListener('pointerdown', at);
    svg.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { show(cur + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { show(cur < 0 ? 0 : cur - 1); e.preventDefault(); }
      else if (e.key === 'Escape') hide();
    });
  }
  function frame(box, w, h, label, body) {
    box.classList.add('chart');
    box.innerHTML = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" tabindex="0" aria-label="' + esc(label) + '">' + body +
      '<line class="cross" y1="6" y2="' + (h - 40) + '" style="display:none"/></svg><div class="tip" hidden></div>';
    return box.querySelector('svg');
  }

  /* 折れ線： o={years,ages,series:[{name,color,values,strong}],unit,label,height,fmt} */
  C.line = function (box, o) {
    var w = Math.max(280, box.clientWidth), h = o.height || 300, b = o.ages ? 42 : 28, t = 24, n = o.years.length;
    var all = [0];
    o.series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null) all.push(v); }); });
    var s = scaleY(Math.min.apply(null, all), Math.max.apply(null, all), h, t, b);
    var x = function (i) { return M.l + (i + 0.5) * (w - M.l - M.r) / n; };
    var body = yAxis(s, w, o.unit) + axis(o.years, o.ages, x, w, h, b);
    o.series.slice().sort(function (p, q) { return (p.strong ? 1 : 0) - (q.strong ? 1 : 0); }).forEach(function (q) {
      var d = '', pen = false;
      q.values.forEach(function (v, i) {
        if (v === null) { pen = false; return; }
        d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + s.y(v).toFixed(1); pen = true;
      });
      body += '<path d="' + d + '" fill="none" stroke="' + q.color + '" stroke-width="' + (q.strong ? 3.5 : 2) + '" stroke-linejoin="round" stroke-linecap="round"/>';
    });
    var svg = frame(box, w, h, o.label, body);
    hover(box, svg, n, x, function (i) {
      return '<b>' + o.years[i] + '年' + (o.ages ? '（' + o.ages[i] + '歳）' : '') + '</b>' + o.series.filter(function (q) { return q.values[i] !== null; }).map(function (q) {
        return '<div><span class="key key-line" style="background:' + q.color + '"></span>' + esc(q.name) + '<em>' + o.fmt(q.values[i]) + '</em></div>';
      }).join('') + (o.notes && o.notes[i].length ? '<p>' + esc(o.notes[i].join('、')) + '</p>' : '');
    });
  };

  /* 積み上げ棒＋収入の線（同じ目盛り） */
  C.stack = function (box, o) {
    var w = Math.max(280, box.clientWidth), h = o.height || 300, b = 42, t = 24, n = o.years.length;
    var tot = o.years.map(function (_, i) { return o.series.reduce(function (a, s) { return a + s.values[i]; }, 0); });
    var s = scaleY(0, Math.max.apply(null, tot.concat(o.line.values)), h, t, b);
    var step = (w - M.l - M.r) / n, x = function (i) { return M.l + (i + 0.5) * step; }, bw = Math.max(2, Math.min(22, step - (step > 7 ? 2 : 1)));
    var body = yAxis(s, w, '万円') + axis(o.years, o.ages, x, w, h, b);
    o.years.forEach(function (_, i) {
      var acc = 0;
      o.series.forEach(function (q) {
        var v = q.values[i]; if (v <= 0) return;
        var y1 = s.y(acc), y2 = s.y(acc + v), hh = y1 - y2, gap = hh > 4 ? 1 : 0; acc += v;
        body += '<rect x="' + (x(i) - bw / 2).toFixed(1) + '" y="' + (y2 + gap).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0.5, hh - gap).toFixed(1) + '" fill="' + q.color + '"/>';
      });
    });
    var d = o.line.values.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + s.y(v).toFixed(1); }).join('');
    body += '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="5"/><path d="' + d + '" fill="none" stroke="' + o.line.color + '" stroke-width="2.5" stroke-linejoin="round"/>';
    var svg = frame(box, w, h, o.label, body);
    hover(box, svg, n, x, function (i) {
      return '<b>' + o.years[i] + '年（' + o.ages[i] + '歳）</b><div><span class="key key-line" style="background:' + o.line.color + '"></span>' + o.line.name + '<em>' + UI.man(o.line.values[i]) + '</em></div>' +
        o.series.filter(function (q) { return q.values[i] > 0; }).map(function (q) { return '<div><span class="key" style="background:' + q.color + '"></span>' + esc(q.name) + '<em>' + UI.man(q.values[i]) + '</em></div>'; }).join('') +
        '<div class="tip-sum">支出の合計<em>' + UI.man(tot[i]) + '</em></div>' + (o.notes[i].length ? '<p>' + esc(o.notes[i].join('、')) + '</p>' : '');
    });
  };

  /* くらしの年表：下の資産グラフと横軸をそろえる */
  C.timeline = function (box, plan, sim) {
    var rows = sim.rows, n = rows.length, w = Math.max(280, box.clientWidth), y0 = rows[0].year;
    var step = (w - M.l - M.r) / n, X = function (i) { return M.l + i * step; }, lanes = [];
    function runs(keyAt) {
      var out = [], cur = null;
      for (var i = 0; i <= n; i++) {
        var k = i < n ? keyAt(i) : null;
        if (cur && cur.k === k) { cur.to = i + 1; continue; }
        if (cur && cur.k) out.push(cur);
        cur = { k: k, from: i, to: i + 1 };
      }
      return out;
    }
    var PH = { work: '現役', yakutei: '役職定年後', rehire: '再雇用', pension: '年金' };
    function person(p) {
      return { name: p.label || '本人', segs: runs(function (i) { var q = Engine.personIncome(p, i, plan); return q.phase === 'none' ? null : q.phase === 'job' ? 'job:' + q.jobName : q.phase; }).map(function (r) { var j = r.k.indexOf('job:') === 0; return { from: r.from, to: r.to, cls: j ? 'ph-job' : 'ph-' + r.k, text: j ? r.k.slice(4) : PH[r.k] }; }) };
    }
    lanes.push(person(plan.self));
    if (plan.spouseOn) lanes.push(person(plan.spouse));
    plan.children.forEach(function (c, ci) {
      var short = { 幼: '幼', 保: '保', 小: '小', 中: '中', 高: '高', 大: '大', 専: '専', 院: '院' };
      var segs = runs(function (i) { var s = Engine.educationCost(c, y0 + i, plan.costs).stage; return s ? short[s.charAt(0)] : null; })
        .map(function (r) { return { from: r.from, to: r.to, cls: 'edu edu-' + ('幼保小中高大専院'.indexOf(r.k) % 2), text: r.k }; });
      if (segs.length) lanes.push({ name: c.name || '第' + (ci + 1) + '子', segs: segs });
    });
    if (plan.loan.on) {
      var ls = runs(function (i) { return rows[i].loan > 0 ? 'loan' : null; });
      if (ls.length) lanes.push({ name: 'ローン', segs: ls.map(function (r) { return { from: r.from, to: r.to, cls: 'loan', text: '返済 ' + (r.to < n ? '〜' + (y0 + r.to - 1) + '年' : '') }; }) });
    }
    var marks = [];
    rows.forEach(function (r, i) { if (r.event > 0 || r.leave || r.payoff > 0 || (plan.housing.type === 'house' && r.repair > 0) || (plan.stages || []).some(function (s) { return Number(s.year) === r.year; })) marks.push(i); });
    if (marks.length) lanes.push({ name: '出来事', marks: marks });

    var lh = 30, h = lanes.length * lh + 6, body = '';
    lanes.forEach(function (L, li) {
      var y = li * lh + 4;
      var nm = L.name.length > 4 ? L.name.slice(0, 3) + '…' : L.name;
      body += '<text class="lane" x="0" y="' + (y + 16) + '">' + esc(nm) + '<title>' + esc(L.name) + '</title></text>';
      (L.segs || []).forEach(function (s) {
        var x = X(s.from), ww = (s.to - s.from) * step - 1.5;
        body += '<rect class="' + s.cls + '" x="' + x.toFixed(1) + '" y="' + y + '" width="' + Math.max(1, ww).toFixed(1) + '" height="22"/>';
        if (ww > s.text.length * 12.5 + 4) body += '<text class="seg ' + s.cls + '-t" x="' + (x + ww / 2).toFixed(1) + '" y="' + (y + 15.5) + '" text-anchor="middle">' + esc(s.text) + '</text>';
      });
      (L.marks || []).forEach(function (i) {
        var cx = X(i) + step / 2, cy = y + 11;
        body += '<path class="mark" d="M' + cx + ' ' + (cy - 6) + 'l6 6-6 6-6-6z"><title>' + esc(rows[i].year + '年 ' + rows[i].notes.join('、')) + '</title></path>';
      });
    });
    box.innerHTML = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="家族の就労・進学・住宅ローン・出来事の年表">' + body + '</svg>';
  };
})();
