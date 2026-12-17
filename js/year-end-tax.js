/* 2026년 귀속 연말정산 환급 계산기 — 화면 연결 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var core = window.YearEndTaxCore;

  function val(id) { return Dang.value($(id)); }
  function checked(id) { var el = $(id); return !!(el && el.checked); }
  function put(id, text) { var el = $(id); if (el) el.textContent = text; }
  function neg(n) { return (n > 0 ? '-' : '') + Dang.won(Math.abs(n)); }

  function readInputs() {
    var children = Math.max(0, val('children'));
    var children9 = Math.min(children, Math.max(0, val('children9')));
    var autoIns = checked('autoInsurance');
    var autoWh = checked('autoWithholding');

    return {
      gross: val('gross'),
      spouse: checked('spouse'),
      children: children,
      children9: children9,
      otherDependents: val('otherDependents'),
      seniors: val('seniors'),
      disabled: val('disabled'),
      singleParent: checked('singleParent'),
      woman: checked('woman'),
      bornThisYear: val('bornThisYear'),
      marriage: checked('marriage'),
      pensionSaving: val('pensionSaving'),
      irp: val('irp'),
      monthlyRent: val('monthlyRent'),
      housingSavings: val('housingSavings'),
      cards: {
        credit: val('cardCredit'),
        debit: val('cardDebit'),
        cash: val('cardCash'),
        market: val('cardMarket'),
        transit: val('cardTransit'),
        culture: val('cardCulture')
      },
      otherSpecialCredit: val('otherSpecialCredit'),
      autoInsurance: autoIns,
      pension: autoIns ? 0 : val('pensionIns'),
      health: autoIns ? 0 : val('healthIns'),
      care: 0,
      employment: autoIns ? 0 : val('employmentIns'),
      withholding: autoWh ? '' : val('withholding'),
      withholdingRate: Number(($('withholdingRate') || {}).value || 1)
    };
  }

  function renderTips(r, input) {
    var box = $('tips');
    if (!box) return;
    var tips = [];

    // 연금계좌 여유
    var pensionRoom = 9000000 - r.credits.pensionBase;
    if (pensionRoom > 0 && r.computedTax > 0) {
      var addCredit = pensionRoom * r.credits.pensionRate;
      var remainTax = Math.max(0, r.computedTax - r.credits.applied);
      var effective = Math.min(addCredit, remainTax);
      if (effective > 0) {
        tips.push('연금저축·IRP 한도가 <strong>' + Dang.won(pensionRoom) + '</strong> 남아 있습니다. 지금 채우면 소득세 ' +
          Dang.won(effective) + ', 지방소득세 ' + Dang.won(effective * 0.1) + ', 합계 <strong>' +
          Dang.won(effective * 1.1) + '</strong>이 더 줄어듭니다. (12월 31일 납입분까지)');
      }
    }

    // 카드 문턱
    if (r.card.shortToThreshold > 0) {
      tips.push('카드 공제는 총급여 25%(' + Dang.won(r.card.threshold) + ')를 넘는 금액부터 시작합니다. 아직 <strong>' +
        Dang.won(r.card.shortToThreshold) + '</strong> 남았습니다. 이 구간에서는 신용카드든 체크카드든 공제 효과가 같습니다.');
    } else if (r.card.raw <= 0) {
      tips.push('카드 사용액이 최저사용금액을 넘지 않아 카드 소득공제는 0원입니다.');
    } else if (r.card.raw >= r.card.limit) {
      tips.push('카드 기본 한도(' + Dang.won(r.card.limit) + ')를 이미 채웠습니다. 추가 공제는 전통시장·대중교통' +
        (r.card.lowIncome ? '·문화체육' : '') + ' 사용분에서만 늘어납니다.');
    } else {
      tips.push('카드 공제 한도가 <strong>' + Dang.won(r.card.limit - r.card.raw) + '</strong> 남아 있습니다. 남은 결제는 공제율이 두 배인 체크카드·현금영수증(30%)이 유리합니다.');
    }

    // 월세
    if (input.monthlyRent === 0 && r.gross <= 80000000) {
      tips.push('무주택 세대주라면 월세 세액공제 대상입니다. 연 월세 1,000만 원이면 소득세 ' +
        Dang.won(10000000 * r.credits.rentRate) + '(지방세 포함 ' + Dang.won(10000000 * r.credits.rentRate * 1.1) +
        ')까지 줄어듭니다. 총급여 ' + Dang.won(55000000) + ' 이하는 17%, 초과는 15%입니다.');
    }

    // 청약
    if (input.housingSavings === 0 && r.gross <= 70000000) {
      tips.push('총급여 7,000만 원 이하 무주택 세대주·배우자는 주택청약종합저축 납입액의 40%(연 300만 원 한도)를 소득공제받습니다. 300만 원을 채우면 소득공제 <strong>120만 원</strong>입니다.');
    }

    // 자녀세액공제
    if (input.children > input.children9) {
      tips.push('20세 이하 자녀 ' + input.children + '명 중 ' + input.children9 + '명만 자녀세액공제 대상(2026년 귀속은 9세 이상)으로 계산했습니다. 2017년생은 이번 귀속에서 제외됩니다.');
    }

    // 세액공제 한도
    if (r.credits.limited) {
      tips.push('세액공제 합계가 산출세액을 넘어 <strong>' + Dang.won(r.credits.applied) + '</strong>만 반영했습니다. 남은 공제는 사라지므로, 낼 세금이 적다면 연금계좌 납입액을 다음 해로 넘기는 방법도 있습니다.');
    }

    // 표준세액공제
    if (!r.credits.standardEligible) {
      tips.push('표준세액공제 13만 원은 건강·고용보험료 공제와 특별세액공제(의료비·교육비·기부금)·월세 세액공제를 신청하지 않을 때만 받을 수 있습니다. 보험료 공제가 그보다 크므로 함께 받을 수 없습니다.');
    }

    if (r.prepaidEstimated) {
      tips.push('기납부세액은 근로소득 간이세액표 방식으로 추정했습니다. 회사가 뗀 실제 금액은 원천징수영수증의 기납부세액에서 확인해 직접 입력하면 결과가 더 정확해집니다.');
    }

    if (!tips.length) tips.push('입력값을 바꾸면 환급액이 바로 다시 계산됩니다.');
    box.innerHTML = tips.map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }

  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }

  function showInsuranceEstimate(gross) {
    var est = core.estimateInsurance(gross);
    var p = $('pensionIns');
    var h = $('healthIns');
    var e = $('employmentIns');
    var c = $('careIns');
    if (p) p.value = fmt(est.pension);
    if (h) h.value = fmt(est.health + est.care);
    if (e) e.value = fmt(est.employment);
    if (c) c.value = String(est.care);
  }

  function calc() {
    if (checked('autoInsurance')) showInsuranceEstimate(val('gross'));
    var input = readInputs();
    var r = core.compute(input);

    var isRefund = r.diff >= 0;
    put('resultLabel', isRefund ? '돌려받을 세금 (예상 환급액)' : '더 낼 세금 (예상 추가납부)');
    var amountEl = $('resultAmount');
    amountEl.className = 'amount ' + (isRefund ? 'refund' : 'due');
    amountEl.innerHTML = Dang.num(Math.abs(r.diff)) + '<small>원</small>';
    put('resultSub', '기납부세액 ' + Dang.won(r.prepaid) + ' − 결정세액 ' + Dang.won(r.determined));

    put('rGross', Dang.won(r.gross));
    put('rEid', neg(r.eid));
    put('rEarnedIncome', Dang.won(r.earnedIncome));
    put('rPersonal', neg(r.personal.total));
    put('rPensionIns', neg(r.pensionDeduction));
    put('rHealthIns', neg(r.healthDeduction));
    put('rHousing', neg(r.housing.deduction));
    put('rCard', neg(r.card.deduction));
    put('rDeductionTotal', neg(r.totalDeduction));
    put('rTaxBase', Dang.won(r.taxBase));
    put('rComputed', Dang.won(r.computedTax));
    put('rEarnedCredit', neg(r.credits.earned));
    put('rChildCredit', neg(r.credits.child));
    put('rBirthCredit', neg(r.credits.birth));
    put('rMarriageCredit', neg(r.credits.marriage));
    put('rPensionCredit', neg(r.credits.pension));
    put('rRentCredit', neg(r.credits.rent));
    put('rOtherCredit', neg(r.credits.other));
    put('rStandardCredit', neg(r.credits.standard));
    put('rCreditTotal', neg(r.credits.applied));
    put('rIncomeTax', Dang.won(r.incomeTax));
    put('rLocal', Dang.won(r.localTax));
    put('rDetermined', Dang.won(r.determined));
    put('rPrepaid', Dang.won(r.prepaid));
    put('rDiff', (r.diff >= 0 ? '+' : '-') + Dang.won(Math.abs(r.diff)));

    put('chipEffRate', '실효세율 ' + Dang.pct(r.effectiveRate, 1));
    put('chipMarginal', '한계세율 ' + Dang.pct(r.marginalRate, 0));
    put('chipRefundRate', (isRefund ? '환급률 ' : '추가납부율 ') + Dang.pct(Math.abs(r.diffRate), 1));

    // 계산 과정
    put('pCardSpend', Dang.won(r.card.totalSpend));
    put('pCardThreshold', Dang.won(r.card.threshold));
    put('pCardRaw', Dang.won(r.card.raw));
    put('pCardLimit', Dang.won(r.card.limit));
    put('pCardExtra', Dang.won(r.card.extraUsed) + ' (한도 ' + Dang.won(r.card.extraLimit) + ')');
    put('pCardFinal', Dang.won(r.card.deduction));
    put('pPensionBase', Dang.won(r.credits.pensionBase) + ' / 900만 원');
    put('pPensionRate', Dang.pct(r.credits.pensionRate, 0) + ' (지방세 포함 ' + Dang.pct(r.credits.pensionRate * 1.1, 1) + ')');
    put('pRentBase', Dang.won(r.credits.rentBase) + ' · ' + Dang.pct(r.credits.rentRate, 0));
    put('pPrepaidMethod', r.prepaidEstimated
      ? '간이세액표 방식 추정 · 원천징수 ' + (r.withholdingRate * 100) + '%'
      : '직접 입력');
    var wh = $('withholding');
    if (wh) {
      wh.placeholder = r.prepaidEstimated ? '자동 추정 ' + Dang.won(r.prepaid) : '원천징수영수증 금액';
    }
    put('pTableSpecial', Dang.won(core.tableSpecialDeduction(r.gross, r.personal.familyCount)));

    var warn = $('warnBox');
    if (r.gross > 300000000) {
      warn.hidden = false;
      warn.textContent = '총급여가 3억 원을 넘습니다. 고소득 구간은 특별세액공제·소득공제 종합한도·중간예납 등 실제 정산 변수가 많아 이 결과는 어림값으로만 봐 주세요.';
    } else if (r.gross === 0) {
      warn.hidden = false;
      warn.textContent = '총급여를 입력하면 계산이 시작됩니다. 총급여는 연봉에서 비과세 수당(식대 등)을 뺀 금액입니다.';
    } else {
      warn.hidden = true;
    }

    renderTips(r, input);
  }

  function syncEnabled() {
    var autoIns = checked('autoInsurance');
    ['pensionIns', 'healthIns', 'careIns', 'employmentIns'].forEach(function (id) {
      var el = $(id);
      if (el) el.disabled = autoIns;
    });
    var autoWh = checked('autoWithholding');
    var wh = $('withholding');
    if (wh) wh.disabled = autoWh;
    var rate = $('withholdingRate');
    if (rate) rate.disabled = autoWh ? false : true;
  }

  document.addEventListener('DOMContentLoaded', function () {
    Dang.bindCommaInputs(document);
    syncEnabled();
    var autoIns = $('autoInsurance');
    if (autoIns) autoIns.addEventListener('change', syncEnabled);
    var autoWh = $('autoWithholding');
    if (autoWh) autoWh.addEventListener('change', syncEnabled);
    Dang.autoCalc(calc, document.querySelector('.calc-layout'));
  });
})();
