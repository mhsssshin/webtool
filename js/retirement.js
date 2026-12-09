/* 댕동 계산기 — 퇴직금 · 실업급여 */
(function () {
  'use strict';

  var D = window.Dang;
  if (!D) return;

  var DAY = 86400000;

  function parseDate(value) {
    if (!value) return null;
    var p = String(value).split('-');
    if (p.length !== 3) return null;
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return isNaN(d.getTime()) ? null : d;
  }

  function daysBetween(a, b) {
    return Math.round((b.getTime() - a.getTime()) / DAY);
  }

  function addMonths(date, n) {
    var d = new Date(date.getTime());
    var day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return d;
  }

  function addDays(date, n) {
    return new Date(date.getTime() + n * DAY);
  }

  function fmtDate(d) {
    if (!d) return '-';
    return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
  }

  function floor10(n) {
    if (!isFinite(n) || n <= 0) return 0;
    return Math.floor(n / 10) * 10;
  }

  /* ---------- 소득세 기본세율 ---------- */
  var BRACKETS = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 1260000],
    [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000],
    [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000],
    [Infinity, 0.45, 65940000]
  ];

  function incomeTax(base) {
    if (base <= 0) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i][0]) {
        return Math.max(0, base * BRACKETS[i][1] - BRACKETS[i][2]);
      }
    }
    return 0;
  }

  /* ---------- 근속연수 (1년 미만 올림) ---------- */
  function serviceYears(start, end) {
    if (!start || !end || end <= start) return 1;
    var months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
    if (end.getDate() < start.getDate()) months -= 1;
    if (months < 0) months = 0;
    var anchor = addMonths(start, months);
    if (daysBetween(anchor, end) > 0) months += 1;
    if (months < 1) months = 1;
    return Math.ceil(months / 12);
  }

  function yearsDeduction(years) {
    if (years <= 5) return 1000000 * years;
    if (years <= 10) return 5000000 + 2000000 * (years - 5);
    if (years <= 20) return 15000000 + 2500000 * (years - 10);
    return 40000000 + 3000000 * (years - 20);
  }

  function convertedDeduction(converted) {
    var man = 10000;
    if (converted <= 800 * man) return converted;
    if (converted <= 7000 * man) return 800 * man + (converted - 800 * man) * 0.6;
    if (converted <= 10000 * man) return 4520 * man + (converted - 7000 * man) * 0.55;
    if (converted <= 30000 * man) return 6170 * man + (converted - 10000 * man) * 0.45;
    return 15170 * man + (converted - 30000 * man) * 0.35;
  }

  /* ================= 퇴직금 ================= */
  function calcSeverance() {
    var hire = parseDate(document.getElementById('hireDate').value);
    var last = parseDate(document.getElementById('lastDate').value);
    var monthly = D.value(document.getElementById('basePay')) + D.value(document.getElementById('allowance'));
    var bonus = D.value(document.getElementById('bonusYear'));
    var leave = D.value(document.getElementById('leaveYear'));

    if (!hire || !last || last <= hire) {
      ['sevNet', 'sevGross', 'sevTaxTotal'].forEach(function (id) {
        document.getElementById(id).innerHTML = '0<small>원</small>';
      });
      document.getElementById('sevGross').textContent = '0원';
      document.getElementById('sevTaxTotal').textContent = '0원';
      document.getElementById('rowDays').textContent = '날짜를 확인하세요';
      return;
    }

    var quit = addDays(last, 1);           // 퇴직일 = 마지막 근무일 다음 날
    var start3 = addMonths(quit, -3);      // 평균임금 산정 3개월
    var totalDays = Math.max(1, daysBetween(start3, quit));
    var workDays = daysBetween(hire, last) + 1;

    var wageTotal = monthly * 3 + bonus * 3 / 12 + leave * 3 / 12;
    var avg = wageTotal / totalDays;
    var gross = Math.round(avg * 30 * workDays / 365);

    var years = serviceYears(hire, quit);
    var yd = yearsDeduction(years);
    var converted = Math.max(0, (gross - yd) * 12 / years);
    var cd = Math.min(converted, convertedDeduction(converted));
    var taxBase = Math.max(0, converted - cd);
    var convertedTax = incomeTax(taxBase);
    var incomeTaxAmt = floor10(convertedTax / 12 * years);
    if (incomeTaxAmt < 1000) incomeTaxAmt = 0;   // 소득세법 제86조
    var localTax = floor10(incomeTaxAmt * 0.1);
    var taxTotal = incomeTaxAmt + localTax;
    var net = Math.max(0, gross - taxTotal);

    document.getElementById('sevNet').innerHTML = D.num(net) + '<small>원</small>';
    document.getElementById('sevGross').textContent = D.won(gross);
    document.getElementById('sevTaxTotal').textContent = D.won(taxTotal);

    document.getElementById('rowDays').textContent = D.num(workDays) + '일';
    document.getElementById('rowAvg').textContent = D.won(Math.round(avg));
    document.getElementById('rowGross').textContent = D.won(gross);
    document.getElementById('rowIncomeTax').textContent = D.won(incomeTaxAmt);
    document.getElementById('rowLocalTax').textContent = D.won(localTax);
    document.getElementById('rowTotalTax').textContent = D.won(taxTotal);

    document.getElementById('dYears').textContent = years + '년';
    document.getElementById('dYearsDeduct').textContent = D.won(yd);
    document.getElementById('dConverted').textContent = D.won(Math.round(converted));
    document.getElementById('dConvertedDeduct').textContent = D.won(Math.round(cd));
    document.getElementById('dTaxBase').textContent = D.won(Math.round(taxBase));
    document.getElementById('dComputed').textContent = D.won(incomeTaxAmt);

    document.getElementById('chipYears').textContent = '근속 ' + years + '년 · 재직 ' + D.num(workDays) + '일';
    document.getElementById('chipRate').textContent = '실효세율 ' + (gross > 0 ? (taxTotal / gross * 100).toFixed(2) : '0') + '%';
    document.getElementById('chipIpr').textContent = net > 0 ? 'IRP 이전 시 세금 이연' : '퇴직금 없음';
  }

  /* ================= 실업급여 ================= */
  var CAPS = {
    2024: { cap: 66000, floor: 63104 },
    2025: { cap: 66000, floor: 64192 },
    2026: { cap: 68100, floor: 66048 }
  };

  function benefitDays(ageGroup, insuredYears) {
    var t = [
      { min: 0, u30: 120, mid: 120, old: 120 },
      { min: 1, u30: 150, mid: 150, old: 180 },
      { min: 3, u30: 180, mid: 180, old: 210 },
      { min: 5, u30: 210, mid: 210, old: 240 },
      { min: 10, u30: 240, mid: 240, old: 270 }
    ];
    var row = t[0];
    for (var i = 0; i < t.length; i++) {
      if (insuredYears >= t[i].min) row = t[i];
    }
    return ageGroup === '50' ? row.old : (ageGroup === 'u30' ? row.u30 : row.mid);
  }

  function calcUnemployment() {
    var quit = parseDate(document.getElementById('quitDate').value);
    var monthly = D.value(document.getElementById('avgMonthly'));
    var hours = Math.min(12, Math.max(1, D.parseInt(document.getElementById('hourly').value) || 8));
    var ageGroup = document.getElementById('ageGroup').value;
    var insured = Math.max(0, D.parseInt(document.getElementById('insuredYears').value) || 0);

    var year = quit ? quit.getFullYear() : 2026;
    var bounds = CAPS[year] || CAPS[2026];

    var base = monthly * 12 / 365;
    var sixty = base * 0.6;
    var ratio = hours / 8;
    var cap = bounds.cap * ratio;
    var floor = bounds.floor * ratio;

    var day = Math.min(Math.max(sixty, floor), cap);
    if (!isFinite(day) || day < 0) day = 0;
    day = Math.floor(day);

    var days = benefitDays(ageGroup, insured);
    var total = day * days;

    document.getElementById('unDay').innerHTML = D.num(day) + '<small>원</small>';
    document.getElementById('unTotal').textContent = D.won(total);
    document.getElementById('unDays').textContent = days + '일';

    document.getElementById('uBase').textContent = D.won(Math.round(base));
    document.getElementById('uSixty').textContent = D.won(Math.round(sixty));
    document.getElementById('uCap').textContent = D.won(Math.round(cap));
    document.getElementById('uFloor').textContent = D.won(Math.round(floor));
    document.getElementById('uMonthly').textContent = D.won(day * 30);

    document.getElementById('uChipRate').textContent = '평균임금의 ' + (base > 0 ? (day / base * 100).toFixed(1) : '0') + '%';
    document.getElementById('uChipCap').textContent = sixty >= cap ? '상한액 적용' : (sixty <= floor ? '하한액 보장' : '60% 그대로 적용');

    document.getElementById('uQuit').textContent = fmtDate(quit);
    document.getElementById('uDeadline').textContent = quit ? fmtDate(addDays(addMonths(quit, 12), -1)) : '-';
    document.getElementById('uDays2').textContent = days + '일';
    document.getElementById('uTotal2').textContent = D.won(total);
  }

  /* ---------- 탭 ---------- */
  var tabS = document.getElementById('tabSeverance');
  var tabU = document.getElementById('tabUnemp');
  var paneS = document.getElementById('paneSeverance');
  var paneU = document.getElementById('paneUnemp');

  function selectTab(which) {
    var s = which === 'sev';
    tabS.classList.toggle('on', s);
    tabU.classList.toggle('on', !s);
    tabS.setAttribute('aria-selected', s ? 'true' : 'false');
    tabU.setAttribute('aria-selected', s ? 'false' : 'true');
    paneS.hidden = !s;
    paneU.hidden = s;
  }

  tabS.addEventListener('click', function () { selectTab('sev'); });
  tabU.addEventListener('click', function () { selectTab('unemp'); });

  /* ---------- 실행 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    D.bindCommaInputs(document);
    D.autoCalc(calcSeverance);
    D.autoCalc(calcUnemployment);
  });
})();
