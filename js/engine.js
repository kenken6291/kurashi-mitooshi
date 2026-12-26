/* =========================================================
 * engine.js … 計算だけを行う部品（画面やGASには依存しない）
 * 入力の金額は「万円」、住宅ローンの内部計算は「円」
 * ======================================================= */
(function (root) {
  'use strict';

  var MAN = 10000;

  function num(v, d) {
    if (v === '' || v === null || v === undefined) return d || 0;
    var n = Number(v);
    return isFinite(n) ? n : (d || 0);
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- 教育費の単価（万円／年）----------
   * 幼稚園〜高校：文部科学省「令和7年度 子供の学習費調査」(2026年12月公表)
   *   school = 学習費総額 − 学校外活動費、 outside = 学校外活動費（塾・習い事）
   * 大学：国立は省令の標準額。私立は「令和7年度入学者に係る学生納付金等調査」の
   *   初年度総計を、入学料のおおよその額と毎年の額に分けた目安
   * 保育料・専門学校・大学院・仕送りは、編集前提の仮の値 */
  var DEFAULT_COSTS = {
    nursery:      { label: '保育園など（0〜2歳）', school: 30,  outside: 0 },
    kinder_pub:   { label: '幼稚園・公立',         school: 9.2, outside: 9.7 },
    kinder_pri:   { label: '幼稚園・私立',         school: 21.4, outside: 18.4 },
    elem_pub:     { label: '小学校・公立',         school: 10.6, outside: 28.0 },
    elem_pri:     { label: '小学校・私立',         school: 117.9, outside: 86.1 },
    junior_pub:   { label: '中学校・公立',         school: 19.4, outside: 37.0 },
    junior_pri:   { label: '中学校・私立',         school: 125.7, outside: 55.7 },
    high_pub:     { label: '高校・公立',           school: 34.5, outside: 25.1 },
    high_pri:     { label: '高校・私立',           school: 84.0, outside: 37.0 },
    univ_nat:     { label: '大学・国公立',         school: 53.6, entry: 28.2, years: 4 },
    univ_pri_hum: { label: '大学・私立文系',       school: 108, entry: 22, years: 4 },
    univ_pri_sci: { label: '大学・私立理系',       school: 148, entry: 24, years: 4 },
    univ_pri_med: { label: '大学・私立医歯系',     school: 513, entry: 108, years: 6 },
    univ_nat_med: { label: '大学・国公立医歯薬',   school: 53.6, entry: 28.2, years: 6 },
    vocational:   { label: '専門学校',             school: 110, entry: 18, years: 2 },
    grad:         { label: '大学院（2年）',        school: 80, entry: 25, years: 2 }
  };

  /* ---------- 既定のプラン ---------- */
  function defaultPerson(label, age) {
    return {
      label: label, age: age,
      salary: 600, netRate: '',            // netRate 空欄＝自動の目安
      raise: 1.5, raiseEndAge: 55,
      yakuteiOn: true, yakuteiAge: 55, yakuteiCut: 20,
      retireAge: 60, retirementPay: 1500,
      rehireOn: true, rehireCut: 40, rehireEndAge: 65,
      pensionStartAge: 65, pensionAnnual: 180,
      corpPension: 0, corpStartAge: 65, corpYears: 10,
      jobs: []                             // 途中からの働き方（パート、転職、離職など）
    };
  }
  function defaultJob(kind, plan) {
    var hasChild = plan.children.length > 0;
    return {
      name: kind === 'gap' ? '仕事をしていない' : 'パート', mode: hasChild && kind !== 'gap' ? 'child' : 'year',
      child: 0, stage: 'high', year: Math.round(num(plan.basic.startYear)) + 1,
      salary: kind === 'gap' ? 0 : 100, raise: 0, endAge: kind === 'gap' ? 99 : 65,
      keep: false,                         // true＝それまでの仕事も続ける（副業など）
      dependent: kind !== 'gap'            // 扶養の範囲内（税・社会保険料をほぼ引かない）
    };
  }
  function defaultChild(name, birthYear) {
    return {
      name: name, birthYear: birthYear, birthMonth: 4,
      nursery: false, kinder: 'kinder_pub', elem: 'elem_pub', junior: 'junior_pub',
      high: 'high_pub', univ: 'univ_pri_hum', grad: false,
      outside: 'average',                  // none / half / average / heavy
      lessonMonthly: 0, lessonFrom: 6, lessonTo: 12,
      away: false, awayAnnual: 100,
      livingMonthly: 4,                    // この子の分の生活費（万円/月）。独立すると家計から減る
      leaveMode: 'school', leaveYear: birthYear + 23   // school＝最後の学校を出た年 / year＝年を指定 / none＝同居を続ける
    };
  }
  function defaultPlan(year) {
    var y = year || new Date().getFullYear();
    var spouse = defaultPerson('配偶者', 38);
    spouse.salary = 250; spouse.retirementPay = 300; spouse.pensionAnnual = 100;
    spouse.yakuteiOn = false;
    return {
      schema: 1,
      title: 'わが家のみとおし',
      basic: { startYear: y, endAge: 90, savings: 1000, returnRate: 0.5, returnSteps: [], inflation: 1.0,   // returnSteps：利回りが変わる年 {year, rate}
              
               livingMonthly: 24, retiredLivingRate: 80 },
      self: defaultPerson('本人', 40),
      spouseOn: true,
      spouse: spouse,
      loan: {
        on: true, principal: 3500, years: 35, startYear: y, method: 'level',
        adopt: 'variable', adoptScenario: 1,
        fixedRate: 2.5, variableRate: 1.0, rule5: true,
        scenarios: [
          { name: '金利が変わらない', rise: 0,    every: 5, max: 1.0 },
          { name: 'ゆるやかに上昇',   rise: 0.25, every: 3, max: 2.5 },
          { name: '大きく上昇',       rise: 0.5,  every: 3, max: 4.0 }
        ],
        prepay: [],
        payoffMode: 'none', payoffYear: y + 20,   // 残金の一括返済： none / retire＝本人の定年の年 / year＝年を指定
        deduction: 0, deductionYears: 0
      },
      children: [defaultChild('第1子', y - 6)],
      costs: clone(DEFAULT_COSTS),
      housing: {
        type: 'condo', taxAnnual: 12, managementMonthly: 1.2,
        reserveMonthly: 1.2, reserveEvery: 5, reserveRise: 25, reserveMax: 3.5,
        lumpSums: [],
        items: [
          { name: '外壁・屋根の塗装', cost: 150, cycle: 12, next: y + 12 },
          { name: '給湯器の交換',     cost: 35,  cycle: 13, next: y + 13 },
          { name: '水まわりの更新',   cost: 200, cycle: 20, next: y + 20 },
          { name: '防蟻処理',         cost: 15,  cycle: 5,  next: y + 5 }
        ]
      },
      events: [
        { year: y + 3, name: '車の買い替え', amount: 200, type: 'expense', every: 8, until: y + 35, source: 'manual' }
      ],
      stages: [],
      memo: ''
    };
  }

  /* 保存データの欠けを既定値で補う（将来の項目追加にも対応） */
  function normalize(p) {
    var y = p && p.basic && num(p.basic.startYear) || new Date().getFullYear();
    var d = defaultPlan(y);
    function fill(dst, src) {
      var out = Array.isArray(dst) ? [] : {};
      if (src === undefined || src === null) return clone(dst);
      if (Array.isArray(dst)) return Array.isArray(src) ? clone(src) : clone(dst);
      if (typeof dst !== 'object') return typeof src === 'object' ? dst : src;
      Object.keys(dst).forEach(function (k) { out[k] = fill(dst[k], src[k]); });
      return out;
    }
    var r = fill(d, p || {});
    r.children = r.children.slice(0, 8).map(function (c) { 
      var d2 = defaultChild('', num(c.birthYear, y));
      if (c.livingMonthly === undefined) d2.livingMonthly = 0;     // 以前の保存データは、入力するまで結果を変えない
      return Object.assign(d2, c);
    });
    ['self', 'spouse'].forEach(function (k) { r[k].jobs = r[k].jobs.slice(0, 10).map(function (j) { return Object.assign(defaultJob('job', r), j); }); });
    r.loan.scenarios = r.loan.scenarios.slice(0, 5);
    if (!r.loan.scenarios.length) r.loan.scenarios = clone(d.loan.scenarios);
    r.basic.startYear = clamp(Math.round(num(r.basic.startYear, y)), 1980, 2100);
    r.basic.endAge = clamp(Math.round(num(r.basic.endAge, 90)), 50, 110);
    return r;
  }

  /* ---------- 手取りの目安 ---------- */
  function autoNetRate(gross) {
    var t = [[0, 0.85], [200, 0.82], [300, 0.80], [500, 0.78], [700, 0.755], [1000, 0.725], [1500, 0.67], [2000, 0.625], [3000, 0.57]];
    if (gross >= 3000) return 0.55;
    for (var i = 1; i < t.length; i++) {
      if (gross <= t[i][0]) {
        var a = t[i - 1], b = t[i];
        return a[1] + (b[1] - a[1]) * (gross - a[0]) / (b[0] - a[0]);
      }
    }
    return 0.55;
  }
  function pensionNetRate(gross) { return gross <= 150 ? 0.95 : gross <= 250 ? 0.91 : gross <= 400 ? 0.88 : 0.85; }

  /* 年金の繰上げ（−0.4%/月）・繰下げ（＋0.7%/月）。65歳受給額に掛ける率 */
  function pensionFactor(startAge) {
    var a = clamp(num(startAge, 65), 60, 75);
    return a < 65 ? 1 - (65 - a) * 12 * 0.004 : 1 + (a - 65) * 12 * 0.007;
  }

  /* ---------- 途中からの働き方 ----------
   * 子どもの進学に連動する開始年を西暦に直し、始まる順に並べる */
  var STAGE_AT = { kinder: -3, elem: 0, junior: 6, high: 9, univ: 12 };
  function jobStart(job, plan) {
    if (job.mode !== 'child') return Math.round(num(job.year)) || null;
    var c = plan.children[Math.round(num(job.child))];
    return c && STAGE_AT[job.stage] !== undefined ? schoolEntryYear(c) + STAGE_AT[job.stage] : null;
  }
  function jobPlan(p, plan) {
    var y0 = plan.basic.startYear, birth = y0 - num(p.age);
    return (p.jobs || []).map(function (j) {
      var from = jobStart(j, plan);
      return { job: j, from: from, to: birth + num(j.endAge, 99) - 1 };          // to = 働く最後の年
    }).filter(function (x) { return x.from !== null; }).sort(function (a, b) { return a.from - b.from; });
  }

  /* ---------- 1人分の年間収入（万円・手取り） ---------- */
  function personIncome(p, offset, plan) {
    var age0 = num(p.age), age = age0 + offset;
    var retireAge = num(p.retireAge, 60);
    var y0 = plan ? plan.basic.startYear : 0, year = y0 + offset, jobs = plan ? jobPlan(p, plan) : [];
    var changed = jobs.filter(function (x) { return !x.job.keep; });
    var leave = changed.length ? changed[0].from : Infinity;                       // 元の仕事を離れる年
    // 現役の年収（昇給 → 役職定年）
    function working(a) {
      var last = num(p.raiseEndAge, 99);
      if (p.yakuteiOn) last = Math.min(last, num(p.yakuteiAge, 55));
      var n = Math.max(0, Math.min(a, last) - age0);
      var s = num(p.salary) * Math.pow(1 + num(p.raise) / 100, n);
      // すでに役職定年後の人は、入力した年収が下落後の額なので二重に下げない
      if (p.yakuteiOn && a >= num(p.yakuteiAge) && age0 < num(p.yakuteiAge)) s *= 1 - num(p.yakuteiCut) / 100;
      return s;
    }
    var gross = 0, phase = 'none';
    if (age < retireAge) { gross = working(age); phase = p.yakuteiOn && age >= num(p.yakuteiAge) ? 'yakutei' : 'work'; }
    else if (p.rehireOn && age < num(p.rehireEndAge)) {
      // すでに再雇用中の人は、入力した年収がそのまま現在の額
      gross = age0 >= retireAge ? num(p.salary) : working(retireAge - 1) * (1 - num(p.rehireCut) / 100);
      phase = 'rehire';
    }
    if (year >= leave) { gross = 0; phase = 'none'; }
    if (gross <= 0) phase = 'none';
    var rate = num(p.netRate) > 0 ? num(p.netRate) / 100 : autoNetRate(gross), net = gross * rate;
    // 切り替わる働き方は一番新しいもの1つ、副業などは重ねて足す
    var now = changed.filter(function (x) { return x.from <= year; }).slice(-1).concat(jobs.filter(function (x) { return x.job.keep && x.from <= year; }));
    var jobName = '', started = '';
    now.forEach(function (x) {
      if (x.from === year && offset > 0) started = x.job.name;
      if (year > x.to) return;
      var g = num(x.job.salary) * Math.pow(1 + num(x.job.raise) / 100, year - x.from);
      if (g <= 0) return;
      gross += g; net += g * (x.job.dependent ? 0.98 : autoNetRate(g));
      if (phase === 'none') { phase = 'job'; jobName = x.job.name; }
    });
    // 退職金は定年の年。先に仕事を変えたときは、その年に受け取る
    var main = num(p.salary) > 0 && age0 < retireAge && leave > y0;
    var payAge = Math.min(retireAge, leave - y0 + age0);
    var pensionG = age >= clamp(num(p.pensionStartAge, 65), 60, 75) ? num(p.pensionAnnual) * pensionFactor(p.pensionStartAge) : 0;
    var corpG = age >= num(p.corpStartAge, 65) && age < num(p.corpStartAge, 65) + num(p.corpYears) ? num(p.corpPension) : 0;
    var pr = pensionNetRate(pensionG + corpG);
    if (phase === 'none' && pensionG > 0) phase = 'pension';
    return {
      age: age, phase: phase, gross: gross, salary: net, jobName: jobName, started: started,
      retirement: main && age === payAge ? num(p.retirementPay) : 0,
      retired: main && age === retireAge && leave - y0 + age0 >= retireAge,
      pension: pensionG * pr, corp: corpG * pr
    };
  }

  /* ---------- 住宅ローン（月単位・円） ----------
   * opt: { rateAt(yearIndex) → 年利%, rule5: 5年・125%ルール } */
  function levelPayment(balance, r, n) {
    if (n <= 0) return balance;
    if (r === 0) return balance / n;
    return balance * r / (1 - Math.pow(1 + r, -n));
  }
  function remainingMonths(balance, r, pay, cap) {
    if (balance <= 0) return 0;
    if (r === 0) return Math.min(cap, Math.ceil(balance / pay - 1e-9));
    var x = 1 - balance * r / pay;
    if (x <= 0) return cap;
    return Math.min(cap, Math.ceil(-Math.log(x) / Math.log(1 + r) - 1e-9));
  }

  function loanSchedule(loan, opt) {
    var B = Math.max(0, num(loan.principal)) * MAN;
    var N = clamp(Math.round(num(loan.years) * 12), 0, 600);
    var y0 = Math.round(num(loan.startYear));
    var out = { years: [], totalPaid: 0, totalInterest: 0, firstMonthly: 0, maxMonthly: 0, finalLump: 0, endMonth: 0, unpaidMax: 0 };
    if (!loan.on || B <= 0 || N <= 0) return out;
    var equal = loan.method === 'principal';
    var end = N, pay = 0, principalPart = B / N, unpaid = 0, prevRate = null, months = 0;

    for (var yi = 0; yi * 12 < N && (B > 0.5 || unpaid > 0.5); yi++) {
      var rate = Math.max(0, opt.rateAt(yi)), r = rate / 1200;
      var rec = { year: y0 + yi, rate: rate, paid: 0, interest: 0, prepay: 0, payoff: 0, balance: 0, monthly: 0 };
      for (var m = 0; m < 12; m++) {
        var t = yi * 12 + m;
        if (t >= end || (B <= 0.5 && unpaid <= 0.5)) break;
        if (!equal) {
          if (t === 0) pay = levelPayment(B, r, end);
          else if (m === 0) {
            if (opt.rule5) {
              if (yi % 5 === 0) pay = Math.min(levelPayment(B + unpaid, r, end - t), pay * 1.25);
            } else if (rate !== prevRate) pay = levelPayment(B, r, end - t);
          }
        }
        var interest = B * r, p;
        if (t === end - 1) {                       // 最終回：残りを全額
          p = B + interest + unpaid;
          var normal = equal ? principalPart + interest : pay;
          if (p > normal * 1.02 + 100) out.finalLump = p - normal;
          B = 0; unpaid = 0;
        } else if (equal) {
          var pp = Math.min(B, principalPart); p = pp + interest; B -= pp;
        } else {
          p = Math.min(pay, B + interest + unpaid);
          var left = p - interest;
          if (left < 0) { unpaid += -left; }        // 未払利息
          else { var u = Math.min(unpaid, left); unpaid -= u; B -= (left - u); }
          out.unpaidMax = Math.max(out.unpaidMax, unpaid);
        }
        rec.paid += p; rec.interest += interest; months = t + 1;
        var shown = t === end - 1 && out.finalLump ? p - out.finalLump : p;
        rec.monthly = Math.max(rec.monthly, shown);
        if (t === 0) out.firstMonthly = p;
        out.maxMonthly = Math.max(out.maxMonthly, shown);
      }
      // 繰上返済（その年の12月末にまとめて実行）
      (loan.prepay || []).forEach(function (q) {
        if (Math.round(num(q.year)) !== rec.year || B <= 0.5) return;
        var a = Math.min(num(q.amount) * MAN, B + unpaid);
        if (a <= 0) return;
        var u2 = Math.min(unpaid, a); unpaid -= u2; B -= a - u2;
        rec.prepay += a;
        if (q.payoff) rec.payoff = a;
        var done = (yi + 1) * 12, rest = end - done;
        if (B <= 0.5 || rest <= 0) return;
        if (q.type === 'payment') {
          if (equal) principalPart = B / rest; else pay = levelPayment(B, r, rest);
        } else {
          end = done + (equal ? Math.min(rest, Math.ceil(B / principalPart - 1e-9)) : remainingMonths(B, r, pay, rest));
        }
      });
      prevRate = rate;
      rec.balance = B + unpaid;
      out.totalPaid += rec.paid + rec.prepay; out.totalInterest += rec.interest;
      out.years.push(rec);
    }
    out.endMonth = months;
    return out;
  }

  function loanOptions(loan) {
    var list = [{ key: 'fixed', name: '固定金利', kind: 'fixed', rateAt: function () { return num(loan.fixedRate); }, rule5: false }];
    (loan.scenarios || []).forEach(function (s, i) {
      list.push({
        key: 'v' + i, name: '変動：' + s.name, kind: 'variable', rule5: !!loan.rule5,
        rateAt: function (yi) {
          var base = num(loan.variableRate), ev = Math.max(1, Math.round(num(s.every, 5)));
          var v = base + num(s.rise) * Math.floor(yi / ev);
          return num(s.rise) >= 0 ? Math.min(v, Math.max(base, num(s.max, 99))) : Math.max(v, 0);
        }
      });
    });
    return list;
  }
  /* 残りをまとめて返す年（その年の12月末に実行） */
  function payoffYear(plan) {
    var L = plan.loan;
    if (L.payoffMode === 'retire') return plan.basic.startYear + Math.round(num(plan.self.retireAge, 60)) - Math.round(num(plan.self.age));
    if (L.payoffMode === 'year') return Math.round(num(L.payoffYear)) || null;
    return null;
  }
  function compareLoans(plan) {
    var py = payoffYear(plan), loan = plan.loan;
    if (py !== null) loan = Object.assign({}, loan, { prepay: (loan.prepay || []).concat([{ year: py, amount: 1e9, type: 'term', payoff: true }]) });
    return loanOptions(plan.loan).map(function (o) {
      return { key: o.key, name: o.name, kind: o.kind, schedule: loanSchedule(loan, o) };
    });
  }
  function adoptedKey(plan) {
    if (plan.loan.adopt === 'fixed') return 'fixed';
    return 'v' + clamp(Math.round(num(plan.loan.adoptScenario)), 0, plan.loan.scenarios.length - 1);
  }

  /* ---------- 教育費（万円／年度） ----------
   * 4月2日〜翌4月1日生まれを同学年とし、小学校入学年度を基準に数える */
  function schoolEntryYear(child) {
    return Math.round(num(child.birthYear)) + (num(child.birthMonth, 4) <= 3 ? 6 : 7);
  }
  var OUTSIDE_RATE = { none: 0, half: 0.5, average: 1, heavy: 1.6 };
  function educationCost(child, year, costs) {
    var g = year - schoolEntryYear(child);         // 0 = 小1
    var c = function (k) { return costs[k] || DEFAULT_COSTS[k] || { school: 0, outside: 0 }; };
    var key = null, stage = '', total = 0, entry = false;
    if (g >= -6 && g <= -4) { if (child.nursery) { key = 'nursery'; stage = '保育園'; } }
    else if (g >= -3 && g <= -1) { if (child.kinder !== 'none') { key = child.kinder; stage = '幼稚園・保育園 ' + (g + 4) + '年目'; } }
    else if (g >= 0 && g <= 5) { key = child.elem; stage = '小' + (g + 1); }
    else if (g >= 6 && g <= 8) { key = child.junior; stage = '中' + (g - 5); }
    else if (g >= 9 && g <= 11) { key = child.high; stage = '高' + (g - 8); }
    else if (g >= 12 && child.univ !== 'none') {
      var u = c(child.univ), n = num(u.years, 4), k = g - 12;
      if (k < n) { key = child.univ; stage = (child.univ === 'vocational' ? '専門' : '大') + (k + 1); entry = k === 0; }
      else if (child.grad && child.univ !== 'vocational' && k - n < num(c('grad').years, 2)) { key = 'grad'; stage = '院' + (k - n + 1); entry = k === n; }
    }
    if (key) {
      var q = c(key);
      total += num(q.school) + num(q.outside) * (OUTSIDE_RATE[child.outside] === undefined ? 1 : OUTSIDE_RATE[child.outside]);
      if (entry) total += num(q.entry);
      if (g >= 12 && child.away) total += num(child.awayAnnual);
    }
    var age = g + 6;                               // その年度の始まりの年齢
    if (num(child.lessonMonthly) > 0 && age >= num(child.lessonFrom) && age <= num(child.lessonTo)) total += num(child.lessonMonthly) * 12;
    return { cost: total, stage: stage, first: (g === 0 || g === 6 || g === 9 || (entry && key !== 'grad')) ? stage : '' };
  }

  /* 独立する年（最後の学校を出た年の4月） */
  function leaveYear(child, costs) {
    if (child.leaveMode === 'none') return null;
    if (child.leaveMode === 'year') return Math.round(num(child.leaveYear)) || null;
    var y = schoolEntryYear(child) + 12;
    if (child.univ !== 'none') {
      y += num((costs[child.univ] || {}).years, 4);
      if (child.grad && child.univ !== 'vocational') y += num((costs.grad || {}).years, 2);
    }
    return y;
  }
  /* 子どもによる生活費の増減（万円/月）。始まりの年にいる子の分は「毎月の生活費」に含まれている */
  function childLiving(child, year, startYear, costs) {
    var m = num(child.livingMonthly), born = Math.round(num(child.birthYear)), out = leaveYear(child, costs);
    var here = year >= born && (out === null || year < out), counted = born <= startYear && (out === null || out > startYear);
    return (here ? m : 0) - (counted ? m : 0);
  }

  /* ---------- 修繕費（万円／年） ---------- */
  function repairCost(h, year, startYear, infl) {
    var total = 0, notes = [];
    if (h.type === 'condo') {
      var ev = Math.max(1, Math.round(num(h.reserveEvery, 5)));
      var m = num(h.reserveMonthly) * Math.pow(1 + num(h.reserveRise) / 100, Math.floor((year - startYear) / ev));
      if (num(h.reserveMax) > 0) m = Math.min(m, Math.max(num(h.reserveMax), num(h.reserveMonthly)));
      total += m * 12;
      (h.lumpSums || []).forEach(function (l) { if (Math.round(num(l.year)) === year) { total += num(l.amount); notes.push('修繕一時金'); } });
    } else if (h.type === 'house') {
      (h.items || []).forEach(function (it) {
        var d = year - Math.round(num(it.next)), cy = Math.round(num(it.cycle));
        if (d === 0 || (d > 0 && cy > 0 && d % cy === 0)) { total += num(it.cost) * infl; notes.push(it.name); }
      });
    }
    return { cost: total, notes: notes };
  }

  /* その年の利回り（%）。変わる年の指定があれば、一番新しいものを使う */
  function returnRateAt(basic, year) {
    var best = null;
    (basic.returnSteps || []).forEach(function (s) {
      var y = Math.round(num(s.year));
      if (y && y <= year && (!best || y >= best.year)) best = { year: y, rate: num(s.rate) };
    });
    return best ? best.rate : num(basic.returnRate);
  }

  /* ---------- 統合シミュレーション ---------- */
  function simulate(plan, loanKey, cached) {
    var b = plan.basic, y0 = b.startYear, key = loanKey || adoptedKey(plan);
    var loans = cached || compareLoans(plan);
    var sel = loans.filter(function (l) { return l.key === key; })[0] || loans[0];
    var byYear = {};
    sel.schedule.years.forEach(function (r) { byYear[r.year] = r; });
    var n = Math.max(1, b.endAge - Math.round(num(plan.self.age)) + 1);
    var asset = num(b.savings), rows = [];

    for (var i = 0; i < n; i++) {
      var year = y0 + i, infl = Math.pow(1 + num(b.inflation) / 100, i);
      var a = personIncome(plan.self, i, plan), s = plan.spouseOn ? personIncome(plan.spouse, i, plan) : null;
      var notes = [];
      function phaseNote(p, now, who) {
        if (now.age === num(p.yakuteiAge) && p.yakuteiOn && now.phase === 'yakutei' && i > 0 && num(p.yakuteiAge) < num(p.retireAge)) notes.push(who + ' 役職定年');
        if (now.started) notes.push(who + ' ' + now.started);
        if (now.retired && i > 0) notes.push(who + ' 定年' + (now.phase === 'rehire' ? '・再雇用' : ''));
        if (now.age === clamp(num(p.pensionStartAge, 65), 60, 75) && num(p.pensionAnnual) > 0) notes.push(who + ' 年金開始');
      }
      phaseNote(plan.self, a, plan.self.label || '本人');
      if (s) phaseNote(plan.spouse, s, plan.spouse.label || '配偶者');

      var row = { year: year, age: a.age, spouseAge: s ? s.age : null, phase: a.phase };
      row.salary = a.salary + (s ? s.salary : 0);
      row.retirement = a.retirement + (s ? s.retirement : 0);
      row.pension = a.pension + a.corp + (s ? s.pension + s.corp : 0);

      var ln = byYear[year];
      row.loan = ln ? (ln.paid + ln.prepay) / MAN : 0;
      row.loanMonthly = ln ? ln.monthly / MAN : 0;
      row.loanBalance = ln ? ln.balance / MAN : 0;
      row.rate = ln ? ln.rate : null;
      if (ln && ln.prepay - ln.payoff > 0.5) notes.push('繰上返済');
      if (ln && ln.payoff > 0) notes.push('住宅ローン一括返済');
      row.payoff = ln ? ln.payoff / MAN : 0;
      var ld = year - Math.round(num(plan.loan.startYear));
      row.other = plan.loan.on && ld >= 0 && ld < num(plan.loan.deductionYears) && row.loanBalance > 0 ? num(plan.loan.deduction) : 0;

      row.education = 0; row.stages = []; row.leave = false;
      var kids = 0;
      plan.children.forEach(function (c) {
        var e = educationCost(c, year, plan.costs);
        row.education += e.cost * infl;
        if (e.stage) row.stages.push((c.name || '子') + ' ' + e.stage);
        if (e.first) notes.push((c.name || '子') + ' ' + e.first + '入学');
        kids += childLiving(c, year, y0, plan.costs);
        if (i > 0 && year === Math.round(num(c.birthYear))) notes.push((c.name || '子') + ' 誕生');
        if (i > 0 && year === leaveYear(c, plan.costs)) { notes.push((c.name || '子') + ' 独立'); row.leave = true; }
      });

      var rp = repairCost(plan.housing, year, y0, infl);
      row.repair = rp.cost; notes = notes.concat(rp.notes);
      row.housing = num(plan.housing.taxAnnual) + (plan.housing.type === 'condo' ? num(plan.housing.managementMonthly) * 12 * infl : 0);

      var working = a.gross > 0 || (s && s.gross > 0);
      row.living = Math.max(0, num(b.livingMonthly) + kids) * 12 * infl * (working ? 1 : num(b.retiredLivingRate, 100) / 100);

      row.event = 0;
      plan.events.forEach(function (ev) {
        var d = year - Math.round(num(ev.year)), cy = Math.round(num(ev.every));
        var hit = d === 0 || (d > 0 && cy > 0 && d % cy === 0 && year <= num(ev.until, 9999));
        if (!hit) return;
        if (ev.type === 'income') row.other += num(ev.amount); else row.event += num(ev.amount);
        notes.push(ev.name);
      });

      row.income = row.salary + row.retirement + row.pension + row.other;
      row.expense = row.living + row.loan + row.education + row.repair + row.housing + row.event;
      row.net = row.income - row.expense;
      row.returnRate = returnRateAt(b, year);
      row.interest = asset > 0 ? asset * row.returnRate / 100 : 0;      // 前の年末の残高にかかる利子・運用益
      asset = asset + row.interest + row.net;
      row.asset = asset;
      row.notes = notes;
      rows.push(row);
    }
    return { key: sel.key, name: sel.name, rows: rows, summary: summarize(plan, rows) };
  }

  function summarize(plan, rows) {
    var min = rows[0], peak = rows[0], short = null, sum = { education: 0, repair: 0, loan: 0, living: 0, housing: 0, event: 0, income: 0, interest: 0 };
    rows.forEach(function (r) {
      if (r.asset < min.asset) min = r;
      if (r.education > peak.education) peak = r;
      if (short === null && r.asset < 0) short = r;
      Object.keys(sum).forEach(function (k) { sum[k] += r[k]; });
    });
    var ret = rows.filter(function (r) { return r.age === num(plan.self.retireAge); })[0];
    var last = rows[rows.length - 1];
    return {
      endAsset: last.asset, endAge: last.age, minAsset: min.asset, minYear: min.year, minAge: min.age,
      shortYear: short ? short.year : null, shortAge: short ? short.age : null,
      eduPeak: peak.education, eduPeakYear: peak.year,
      balanceAtRetire: ret ? ret.loanBalance : null, totals: sum
    };
  }

  function runAll(plan) {
    var loans = compareLoans(plan);
    var sims = loans.map(function (l) { return simulate(plan, l.key, loans); });
    var key = adoptedKey(plan);
    return { loans: loans, sims: sims, adopted: sims.filter(function (s) { return s.key === key; })[0] || sims[0] };
  }

  root.Engine = {
    DEFAULT_COSTS: DEFAULT_COSTS, num: num, clone: clone, clamp: clamp,
    defaultPlan: defaultPlan, defaultPerson: defaultPerson, defaultChild: defaultChild, defaultJob: defaultJob, jobStart: jobStart, jobPlan: jobPlan, normalize: normalize,
    autoNetRate: autoNetRate, pensionFactor: pensionFactor, personIncome: personIncome,
    loanSchedule: loanSchedule, loanOptions: loanOptions, compareLoans: compareLoans, payoffYear: payoffYear, returnRateAt: returnRateAt, adoptedKey: adoptedKey,
    schoolEntryYear: schoolEntryYear, educationCost: educationCost, leaveYear: leaveYear, childLiving: childLiving, repairCost: repairCost,
    simulate: simulate, runAll: runAll
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Engine;
})(typeof window !== 'undefined' ? window : globalThis);
