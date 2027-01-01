/* Lead Central — live markets map. Reads aggregate counts only from public.market_lead_counts(). */
(function () {
  var root = document.getElementById('live-markets');
  if (!root) return;
  var SUPABASE_URL = 'https://evrzrolchmycmkrwjcjk.supabase.co';
  var ANON_KEY = root.getAttribute('data-anon-key');
  var SNAPSHOT = '/assets/markets-live-snapshot.json';
  var PATHS = '/assets/us-states-paths.json';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var NAMES = {AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
  // Approximate city positions (lon, lat); projected below with the same Albers USA layout as the state shapes.
  var CITY_LL = {
    'Phoenix Metro, AZ': [-112.07, 33.45], 'Hartford, CT': [-72.68, 41.76], 'New York City': [-73.94, 40.70],
    'Austin, TX': [-97.74, 30.27], 'Dallas, TX': [-96.80, 32.78], 'Collin County, TX': [-96.55, 33.20],
    'San Francisco, CA': [-122.42, 37.77], 'San Jose, CA': [-121.89, 37.34], 'Anaheim, CA': [-117.91, 33.84], 'San Diego County, CA': [-117.16, 32.72],
    'Chicago, IL': [-87.63, 41.88], 'Columbus, OH': [-82.99, 39.96], 'Cleveland, OH': [-81.69, 41.50], 'Cincinnati, OH': [-84.51, 39.10],
    'New Orleans, LA': [-90.07, 29.95], 'Bellevue, WA': [-122.20, 47.61], 'Seattle, WA': [-122.33, 47.61], 'Everett, WA': [-122.20, 47.98], 'Tacoma, WA': [-122.44, 47.25],
    'Las Vegas, NV': [-115.14, 36.17], 'Minneapolis, MN': [-93.27, 44.98], 'Boulder, CO': [-105.27, 40.01], 'Denver, CO': [-104.99, 39.74],
    'Detroit, MI': [-83.05, 42.33], 'Bend, OR': [-121.31, 44.06], 'Bismarck, ND': [-100.78, 46.81], 'Louisville, KY': [-85.76, 38.25]
  };
  var D2R = Math.PI / 180;
  function conic(phi0, phi1) {
    var s0 = Math.sin(phi0), n = (s0 + Math.sin(phi1)) / 2, c = 1 + s0 * (2 * n - s0), r0 = Math.sqrt(c) / n;
    return function (lon, lat) {
      var r = Math.sqrt(c - 2 * n * Math.sin(lat)) / n, l = lon * n;
      return [r * Math.sin(l), r0 - r * Math.cos(l)];
    };
  }
  function proj(kind, rotateLon, centerLon, centerLat, scale, tx, ty) {
    var raw = kind === 'eq' ? (function (lon, lat) { return [lon, lat]; }) : conic(29.5 * D2R, 45.5 * D2R);
    var c = raw(centerLon * D2R, centerLat * D2R);
    return function (lon, lat) {
      var p = raw((lon + rotateLon) * D2R, lat * D2R);
      return [tx + scale * (p[0] - c[0]), ty - scale * (p[1] - c[1])];
    };
  }
  var P_US = proj('conic', 96, -0.6, 38.7, 1300, 487.5, 305);
  var P_AK = proj('conic', 154, 0, 58.9, 1300 * 0.35, 487.5 - 0.307 * 1300, 305 + 0.201 * 1300);
  var P_HI = proj('eq', 157, 0, 20.7, 1300, 487.5 - 0.205 * 1300, 305 + 0.212 * 1300);
  function cityXY(market, state) {
    var ll = CITY_LL[market];
    if (!ll) return null;
    var f = state === 'AK' ? P_AK : state === 'HI' ? P_HI : P_US;
    return f(ll[0], ll[1]);
  }

  var fmt = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  var esc = function (s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; };
  function animate(el, to) {
    if (document.querySelector('script[src*="/assets/lead-central-vibrant.js"]')) {
      el.setAttribute('data-v', to);
      el.textContent = fmt(to);
      return;
    }
    var from = Number(el.getAttribute('data-v') || 0);
    el.setAttribute('data-v', to);
    if (reduce || from === to) { el.textContent = fmt(to); return; }
    var t0 = performance.now(), dur = 1100;
    function step(t) {
      var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  root.innerHTML =
    '<div class="lm-head"><div><p class="eyebrow">Live markets</p>' +
    '<h2>Where Lead Central is <em>live today</em></h2>' +
    '<p id="lm-intro">Permit leads pulled nightly from public city and county records, tagged by trade and territory. Tap a highlighted state to see its live markets and lead counts.</p></div>' +
    '<span class="lm-status" id="lm-status"><i aria-hidden="true"></i><span>Loading live counts…</span></span></div>' +
    '<div class="lm-kpis" aria-label="Lead Central totals">' +
    '<div class="lm-kpi wide"><b data-k="total">0</b><span>Permit leads in the live database</span></div>' +
    '<div class="lm-kpi"><b data-k="markets">0</b><span>Live markets</span></div>' +
    '<div class="lm-kpi"><b data-k="states">0</b><span>Live states</span></div>' +
    '<div class="lm-kpi"><b data-k="h24">0</b><span>Issued today or yesterday</span></div>' +
    '<div class="lm-kpi"><b data-k="d7">0</b><span>Issued in the last 7 days</span></div></div>' +
    '<div class="lm-card"><div class="lm-mapwrap"><div id="lm-map"></div><div class="lm-tip" id="lm-tip" aria-hidden="true"></div>' +
    '<div class="lm-legend"><span><i class="a"></i>Live state</span><span><i class="b"></i>Selected</span><span><i class="d"></i>Live market</span><span><i class="c"></i>Not live yet</span></div></div>' +
    '<div class="lm-side"><div class="lm-pick"><label for="lm-select">Choose a live state</label><div class="lm-pickrow">' +
    '<button type="button" id="lm-prev" aria-label="Previous live state">‹</button><select id="lm-select"></select><button type="button" id="lm-next" aria-label="Next live state">›</button></div></div>' +
    '<div class="lm-chips" id="lm-chips" role="group" aria-label="Live states"></div>' +
    '<div class="lm-detail" id="lm-detail" aria-live="polite"></div></div></div>' +
    '<p class="lm-sr" id="lm-announce" aria-live="polite"></p>';

  var model = null, shapes = null, selected = null;

  function build(rows) {
    var states = {}, markets = {};
    rows.forEach(function (r) {
      var s = states[r.state] || (states[r.state] = { code: r.state, total: 0, h24: 0, d7: 0, markets: {}, trades: {} });
      var m = markets[r.market] || (markets[r.market] = { name: r.market, state: r.state, total: 0, h24: 0, d7: 0 });
      var t = Number(r.total) || 0, a = Number(r.last_24h) || 0, b = Number(r.last_7d) || 0;
      s.total += t; s.h24 += a; s.d7 += b; m.total += t; m.h24 += a; m.d7 += b;
      s.markets[r.market] = m;
      s.trades[r.trade] = (s.trades[r.trade] || 0) + t;
    });
    var list = Object.keys(states).map(function (k) { return states[k]; }).sort(function (a, b) { return (NAMES[a.code] || a.code).localeCompare(NAMES[b.code] || b.code); });
    var tot = { total: 0, h24: 0, d7: 0, markets: Object.keys(markets).length, states: list.length };
    list.forEach(function (s) { tot.total += s.total; tot.h24 += s.h24; tot.d7 += s.d7; });
    return { states: states, list: list, markets: markets, tot: tot };
  }

  function drawMap() {
    var svg = ['<svg class="lm-map" viewBox="-62 8 1024 604" role="group" aria-label="Map of the United States. Live states are highlighted and selectable." preserveAspectRatio="xMidYMid meet">'];
    var labels = [];
    Object.keys(shapes).forEach(function (code) {
      var live = !!model.states[code];
      var nm = NAMES[code] || shapes[code].name;
      if (live) {
        var s = model.states[code];
        svg.push('<path class="st live" data-code="' + code + '" d="' + shapes[code].d + '" tabindex="0" role="button" aria-pressed="false" aria-label="' + esc(nm) + ', live, ' + fmt(s.total) + ' permit leads"><title>' + esc(nm) + '</title></path>');
        var c = shapes[code].c;
        labels.push('<text class="lbl" data-lbl="' + code + '" x="' + c[0] + '" y="' + (c[1] + 4) + '">' + code + '</text>');
      } else {
        svg.push('<path class="st" d="' + shapes[code].d + '" aria-hidden="true"><title>' + esc(nm) + '</title></path>');
      }
    });
    svg = svg.concat(labels);
    Object.keys(model.markets).forEach(function (mk) {
      var m = model.markets[mk], p = cityXY(mk, m.state);
      if (!p) return;
      svg.push('<g class="city" data-city="' + esc(m.state) + '" transform="translate(' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ')"><circle class="ring" r="4"></circle><circle class="dot" r="3.6"></circle></g>');
    });
    svg.push('</svg>');
    document.getElementById('lm-map').innerHTML = svg.join('');
  }

  function fillControls() {
    var sel = document.getElementById('lm-select'), chips = document.getElementById('lm-chips');
    sel.innerHTML = '<option value="">All live states</option>' + model.list.map(function (s) {
      return '<option value="' + s.code + '">' + esc(NAMES[s.code] || s.code) + ' · ' + Object.keys(s.markets).length + ' market' + (Object.keys(s.markets).length === 1 ? '' : 's') + '</option>';
    }).join('');
    chips.innerHTML = '<button type="button" class="lm-chip" data-code="" aria-pressed="true">All</button>' + model.list.map(function (s) {
      return '<button type="button" class="lm-chip" data-code="' + s.code + '" aria-pressed="false">' + s.code + '</button>';
    }).join('');
  }

  function detailHTML() {
    var t = model.tot;
    if (!selected) {
      var top = Object.keys(model.markets).map(function (k) { return model.markets[k]; }).sort(function (a, b) { return b.total - a.total; }).slice(0, 5);
      var max = top[0] ? top[0].total : 1;
      return '<h3>All live markets</h3><p class="sub">' + t.markets + ' live markets in ' + t.states + ' states</p>' +
        '<div class="lm-mini"><div><b>' + fmt(t.total) + '</b><span>Permit leads</span></div><div><b>' + fmt(t.h24) + '</b><span>Today or yesterday</span></div><div><b>' + fmt(t.d7) + '</b><span>Last 7 days</span></div></div>' +
        '<p class="sub" style="margin-bottom:6px"><b>Top markets by permit leads</b></p><ul class="lm-mk">' + top.map(function (m) {
          return '<li><div class="r1"><span>' + esc(m.name) + '</span><b>' + fmt(m.total) + '</b></div><div class="lm-bar"><i style="width:' + Math.max(4, Math.round(m.total / max * 100)) + '%"></i></div><div class="r2">' + fmt(m.d7) + ' in the last 7 days · ' + fmt(m.h24) + ' today or yesterday</div></li>';
        }).join('') + '</ul><p class="lm-note">Counts are totals only. Addresses, permit numbers and contact details are available to subscribers.</p>';
    }
    var s = model.states[selected];
    var mks = Object.keys(s.markets).map(function (k) { return s.markets[k]; }).sort(function (a, b) { return b.total - a.total; });
    var mx = mks[0] ? mks[0].total : 1;
    var trades = Object.keys(s.trades).sort(function (a, b) { return s.trades[b] - s.trades[a]; });
    return '<h3>' + esc(NAMES[selected] || selected) + '</h3><p class="sub">' + mks.length + ' live market' + (mks.length === 1 ? '' : 's') + ' · ' + fmt(s.total) + ' permit leads</p>' +
      '<div class="lm-mini"><div><b>' + fmt(s.total) + '</b><span>Permit leads</span></div><div><b>' + fmt(s.h24) + '</b><span>Today or yesterday</span></div><div><b>' + fmt(s.d7) + '</b><span>Last 7 days</span></div></div>' +
      '<ul class="lm-mk">' + mks.map(function (m) {
        return '<li><div class="r1"><span>' + esc(m.name) + '</span><b>' + fmt(m.total) + '</b></div><div class="lm-bar"><i style="width:' + Math.max(4, Math.round(m.total / mx * 100)) + '%"></i></div><div class="r2">' + fmt(m.d7) + ' in the last 7 days · ' + fmt(m.h24) + ' today or yesterday</div></li>';
      }).join('') + '</ul>' +
      '<p class="sub" style="margin-bottom:6px"><b>Leads by trade</b></p><div class="lm-trades">' + trades.map(function (tr) { return '<span>' + esc(tr) + ' · ' + fmt(s.trades[tr]) + '</span>'; }).join('') + '</div>' +
      '<p class="lm-note">Counts are totals only. Addresses, permit numbers and contact details are available to subscribers.</p>';
  }

  function select(code, announce) {
    selected = code && model.states[code] ? code : null;
    var paths = root.querySelectorAll('.lm-map .st.live');
    for (var i = 0; i < paths.length; i++) {
      var on = paths[i].getAttribute('data-code') === selected;
      paths[i].classList.toggle('sel', on);
      paths[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var lbls = root.querySelectorAll('.lm-map .lbl');
    for (var j = 0; j < lbls.length; j++) lbls[j].classList.toggle('sel', lbls[j].getAttribute('data-lbl') === selected);
    var cities = root.querySelectorAll('.lm-map .city');
    for (var k = 0; k < cities.length; k++) cities[k].classList.toggle('dim', !!selected && cities[k].getAttribute('data-city') !== selected);
    document.getElementById('lm-select').value = selected || '';
    var chips = root.querySelectorAll('.lm-chip');
    for (var c = 0; c < chips.length; c++) chips[c].setAttribute('aria-pressed', (chips[c].getAttribute('data-code') || '') === (selected || '') ? 'true' : 'false');
    document.getElementById('lm-detail').innerHTML = detailHTML();
    if (announce) {
      var msg = selected ? NAMES[selected] + ': ' + Object.keys(model.states[selected].markets).length + ' live markets, ' + fmt(model.states[selected].total) + ' permit leads' : 'All live states';
      document.getElementById('lm-announce').textContent = msg;
    }
  }

  function step(dir) {
    var codes = model.list.map(function (s) { return s.code; });
    var i = selected ? codes.indexOf(selected) : (dir > 0 ? -1 : 0);
    select(codes[(i + dir + codes.length) % codes.length], true);
  }

  function bind() {
    var map = document.getElementById('lm-map'), tip = document.getElementById('lm-tip');
    map.addEventListener('click', function (e) {
      var p = e.target.closest && e.target.closest('.st.live');
      if (p) select(p.getAttribute('data-code') === selected ? null : p.getAttribute('data-code'), true);
    });
    map.addEventListener('keydown', function (e) {
      var p = e.target.closest && e.target.closest('.st.live');
      if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(p.getAttribute('data-code') === selected ? null : p.getAttribute('data-code'), true); }
    });
    map.addEventListener('mousemove', function (e) {
      var p = e.target.closest && e.target.closest('.st.live');
      if (!p) { tip.classList.remove('on'); return; }
      var code = p.getAttribute('data-code'), s = model.states[code], box = map.parentNode.getBoundingClientRect();
      tip.textContent = (NAMES[code] || code) + ' · ' + fmt(s.total) + ' permit leads';
      tip.style.left = (e.clientX - box.left) + 'px';
      tip.style.top = (e.clientY - box.top) + 'px';
      tip.classList.add('on');
    });
    map.addEventListener('mouseleave', function () { tip.classList.remove('on'); });
    document.getElementById('lm-select').addEventListener('change', function (e) { select(e.target.value || null, true); });
    document.getElementById('lm-chips').addEventListener('click', function (e) {
      var b = e.target.closest('.lm-chip');
      if (b) select(b.getAttribute('data-code') || null, true);
    });
    document.getElementById('lm-prev').addEventListener('click', function () { step(-1); });
    document.getElementById('lm-next').addEventListener('click', function () { step(1); });
  }

  function renderTotals() {
    var t = model.tot;
    animate(root.querySelector('[data-k="total"]'), t.total);
    animate(root.querySelector('[data-k="markets"]'), t.markets);
    animate(root.querySelector('[data-k="states"]'), t.states);
    animate(root.querySelector('[data-k="h24"]'), t.h24);
    animate(root.querySelector('[data-k="d7"]'), t.d7);
    var intro = document.getElementById('lm-intro');
    intro.textContent = 'Lead Central is live in ' + t.markets + ' markets across ' + t.states + ' states. Permit leads are pulled nightly from public city and county records and tagged by trade and territory. Tap a highlighted state to see its live markets and lead counts.';
  }

  function setStatus(kind, text) {
    var el = document.getElementById('lm-status');
    el.classList.toggle('snap', kind !== 'live');
    el.querySelector('span').textContent = text;
  }

  function apply(payload, kind) {
    var rows = Array.isArray(payload) ? payload : (payload && payload.rows) || [];
    if (!rows.length) throw new Error('empty');
    var keep = selected;
    model = build(rows);
    if (!shapes) return;
    if (!document.querySelector('#lm-map svg')) { drawMap(); fillControls(); bind(); }
    else { drawMap(); }
    renderTotals();
    select(keep, false);
    if (kind === 'live') setStatus('live', 'Live counts from Lead Central');
    else {
      var when = payload && payload.generated_at ? new Date(payload.generated_at) : null;
      setStatus('snap', 'Snapshot' + (when && !isNaN(when) ? ' from ' + when.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''));
    }
    root.setAttribute('data-source', kind);
    window.lcMapData = { payload: payload, kind: kind };
    document.dispatchEvent(new CustomEvent('lc-map-data', { detail: window.lcMapData }));
  }

  function getJSON(url, opts) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
    opts = opts || {};
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  var pathsReady = getJSON(PATHS).then(function (p) { shapes = p; });
  pathsReady.catch(function () { setTimeout(function () { document.dispatchEvent(new CustomEvent('lc-map-error')); }, 0); });
  var snap = null;
  pathsReady.then(function () { return getJSON(SNAPSHOT); }).then(function (s) {
    snap = s;
    if (root.getAttribute('data-source') !== 'live') apply(s, 'snapshot');
  }).catch(function () {});
  pathsReady.then(function () {
    return getJSON(SUPABASE_URL + '/rest/v1/rpc/market_lead_counts', {
      method: 'POST',
      headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + ANON_KEY, 'Content-Type': 'application/json' },
      body: '{}'
    });
  }).then(function (rows) { apply(rows, 'live'); }).catch(function () {
    if (root.getAttribute('data-source') !== 'snapshot') setStatus('snap', snap ? 'Snapshot' : 'Counts unavailable right now');
  });

  // Allow links like /#markets?state=TX or ?state=TX to preselect.
  var q = /[?&]state=([A-Za-z]{2})/.exec(location.search);
  if (q) selected = q[1].toUpperCase();
})();
