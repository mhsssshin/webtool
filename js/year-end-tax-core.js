/* 2026년 귀속 연말정산 환급 계산 엔진
 * 근거: 소득세법 제47조·제50조·제51조의3·제52조·제55조·제59조·제59조의2·제59조의3·제59조의4,
 *       조세특례제한법 제87조·제95조의2·제126조의2 (2026년 귀속 현행)
 * 2027년 1~2월 회사 연말정산 기준. 브라우저 안에서만 계산합니다.
 */
(function (global) {
  'use strict';

  var WON = 1;

  function n(v) {
    if (v === null || v === undefined) return 0;
    var x = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^0-9.-]/g, ''));
    return isFinite(x) ? x : 0;
  }
  function clamp(x, lo, hi) {
    return Math.min(Math.max(x, lo), hi);
  }
  function floorTo(x, unit) {
    return Math.floor(x / unit) * unit;
  }

  /* ---------- 근로소득공제 (소득세법 제47조) ---------- */
  function earnedIncomeDeduction(gross) {
    var d;
    if (gross <= 5000000) d = gross * 0.7;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.4;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.min(d, 20000000);
  }

  /* ---------- 종합소득 기본세율 (소득세법 제55조) ---------- */
  function basicTax(taxBase) {
    if (taxBase <= 0) return 0;
    if (taxBase <= 14000000) return taxBase * 0.06;
    if (taxBase <= 50000000) return 840000 + (taxBase - 14000000) * 0.15;
    if (taxBase <= 88000000) return 6240000 + (taxBase - 50000000) * 0.24;
    if (taxBase <= 150000000) return 15360000 + (taxBase - 88000000) * 0.35;
    if (taxBase <= 300000000) return 37060000 + (taxBase - 150000000) * 0.38;
    if (taxBase <= 500000000) return 94060000 + (taxBase - 300000000) * 0.40;
    if (taxBase <= 1000000000) return 174060000 + (taxBase - 500000000) * 0.42;
    return 384060000 + (taxBase - 1000000000) * 0.45;
  }
  function marginalRate(taxBase) {
    if (taxBase <= 14000000) return 0.06;
    if (taxBase <= 50000000) return 0.15;
    if (taxBase <= 88000000) return 0.24;
    if (taxBase <= 150000000) return 0.35;
    if (taxBase <= 300000000) return 0.38;
    if (taxBase <= 500000000) return 0.40;
    if (taxBase <= 1000000000) return 0.42;
    return 0.45;
  }

  /* ---------- 근로소득세액공제 (소득세법 제59조) ---------- */
  function earnedTaxCredit(computedTax, gross) {
    var credit = computedTax <= 1300000
      ? computedTax * 0.55
      : 715000 + (computedTax - 1300000) * 0.30;
    var cap;
    if (gross <= 33000000) cap = 740000;
    else if (gross <= 70000000) cap = Math.max(660000, 740000 - (gross - 33000000) * 0.008);
    else if (gross <= 120000000) cap = Math.max(500000, 660000 - (gross - 70000000) * 0.5);
    else cap = Math.max(200000, 500000 - (gross - 120000000) * 0.5);
    return Math.min(credit, cap);
  }

  /* ---------- 4대보험료 자동 추정 (2026년 근로자 부담) ---------- */
  var INS = {
    pension: 0.0475,        // 국민연금 9.5% 중 근로자 4.75%
    health: 0.03595,        // 건강보험 7.19% 중 근로자 3.595%
    careOfHealth: 0.1314,   // 장기요양 = 건강보험료 × 13.14%
    employment: 0.009,      // 고용보험(실업급여) 근로자 0.9%
    pensionMin: 410000,
    pensionMax: 6590000,
    healthMin: 10080,
    healthMax: 4591740
  };

  function estimateInsurance(gross) {
    if (gross <= 0) return { pension: 0, health: 0, care: 0, employment: 0 };
    var monthly = gross / 12;
    var pBase = clamp(floorTo(monthly, 1000), INS.pensionMin, INS.pensionMax);
    var pensionM = floorTo(pBase * INS.pension, 10);
    var healthM = clamp(Math.floor(monthly * INS.health), INS.healthMin, INS.healthMax);
    var careM = Math.floor(healthM * INS.careOfHealth);
    var empM = Math.floor(monthly * INS.employment);
    return {
      pension: Math.round(pensionM * 12),
      health: Math.round(healthM * 12),
      care: Math.round(careM * 12),
      employment: Math.round(empM * 12)
    };
  }

  /* ---------- 신용카드 등 소득공제 (조특법 제126조의2) ---------- */
  function cardDeduction(gross, cards, childCount) {
    var G = Math.max(0, n(gross));
    var credit = Math.max(0, n(cards.credit));
    var debit = Math.max(0, n(cards.debit)) + Math.max(0, n(cards.cash));
    var market = Math.max(0, n(cards.market));
    var transit = Math.max(0, n(cards.transit));
    var cultureIn = Math.max(0, n(cards.culture));

    var lowIncome = G <= 70000000;
    var culture = lowIncome ? cultureIn : 0;
    if (!lowIncome) credit += cultureIn; // 7천만 원 초과는 문화체육 우대 없음 → 일반 결제분

    var threshold = G * 0.25;
    var totalSpend = credit + debit + market + transit + culture;

    var base = credit * 0.15 + debit * 0.30 + culture * 0.30 + market * 0.40 + transit * 0.40;

    // 최저사용금액은 공제율이 낮은 결제수단부터 차감
    var rem = threshold;
    var t15 = Math.min(rem, credit); rem -= t15;
    var t30 = Math.min(rem, debit + culture); rem -= t30;
    var t40 = Math.min(rem, market + transit); rem -= t40;
    var thresholdCut = t15 * 0.15 + t30 * 0.30 + t40 * 0.40;

    var raw = Math.max(0, base - thresholdCut);

    var limit;
    if (lowIncome) limit = childCount >= 2 ? 4000000 : (childCount === 1 ? 3500000 : 3000000);
    else limit = childCount >= 2 ? 3000000 : (childCount === 1 ? 2750000 : 2500000);

    var extraCap = market * 0.40 + transit * 0.40 + culture * 0.30;
    var extraLimit = lowIncome ? 3000000 : 2000000;

    var main = Math.min(raw, limit);
    var extraUsed = Math.min(Math.max(0, raw - limit), Math.min(extraCap, extraLimit));
    var deduction = main + extraUsed;

    return {
      deduction: deduction,
      raw: raw,
      base: base,
      threshold: threshold,
      thresholdCut: thresholdCut,
      totalSpend: totalSpend,
      overThreshold: Math.max(0, totalSpend - threshold),
      limit: limit,
      main: main,
      extraCap: extraCap,
      extraUsed: extraUsed,
      extraLimit: extraLimit,
      lowIncome: lowIncome,
      cultureCredit: culture,
      shortToThreshold: Math.max(0, threshold - totalSpend)
    };
  }

  /* ---------- 간이세액표가 반영하는 특별소득·세액공제 일부 ----------
   * 소득세법 시행령 별표 2 제1호의 계산식 (연간 총급여 기준으로 환산)
   */
  function tableSpecialDeduction(gross, family) {
    var G = Math.max(0, gross);
    var f = clamp(Math.floor(family), 1, 11);
    if (f <= 1) {
      if (G <= 30000000) return 3100000 + G * 0.04;
      if (G <= 45000000) return 3100000 + G * 0.04 - (G - 30000000) * 0.05;
      if (G <= 70000000) return 3100000 + G * 0.015;
      if (G <= 120000000) return 3100000 + G * 0.005;
      return 3100000;
    }
    if (f === 2) {
      if (G <= 30000000) return 3600000 + G * 0.04;
      if (G <= 45000000) return 3600000 + G * 0.04 - (G - 30000000) * 0.05;
      if (G <= 70000000) return 3600000 + G * 0.02;
      if (G <= 120000000) return 3600000 + G * 0.01;
      return 3600000;
    }
    if (G <= 30000000) return 5000000 + G * 0.07;
    if (G <= 45000000) return 5000000 + G * 0.07 - (G - 30000000) * 0.05;
    if (G <= 70000000) return 5000000 + G * 0.05;
    if (G <= 120000000) return 5000000 + G * 0.03;
    return 5000000;
  }

  /* ---------- 연금계좌 세액공제 대상액 ---------- */
  function pensionCreditBase(pensionSaving, irp) {
    var ps = Math.max(0, n(pensionSaving));
    var ir = Math.max(0, n(irp));
    return Math.min(Math.min(ps, 6000000) + ir, 9000000);
  }

  /* ---------- 자녀세액공제 ---------- */
  function childTaxCredit(childCount) {
    var c = Math.max(0, Math.floor(n(childCount)));
    if (c === 0) return 0;
    if (c === 1) return 250000;
    if (c === 2) return 550000;
    return 550000 + (c - 2) * 400000;
  }

  /* ---------- 출산·입양 세액공제 (2026년 출산·입양분까지) ---------- */
  function birthTaxCredit(totalChildren, bornThisYear) {
    var total = Math.max(0, Math.floor(n(totalChildren)));
    var born = clamp(Math.floor(n(bornThisYear)), 0, total);
    var sum = 0;
    for (var i = 0; i < born; i++) {
      var order = total - born + i + 1;
      sum += order === 1 ? 300000 : (order === 2 ? 500000 : 700000);
    }
    return sum;
  }

  /* ---------- 메인 계산 ---------- */
  function compute(input) {
    var i = input || {};
    var gross = Math.max(0, n(i.gross));
    var spouse = i.spouse ? 1 : 0;
    var children = Math.max(0, Math.floor(n(i.children)));      // 20세 이하 기본공제 대상 자녀
    var children9 = clamp(Math.floor(n(i.children9)), 0, children); // 그중 9세 이상(자녀세액공제)
    var otherDependents = Math.max(0, Math.floor(n(i.otherDependents)));
    var seniors = Math.max(0, Math.floor(n(i.seniors)));
    var disabled = Math.max(0, Math.floor(n(i.disabled)));
    var singleParent = !!i.singleParent;
    var woman = !!i.woman;
    var bornThisYear = Math.max(0, Math.floor(n(i.bornThisYear)));
    var marriage = !!i.marriage;

    var familyCount = 1 + spouse + children + otherDependents;
    seniors = Math.min(seniors, familyCount);
    disabled = Math.min(disabled, familyCount);

    // 1) 근로소득공제
    var eid = earnedIncomeDeduction(gross);
    var earnedIncome = Math.max(0, gross - eid);

    // 2) 4대보험료
    var est = estimateInsurance(gross);
    var ins;
    if (i.autoInsurance === false) {
      ins = {
        pension: Math.max(0, n(i.pension)),
        health: Math.max(0, n(i.health)),
        care: Math.max(0, n(i.care)),
        employment: Math.max(0, n(i.employment))
      };
    } else {
      ins = est;
    }
    var pensionDeduction = ins.pension;
    var healthDeduction = ins.health + ins.care + ins.employment;

    // 3) 인적공제
    var basicDeduction = 1500000 * familyCount;
    var seniorDeduction = seniors * 1000000;
    var disabledDeduction = disabled * 2000000;
    var singleParentDeduction = singleParent ? 1000000 : 0;
    var womanDeduction = (!singleParent && woman) ? 500000 : 0;
    var personalDeduction = basicDeduction + seniorDeduction + disabledDeduction
      + singleParentDeduction + womanDeduction;

    // 4) 주택청약 소득공제
    var housingInput = Math.max(0, n(i.housingSavings));
    var housingDeduction = 0;
    if (gross <= 70000000 && housingInput > 0) {
      housingDeduction = Math.min(housingInput, 3000000) * 0.4;
    }

    // 5) 신용카드 등 소득공제
    var card = cardDeduction(gross, i.cards || {}, children);

    // 6) 소득공제 (조특법 소득공제 종합한도 2,500만 원)
    var specialDeduction = Math.min(housingDeduction + card.deduction, 25000000);
    var totalDeduction = personalDeduction + pensionDeduction + healthDeduction + specialDeduction;

    // 7) 과세표준과 산출세액
    var taxBase = Math.max(0, earnedIncome - totalDeduction);
    var computedTax = basicTax(taxBase);

    // 8) 세액공제
    var earnedCredit = earnedTaxCredit(computedTax, gross);
    var childCredit = childTaxCredit(children9);
    var birthCredit = birthTaxCredit(children, bornThisYear);
    var marriageCredit = marriage ? 500000 : 0;

    var pensionBase = pensionCreditBase(i.pensionSaving, i.irp);
    var pensionRate = gross <= 55000000 ? 0.15 : 0.12;
    var pensionCredit = pensionBase * pensionRate;

    var rentInput = Math.max(0, n(i.monthlyRent));
    var rentBase = gross <= 80000000 ? Math.min(rentInput, 10000000) : 0;
    var rentRate = gross <= 55000000 ? 0.17 : 0.15;
    var rentCredit = rentBase * rentRate;

    var otherCredit = Math.max(0, n(i.otherSpecialCredit));

    // 표준세액공제: 특별소득공제(건강·고용보험료)와 특별세액공제·월세 세액공제를 신청하지 않을 때만
    var standardEligible = (healthDeduction === 0 && otherCredit === 0 && rentCredit === 0);
    var standardCredit = standardEligible ? 130000 : 0;

    var creditItems = earnedCredit + childCredit + birthCredit + marriageCredit
      + pensionCredit + rentCredit + otherCredit + standardCredit;
    var appliedCredit = Math.min(creditItems, computedTax);
    var creditLimited = creditItems > computedTax;

    var incomeTax = Math.max(0, computedTax - appliedCredit);
    var localTax = incomeTax * 0.1;
    var determined = incomeTax + localTax;

    // 9) 기납부세액
    var withholdingInput = n(i.withholding);
    var withholdingRate = i.withholdingRate === 0.8 || i.withholdingRate === 1.2 ? i.withholdingRate : 1;
    var prepaidEstimated = false;
    var prepaid;
    if (i.withholding !== null && i.withholding !== undefined && String(i.withholding).trim() !== '' && withholdingInput > 0) {
      prepaid = withholdingInput;
    } else {
      var tableSpecial = tableSpecialDeduction(gross, familyCount);
      var tableBase = Math.max(0, gross - eid - 1500000 * familyCount - pensionDeduction - tableSpecial);
      var tableTax = basicTax(tableBase);
      var tableCredit = earnedTaxCredit(tableTax, gross);
      var annualIncomeTax = Math.max(0, tableTax - tableCredit);
      var monthlyIncomeTax = floorTo(annualIncomeTax / 12, 10);
      var annualWithholding = (monthlyIncomeTax + monthlyIncomeTax * 0.1) * 12;
      prepaid = annualWithholding * withholdingRate;
      prepaidEstimated = true;
    }

    // 10) 차액
    var diff = prepaid - determined;

    return {
      gross: gross,
      eid: eid,
      earnedIncome: earnedIncome,
      insurance: ins,
      insuranceEstimated: i.autoInsurance !== false,
      pensionDeduction: pensionDeduction,
      healthDeduction: healthDeduction,
      personal: {
        familyCount: familyCount,
        basic: basicDeduction,
        senior: seniorDeduction,
        disabled: disabledDeduction,
        singleParent: singleParentDeduction,
        woman: womanDeduction,
        total: personalDeduction
      },
      housing: { input: housingInput, deduction: housingDeduction },
      card: card,
      specialDeduction: specialDeduction,
      totalDeduction: totalDeduction,
      taxBase: taxBase,
      computedTax: computedTax,
      marginalRate: marginalRate(taxBase),
      credits: {
        earned: earnedCredit,
        child: childCredit,
        birth: birthCredit,
        marriage: marriageCredit,
        pensionBase: pensionBase,
        pensionRate: pensionRate,
        pension: pensionCredit,
        rentBase: rentBase,
        rentRate: rentRate,
        rent: rentCredit,
        other: otherCredit,
        standard: standardCredit,
        standardEligible: standardEligible,
        total: creditItems,
        applied: appliedCredit,
        limited: creditLimited
      },
      incomeTax: incomeTax,
      localTax: localTax,
      determined: determined,
      prepaid: prepaid,
      prepaidEstimated: prepaidEstimated,
      withholdingRate: withholdingRate,
      diff: diff,
      refund: diff > 0,
      effectiveRate: gross > 0 ? determined / gross : 0,
      diffRate: gross > 0 ? diff / gross : 0,
      inputs: {
        spouse: spouse,
        children: children,
        children9: children9,
        otherDependents: otherDependents,
        seniors: seniors,
        disabled: disabled,
        singleParent: singleParent,
        woman: woman,
        bornThisYear: bornThisYear,
        marriage: marriage,
        pensionSaving: Math.max(0, n(i.pensionSaving)),
        irp: Math.max(0, n(i.irp)),
        monthlyRent: rentInput,
        housingSavings: housingInput
      }
    };
  }

  var api = {
    compute: compute,
    earnedIncomeDeduction: earnedIncomeDeduction,
    basicTax: basicTax,
    marginalRate: marginalRate,
    earnedTaxCredit: earnedTaxCredit,
    estimateInsurance: estimateInsurance,
    cardDeduction: cardDeduction,
    tableSpecialDeduction: tableSpecialDeduction,
    pensionCreditBase: pensionCreditBase,
    childTaxCredit: childTaxCredit,
    birthTaxCredit: birthTaxCredit
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.YearEndTaxCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
