/* 댕동 계산기 — 3.3% 프리랜서 · N잡러 원천징수 환급 계산기
 * 기준: 2026년 귀속 소득(2027년 5월 신고), 소득세법 제55조·제59조의4,
 *       국세청 고시 제2026-14호(2025년 귀속 경비율)
 */
(function () {
  'use strict';

  var D = window.Dang;
  if (!D) return;

  /* ---------- 인적용역(940***) 단순경비율 : 2025년 귀속 국세청 고시 ----------
   * base = 기본율(수입 4천만 원 이하분), over = 초과율(4천만 원 초과분), book = 기준경비율 */
  var INDUSTRIES = [
    { code: '940909', name: 'IT · 컴퓨터프로그래머', base: 64.1, over: 49.7, book: 17.4 },
    { code: '940926', name: '소프트웨어 프리랜서', base: 64.4, over: 50.2, book: 20.9 },
    { code: '940306', name: '1인미디어 · 콘텐츠 창작자', base: 64.1, over: 49.7, book: 12.1 },
    { code: '940100', name: '작가 · 원고료', base: 58.7, over: 42.2, book: 7.2 },
    { code: '940903', name: '학원 · 교습 강사', base: 61.7, over: 46.4, book: 15.4 },
    { code: '940925', name: '방과후 강사', base: 69.3, over: 57.0, book: 19.3 },
    { code: '940600', name: '자문 · 감독 · 지도료 · 고문료', base: 58.4, over: 41.8, book: 7.6 },
    { code: '940301', name: '작곡가', base: 49.7, over: 29.6, book: 5.8 },
    { code: '940302', name: '배우 등', base: 29.0, over: 10.6, book: 5.9 },
    { code: '940304', name: '가수', base: 13.5, over: 4.2, book: 5.7 },
    { code: '940904', name: '직업운동가', base: 54.5, over: 36.3, book: 15.7 },
    { code: '940906', name: '보험설계사', base: 77.6, over: 68.6, book: 28.5 },
    { code: '940927', name: '관광통역안내사', base: 64.1, over: 49.7, book: 17.0 },
    { code: 'custom', name: '직접 입력', base: 60.0, over: 60.0, book: 0 }
  ];

  var SIMPLE_LIMIT = 40000000;   // 인적용역 초과율 적용 기준금액
  var BOOK_LIMIT = 75000000;     // 간편장부 대상 기준(인적용역, 「다」 무리)
  var PREV_YEAR_LIMIT = 36000000; // 단순경비율 판정(직전연도 수입, 인적용역은 「나」 무리)
  var BASIC_DEDUCTION = 1500000;
  var STANDARD_CREDIT_SELF = 70000;   // 근로소득 없는 종합소득자
  var STANDARD_CREDIT_FAITHFUL = 120000; // 성실사업자
  var STANDARD_CREDIT_WORKER = 130000;  // 근로소득자(2026년 귀속부터 13만 원)
  var PENSION_LIMIT = 5000000;  // 노란우산공제 소득공제 한도(연 500만 원)

  var RATES = [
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
    if (!isFinite(base) || base <= 0) return 0;
    for (var i = 0; i < RATES.length; i++) {
      if (base <= RATES[i][0]) {
        return Math.max(0, base * RATES[i][1] - RATES[i][2]);
      }
    }
    return 0;
  }

  /* 근로소득공제 (소득세법 제47조) */
  function wageDeduction(gross) {
    if (gross <= 0) return 0;
    var d;
    if (gross <= 5000000) d = gross * 0.7;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.4;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.min(d, 20000000);
  }

  function initIndustrySelect() {
    var sel = document.getElementById('industry');
    if (!sel) return;
    INDUSTRIES.forEach(function (item) {
      var opt = document.createElement('option');
      opt.value = item.code;
      opt.textContent = item.name + (item.code === 'custom' ? '' : ' (' + item.code + ')');
      sel.appendChild(opt);
    });
    sel.value = '940909';
  }

  function currentIndustry() {
    var sel = document.getElementById('industry');
    var code = sel ? sel.value : '940909';
    for (var i = 0; i < INDUSTRIES.length; i++) {
      if (INDUSTRIES[i].code === code) return INDUSTRIES[i];
    }
    return INDUSTRIES[0];
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function calc() {
    var income = D.value(document.getElementById('income'));           // 연간 수입금액(3.3% 지급액)
    var dependents = D.value(document.getElementById('dependents'));   // 부양가족 수(본인 제외)
    var pension = D.value(document.getElementById('pension'));         // 국민연금 납부액(연)
    var yellow = D.value(document.getElementById('yellow'));           // 노란우산공제(연)
    var grossWage = D.value(document.getElementById('wage'));           // 총급여(모드 B)

    var isWorker = document.getElementById('modeWorker').classList.contains('on');
    if (!isWorker) grossWage = 0;

    var ind = currentIndustry();
    var baseRate, overRate;
    if (ind.code === 'custom') {
      baseRate = D.value(document.getElementById('customRate')) / 100;
      overRate = D.value(document.getElementById('customOverRate')) / 100;
      if (overRate <= 0) overRate = baseRate;
    } else {
      baseRate = ind.base / 100;
      overRate = ind.over / 100;
    }

    /* 1) 필요경비 — 4천만 원까지 기본율, 초과분은 초과율 */
    var expense;
    var usedOver = income > SIMPLE_LIMIT;
    if (usedOver) {
      expense = SIMPLE_LIMIT * baseRate + (income - SIMPLE_LIMIT) * overRate;
    } else {
      expense = income * baseRate;
    }
    var businessIncome = Math.max(0, income - expense);

    /* 2) 근로소득 */
    var wageDed = wageDeduction(grossWage);
    var wageIncome = Math.max(0, grossWage - wageDed);

    /* 3) 종합소득 · 소득공제 */
    var totalIncome = businessIncome + wageIncome;
    var basic = BASIC_DEDUCTION * (1 + Math.max(0, dependents));
    var deduction;
    var credit;
    if (grossWage > 0) {
      /* 근로소득자는 연말정산에서 기본공제·표준세액공제(13만 원)를 이미 적용받은 것으로 봄 */
      deduction = basic;
      credit = STANDARD_CREDIT_WORKER;
    } else {
      deduction = basic + Math.max(0, pension) + Math.min(Math.max(0, yellow), PENSION_LIMIT);
      var stdBox = document.getElementById('standardCredit');
      credit = stdBox && stdBox.checked ? STANDARD_CREDIT_SELF : 0;
      var faithful = document.getElementById('faithful');
      if (credit && faithful && faithful.checked) credit = STANDARD_CREDIT_FAITHFUL;
    }

    /* 4) 세액 */
    var taxBase = Math.max(0, totalIncome - deduction);
    var taxBaseWageOnly = Math.max(0, wageIncome - deduction);
    var taxTotal = incomeTax(taxBase);
    var taxWageOnly = incomeTax(taxBaseWageOnly);

    var dueTotal = Math.max(0, taxTotal - credit);
    var dueWageOnly = Math.max(0, taxWageOnly - credit);
    var dueIncomeTax = Math.round(Math.max(0, dueTotal - dueWageOnly));
    var dueLocalTax = Math.round(dueIncomeTax * 0.1);
    var dueSum = dueIncomeTax + dueLocalTax;

    /* 5) 기납부(3.3%) */
    var withheldIncome = Math.round(income * 0.03);
    var withheldLocal = Math.round(income * 0.003);
    var withheld = withheldIncome + withheldLocal;

    var diff = withheld - dueSum; // + 환급 / - 추가납부

    /* ---------- 표시 ---------- */
    var bigEl = document.getElementById('resultAmount');
    var labelEl = document.getElementById('resultLabel');
    var subEl = document.getElementById('resultSub');

    if (!isFinite(income) || income <= 0) {
      bigEl.textContent = '0원';
      labelEl.textContent = '연간 수입금액을 입력하세요';
      subEl.innerHTML = '3.3%로 정산한 사업소득 금액을 넣으면 예상 환급액이 나옵니다.';
      bigEl.className = 'amount';
    } else if (diff >= 0) {
      bigEl.innerHTML = D.num(diff) + '<small>원</small>';
      labelEl.textContent = '돌려받을 세금 (예상 환급액)';
      subEl.innerHTML = '기납부 3.3% <strong>' + D.won(withheld) + '</strong> − 결정세액 <strong>' + D.won(dueSum) + '</strong>';
      bigEl.className = 'amount refund';
    } else {
      bigEl.innerHTML = D.num(-diff) + '<small>원</small>';
      labelEl.textContent = '더 낼 세금 (추가납부액)';
      subEl.innerHTML = '기납부 3.3% <strong>' + D.won(withheld) + '</strong> < 결정세액 <strong>' + D.won(dueSum) + '</strong>';
      bigEl.className = 'amount due';
    }

    /* 모드별 행 이름 */
    var worker = grossWage > 0;
    setText('lblDeduction', worker ? '소득공제 (본인·부양가족)' : '소득공제');
    setText('lblTaxBase', worker ? '과세표준 (근로+사업 합산)' : '과세표준');
    setText('lblTaxTotal', worker ? '늘어난 산출세액' : '산출세액');
    setText('lblCredit', worker ? '세액공제 (연말정산 반영)' : '세액공제');
    setText('lblDueIncome', worker ? '늘어난 소득세' : '결정 소득세');
    setText('lblDueSum', worker ? '결정세액 합계 (부업분)' : '결정세액 합계');

    /* 상세 — 사업소득 */
    setText('rIncome', D.won(income));
    setText('rExpense', D.won(expense));
    setText('rBusinessIncome', D.won(businessIncome));
    setText('rWage', worker ? D.won(grossWage) : '—');
    setText('rWageIncome', worker ? D.won(wageIncome) : '—');
    setText('rTotalIncome', D.won(totalIncome));
    setText('rDeduction', D.won(deduction));
    setText('rTaxBase', D.won(taxBase));
    setText('rTaxTotal', D.won(worker ? Math.max(0, taxTotal - taxWageOnly) : taxTotal));
    setText('rCredit', worker ? '— (연말정산 반영)' : D.won(credit));
    setText('rDueIncome', D.won(dueIncomeTax));
    setText('rDueLocal', D.won(dueLocalTax));
    setText('rDueSum', D.won(dueSum));
    setText('rWithheld', D.won(withheld));
    setText('rWithheldIncome', D.won(withheldIncome));
    setText('rWithheldLocal', D.won(withheldLocal));
    setText('rDiff', (diff >= 0 ? '환급 ' : '추납 ') + D.won(Math.abs(diff)));

    /* 계산 과정 패널 */
    setText('pRateLabel', ind.code === 'custom' ? '직접 입력' : ind.code + ' · ' + ind.name);
    setText('pRate', ind.code === 'custom'
      ? (baseRate * 100).toFixed(1).replace(/\.0$/, '') + '%' + (usedOver ? ' / 초과 ' + (overRate * 100).toFixed(1).replace(/\.0$/, '') + '%' : '')
      : ind.base + '%' + (usedOver ? ' / 초과 ' + ind.over + '%' : ''));
    setText('pExpenseBase', D.won(usedOver ? SIMPLE_LIMIT * baseRate : expense));
    setText('pExpenseOver', usedOver ? D.won((income - SIMPLE_LIMIT) * overRate) : '0원');
    setText('pBusinessIncome', D.won(businessIncome));
    setText('pWageDed', worker ? D.won(wageDed) : '—');
    setText('pTaxBase', D.won(taxBase));
    setText('pTaxTotal', D.won(taxTotal));
    setText('pTaxWageOnly', worker ? D.won(taxWageOnly) : '—');
    var creditText;
    if (worker) {
      creditText = '근로자 13만 원 (연말정산에서 이미 적용 → 추가분에서 상쇄)';
    } else if (!credit) {
      creditText = '적용 안 함';
    } else {
      creditText = D.won(credit) + (document.getElementById('faithful') && document.getElementById('faithful').checked ? ' (성실사업자)' : ' (그 밖의 종합소득자)');
    }
    setText('pCreditNote', creditText);

    /* 칩 */
    var effRate = income > 0 ? dueSum / income : 0;
    setText('chipIndustry', ind.code === 'custom' ? '직접 입력 업종' : ind.code);
    setText('chipEffRate', '실효세율 ' + (effRate * 100).toFixed(1) + '%');
    var diffRate = withheld > 0 ? Math.abs(diff) / withheld : 0;
    setText('chipDiff', (diff >= 0 ? '기납부 대비 환급 ' : '기납부 대비 추납 ') + (diffRate * 100).toFixed(0) + '%');

    /* 경고 · 안내 */
    var warn = document.getElementById('warnBox');
    var msgs = [];
    if (income >= BOOK_LIMIT) {
      msgs.push('<strong>수입 ' + (income >= 100000000 ? (Math.round(income / 1000000) / 100) + '억 원' : D.manwon(income)) + ' — 간편장부 기준(7,500만 원)을 넘습니다.</strong> 이 규모부터는 장부를 갖추고 실제 경비를 증빙하는 쪽이 대개 유리합니다. 단순경비율 계산 결과는 참고값으로만 보세요.');
    } else if (income > PREV_YEAR_LIMIT) {
      msgs.push('직전 연도 수입이 3,600만 원을 넘었다면 올해는 단순경비율 대상이 아닐 수 있습니다. 그 경우 기준경비율(이 업종 ' + (ind.code === 'custom' ? '직접 확인' : ind.book + '%') + ')로 소득금액이 커져 추가납부가 될 수 있습니다.');
    }
    if (usedOver) {
      msgs.push('수입 4,000만 원 초과분에는 초과율을 적용했습니다(인적용역 고시 제4조).');
    }
    if (income > 0 && taxBase === 0) {
      msgs.push('과세표준이 0원이라 결정세액이 없습니다. 원천징수한 3.3%를 전액 돌려받는 계산입니다.');
    }
    if (diff < 0 && grossWage > 0) {
      msgs.push('직장 소득과 합산되면서 누진세율 구간이 올라가 추가납부가 생겼습니다. 부업 소득이 클수록 이 효과가 커집니다.');
    }
    if (msgs.length) {
      warn.innerHTML = msgs.map(function (m) { return '<p>' + m + '</p>'; }).join('');
      warn.hidden = false;
    } else {
      warn.hidden = true;
      warn.innerHTML = '';
    }

    /* 업종 직접 입력 필드 표시 */
    var customRow = document.getElementById('customRateRow');
    if (customRow) customRow.hidden = ind.code !== 'custom';
    var faithfulRow = document.getElementById('faithfulRow');
    if (faithfulRow) faithfulRow.hidden = grossWage > 0;
  }

  function bindMode() {
    var tabA = document.getElementById('modeSolo');
    var tabB = document.getElementById('modeWorker');
    var wageField = document.getElementById('wageField');
    var selfFields = document.getElementById('selfFields');
    var wageHint = document.getElementById('wageHint');

    function apply() {
      var worker = tabB.classList.contains('on');
      if (wageField) wageField.hidden = !worker;
      if (selfFields) selfFields.hidden = worker;
      if (wageHint) wageHint.hidden = !worker;
    }
    tabA.addEventListener('click', function () {
      tabA.classList.add('on'); tabB.classList.remove('on');
      tabA.setAttribute('aria-selected', 'true'); tabB.setAttribute('aria-selected', 'false');
      apply(); calc();
    });
    tabB.addEventListener('click', function () {
      tabB.classList.add('on'); tabA.classList.remove('on');
      tabB.setAttribute('aria-selected', 'true'); tabA.setAttribute('aria-selected', 'false');
      apply(); calc();
    });
    apply();
  }

  document.addEventListener('DOMContentLoaded', function () {
    initIndustrySelect();
    D.bindCommaInputs();
    bindMode();
    var sel = document.getElementById('industry');
    if (sel) sel.addEventListener('change', calc);
    D.autoCalc(calc);
  });
})();
