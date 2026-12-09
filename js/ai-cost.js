/* Dangdong Tools — AI API cost calculator */
(function () {
  'use strict';

  var D = window.Dang;
  if (!D) return;

  var MODELS = [
    { v: 'OpenAI', n: 'GPT-6.2 Astra', in: 8, out: 40, cache: 0.40 },
    { v: 'OpenAI', n: 'GPT-6.2 Sol', in: 2, out: 10, cache: 0.10 },
    { v: 'OpenAI', n: 'GPT-6.1 Terra', in: 1, out: 5, cache: 0.05 },
    { v: 'OpenAI', n: 'GPT-6 Luna', in: 0.10, out: 0.50, cache: 0.01 },
    { v: 'OpenAI', n: 'GPT-5.2', in: 1.75, out: 14, cache: 0.175 },
    { v: 'OpenAI', n: 'GPT-5.4 mini', in: 0.75, out: 4.50, cache: 0.075 },
    { v: 'OpenAI', n: 'GPT-5.4 nano', in: 0.20, out: 1.25, cache: 0.02 },
    { v: 'Anthropic', n: 'Claude Fable 5.2', in: 8, out: 40, cache: 0.20 },
    { v: 'Anthropic', n: 'Claude Opus 5.5', in: 4, out: 20, cache: 0.20 },
    { v: 'Anthropic', n: 'Claude Sonnet 5.5', in: 2, out: 10, cache: 0.10 },
    { v: 'Anthropic', n: 'Claude Haiku 5.5', in: 0.10, out: 0.50, cache: 0.01 },
    { v: 'Anthropic', n: 'Claude Sonnet 4.6', in: 3, out: 15, cache: 0.30 },
    { v: 'Google', n: 'Gemini 4 Carbon', in: 4, out: 20, cache: 0.20 },
    { v: 'Google', n: 'Gemini 4 Neon', in: 3, out: 15, cache: 0.15 },
    { v: 'Google', n: 'Gemini 4 Hydrogen', in: 1.50, out: 7.50, cache: 0.075 },
    { v: 'Google', n: 'Gemini 3.8 Flash', in: 0.75, out: 3.75, cache: 0.075 },
    { v: 'Google', n: 'Gemini 3.5 Flash-Lite', in: 0.30, out: 2.50, cache: 0.03 }
  ];

  var $ = function (id) { return document.getElementById(id); };

  function buildSelect() {
    var sel = $('model');
    var groups = {};
    MODELS.forEach(function (m, i) {
      if (!groups[m.v]) {
        groups[m.v] = document.createElement('optgroup');
        groups[m.v].label = m.v;
        sel.appendChild(groups[m.v]);
      }
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = m.n;
      groups[m.v].appendChild(o);
    });
    sel.value = '1'; // GPT-6.2 Sol
  }

  function req(model, inTok, outTok, cacheShare, batch) {
    var share = Math.min(1, Math.max(0, cacheShare / 100));
    var fresh = inTok * (1 - share);
    var cached = inTok * share;
    var inCost = fresh / 1e6 * model.in;
    var cacheCost = cached / 1e6 * (model.cache != null ? model.cache : model.in);
    var outCost = outTok / 1e6 * model.out;
    var mult = batch ? 0.5 : 1;
    return {
      input: inCost * mult,
      cached: cacheCost * mult,
      output: outCost * mult,
      total: (inCost + cacheCost + outCost) * mult
    };
  }

  function usd(n) {
    if (!isFinite(n)) n = 0;
    var a = Math.abs(n);
    if (a === 0) return '$0.00';
    if (a < 0.001) return '$' + n.toFixed(6);
    if (a < 1) return '$' + n.toFixed(4);
    if (a < 100) return '$' + n.toFixed(2);
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function won(n) {
    return '₩' + Math.round(n).toLocaleString('ko-KR');
  }

  function money(n, currency, fx) {
    return currency === 'KRW' ? won(n * fx) : usd(n);
  }

  function calc() {
    var model = MODELS[Number($('model').value)] || MODELS[0];
    var inTok = D.value($('inTok'));
    var outTok = D.value($('outTok'));
    var reqs = D.value($('reqs'));
    var cacheShare = D.parseInt($('cacheShare').value) || 0;
    var batch = $('batch').checked;
    var currency = $('currency').value;
    var fx = D.value($('fx')) || 1450;

    var c = req(model, inTok, outTok, cacheShare, batch);
    var month = c.total * reqs;

    $('resPer').textContent = money(c.total, currency, fx);
    $('resPerSub').textContent = currency === 'KRW'
      ? usd(c.total) + ' per request · ' + model.n
      : model.n + ' · ' + (batch ? 'batch' : 'standard') + ' pricing';

    $('rowMonth').textContent = money(month, currency, fx);
    $('rowYear').textContent = money(month * 12, currency, fx);
    $('rowK').textContent = money(c.total * 1000, currency, fx);

    var tokens = inTok + outTok;
    $('rowBlend').textContent = tokens > 0 ? money(month / (reqs * tokens) * 1e6, currency, fx) : '—';

    $('lblInput').textContent = 'Input (' + Math.round(inTok * (1 - Math.min(1, Math.max(0, cacheShare / 100)))).toLocaleString('en-US') + ' tok)';
    $('lblCached').textContent = 'Cached input (' + Math.round(inTok * Math.min(1, Math.max(0, cacheShare / 100))).toLocaleString('en-US') + ' tok)';
    $('lblOutput').textContent = 'Output (' + Math.round(outTok).toLocaleString('en-US') + ' tok)';
    $('rowInput').textContent = money(c.input * reqs, currency, fx) + ' /mo';
    $('rowCached').textContent = money(c.cached * reqs, currency, fx) + ' /mo';
    $('rowOutput').textContent = money(c.output * reqs, currency, fx) + ' /mo';

    $('chipModel').textContent = model.v + ' · ' + model.n;
    $('chipBatch').textContent = batch ? 'Batch pricing (−50%)' : 'Standard pricing';
    $('chipTokens').textContent = tokens.toLocaleString('en-US') + ' tokens / request';

    $('pIn').textContent = '$' + model.in.toFixed(model.in < 1 ? 3 : 2) + ' / 1M';
    $('pCache').textContent = model.cache != null ? '$' + model.cache.toFixed(model.cache < 1 ? 3 : 2) + ' / 1M' : '—';
    $('pOut').textContent = '$' + model.out.toFixed(model.out < 1 ? 3 : 2) + ' / 1M';
    $('pDisc').textContent = model.cache != null
      ? Math.round((1 - model.cache / model.in) * 100) + '% off cached reads'
      : 'No cached tier';

    renderCompare(inTok, outTok, reqs, cacheShare, batch, currency, fx, model);
  }

  function renderCompare(inTok, outTok, reqs, cacheShare, batch, currency, fx, selected) {
    var rows = MODELS.map(function (m) {
      var c = req(m, inTok, outTok, cacheShare, batch);
      return { m: m, per: c.total, month: c.total * reqs };
    }).sort(function (a, b) { return a.month - b.month; });

    var cheapest = rows[0].month;
    var body = $('compareBody');
    var html = '';
    rows.forEach(function (r) {
      var isSel = r.m === selected;
      var mult = cheapest > 0 ? (r.month / cheapest) : 0;
      html += '<tr' + (isSel ? ' style="background:#eff4ff;font-weight:700"' : '') + '>'
        + '<td>' + r.m.n + (isSel ? ' <span style="color:#1d4ed8;font-weight:800">←</span>' : '') + '</td>'
        + '<td class="num">$' + r.m.in.toFixed(r.m.in < 1 ? 3 : 2) + '</td>'
        + '<td class="num">$' + r.m.out.toFixed(r.m.out < 1 ? 3 : 2) + '</td>'
        + '<td class="num">' + (r.per < 0.01 ? '$' + r.per.toFixed(5) : '$' + r.per.toFixed(3)) + '</td>'
        + '<td class="num">' + money(r.month, currency, fx) + '</td>'
        + '<td class="num">' + (mult > 0 ? (mult === 1 ? 'cheapest' : mult.toFixed(1) + '×') : '—') + '</td>'
        + '</tr>';
    });
    body.innerHTML = html;

    $('compareCaption').textContent = 'Monthly cost for ' + reqs.toLocaleString('en-US')
      + ' requests of ' + inTok.toLocaleString('en-US') + ' in / ' + outTok.toLocaleString('en-US')
      + ' out tokens' + (cacheShare > 0 ? ' (' + cacheShare + '% cached)' : '')
      + (batch ? ', batch pricing' : '') + '. Cheapest first.';
  }

  function bindPresets() {
    var buttons = $('presets').querySelectorAll('button');
    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(buttons, function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        $('inTok').value = Number(b.getAttribute('data-in')).toLocaleString('en-US');
        $('outTok').value = Number(b.getAttribute('data-out')).toLocaleString('en-US');
        calc();
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    buildSelect();
    D.bindCommaInputs(document);
    bindPresets();
    D.autoCalc(calc);
  });
})();
