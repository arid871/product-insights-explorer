/* Product Insights Explorer: core logic (data, insights, question answering, logging).
   Pure functions, no DOM. Runs in the browser and in Node for tests.
   All data is invented. */
(function (root) {
  'use strict';

  // ---------- seeded random so every viewer sees the same data ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var REGIONS = ['Northeast', 'Southeast', 'Midwest', 'West'];
  var CATEGORIES = ['Running', 'Basketball', 'Training', 'Lifestyle', 'Apparel'];
  var STYLES = [
    ['Strata Runner', 'Running', 140], ['Ridgeline Trail', 'Running', 130],
    ['Tempo Lite', 'Running', 120], ['Pacer Fly', 'Running', 135], ['Dawn Miler', 'Running', 125],
    ['Baseline Pro', 'Basketball', 150], ['Key Court', 'Basketball', 140],
    ['Rim Runner', 'Basketball', 145], ['Fastbreak Mid', 'Basketball', 110],
    ['Circuit Trainer', 'Training', 105], ['Lift Flex', 'Training', 115],
    ['Gym Shift', 'Training', 100], ['Yard Work', 'Training', 95],
    ['Daybreak Low', 'Lifestyle', 90], ['Corner Store', 'Lifestyle', 85],
    ['Paper Plane', 'Lifestyle', 95], ['Studio Mule', 'Lifestyle', 80], ['Harbor Classic', 'Lifestyle', 100],
    ['Windline Jacket', 'Apparel', 120], ['Thermal Crew', 'Apparel', 70],
    ['Stride Short', 'Apparel', 45], ['Layer Hoodie', 'Apparel', 85]
  ];
  var COLORWAYS = ['Obsidian/Volt', 'Sail/Clay', 'Slate/Ember', 'Moss/Bone', 'Cobalt/White', 'Rose/Graphite'];
  var SEASON = 'Spring 2027';

  function buildData() {
    var rng = mulberry32(20261203);
    var rows = [], id = 1;
    STYLES.forEach(function (s, si) {
      var cws = [COLORWAYS[si % 6], COLORWAYS[(si + 2) % 6]];
      cws.forEach(function (cw) {
        REGIONS.forEach(function (rg) {
          var base = { Running: 220, Basketball: 180, Training: 150, Lifestyle: 200, Apparel: 260 }[s[1]];
          var regionBoost = { Northeast: 1.1, Southeast: 0.9, Midwest: 0.85, West: 1.15 }[rg];
          var weekly = Math.round(base * regionBoost * (0.5 + rng()));
          var trend = Math.round((rng() * 30 - 12) * 10) / 10;
          var cover = 5 + rng() * 6;
          rows.push({ id: id++, style: s[0], category: s[1], colorway: cw, region: rg, season: SEASON,
            price: s[2], weeklyUnits: weekly, trendPct: trend, stock: Math.round(weekly * cover) });
        });
      });
    });
    // Story rows, so the demo has clear findings. Applied by explicit rule, not by id.
    rows.forEach(function (r) {
      if (r.category === 'Basketball' && r.colorway === 'Sail/Clay' && (r.region === 'Northeast' || r.region === 'Midwest')) {
        r.trendPct = -14.5; r.stock = Math.round(r.weeklyUnits * 17);
      }
      if (r.category === 'Running' && r.region === 'Northeast') { r.trendPct = Math.round((-7.5 - ((r.id >> 2) % 6) * 1.3) * 10) / 10; }
      if (r.category === 'Running' && r.region === 'West' && (r.colorway === 'Slate/Ember' || r.colorway === 'Obsidian/Volt')) {
        r.trendPct = 22.4; r.stock = Math.round(r.weeklyUnits * 2.4);
      }
      if (r.category === 'Apparel' && r.region === 'Southeast') { r.trendPct = Math.abs(r.trendPct) + 4; }
    });
    rows.forEach(function (r) {
      r.weeksCover = Math.round((r.stock / r.weeklyUnits) * 10) / 10;
      r.sellThroughPct = Math.round((r.weeklyUnits * 4 / (r.weeklyUnits * 4 + r.stock)) * 1000) / 10;
    });
    return rows;
  }

  // ---------- small helpers ----------
  function sum(a, f) { return a.reduce(function (t, x) { return t + f(x); }, 0); }
  function wTrend(rows) { // trend weighted by units sold
    var u = sum(rows, function (r) { return r.weeklyUnits; });
    return u ? sum(rows, function (r) { return r.weeklyUnits * r.trendPct; }) / u : 0;
  }
  function pct(n) { return (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function ids(rows) { return rows.map(function (r) { return r.id; }); }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function groupBy(rows, keyFn) {
    var m = {}; rows.forEach(function (r) { var k = keyFn(r); (m[k] = m[k] || []).push(r); }); return m;
  }

  var T = { OVERSTOCK_COVER: 12, STOCKOUT_COVER: 4, SLIP_TREND: -5 };

  // ---------- insight cards ----------
  function computeInsights(rows) {
    var cards = [];
    // 1) overstock: same style+colorway, cover >= 12 weeks and falling, in 2+ regions
    var g = groupBy(rows.filter(function (r) { return r.weeksCover >= T.OVERSTOCK_COVER && r.trendPct < 0; }),
      function (r) { return r.style + '|' + r.colorway; });
    Object.keys(g).forEach(function (k) {
      var list = g[k];
      if (list.length >= 2) {
        cards.push({ id: 'over-' + k, type: 'overstock', severity: 'high',
          title: list[0].style + ' in ' + list[0].colorway + ' is overstocked in ' + list.length + ' regions',
          detail: list.map(function (r) { return r.region + ' ' + r.weeksCover + ' wks'; }).join(', ') +
            ' of cover, with sales ' + pct(wTrend(list)) + ' versus the prior four weeks.',
          rowIds: ids(list) });
      }
    });
    // 2) stock-out risk: fast and rising, under 4 weeks of cover, grouped by region
    var so = groupBy(rows.filter(function (r) { return r.weeksCover <= T.STOCKOUT_COVER && r.trendPct >= 10; }),
      function (r) { return r.region; });
    Object.keys(so).forEach(function (rg) {
      var list = so[rg];
      cards.push({ id: 'out-' + rg, type: 'stockout', severity: 'high',
        title: rg + ': ' + list.length + ' fast sellers have under ' + T.STOCKOUT_COVER + ' weeks of cover',
        detail: uniq(list.map(function (r) { return r.style + ' (' + r.colorway + ')'; })).join(', ') + '.',
        rowIds: ids(list) });
    });
    // 3) slipping category in a region
    var cr = groupBy(rows, function (r) { return r.category + '|' + r.region; });
    Object.keys(cr).forEach(function (k) {
      var list = cr[k], t = wTrend(list);
      if (t <= T.SLIP_TREND) {
        var p = k.split('|');
        cards.push({ id: 'slip-' + k, type: 'slipping', severity: 'medium',
          title: p[0] + ' is slipping in the ' + p[1],
          detail: 'Unit-weighted sales are ' + pct(t) + ' versus the prior four weeks across ' + list.length + ' style-colorways.',
          rowIds: ids(list) });
      }
    });
    // 4) price overlap: 3+ styles of one category inside a $10 band
    CATEGORIES.forEach(function (c) {
      var st = {}; rows.filter(function (r) { return r.category === c; }).forEach(function (r) { st[r.style] = r.price; });
      var names = Object.keys(st).sort(function (a, b) { return st[a] - st[b]; });
      for (var i = 0; i + 2 < names.length; i++) {
        if (st[names[i + 2]] - st[names[i]] <= 10) {
          var group = names.slice(i, i + 3);
          cards.push({ id: 'price-' + c, type: 'overlap', severity: 'low',
            title: group.length + ' ' + c + ' styles sit within $10 of each other',
            detail: group.map(function (n) { return n + ' $' + st[n]; }).join(', ') + '. They may compete for the same shopper.',
            rowIds: ids(rows.filter(function (r) { return group.indexOf(r.style) >= 0; })) });
          break;
        }
      }
    });
    var order = { high: 0, medium: 1, low: 2 };
    cards.sort(function (a, b) { return order[a.severity] - order[b.severity] || b.rowIds.length - a.rowIds.length; });
    var lows = 0; // keep the panel scannable: at most two low-severity cards
    return cards.filter(function (c) { return c.severity !== 'low' || ++lows <= 2; });
  }

  // ---------- question answering (deterministic; every answer cites rows) ----------
  function detect(q, list) {
    var found = list.filter(function (x) { return q.indexOf(x.toLowerCase()) >= 0; });
    return found;
  }
  function answer(question, rows) {
    var q = String(question || '').toLowerCase().trim();
    var regions = detect(q, REGIONS);
    if (/\bnorth ?east\b/.test(q) && regions.indexOf('Northeast') < 0) regions.push('Northeast');
    if (/\bsouth ?east\b/.test(q) && regions.indexOf('Southeast') < 0) regions.push('Southeast');
    if (/\bmid ?west\b/.test(q) && regions.indexOf('Midwest') < 0) regions.push('Midwest');
    var cats = detect(q, CATEGORIES);
    var scope = rows.filter(function (r) {
      return (!regions.length || regions.indexOf(r.region) >= 0) && (!cats.length || cats.indexOf(r.category) >= 0);
    });
    var where = (regions.length ? ' in the ' + regions.join(' and ') : '') + (cats.length ? ' for ' + cats.join(' and ') : '');
    var res = { intent: 'unsupported', text: '', rowIds: [], basis: '' };

    if (!q) { res.text = 'Type a question about the line plan.'; return res; }

    if (/slip|declin|drop|fall|down|weak|worst|losing/.test(q)) {
      res.intent = 'slipping';
      var byCat = groupBy(scope, function (r) { return r.category; });
      var arr = Object.keys(byCat).map(function (c) { return { c: c, t: wTrend(byCat[c]), rows: byCat[c] }; })
        .filter(function (x) { return x.t < 0; }).sort(function (a, b) { return a.t - b.t; });
      if (!arr.length) { res.text = 'No category' + where + ' has falling sales versus the prior four weeks.'; }
      else {
        res.text = 'Categories with falling sales' + where + ': ' +
          arr.map(function (x) { return x.c + ' (' + pct(x.t) + ')'; }).join(', ') + '.';
        res.rowIds = ids(arr[0].rows);
      }
      res.basis = 'Unit-weighted trend of weekly sales, last 4 weeks vs prior 4 weeks.';
      return res;
    }
    if (/overstock|excess|too much|too many|surplus|high stock|weeks of cover/.test(q)) {
      res.intent = 'overstock';
      var o = scope.filter(function (r) { return r.weeksCover >= T.OVERSTOCK_COVER; }).sort(function (a, b) { return b.weeksCover - a.weeksCover; });
      res.text = o.length ? o.length + ' style-colorway-region rows' + where + ' have ' + T.OVERSTOCK_COVER + '+ weeks of cover. The heaviest is ' +
        o[0].style + ' (' + o[0].colorway + ') in the ' + o[0].region + ' at ' + o[0].weeksCover + ' weeks.'
        : 'Nothing' + where + ' has ' + T.OVERSTOCK_COVER + '+ weeks of cover.';
      res.rowIds = ids(o); res.basis = 'Weeks of cover = stock / average weekly units. Threshold ' + T.OVERSTOCK_COVER + ' weeks.';
      return res;
    }
    if (/stock ?out|low stock|running out|run out|short|understock|under ?stocked|scarce/.test(q)) {
      res.intent = 'stockout';
      var s = scope.filter(function (r) { return r.weeksCover <= T.STOCKOUT_COVER; }).sort(function (a, b) { return a.weeksCover - b.weeksCover; });
      res.text = s.length ? s.length + ' rows' + where + ' have ' + T.STOCKOUT_COVER + ' weeks of cover or less. Lowest: ' +
        s[0].style + ' (' + s[0].colorway + ') in the ' + s[0].region + ' at ' + s[0].weeksCover + ' weeks.'
        : 'No row' + where + ' is at or under ' + T.STOCKOUT_COVER + ' weeks of cover.';
      res.rowIds = ids(s); res.basis = 'Weeks of cover = stock / average weekly units. Threshold ' + T.STOCKOUT_COVER + ' weeks.';
      return res;
    }
    if (/top|best|selling|seller|winner|fastest|biggest/.test(q) && !/how many|how much|total/.test(q)) {
      res.intent = 'top';
      var byStyle = groupBy(scope, function (r) { return r.style; });
      var ts = Object.keys(byStyle).map(function (k) { return { k: k, u: sum(byStyle[k], function (r) { return r.weeklyUnits; }), rows: byStyle[k] }; })
        .sort(function (a, b) { return b.u - a.u; }).slice(0, 3);
      res.text = ts.length ? 'Top styles' + where + ' by weekly units: ' + ts.map(function (x) { return x.k + ' (' + x.u.toLocaleString('en-US') + ')'; }).join(', ') + '.' : 'No rows match.';
      res.rowIds = ts.length ? ids(ts[0].rows) : []; res.basis = 'Sum of average weekly units across colorways and regions.';
      return res;
    }
    if (/how many|how much|total|units|sold|volume/.test(q)) {
      res.intent = 'total';
      var tot = sum(scope, function (r) { return r.weeklyUnits; });
      res.text = 'Average weekly units' + where + ': ' + tot.toLocaleString('en-US') + ' across ' + scope.length + ' rows.';
      res.rowIds = ids(scope); res.basis = 'Sum of average weekly units over the last 4 weeks.';
      return res;
    }
    res.text = 'I can\'t answer that from this data. Try asking about slipping categories, overstock, low stock, top sellers or total units, with a region or category.';
    return res;
  }

  // ---------- logging and metrics ----------
  function createLogger(cap) {
    var logs = [], lat = [], counts = {};
    function now() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); }
    return {
      time: function (event, fn, meta) {
        var t0 = now(), out = fn(), ms = now() - t0;
        this.log('info', event, Object.assign({ ms: Math.round(ms * 100) / 100 }, meta || {}));
        if (event === 'ask') lat.push(ms);
        return out;
      },
      log: function (level, event, meta) {
        counts[event] = (counts[event] || 0) + 1;
        logs.push({ ts: new Date().toISOString().slice(11, 23), level: level, event: event, meta: meta || {} });
        if (logs.length > (cap || 80)) logs.shift();
      },
      logs: function () { return logs.slice().reverse(); },
      metrics: function () {
        var s = lat.slice().sort(function (a, b) { return a - b; });
        var p95 = s.length ? s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)] : 0;
        return { counts: JSON.parse(JSON.stringify(counts)), asks: s.length, p95ms: Math.round(p95 * 100) / 100 };
      }
    };
  }

  var api = { buildData: buildData, computeInsights: computeInsights, answer: answer, createLogger: createLogger,
    REGIONS: REGIONS, CATEGORIES: CATEGORIES, SEASON: SEASON, THRESHOLDS: T, wTrend: wTrend };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.InsightsCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
