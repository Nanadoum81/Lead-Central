/* Lead Central client workspace */
(function () {
  'use strict';
  var LEADS = window.LC_LEADS || [];
  var STATUSES = ['New', 'Saved', 'Contacted', 'Quoted', 'Won'];
  var PAGE = 15;
  var STORE_KEY = 'lc_workspace_v1';

  function legacyHash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }
  function legacyId(id) {
    if (/^sample-/.test(id)) return id;
    var i = LEGACY.indexOf(legacyHash(id));
    return i < 0 ? null : 'sample-' + String(i + 1).padStart(3, '0');
  }
  var LEGACY = ["11l95kj", "2wa7v4", "1mw860n", "1du0muy", "140vn5f", "b1x3t2", "1pjjesa", "340r5p", "16t69ia", "43q96h", "1te5r7z", "1qrqkmg", "7qumg5", "1fku0xa", "vwzwi", "10h2kjg", "1lfdmuh", "jjcak0", "16vjm0l", "1jhy39h", "8jcxff", "3gnwej", "4iowu0", "1j6sl5n", "1sglrrw", "1ukjolc", "oaw4p7", "101wre5", "wg1xdi", "wq1j2h", "x014rg", "xa0qgf", "xk0c5e", "1nt8qvx", "14svw4k", "1j5jhzc", "j6bgxt", "1y8e1r7", "12q6ff8", "8gcg8", "4qqyse", "v6hi4b", "1rk9ftq", "1r0a8fs", "1qrwhme", "mkq4jc", "19f0p88", "7yc1l1", "w15obc", "2104fo", "1kphvcb", "1jlgb2g", "1g9erqu", "b13eid", "9vn2wa", "86j7j8", "36k21s", "1cw2qno", "1b2y3qs", "s2vhe1", "1jlth6z", "irm6bn", "hpuql", "10cw5pv", "xp3ah6", "19u740z", "prk7lp", "k4nyzv", "kenkou", "1agmo4w"];
  var state = load();
  var ui = { view: 'leads', q: '', trade: '', market: '', area: '', from: '', to: '', sort: 'issued', dir: 'desc', page: 1, layout: window.innerWidth <= 860 ? 'cards' : 'table', chip: '' };
  var openId = null;

  function migrate(obj) {
    var out = {};
    Object.keys(obj || {}).forEach(function (k) { var id = legacyId(k); if (id) out[id] = obj[k]; });
    return out;
  }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); return { status: migrate(s.status), notes: migrate(s.notes), profile: s.profile || {} }; }
    catch (e) { return { status: {}, notes: {}, profile: {} }; }
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} }
  function statusOf(l) { return state.status[l.id] || 'New'; }
  function isSaved(l) { return statusOf(l) !== 'New'; }

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(v) { return v == null ? '<span class="muted">Not published</span>' : '$' + Math.round(v).toLocaleString('en-US'); }
  function moneyPlain(v) { return v == null ? '' : Math.round(v); }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(d) { if (!d) return ''; var p = d.split('-'); return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0]; }
  function place(l) { return l.area + ', ' + l.state + (l.zip ? ' ' + l.zip : ''); }
  function sub(l) { var a = place(l); return (l.market === 'Hartford, CT' || l.market === a) ? a : a + ' · ' + l.market; }
  function mapsUrl(l) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(l.address + ', ' + l.area + ', ' + l.state + (l.zip ? ' ' + l.zip : '')); }
  function tradeClass(t) { return 'trade ' + t.replace(/\s+/g, ''); }

  var toastT;
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2400); }

  var ICON = {
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9L3.5 9.7l5.9-.8z"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>'
  };

  /* ---------- filtering ---------- */
  function uniq(arr) { return arr.filter(function (v, i, a) { return v && a.indexOf(v) === i; }); }
  var TRADES = uniq(LEADS.map(function (l) { return l.trade; })).sort();
  var MARKETS = ['Arizona', 'Hartford, CT', 'New York City'].filter(function (m) { return LEADS.some(function (l) { return l.market === m; }); });
  function areasFor(market) { return uniq(LEADS.filter(function (l) { return !market || l.market === market; }).map(function (l) { return l.area; })).sort(); }
  var DATES = LEADS.map(function (l) { return l.issued; }).sort();
  var MIN_DATE = DATES[0], MAX_DATE = DATES[DATES.length - 1];

  function filtered() {
    var q = ui.q.trim().toLowerCase();
    var rows = LEADS.filter(function (l) {
      if (ui.view === 'saved' && !isSaved(l)) return false;
      if (ui.trade && l.trade !== ui.trade) return false;
      if (ui.market && l.market !== ui.market) return false;
      if (ui.area && l.area !== ui.area) return false;
      if (ui.from && l.issued < ui.from) return false;
      if (ui.to && l.issued > ui.to) return false;
      if (q) {
        var hay = [l.address, l.area, l.permit, l.description, l.contractor, l.trade, l.market, l.zip].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    var k = ui.sort, dir = ui.dir === 'asc' ? 1 : -1;
    rows.sort(function (a, b) {
      var x, y;
      if (k === 'value') { x = a.value == null ? -1 : a.value; y = b.value == null ? -1 : b.value; }
      else if (k === 'address') { x = a.address; y = b.address; }
      else if (k === 'area') { x = a.area; y = b.area; }
      else if (k === 'trade') { x = a.trade; y = b.trade; }
      else { x = a.issued; y = b.issued; }
      if (x < y) return -1 * dir; if (x > y) return 1 * dir;
      return a.issued < b.issued ? 1 : -1;
    });
    return rows;
  }

  /* ---------- views ---------- */
  function options(list, sel, allLabel) {
    return '<option value="">' + esc(allLabel) + '</option>' + list.map(function (v) { return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('');
  }

  function statsHtml(rows) {
    var saved = LEADS.filter(isSaved).length;
    var markets = uniq(rows.map(function (l) { return l.market; })).length;
    var valued = rows.filter(function (l) { return l.value != null; }).length;
    var newest = rows.map(function (l) { return l.issued; }).sort().pop();
    return '<div class="stats">' +
      '<div class="stat accent"><div class="k">Leads in view</div><div class="v">' + rows.length + '</div><div class="d">of ' + LEADS.length + ' in this sample file</div></div>' +
      '<div class="stat"><div class="k">Markets</div><div class="v">' + markets + '</div><div class="d">' + esc(uniq(rows.map(function (l) { return l.market; })).join(' · ') || 'None') + '</div></div>' +
      '<div class="stat"><div class="k">Newest permit</div><div class="v" style="font-size:24px;padding-top:4px">' + (newest ? fmtDate(newest) : '—') + '</div><div class="d">Issue date on the city record</div></div>' +
      '<div class="stat"><div class="k">Saved &amp; worked</div><div class="v">' + saved + '</div><div class="d">' + valued + (valued === 1 ? ' lead' : ' leads') + ' in view ' + (valued === 1 ? 'lists' : 'list') + ' a job value</div></div>' +
      '</div>';
  }

  function filtersHtml() {
    var chips = ['Roofing', 'HVAC', 'Plumbing', 'Solar', 'Electrical'].filter(function (t) { return TRADES.indexOf(t) !== -1; });
    return '<section class="panel filters" aria-label="Filter leads">' +
      '<div class="row">' +
      '<div class="field search-m m-search"><label for="fQ">Search</label><input id="fQ" type="search" placeholder="Address, permit # or scope" value="' + esc(ui.q) + '"></div>' +
      '<div class="field"><label for="fTrade">Trade</label><select id="fTrade">' + options(TRADES, ui.trade, 'All trades') + '</select></div>' +
      '<div class="field"><label for="fMarket">Market</label><select id="fMarket">' + options(MARKETS, ui.market, 'All markets') + '</select></div>' +
      '<div class="field"><label for="fArea">Area</label><select id="fArea">' + options(areasFor(ui.market), ui.area, 'All areas') + '</select></div>' +
      '<div class="field"><label for="fFrom">Issued from</label><input id="fFrom" type="date" value="' + esc(ui.from) + '" min="' + MIN_DATE + '" max="' + MAX_DATE + '"></div>' +
      '<div class="field"><label for="fTo">Issued to</label><input id="fTo" type="date" value="' + esc(ui.to) + '" min="' + MIN_DATE + '" max="' + MAX_DATE + '"></div>' +
      '<button class="btn" id="fReset" type="button">Reset</button>' +
      '</div>' +
      '<div class="chips"><span class="lbl">Trade</span>' + chips.map(function (t) { return '<button type="button" class="chip' + (ui.trade === t ? ' on' : '') + '" data-chip="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>' +
      '</section>';
  }

  function sortBtn(k, label) {
    var arrow = ui.sort === k ? (ui.dir === 'asc' ? ' ↑' : ' ↓') : '';
    return '<button type="button" data-sort="' + k + '">' + label + arrow + '</button>';
  }

  function tableHtml(rows) {
    if (!rows.length) return emptyHtml();
    return '<div class="table-wrap"><table class="leads"><thead><tr>' +
      '<th><span class="sr-only">Save</span></th>' +
      '<th>' + sortBtn('address', 'Property') + '</th>' +
      '<th>' + sortBtn('trade', 'Trade') + '</th>' +
      '<th>Scope of work</th>' +
      '<th>' + sortBtn('issued', 'Issued') + '</th>' +
      '<th style="text-align:right">' + sortBtn('value', 'Job value') + '</th>' +
      '<th>Status</th>' +
      '</tr></thead><tbody>' +
      rows.map(function (l) {
        var st = statusOf(l);
        return '<tr data-id="' + esc(l.id) + '" tabindex="0">' +
          '<td><button type="button" class="star' + (isSaved(l) ? ' on' : '') + '" data-star="' + esc(l.id) + '" aria-label="' + (isSaved(l) ? 'Saved' : 'Save lead') + '" aria-pressed="' + isSaved(l) + '">' + ICON.star + '</button></td>' +
          '<td class="addr">' + esc(l.address) + '<small>' + esc(sub(l)) + '</small></td>' +
          '<td><span class="' + tradeClass(l.trade) + '">' + esc(l.trade) + '</span></td>' +
          '<td><div class="desc">' + esc(l.description) + '</div></td>' +
          '<td style="white-space:nowrap">' + fmtDate(l.issued) + '<small class="muted" style="display:block">#•••</small></td>' +
          '<td class="val" style="text-align:right">' + money(l.value) + '</td>' +
          '<td><span class="status ' + st + '">' + st + '</span></td>' +
          '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function cardsHtml(rows) {
    if (!rows.length) return emptyHtml();
    return '<div class="cards">' + rows.map(function (l) {
      var st = statusOf(l);
      return '<article class="lead-card" data-id="' + esc(l.id) + '" tabindex="0">' +
        '<div class="top"><span class="' + tradeClass(l.trade) + '">' + esc(l.trade) + '</span><button type="button" class="star' + (isSaved(l) ? ' on' : '') + '" data-star="' + esc(l.id) + '" aria-label="' + (isSaved(l) ? 'Saved' : 'Save lead') + '">' + ICON.star + '</button></div>' +
        '<div class="addr">' + esc(l.address) + '<small>' + esc(place(l)) + '</small></div>' +
        '<div class="desc">' + esc(l.description) + '</div>' +
        '<div class="meta"><span>' + fmtDate(l.issued) + '</span><span>' + (l.value == null ? 'Value not published' : '$' + Math.round(l.value).toLocaleString('en-US')) + '</span><span class="status ' + st + '">' + st + '</span></div>' +
        '</article>';
    }).join('') + '</div>';
  }

  function emptyHtml() {
    if (ui.view === 'saved' && !LEADS.some(isSaved)) return '<div class="empty"><b>No saved leads yet</b>Open any lead and set its status, or tap the star, to keep it here.</div>';
    return '<div class="empty"><b>No leads match these filters</b>Try a wider date range or another trade.<br><br><button class="btn" type="button" id="emptyReset">Reset filters</button></div>';
  }

  function renderLeads() {
    var rows = filtered();
    var pages = Math.max(1, Math.ceil(rows.length / PAGE));
    if (ui.page > pages) ui.page = pages;
    var slice = rows.slice((ui.page - 1) * PAGE, ui.page * PAGE);
    var savedView = ui.view === 'saved';
    var html = '<div class="page-head"><div>' +
      '<p class="eyebrow">' + (savedView ? 'Your shortlist' : 'Permit leads') + '</p>' +
      '<h1>' + (savedView ? 'Saved leads' : 'Leads') + '</h1>' +
      '<p class="sub">' + (savedView ? 'Leads you saved or marked as contacted, quoted or won. Status and notes stay in this browser.' : 'Public permit records matched to your trade and territory. Open any lead for the full scope, permit number and source.') + '</p>' +
      '</div><div class="head-actions">' +
      '<button class="btn" type="button" id="exportBtn">' + ICON.down + 'Export CSV</button>' +
      '<a class="btn primary" href="#markets">View markets</a>' +
      '</div></div>' +
      statsHtml(rows) + filtersHtml() +
      '<p class="unlock-note unlock-note-crm">Full address, permit number and contact details unlock in your subscriber feed.</p>' +
      '<section class="panel" aria-label="Lead list">' +
      '<div class="list-head"><div class="res">' + rows.length + ' lead' + (rows.length === 1 ? '' : 's') + ' <span>· sorted by ' + ({ issued: 'issue date', value: 'job value', address: 'address', area: 'area', trade: 'trade' }[ui.sort]) + '</span></div>' +
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><label class="muted" for="sortSel" style="font-size:13px">Sort</label><select id="sortSel" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:#fff">' +
      [['issued:desc', 'Newest first'], ['issued:asc', 'Oldest first'], ['value:desc', 'Highest value'], ['address:asc', 'Address A–Z'], ['trade:asc', 'Trade A–Z']].map(function (o) { return '<option value="' + o[0] + '"' + (ui.sort + ':' + ui.dir === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select><div class="seg hide-m" role="group" aria-label="Layout"><button type="button" data-layout="table" class="' + (ui.layout === 'table' ? 'on' : '') + '">Table</button><button type="button" data-layout="cards" class="' + (ui.layout === 'cards' ? 'on' : '') + '">Cards</button></div></div></div>' +
      (ui.layout === 'cards' || window.innerWidth <= 860 ? cardsHtml(slice) : tableHtml(slice)) +
      '<div class="pager"><span class="muted">Showing ' + (rows.length ? (ui.page - 1) * PAGE + 1 : 0) + '–' + Math.min(rows.length, ui.page * PAGE) + ' of ' + rows.length + '</span>' +
      '<div class="pages"><button class="btn small" type="button" id="prevPage"' + (ui.page <= 1 ? ' disabled' : '') + '>Previous</button><button class="btn small" type="button" id="nextPage"' + (ui.page >= pages ? ' disabled' : '') + '>Next</button></div></div>' +
      '</section>';
    $('#main').innerHTML = html;
    bindLeads();
  }

  function bindLeads() {
    var rerender = function () { ui.page = 1; renderLeads(); };
    var t = $('#fTrade'); if (t) t.onchange = function () { ui.trade = t.value; rerender(); };
    var m = $('#fMarket'); if (m) m.onchange = function () { ui.market = m.value; ui.area = ''; rerender(); };
    var a = $('#fArea'); if (a) a.onchange = function () { ui.area = a.value; rerender(); };
    var f = $('#fFrom'); if (f) f.onchange = function () { ui.from = f.value; rerender(); };
    var to = $('#fTo'); if (to) to.onchange = function () { ui.to = to.value; rerender(); };
    var q = $('#fQ'); if (q) q.oninput = function () { ui.q = q.value; var pos = q.selectionStart; ui.page = 1; renderLeads(); var nq = $('#fQ'); if (nq) { nq.focus(); try { nq.setSelectionRange(pos, pos); } catch (e) {} } };
    var reset = function () { ui.q = ''; ui.trade = ''; ui.market = ''; ui.area = ''; ui.from = ''; ui.to = ''; ui.page = 1; $('#topSearch').value = ''; renderLeads(); };
    var r = $('#fReset'); if (r) r.onclick = reset;
    var er = $('#emptyReset'); if (er) er.onclick = reset;
    $$('[data-chip]').forEach(function (b) { b.onclick = function () { ui.trade = ui.trade === b.dataset.chip ? '' : b.dataset.chip; rerender(); }; });
    $$('[data-sort]').forEach(function (b) { b.onclick = function () { var k = b.dataset.sort; if (ui.sort === k) ui.dir = ui.dir === 'asc' ? 'desc' : 'asc'; else { ui.sort = k; ui.dir = (k === 'address' || k === 'trade' || k === 'area') ? 'asc' : 'desc'; } renderLeads(); }; });
    var ss = $('#sortSel'); if (ss) ss.onchange = function () { var p = ss.value.split(':'); ui.sort = p[0]; ui.dir = p[1]; renderLeads(); };
    $$('[data-layout]').forEach(function (b) { b.onclick = function () { ui.layout = b.dataset.layout; renderLeads(); }; });
    var pp = $('#prevPage'); if (pp) pp.onclick = function () { ui.page--; renderLeads(); window.scrollTo(0, 0); };
    var np = $('#nextPage'); if (np) np.onclick = function () { ui.page++; renderLeads(); window.scrollTo(0, 0); };
    var ex = $('#exportBtn'); if (ex) ex.onclick = exportCsv;
    $$('[data-star]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); toggleSave(b.dataset.star); }; });
    $$('[data-id]').forEach(function (row) {
      row.onclick = function () { openLead(row.dataset.id); };
      row.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLead(row.dataset.id); } };
    });
  }

  function toggleSave(id) {
    var l = LEADS.filter(function (x) { return x.id === id; })[0]; if (!l) return;
    if (isSaved(l)) { state.status[id] = 'New'; toast('Removed from saved leads'); }
    else { state.status[id] = 'Saved'; toast('Lead saved'); }
    save(); refresh();
  }

  function exportCsv() {
    var rows = filtered();
    var head = ['Market', 'Area', 'State', 'ZIP', 'Address', 'Trade', 'Permit type', 'Scope of work', 'Permit number', 'Issued', 'Job value (USD)', 'Contractor on permit', 'Source', 'Status', 'Notes'];
    var lines = [head].concat(rows.map(function (l) { return [l.market, l.area, l.state, l.zip, l.address, l.trade, l.permitType, l.description, l.permit, l.issued, moneyPlain(l.value), l.contractor, l.source, statusOf(l), state.notes[l.id] || '']; }));
    var csv = lines.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'lead-central-' + (ui.view === 'saved' ? 'saved-leads' : 'leads') + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast(rows.length + ' lead' + (rows.length === 1 ? '' : 's') + ' exported');
  }

  /* ---------- detail ---------- */
  function openLead(id) {
    var l = LEADS.filter(function (x) { return x.id === id; })[0]; if (!l) return;
    openId = id;
    var rows = filtered();
    var idx = rows.map(function (r) { return r.id; }).indexOf(id);
    var st = statusOf(l);
    var d = $('#drawer');
    d.innerHTML = '<header><div><p class="eyebrow">Lead detail</p><div class="muted" style="font-size:13px">Permit #' + '•••' + '</div></div><button class="icon-btn" type="button" id="drawerClose" aria-label="Close lead detail">' + ICON.close + '</button></header>' +
      '<div class="body">' +
      '<h2 id="drawerTitle">' + esc(l.address) + '</h2><p class="loc">' + esc(sub(l)) + '</p>' +
      '<div class="tags"><span class="' + tradeClass(l.trade) + '">' + esc(l.trade) + '</span><span class="status ' + st + '">' + st + '</span></div>' +
      '<h3>Scope of work</h3><div class="scope">' + esc(l.description) + '</div>' +
      '<div class="kv">' +
      '<div class="k">Permit number</div><div>' + esc(l.permit) + '</div>' +
      '<div class="k">Permit type</div><div>' + esc(l.permitType || '—') + '</div>' +
      '<div class="k">Issued</div><div>' + fmtDate(l.issued) + '</div>' +
      '<div class="k">Job value</div><div>' + money(l.value) + '</div>' +
      '<div class="k">Contractor on permit</div><div>•••</div>' +
      '<div class="k">Source</div><div>' + esc(l.source) + '</div>' +
      '</div>' +
      '<p class="unlock-note">Full address, permit number and contact details unlock in your subscriber feed.</p><h3>Status</h3><div class="status-row">' + STATUSES.map(function (s) { return '<button type="button" data-status="' + s + '" class="' + (s === st ? 'on' : '') + '">' + s + '</button>'; }).join('') + '</div>' +
      '<h3>Notes</h3><textarea id="noteBox" placeholder="Add a note for your team, e.g. called owner, site visit Tuesday">' + esc(state.notes[id] || '') + '</textarea><div class="saved-note" id="noteSaved"></div>' +
      '<div class="actions"><a class="btn" target="_blank" rel="noopener" href="' + mapsUrl(l) + '">' + ICON.pin + 'Open in Maps</a><button class="btn" type="button" id="copyBtn">Copy lead</button></div>' +
      '</div>' +
      '<footer><button class="btn small" type="button" id="prevLead"' + (idx <= 0 ? ' disabled' : '') + '>' + ICON.prev + 'Previous</button><span class="muted" style="align-self:center;font-size:13px">' + (idx >= 0 ? (idx + 1) + ' of ' + rows.length : '') + '</span><button class="btn small" type="button" id="nextLead"' + (idx < 0 || idx >= rows.length - 1 ? ' disabled' : '') + '>Next' + ICON.next + '</button></footer>';
    d.classList.add('open'); d.setAttribute('aria-hidden', 'false');
    $('#scrim').classList.add('open');
    $('#drawerClose').onclick = closeLead;
    $$('[data-status]', d).forEach(function (b) { b.onclick = function () { state.status[id] = b.dataset.status; if (b.dataset.status === 'New') delete state.status[id]; save(); openLead(id); updateCounts(); if (ui.view === 'saved') renderLeads(); else renderLeads(); d.classList.add('open'); }; });
    var nb = $('#noteBox');
    nb.oninput = function () { state.notes[id] = nb.value; save(); $('#noteSaved').textContent = 'Note saved'; };
    $('#copyBtn').onclick = function () {
      var txt = l.address + ', ' + place(l) + ' | ' + l.trade + ' | Permit #' + l.permit + ' | Issued ' + fmtDate(l.issued) + ' | ' + l.description;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast('Lead copied'); }, function () { toast('Copy not available in this browser'); });
      else toast('Copy not available in this browser');
    };
    $('#prevLead').onclick = function () { if (idx > 0) openLead(rows[idx - 1].id); };
    $('#nextLead').onclick = function () { if (idx < rows.length - 1) openLead(rows[idx + 1].id); };
    $('#drawerClose').focus();
  }
  function closeLead() { openId = null; $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); $('#scrim').classList.remove('open'); refresh(); }
  $('#scrim').onclick = closeLead;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (openId) closeLead(); closeMenu(); } });

  /* ---------- markets ---------- */
  var MARKET_INFO = {
    'Arizona': { st: 'Arizona', name: 'Permit Central Arizona', big: '2,657', label: 'permits pulled on Dec 29, 2026 across 8 city feeds', src: 'City permit feeds: Phoenix, Maricopa County, Tucson, Gilbert, Mesa, Peoria, Tempe, Scottsdale.',
      bars: [['Phoenix', 723], ['Maricopa County', 570], ['Tucson', 378], ['Gilbert', 301], ['Mesa', 283], ['Peoria', 214], ['Tempe', 182], ['Scottsdale', 6]],
      extra: '13 Arizona contractors receive the morning digest. 42 leads were delivered on Dec 29.' },
    'Hartford, CT': { st: 'Connecticut', name: 'Hartford', big: '37,794', label: 'permit records in the live Hartford feed', src: 'City of Hartford permit records, published on the city\'s public ArcGIS feed.', bars: null,
      extra: 'Same record format as every other market, so leads filter by trade the same way.' },
    'New York City': { st: 'New York', name: 'New York City', big: '1,628', label: 'permits issued in 7 days', src: 'NYC Department of Buildings permit records.',
      bars: [['Manhattan', 555], ['Brooklyn', 477], ['Queens', 335], ['Bronx', 196], ['Staten Island', 65]],
      trades: [['Plumbing', 258], ['HVAC', 188], ['Roofing', 123], ['Solar', 46]], extra: '' }
  };
  function barsHtml(bars) {
    var max = Math.max.apply(null, bars.map(function (b) { return b[1]; }));
    return '<div class="bars">' + bars.map(function (b) { return '<div class="bar"><span>' + esc(b[0]) + '</span><span class="t"><i style="width:' + Math.max(2, Math.round(b[1] / max * 100)) + '%"></i></span><span class="n">' + b[1].toLocaleString('en-US') + '</span></div>'; }).join('') + '</div>';
  }
  function renderMarkets() {
    $('#main').innerHTML = '<div class="page-head"><div><p class="eyebrow">Coverage</p><h1>Markets</h1><p class="sub">Permit leads for contractors across the U.S. These are the markets with verified permit data behind this workspace.</p></div><div class="head-actions"><a class="btn primary" href="#leads">Browse leads</a></div></div>' +
      '<div class="market-grid">' + MARKETS.map(function (m) {
        var i = MARKET_INFO[m]; var n = LEADS.filter(function (l) { return l.market === m; }).length;
        return '<article class="market"><div class="mh"><div class="st">' + esc(i.st) + '</div><h2>' + esc(i.name) + '</h2></div><div class="mb">' +
          '<div class="big">' + i.big + '<small>' + esc(i.label) + '</small></div>' +
          (i.bars ? barsHtml(i.bars) : '') +
          (i.trades ? '<div class="lbl" style="font-size:12px;color:var(--muted);font-weight:700;letter-spacing:.06em;text-transform:uppercase">By trade</div>' + barsHtml(i.trades) : '') +
          (i.extra ? '<p class="note" style="margin:0">' + esc(i.extra) + '</p>' : '') +
          '<p class="src">' + esc(i.src) + ' ' + n + ' sample leads from this market are in your lead file.</p>' +
          '<button class="btn" type="button" data-market="' + esc(m) + '">Show ' + esc(m) + ' leads</button>' +
          '</div></article>';
      }).join('') + '</div>';
    $$('[data-market]').forEach(function (b) { b.onclick = function () { ui.market = b.dataset.market; ui.area = ''; ui.trade = ''; ui.page = 1; location.hash = '#leads'; }; });
  }

  /* ---------- account ---------- */
  function renderAccount() {
    var p = state.profile;
    var saved = LEADS.filter(isSaved).length;
    $('#main').innerHTML = '<div class="page-head"><div><p class="eyebrow">Account</p><h1>Account &amp; plan</h1><p class="sub">Your company details, lead preferences and plan.</p></div></div>' +
      '<div class="acct-grid">' +
      '<section class="box"><h2>Company</h2><div class="profile"><span class="avatar" id="profAvatar">SW</span><div><b id="profName" style="font-size:17px;color:var(--navy)">' + esc(p.company || 'Sample workspace') + '</b><div class="muted" id="profSub">' + esc(p.trade || 'Lead Feed sample') + '</div></div></div>' +
      '<form id="profForm" class="form-grid" novalidate>' +
      '<div class="field"><label for="pCompany">Company name</label><input id="pCompany" value="' + esc(p.company || '') + '" placeholder="Your company"></div>' +
      '<div class="field"><label for="pContact">Contact name</label><input id="pContact" value="' + esc(p.contact || '') + '" placeholder="Your name"></div>' +
      '<div class="field"><label for="pEmail">Email for the morning digest</label><input id="pEmail" type="email" value="' + esc(p.email || '') + '" placeholder="you@company.com"></div>' +
      '<div class="field"><label for="pTrade">Primary trade</label><select id="pTrade">' + options(TRADES, p.trade || '', 'Choose a trade') + '</select></div>' +
      '<div class="field full"><label for="pArea">Territory</label><input id="pArea" value="' + esc(p.area || '') + '" placeholder="City, county or metro"></div>' +
      '<div class="full" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn primary" type="submit">Save details</button><span class="saved-note" id="profSaved"></span></div>' +
      '</form><p class="note" style="margin:12px 0 0">Saving sends your company details and lead preferences to Lead Central and keeps a copy in this browser.</p></section>' +
      '<section class="box"><h2>Workspace summary</h2><div class="kv" style="margin-top:0">' +
      '<div class="k">Plan</div><div>Lead Feed · sample workspace</div>' +
      '<div class="k">Leads in file</div><div>' + LEADS.length + ' public permit records</div>' +
      '<div class="k">Saved &amp; worked</div><div>' + saved + '</div>' +
      '<div class="k">Markets</div><div>' + MARKETS.join(', ') + '</div>' +
      '<div class="k">Delivery</div><div>Morning digest by email, plus this workspace and CSV export</div>' +
      '</div><a class="btn" href="#saved">Open saved leads</a></section>' +
      '</div>' +
      '<section class="box"><h2>Plans</h2><div class="plans">' +
      '<div class="plan current"><span class="tag">Shown in this sample</span><h3>Lead Feed</h3><div class="price">$149<small>/mo</small></div><div class="note">or $1,490/yr</div><ul><li>One trade, one exclusive territory</li><li>Morning permit digest</li><li>Lead workspace and CSV export</li></ul><a class="btn primary" href="https://leadcentralaz.com/subscribe.html?plan=lead-feed">Order Lead Feed</a></div>' +
      '<div class="plan"><h3>Lead Feed Metro</h3><div class="price">$299<small>/mo</small></div><div class="note">or $2,990/yr</div><ul><li>One trade across a full metro</li><li>Morning permit digest</li><li>Lead workspace and CSV export</li></ul><a class="btn" href="https://leadcentralaz.com/subscribe.html?plan=metro">Order Metro</a></div>' +
      '<div class="plan"><h3>Lead System</h3><div class="price">$2,500<small> setup</small></div><div class="note">+ $497/mo</div><ul><li>Lead feed plus follow-up system</li><li>Built and run for your company</li></ul><a class="btn" href="https://leadcentralaz.com/subscribe.html?plan=lead-system">Order Lead System</a></div>' +
      '<div class="plan"><h3>Revenue System</h3><div class="price">Custom<small> quote</small></div><div class="note">Scoped to your company</div><ul><li>Full lead-to-revenue setup</li><li>Quoted after a short call</li></ul><a class="btn" href="https://leadcentralaz.com/subscribe.html?plan=revenue">Request a quote</a></div>' +
      '</div>' +
      '<div class="invoice-note"><svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg><div><b>Payment by official invoice.</b> After you order, Lead Central emails you an official invoice, payable by ACH or wire. Nothing is charged on this page.</div></div>' +
      '</section>';
    $('#profForm').onsubmit = function (e) {
      e.preventDefault();
      var form = this;
      var button = form.querySelector('button[type="submit"]');
      var msg = $('#profSaved');
      var profile = { company: $('#pCompany').value.trim(), contact: $('#pContact').value.trim(), email: $('#pEmail').value.trim(), trade: $('#pTrade').value, area: $('#pArea').value.trim() };
      if (!profile.contact || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) {
        msg.textContent = 'Please enter your contact name and a valid email.';
        return;
      }
      if (button.disabled) return;
      button.disabled = true;
      msg.textContent = 'Sending your details…';
      window.LC_FORMS.profile(form, profile).then(function (ok) {
        button.disabled = false;
        if (!ok) { msg.textContent = window.LC_FORMS.failureText(form); return; }
        state.profile = profile;
        save();
        msg.textContent = 'Details saved and sent to Lead Central';
        var c = profile.company;
        $('#profName').textContent = c || 'Sample workspace';
        $('#profSub').textContent = profile.trade || 'Lead Feed sample';
        $('#profAvatar').textContent = initials(c || 'Sample workspace');
        updateSideAcct();
      });
    };
  }
  function initials(s) { return s.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join(''); }
  function updateSideAcct() {
    var c = state.profile.company;
    var a = $('.side .acct'); if (!a) return;
    a.querySelector('b').textContent = c || 'Sample workspace';
    a.querySelector('.avatar').textContent = initials(c || 'Sample workspace');
  }

  /* ---------- routing ---------- */
  function route() {
    var h = (location.hash || '#leads').replace('#', '');
    var view = ['leads', 'saved', 'markets', 'account'].indexOf(h) !== -1 ? h : 'leads';
    if (view !== ui.view) ui.page = 1;
    ui.view = view;
    if (openId) { openId = null; $('#drawer').classList.remove('open'); $('#scrim').classList.remove('open'); }
    $$('[data-nav]').forEach(function (a) { a.classList.toggle('active', a.dataset.nav === view); });
    $('#crumb').textContent = { leads: 'Leads', saved: 'Saved leads', markets: 'Markets', account: 'Account & plan' }[view];
    document.title = 'Lead Central — ' + { leads: 'Leads', saved: 'Saved leads', markets: 'Markets', account: 'Account & plan' }[view];
    if (view === 'markets') renderMarkets(); else if (view === 'account') renderAccount(); else renderLeads();
    updateCounts();
    closeMenu();
    window.scrollTo(0, 0);
  }
  function refresh() { if (ui.view === 'markets') renderMarkets(); else if (ui.view === 'account') renderAccount(); else renderLeads(); updateCounts(); }
  function updateCounts() { $('#navCount').textContent = LEADS.length; $('#navSaved').textContent = LEADS.filter(isSaved).length; }

  /* ---------- menu ---------- */
  function closeMenu() { $('#side').classList.remove('open'); $('#scrimNav').classList.remove('open'); $('#menuBtn').setAttribute('aria-expanded', 'false'); }
  $('#menuBtn').onclick = function () { var open = !$('#side').classList.contains('open'); $('#side').classList.toggle('open', open); $('#scrimNav').classList.toggle('open', open); $('#menuBtn').setAttribute('aria-expanded', open); };
  $('#scrimNav').onclick = closeMenu;

  $('#topSearch').addEventListener('input', function () { ui.q = this.value; ui.page = 1; if (ui.view !== 'leads' && ui.view !== 'saved') { location.hash = '#leads'; } else renderLeads(); });

  var lastMobile = window.innerWidth <= 860;
  window.addEventListener('resize', function () { var m = window.innerWidth <= 860; if (m !== lastMobile) { lastMobile = m; ui.layout = m ? 'cards' : 'table'; refresh(); } });

  window.addEventListener('hashchange', route);
  updateSideAcct();
  route();
})();
