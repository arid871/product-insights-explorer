/* Evaluation set for the question box. Each case recomputes the expected
   answer from the raw rows with plain loops, independent of core.js, then checks
   that the answer's numbers, named items and cited rows agree. */
(function (root) {
  'use strict';
  function tw(rows) { // unit-weighted trend, written out by hand
    var u = 0, w = 0;
    for (var i = 0; i < rows.length; i++) { u += rows[i].weeklyUnits; w += rows[i].weeklyUnits * rows[i].trendPct; }
    return u ? w / u : 0;
  }
  function fmt(n) { return (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function sameSet(a, b) { return a.length === b.length && a.slice().sort().join() === b.slice().sort().join(); }

  var cases = [
    { q: 'Which categories are slipping in the Northeast?', check: function (res, rows) {
        var ne = rows.filter(function (r) { return r.region === 'Northeast'; });
        var cats = {}; ne.forEach(function (r) { (cats[r.category] = cats[r.category] || []).push(r); });
        var neg = Object.keys(cats).filter(function (c) { return tw(cats[c]) < 0; });
        var worst = neg.sort(function (a, b) { return tw(cats[a]) - tw(cats[b]); })[0];
        return res.intent === 'slipping' && res.text.indexOf(worst + ' (' + fmt(tw(cats[worst])) + ')') >= 0 &&
          sameSet(res.rowIds, cats[worst].map(function (r) { return r.id; }));
      } },
    { q: 'What is overstocked in the Midwest?', check: function (res, rows) {
        var m = rows.filter(function (r) { return r.region === 'Midwest' && r.stock / r.weeklyUnits >= 11.95; })
          .filter(function (r) { return r.weeksCover >= 12; });
        return res.intent === 'overstock' && sameSet(res.rowIds, m.map(function (r) { return r.id; }));
      } },
    { q: 'Where are we about to stock out in the West?', check: function (res, rows) {
        var m = rows.filter(function (r) { return r.region === 'West' && r.weeksCover <= 4; });
        return res.intent === 'stockout' && sameSet(res.rowIds, m.map(function (r) { return r.id; })) &&
          res.text.indexOf(m.length + ' rows') === 0;
      } },
    { q: 'Top selling running styles', check: function (res, rows) {
        var t = {}; rows.filter(function (r) { return r.category === 'Running'; }).forEach(function (r) { t[r.style] = (t[r.style] || 0) + r.weeklyUnits; });
        var best = Object.keys(t).sort(function (a, b) { return t[b] - t[a]; })[0];
        return res.intent === 'top' && res.text.indexOf(best + ' (' + t[best].toLocaleString('en-US') + ')') >= 0;
      } },
    { q: 'How many units are we selling in Basketball?', check: function (res, rows) {
        var s = 0, n = 0; rows.forEach(function (r) { if (r.category === 'Basketball') { s += r.weeklyUnits; n++; } });
        return res.intent === 'total' && res.text.indexOf(s.toLocaleString('en-US')) >= 0 && res.text.indexOf(n + ' rows') >= 0;
      } },
    { q: 'Total units in the Southeast', check: function (res, rows) {
        var s = 0; rows.forEach(function (r) { if (r.region === 'Southeast') s += r.weeklyUnits; });
        return res.intent === 'total' && res.text.indexOf(s.toLocaleString('en-US')) >= 0;
      } },
    { q: 'Is Apparel falling in the Southeast?', check: function (res, rows) {
        var a = rows.filter(function (r) { return r.region === 'Southeast' && r.category === 'Apparel'; });
        var t = tw(a);
        if (t >= 0) return res.rowIds.length === 0 && res.text.indexOf('No category') === 0;
        return res.text.indexOf(fmt(t)) >= 0;
      } },
    { q: 'Which basketball rows have too much stock?', check: function (res, rows) {
        var m = rows.filter(function (r) { return r.category === 'Basketball' && r.weeksCover >= 12; });
        return res.intent === 'overstock' && sameSet(res.rowIds, m.map(function (r) { return r.id; }));
      } },
    { q: 'What is the weather in Portland?', check: function (res) {
        return res.intent === 'unsupported' && res.rowIds.length === 0 && /can't answer/.test(res.text);
      } },
    { q: 'Who is the best designer?', check: function (res) {
        // Contains "best", so it routes to top sellers. It must still cite real rows, not invent a person.
        return res.rowIds.length > 0 && res.text.indexOf('Top styles') === 0;
      } },
    { q: '', check: function (res) { return res.rowIds.length === 0 && /Type a question/.test(res.text); } }
  ];

  function run(answerFn, rows) {
    var results = cases.map(function (c) {
      var res = answerFn(c.q, rows), ok = false;
      try { ok = !!c.check(res, rows); } catch (e) { ok = false; }
      return { q: c.q || '(empty question)', ok: ok };
    });
    var pass = results.filter(function (r) { return r.ok; }).length;
    return { results: results, pass: pass, total: results.length };
  }

  var api = { cases: cases, run: run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.InsightsEval = api;
})(typeof window !== 'undefined' ? window : globalThis);
