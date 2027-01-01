/* Lead Central — Live Client Portal (Supabase Auth + RLS-scoped leads & server-side notes) */
(function () {
  var SUPABASE_URL = 'https://evrzrolchmycmkrwjcjk.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV2cnpyb2xjaG15Y21rcndqY2prIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg3NDM1MTMsImV4cCI6MjExNDMxOTUxM30.BrXEqwcxSAEJL_feS0SwY8WAA-1PNkXHbBTXcH8oZr8';
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var STATUSES = [
    { id: 'new', label: 'New' },
    { id: 'called', label: 'Called' },
    { id: 'quoted', label: 'Quoted' },
    { id: 'won', label: 'Won' },
    { id: 'skip', label: 'Skip' }
  ];
  var STATUS_LABEL = {};
  STATUSES.forEach(function (s) { STATUS_LABEL[s.id] = s.label; });

  var SESSION = null;
  var CLIENT = null;
  var LEADS = [];
  var LEAD_STATE = {};
  var LATEST_DATE = null;
  var authMode = 'magic';
  var openId = null;

  var ui = {
    view: 'leads',
    q: '',
    market: 'all',
    trade: 'all',
    status: 'all',
    days: 30,
    onlyNewToday: false,
    sort: 'newest',
    layout: window.innerWidth <= 860 ? 'cards' : 'table',
    page: 1,
    perPage: 25
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtMoney(v) {
    if (v == null || v === '' || isNaN(Number(v))) return '—';
    return '$' + Math.round(Number(v)).toLocaleString('en-US');
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso + 'T12:00:00');
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  function initials(name) {
    var parts = String(name || 'LC').trim().split(/\s+/).filter(Boolean);
    return ((parts[0] ? parts[0][0] : 'L') + (parts[1] ? parts[1][0] : (parts[0] && parts[0][1] ? parts[0][1] : 'C'))).toUpperCase();
  }
  function planLabel(plan) {
    return plan === 'metro' ? 'Lead Feed Metro ($299/mo)' : 'Lead Feed ($149/mo)';
  }
  function isNewToday(l) {
    if (!l || !l.issued) return false;
    var todayIso = new Date().toISOString().slice(0, 10);
    return l.issued === todayIso || (LATEST_DATE && l.issued === LATEST_DATE);
  }
  function getState(id) {
    return LEAD_STATE[id] || { status: 'new', saved: false, notes: '' };
  }
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  function setAuthMsg(type, text) {
    var el = $('#authMsg');
    el.className = 'auth-msg' + (type ? ' ' + type : '');
    el.textContent = text || '';
  }

  $$('.auth-tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      authMode = btn.dataset.authMode;
      $$('.auth-tab').forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      var passWrap = $('#authPassWrap');
      var passInput = $('#authPassword');
      var submit = $('#authSubmit');
      if (authMode === 'password') {
        passWrap.hidden = false;
        passInput.required = true;
        submit.textContent = 'Sign in';
      } else {
        passWrap.hidden = true;
        passInput.required = false;
        submit.textContent = 'Send sign-in link';
      }
      setAuthMsg('', '');
    });
  });

  $('#authForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var email = ($('#authEmail').value || '').trim().toLowerCase();
    var password = $('#authPassword').value || '';
    var submit = $('#authSubmit');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthMsg('err', 'Enter a valid work email address.');
      return;
    }
    submit.disabled = true;
    setAuthMsg('', '');
    try {
      if (authMode === 'password') {
        if (!password) {
          setAuthMsg('err', 'Enter your password, or switch to Email link.');
          submit.disabled = false;
          return;
        }
        var res = await sb.auth.signInWithPassword({ email: email, password: password });
        if (res.error) {
          setAuthMsg('err', res.error.message || 'Invalid email or password.');
        } else if (res.data && res.data.session) {
          await enterWorkspace(res.data.session);
        }
      } else {
        var otp = await sb.auth.signInWithOtp({
          email: email,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: window.location.origin + '/crm/'
          }
        });
        if (otp.error) {
          var msg = otp.error.message || '';
          if (/signup|not found|not allowed|user/i.test(msg)) {
            setAuthMsg('err', 'This email is not registered to an active Lead Central workspace. Use the email your invite was sent to, or start a subscription below.');
          } else {
            setAuthMsg('err', msg);
          }
        } else {
          setAuthMsg('ok', 'Sign-in link sent to ' + email + '. Open the email on this device to enter your workspace.');
        }
      }
    } catch (err) {
      setAuthMsg('err', 'Could not reach Lead Central sign-in. Please try again.');
    }
    submit.disabled = false;
  });

  async function signOut() {
    await sb.auth.signOut();
    SESSION = null;
    CLIENT = null;
    LEADS = [];
    LEAD_STATE = {};
    showAuth();
  }
  $('#sideSignOut').addEventListener('click', signOut);

  function showAuth() {
    $('#authView').hidden = false;
    $('#appView').hidden = true;
    $('#mobileNav').hidden = true;
    document.title = 'Lead Central — Client Portal';
  }

  function showApp() {
    $('#authView').hidden = true;
    $('#appView').hidden = false;
    $('#mobileNav').hidden = false;
  }

  async function enterWorkspace(session) {
    SESSION = session;
    showApp();
    $('#main').innerHTML = '<div class="empty"><h3>Loading your territory feed...</h3><p>Fetching verified permits and saved pipeline state.</p></div>';

    var cRes = await sb.from('clients').select('*').eq('user_id', session.user.id).maybeSingle();
    if (cRes.error || !cRes.data) {
      $('#main').innerHTML = '<div class="empty"><h3>Workspace not provisioned</h3><p>Your account (' + esc(session.user.email) + ') does not have an active Lead Central territory assigned yet. Reply to your welcome email or contact support to activate your feed.</p><p style="margin-top:14px"><button class="btn primary" id="noClientOut">Sign out</button></p></div>';
      var outBtn = $('#noClientOut');
      if (outBtn) outBtn.onclick = signOut;
      return;
    }
    CLIENT = cRes.data;
    updateSideAcct();

    var results = await Promise.all([
      sb.from('leads').select('*').order('issued_date', { ascending: false }).limit(1000),
      sb.from('client_lead_state').select('*').eq('client_id', CLIENT.id)
    ]);

    if (results[0].error) {
      $('#main').innerHTML = '<div class="empty"><h3>Could not load leads</h3><p>' + esc(results[0].error.message) + '</p></div>';
      return;
    }

    LEADS = (results[0].data || []).map(function (r) {
      return {
        id: r.id,
        permitKey: r.permit_key,
        permit: r.permit_number,
        market: r.market,
        state: r.state,
        area: r.area,
        zip: r.zip || '',
        address: r.address,
        trade: r.trade,
        permitType: r.permit_type || '',
        description: r.description || '',
        issued: r.issued_date,
        value: r.valuation != null ? Number(r.valuation) : null,
        contractor: r.contractor || '',
        source: r.source || ''
      };
    });

    LATEST_DATE = LEADS.length ? LEADS[0].issued : null;
    LEAD_STATE = {};
    (results[1].data || []).forEach(function (st) {
      LEAD_STATE[st.lead_id] = {
        status: st.status || 'new',
        saved: !!st.saved,
        notes: st.notes || '',
        updated_at: st.updated_at
      };
    });

    updateCounts();
    route();
  }

  function updateSideAcct() {
    if (!CLIENT) return;
    $('#sideAvatar').textContent = initials(CLIENT.company);
    $('#sideCompany').textContent = CLIENT.company;
    $('#sidePlan').textContent = CLIENT.plan === 'metro' ? 'Lead Feed Metro' : 'Lead Feed · Exclusive';
    var pill = $('#livePill');
    var pillText = $('#planPillText');
    if (CLIENT.status === 'paused') {
      pill.classList.add('paused');
      pillText.textContent = 'Account paused';
    } else {
      pill.classList.remove('paused');
      pillText.textContent = (CLIENT.plan === 'metro' ? 'Metro feed' : 'Exclusive feed') + ' · Live';
    }
  }

  async function saveLeadState(leadId, patch) {
    if (!CLIENT) return false;
    var cur = getState(leadId);
    var next = {
      client_id: CLIENT.id,
      lead_id: leadId,
      status: patch.status !== undefined ? patch.status : cur.status,
      saved: patch.saved !== undefined ? !!patch.saved : cur.saved,
      notes: patch.notes !== undefined ? patch.notes : cur.notes
    };
    LEAD_STATE[leadId] = { status: next.status, saved: next.saved, notes: next.notes };
    updateCounts();
    var res = await sb.from('client_lead_state').upsert(next, { onConflict: 'client_id,lead_id' });
    if (res.error) {
      toast('Could not save change: ' + res.error.message);
      return false;
    }
    return true;
  }

  function filteredLeads() {
    var list = LEADS.slice();
    if (ui.view === 'saved') {
      list = list.filter(function (l) { return getState(l.id).saved; });
    }
    if (ui.onlyNewToday) {
      list = list.filter(isNewToday);
    }
    if (ui.market !== 'all') {
      list = list.filter(function (l) { return l.market === ui.market; });
    }
    if (ui.trade !== 'all') {
      list = list.filter(function (l) { return l.trade === ui.trade; });
    }
    if (ui.status !== 'all') {
      list = list.filter(function (l) { return getState(l.id).status === ui.status; });
    }
    if (ui.days && ui.days < 365) {
      var cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - ui.days);
      var cutIso = cutoff.toISOString().slice(0, 10);
      list = list.filter(function (l) { return l.issued >= cutIso; });
    }
    if (ui.q.trim()) {
      var q = ui.q.trim().toLowerCase();
      list = list.filter(function (l) {
        var st = getState(l.id);
        return (
          (l.address || '').toLowerCase().indexOf(q) >= 0 ||
          (l.permit || '').toLowerCase().indexOf(q) >= 0 ||
          (l.description || '').toLowerCase().indexOf(q) >= 0 ||
          (l.area || '').toLowerCase().indexOf(q) >= 0 ||
          (l.zip || '').toLowerCase().indexOf(q) >= 0 ||
          (l.contractor || '').toLowerCase().indexOf(q) >= 0 ||
          (st.notes || '').toLowerCase().indexOf(q) >= 0
        );
      });
    }
    list.sort(function (a, b) {
      if (ui.sort === 'value') return (b.value || 0) - (a.value || 0);
      if (ui.sort === 'oldest') return (a.issued || '').localeCompare(b.issued || '');
      return (b.issued || '').localeCompare(a.issued || '') || (b.value || 0) - (a.value || 0);
    });
    return list;
  }

  function exportCsv(rows) {
    var cols = ['issued', 'market', 'area', 'zip', 'address', 'trade', 'permitType', 'permit', 'value', 'contractor', 'description', 'status', 'saved', 'notes', 'source'];
    var header = ['Issued Date', 'Market', 'City/Area', 'ZIP', 'Address', 'Trade', 'Permit Type', 'Permit #', 'Valuation', 'Contractor', 'Scope', 'Status', 'Saved', 'Notes', 'Source'];
    function q(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
    var lines = [header.map(q).join(',')];
    rows.forEach(function (l) {
      var st = getState(l.id);
      var row = cols.map(function (c) {
        if (c === 'status') return st.status;
        if (c === 'saved') return st.saved ? 'Yes' : 'No';
        if (c === 'notes') return st.notes || '';
        return l[c];
      });
      lines.push(row.map(q).join(','));
    });
    var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'lead-central-' + (CLIENT ? CLIENT.company.toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'leads') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Exported ' + rows.length + ' leads to CSV');
  }

  function renderLeads() {
    var rows = filteredLeads();
    var total = rows.length;
    var pages = Math.max(1, Math.ceil(total / ui.perPage));
    if (ui.page > pages) ui.page = pages;
    var slice = rows.slice((ui.page - 1) * ui.perPage, ui.page * ui.perPage);

    var markets = Array.from(new Set(LEADS.map(function (l) { return l.market; }))).sort();
    var trades = Array.from(new Set(LEADS.map(function (l) { return l.trade; }))).sort();
    var newCount = LEADS.filter(isNewToday).length;
    var savedCount = LEADS.filter(function (l) { return getState(l.id).saved; }).length;
    var activeCount = LEADS.filter(function (l) { var s = getState(l.id).status; return s === 'called' || s === 'quoted' || s === 'won'; }).length;

    var html = '';
    if (CLIENT && CLIENT.status === 'paused') {
      html += '<div class="banner-paused"><strong>Subscription paused.</strong> New permit delivery is paused on this account. Reply to your Lead Central invoice email to reactivate your territory.</div>';
    }

    html += '<div class="head-row"><div><h1>' + (ui.view === 'saved' ? 'Saved leads' : 'Your permit leads') + '</h1><p class="sub">' + esc(CLIENT ? CLIENT.company : '') + ' · ' + esc((CLIENT && CLIENT.trades || []).join(', ')) + ' · ' + esc((CLIENT && CLIENT.territories || []).join(', ')) + '</p></div>';
    html += '<div class="actions"><button class="btn" id="csvBtn">Export CSV (' + total + ')</button></div></div>';

    html += '<div class="kpis">' +
      '<div class="kpi"><span>Total in feed</span><b>' + LEADS.length + '</b></div>' +
      '<div class="kpi"><span>New today</span><b>' + newCount + '</b></div>' +
      '<div class="kpi"><span>Saved</span><b>' + savedCount + '</b></div>' +
      '<div class="kpi"><span>In pipeline</span><b>' + activeCount + '</b></div>' +
    '</div>';

    html += '<div class="filters">' +
      '<button type="button" class="pill-filter' + (ui.onlyNewToday ? ' active' : '') + '" id="newTodayToggle">New today (' + newCount + ')</button>' +
      '<select id="fMarket" aria-label="Filter by market"><option value="all">All markets</option>' + markets.map(function (m) { return '<option value="' + esc(m) + '"' + (ui.market === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select>' +
      '<select id="fTrade" aria-label="Filter by trade"><option value="all">All trades</option>' + trades.map(function (t) { return '<option value="' + esc(t) + '"' + (ui.trade === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>' +
      '<select id="fStatus" aria-label="Filter by status"><option value="all">All statuses</option>' + STATUSES.map(function (s) { return '<option value="' + s.id + '"' + (ui.status === s.id ? ' selected' : '') + '>' + s.label + '</option>'; }).join('') + '</select>' +
      '<select id="fDays" aria-label="Date range">' +
        '<option value="7"' + (ui.days === 7 ? ' selected' : '') + '>Last 7 days</option>' +
        '<option value="14"' + (ui.days === 14 ? ' selected' : '') + '>Last 14 days</option>' +
        '<option value="30"' + (ui.days === 30 ? ' selected' : '') + '>Last 30 days</option>' +
        '<option value="365"' + (ui.days === 365 ? ' selected' : '') + '>All dates</option>' +
      '</select>' +
      '<select id="fSort" aria-label="Sort leads">' +
        '<option value="newest"' + (ui.sort === 'newest' ? ' selected' : '') + '>Newest first</option>' +
        '<option value="value"' + (ui.sort === 'value' ? ' selected' : '') + '>Highest value</option>' +
        '<option value="oldest"' + (ui.sort === 'oldest' ? ' selected' : '') + '>Oldest first</option>' +
      '</select>' +
    '</div>';

    if (!slice.length) {
      html += '<div class="empty"><h3>No matching leads</h3><p>Try clearing a filter or expanding the date range.</p></div>';
    } else if (ui.layout === 'cards') {
      html += '<div class="cards">' + slice.map(function (l) {
        var st = getState(l.id);
        return '<article class="card" data-open="' + esc(l.id) + '">' +
          '<div class="card-top"><div><b>' + esc(l.address) + '</b>' + (isNewToday(l) ? '<span class="new-today-badge">New today</span>' : '') + '<div class="muted">' + esc(l.area) + (l.zip ? ' ' + esc(l.zip) : '') + ' · #' + esc(l.permit) + '</div></div>' +
          '<button type="button" class="star' + (st.saved ? ' on' : '') + '" data-star="' + esc(l.id) + '" aria-label="Save lead">&#9733;</button></div>' +
          '<p class="card-desc">' + esc(l.description) + '</p>' +
          '<div class="card-meta"><span class="tag">' + esc(l.trade) + '</span><span>' + fmtDate(l.issued) + '</span><span>' + fmtMoney(l.value) + '</span><span class="st st-' + esc(st.status) + '">' + esc(STATUS_LABEL[st.status] || st.status) + '</span></div>' +
        '</article>';
      }).join('') + '</div>';
    } else {
      html += '<div class="tbl-wrap"><table class="tbl"><thead><tr>' +
        '<th></th><th>Address &amp; Permit</th><th>Trade</th><th>Scope</th><th>Issued</th><th>Value</th><th>Status</th>' +
      '</tr></thead><tbody>' + slice.map(function (l) {
        var st = getState(l.id);
        return '<tr class="' + (isNewToday(l) ? 'is-new-today' : '') + '" data-open="' + esc(l.id) + '">' +
          '<td><button type="button" class="star' + (st.saved ? ' on' : '') + '" data-star="' + esc(l.id) + '" aria-label="Save lead">&#9733;</button></td>' +
          '<td><b>' + esc(l.address) + '</b>' + (isNewToday(l) ? '<span class="new-today-badge">New today</span>' : '') + '<div class="muted">' + esc(l.area) + ', ' + esc(l.state) + ' ' + esc(l.zip) + ' · #' + esc(l.permit) + '</div></td>' +
          '<td><span class="tag">' + esc(l.trade) + '</span></td>' +
          '<td class="desc-cell">' + esc(l.description.slice(0, 140)) + (l.description.length > 140 ? '…' : '') + (st.notes ? '<div class="note-preview">Note: ' + esc(st.notes.slice(0, 60)) + '</div>' : '') + '</td>' +
          '<td>' + fmtDate(l.issued) + '</td>' +
          '<td>' + fmtMoney(l.value) + '</td>' +
          '<td><span class="st st-' + esc(st.status) + '">' + esc(STATUS_LABEL[st.status] || st.status) + '</span></td>' +
        '</tr>';
      }).join('') + '</tbody></table></div>';
    }

    if (pages > 1) {
      html += '<div class="pager"><button class="btn" id="prevPg"' + (ui.page <= 1 ? ' disabled' : '') + '>Previous</button><span>Page ' + ui.page + ' of ' + pages + ' (' + total + ' leads)</span><button class="btn" id="nextPg"' + (ui.page >= pages ? ' disabled' : '') + '>Next</button></div>';
    }

    $('#main').innerHTML = html;

    $('#csvBtn').onclick = function () { exportCsv(rows); };
    $('#newTodayToggle').onclick = function () { ui.onlyNewToday = !ui.onlyNewToday; ui.page = 1; renderLeads(); };
    $('#fMarket').onchange = function () { ui.market = this.value; ui.page = 1; renderLeads(); };
    $('#fTrade').onchange = function () { ui.trade = this.value; ui.page = 1; renderLeads(); };
    $('#fStatus').onchange = function () { ui.status = this.value; ui.page = 1; renderLeads(); };
    $('#fDays').onchange = function () { ui.days = Number(this.value); ui.page = 1; renderLeads(); };
    $('#fSort').onchange = function () { ui.sort = this.value; ui.page = 1; renderLeads(); };
    if ($('#prevPg')) $('#prevPg').onclick = function () { ui.page = Math.max(1, ui.page - 1); renderLeads(); };
    if ($('#nextPg')) $('#nextPg').onclick = function () { ui.page = Math.min(pages, ui.page + 1); renderLeads(); };

    $$('[data-star]').forEach(function (btn) {
      btn.onclick = async function (e) {
        e.stopPropagation();
        var id = btn.dataset.star;
        var nextSaved = !getState(id).saved;
        btn.classList.toggle('on', nextSaved);
        await saveLeadState(id, { saved: nextSaved });
        toast(nextSaved ? 'Saved to your list' : 'Removed from saved');
        if (ui.view === 'saved') renderLeads();
      };
    });

    $$('[data-open]').forEach(function (el) {
      el.onclick = function () { openDrawer(el.dataset.open); };
    });
  }

  function openDrawer(id) {
    var l = LEADS.find(function (x) { return x.id === id; });
    if (!l) return;
    openId = id;
    var st = getState(id);
    var d = $('#drawer');
    d.innerHTML =
      '<div class="d-head"><div><div class="tag">' + esc(l.trade) + '</div><h2 id="drawerTitle">' + esc(l.address) + '</h2><div class="muted">' + esc(l.area) + ', ' + esc(l.state) + ' ' + esc(l.zip) + '</div></div>' +
      '<button class="icon-btn" id="closeDrawer" aria-label="Close details">&times;</button></div>' +
      '<div class="d-body">' +
        '<div class="d-grid">' +
          '<div><span>Permit #</span><b>' + esc(l.permit) + '</b></div>' +
          '<div><span>Issued</span><b>' + fmtDate(l.issued) + '</b></div>' +
          '<div><span>Valuation</span><b>' + fmtMoney(l.value) + '</b></div>' +
          '<div><span>Permit type</span><b>' + esc(l.permitType || 'Building') + '</b></div>' +
          '<div><span>Contractor / Applicant</span><b>' + esc(l.contractor || 'Not listed on permit') + '</b></div>' +
          '<div><span>Source</span><b>' + esc(l.source) + '</b></div>' +
        '</div>' +
        '<div class="d-section"><h3>Scope of work</h3><p>' + esc(l.description) + '</p></div>' +
        '<div class="d-section"><h3>Lead status</h3><div class="st-row">' +
          STATUSES.map(function (s) {
            return '<button type="button" class="st-btn' + (st.status === s.id ? ' on' : '') + '" data-set-status="' + s.id + '">' + s.label + '</button>';
          }).join('') +
        '</div></div>' +
        '<div class="d-section"><label class="d-label" for="drawerNotes">Notes (synced to your account)</label>' +
          '<textarea id="drawerNotes" rows="4" placeholder="Call outcomes, callback time, quote amount...">' + esc(st.notes || '') + '</textarea>' +
          '<div style="display:flex;gap:10px;margin-top:10px">' +
            '<button type="button" class="btn primary" id="saveNotesBtn">Save notes</button>' +
            '<button type="button" class="btn" id="drawerStarBtn">' + (st.saved ? 'Saved ★' : 'Save lead ☆') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    d.classList.add('open');
    d.setAttribute('aria-hidden', 'false');
    $('#scrim').classList.add('open');

    $('#closeDrawer').onclick = closeDrawer;
    $$('[data-set-status]', d).forEach(function (b) {
      b.onclick = async function () {
        var next = b.dataset.setStatus;
        $$('[data-set-status]', d).forEach(function (x) { x.classList.toggle('on', x === b); });
        await saveLeadState(id, { status: next });
        toast('Status updated to ' + STATUS_LABEL[next]);
        renderLeads();
      };
    });
    $('#saveNotesBtn').onclick = async function () {
      var val = $('#drawerNotes').value;
      var ok = await saveLeadState(id, { notes: val });
      if (ok) {
        toast('Notes saved');
        renderLeads();
      }
    };
    $('#drawerStarBtn').onclick = async function () {
      var next = !getState(id).saved;
      await saveLeadState(id, { saved: next });
      this.textContent = next ? 'Saved ★' : 'Save lead ☆';
      toast(next ? 'Saved to your list' : 'Removed from saved');
      renderLeads();
    };
  }

  function closeDrawer() {
    openId = null;
    $('#drawer').classList.remove('open');
    $('#drawer').setAttribute('aria-hidden', 'true');
    $('#scrim').classList.remove('open');
  }
  $('#scrim').onclick = closeDrawer;

  function renderMarkets() {
    var byMarket = {};
    LEADS.forEach(function (l) {
      byMarket[l.market] = (byMarket[l.market] || 0) + 1;
    });
    var html = '<div class="head-row"><div><h1>Your territories &amp; trades</h1><p class="sub">Your feed is scoped to your assigned trades and exclusive territories.</p></div></div>';
    html += '<div class="kpis">' +
      '<div class="kpi"><span>Plan</span><b>' + (CLIENT.plan === 'metro' ? 'Metro' : 'Lead Feed') + '</b></div>' +
      '<div class="kpi"><span>Active trades</span><b>' + (CLIENT.trades || []).length + '</b></div>' +
      '<div class="kpi"><span>Assigned territories</span><b>' + (CLIENT.territories || []).length + '</b></div>' +
      '<div class="kpi"><span>Leads available</span><b>' + LEADS.length + '</b></div>' +
    '</div>';
    html += '<div class="panel-grid">' +
      '<div class="panel"><h3>Assigned trades</h3><div class="chip-row">' + (CLIENT.trades || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div></div>' +
      '<div class="panel"><h3>Assigned territories</h3><div class="chip-row">' + (CLIENT.territories || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div></div>' +
    '</div>';
    html += '<div class="panel" style="margin-top:16px"><h3>Leads by market</h3><ul class="m-list">' +
      Object.keys(byMarket).sort().map(function (m) { return '<li><b>' + esc(m) + '</b><span>' + byMarket[m] + ' permits</span></li>'; }).join('') +
    '</ul></div>';
    $('#main').innerHTML = html;
  }

  function renderAccount() {
    var html = '<div class="head-row"><div><h1>Account &amp; plan</h1><p class="sub">Manage your Lead Central subscriber profile and sign-in preferences.</p></div></div>';
    html += '<div class="panel-grid">' +
      '<div class="panel"><h3>Subscriber details</h3>' +
        '<dl class="kv">' +
          '<dt>Company</dt><dd>' + esc(CLIENT.company) + '</dd>' +
          '<dt>Account email</dt><dd>' + esc(CLIENT.email) + '</dd>' +
          '<dt>Plan</dt><dd>' + esc(planLabel(CLIENT.plan)) + '</dd>' +
          '<dt>Status</dt><dd>' + esc(CLIENT.status === 'active' ? 'Active' : 'Paused') + '</dd>' +
          '<dt>Trades</dt><dd>' + esc((CLIENT.trades || []).join(', ')) + '</dd>' +
          '<dt>Territories</dt><dd>' + esc((CLIENT.territories || []).join(', ')) + '</dd>' +
        '</dl>' +
        '<div style="margin-top:16px"><button type="button" class="btn" id="acctSignOut">Sign out</button></div>' +
      '</div>' +
      '<div class="panel"><h3>Optional password sign-in</h3>' +
        '<p class="muted" style="margin-top:0">You can always sign in with an email link, or set a password below for direct sign-in.</p>' +
        '<form id="passUpdateForm">' +
          '<label class="auth-field"><span>New password (min 8 characters)</span><input id="newPassInput" type="password" minlength="8" autocomplete="new-password" required></label>' +
          '<button type="submit" class="btn primary" id="newPassBtn">Save password</button>' +
          '<div class="auth-msg" id="passMsg" role="alert"></div>' +
        '</form>' +
      '</div>' +
    '</div>';
    $('#main').innerHTML = html;

    $('#acctSignOut').onclick = signOut;
    $('#passUpdateForm').onsubmit = async function (e) {
      e.preventDefault();
      var pw = $('#newPassInput').value;
      var msg = $('#passMsg');
      if (pw.length < 8) {
        msg.className = 'auth-msg err';
        msg.textContent = 'Password must be at least 8 characters.';
        return;
      }
      var res = await sb.auth.updateUser({ password: pw });
      if (res.error) {
        msg.className = 'auth-msg err';
        msg.textContent = res.error.message;
      } else {
        msg.className = 'auth-msg ok';
        msg.textContent = 'Password updated. You can now sign in with email link or password.';
        $('#newPassInput').value = '';
      }
    };
  }

  function route() {
    if (!CLIENT) return;
    var hash = (location.hash || '#leads').replace('#', '');
    var view = ['leads', 'saved', 'markets', 'account'].indexOf(hash) >= 0 ? hash : 'leads';
    if (view !== ui.view) ui.page = 1;
    ui.view = view;
    closeDrawer();
    $$('[data-nav]').forEach(function (a) { a.classList.toggle('active', a.dataset.nav === view); });
    var titles = { leads: 'Leads', saved: 'Saved leads', markets: 'Territories', account: 'Account & plan' };
    $('#crumb').textContent = titles[view];
    document.title = 'Lead Central — ' + titles[view];
    if (view === 'markets') renderMarkets();
    else if (view === 'account') renderAccount();
    else renderLeads();
    updateCounts();
    closeMenu();
    window.scrollTo(0, 0);
  }

  function updateCounts() {
    $('#navCount').textContent = LEADS.length;
    $('#navSaved').textContent = LEADS.filter(function (l) { return getState(l.id).saved; }).length;
  }

  function closeMenu() {
    $('#side').classList.remove('open');
    $('#scrimNav').classList.remove('open');
    $('#menuBtn').setAttribute('aria-expanded', 'false');
  }
  $('#menuBtn').onclick = function () {
    var open = !$('#side').classList.contains('open');
    $('#side').classList.toggle('open', open);
    $('#scrimNav').classList.toggle('open', open);
    $('#menuBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  $('#scrimNav').onclick = closeMenu;

  $('#topSearch').addEventListener('input', function () {
    ui.q = this.value;
    ui.page = 1;
    if (ui.view !== 'leads' && ui.view !== 'saved') location.hash = '#leads';
    else renderLeads();
  });

  var lastMobile = window.innerWidth <= 860;
  window.addEventListener('resize', function () {
    var m = window.innerWidth <= 860;
    if (m !== lastMobile) {
      lastMobile = m;
      ui.layout = m ? 'cards' : 'table';
      if (CLIENT && (ui.view === 'leads' || ui.view === 'saved')) renderLeads();
    }
  });
  window.addEventListener('hashchange', route);

  sb.auth.onAuthStateChange(function (event, session) {
    if (event === 'SIGNED_OUT') {
      SESSION = null; CLIENT = null; LEADS = []; LEAD_STATE = {};
      showAuth();
    } else if (session && (!SESSION || SESSION.user.id !== session.user.id)) {
      enterWorkspace(session);
    }
  });

  sb.auth.getSession().then(function (res) {
    if (res.data && res.data.session) {
      enterWorkspace(res.data.session);
    } else {
      showAuth();
    }
  });
})();
