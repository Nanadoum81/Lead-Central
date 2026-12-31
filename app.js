// Lead Central forms — Web3Forms inbox delivery + Supabase Edge Function storage/CRM sync.
(function () {
  var WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
  var WEB3FORMS_KEY = 'b9f27151-7eb3-4f7d-8809-85e49c76f481';
  var SUPABASE_EDGE_ENDPOINT = 'https://evrzrolchmycmkrwjcjk.supabase.co/functions/v1/submit-lead';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV2cnpyb2xjaG15Y21rcndqY2prIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg3NDM1MTMsImV4cCI6MjExNDMxOTUxM30.BrXEqwcxSAEJL_feS0SwY8WAA-1PNkXHbBTXcH8oZr8';

  function field(form, name) {
    return form.querySelector('[name="' + name + '"]');
  }

  function value(form, name) {
    var el = field(form, name);
    return el ? el.value.trim() : '';
  }

  function validEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  function planTag(shortPlan) {
    return 'plan-' + String(shortPlan || 'inquiry').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function sendWeb3Forms(payload) {
    var body = {};
    Object.keys(payload).forEach(function (key) { body[key] = payload[key]; });
    body.access_key = WEB3FORMS_KEY;
    return fetch(WEB3FORMS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (response) {
      return response.json().catch(function () { return {}; });
    }).then(function (data) {
      return String(data.success) === 'true';
    }).catch(function () {
      return false;
    });
  }

  function sendSupabase(record) {
    return fetch(SUPABASE_EDGE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'apikey': SUPABASE_ANON_KEY
      },
      body: JSON.stringify(record)
    }).then(function (response) {
      return response.json().catch(function () { return {}; });
    }).then(function (data) {
      return data && data.ok === true;
    }).catch(function () {
      return false;
    });
  }

  function deliver(web3Payload, dbRecord) {
    return Promise.all([sendWeb3Forms(web3Payload), sendSupabase(dbRecord)]).then(function (results) {
      return results[0] || results[1];
    });
  }

  // Mobile nav toggle on all public pages.
  var menuBtn = document.getElementById('menuBtn');
  var siteNav = document.getElementById('siteNav');
  if (menuBtn && siteNav) {
    menuBtn.addEventListener('click', function () {
      var open = siteNav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Plan buttons preselect the matching option in this page's order form.
  document.querySelectorAll('[data-plan]').forEach(function (button) {
    button.addEventListener('click', function () {
      var form = document.querySelector('.order-form');
      if (!form) return;
      var plan = field(form, 'plan');
      if (plan) plan.value = button.getAttribute('data-plan');
    });
  });

  // Hub interest / sample request form.
  var interestForm = document.getElementById('interest-form');
  if (interestForm) {
    var interestStatus = document.getElementById('form-status');
    interestForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = value(interestForm, 'name');
      var email = value(interestForm, 'email');
      var vertical = value(interestForm, 'vertical');
      var note = value(interestForm, 'note');

      if (!name || !email || !vertical) {
        interestStatus.textContent = 'Please add your name, your email, and the feed you want — then send again.';
        return;
      }
      if (!validEmail(email)) {
        interestStatus.textContent = 'That email does not look complete — check it and send again.';
        return;
      }

      var button = interestForm.querySelector('button[type="submit"]');
      button.disabled = true;
      interestStatus.textContent = 'Sending your request…';

      var shortPlan = vertical.split(' — ')[0];
      deliver(
        {
          subject: 'Lead Central interest / sample request',
          name: name,
          email: email,
          feed: vertical,
          note: note,
          source: 'leadcentralaz.com',
          tags: 'leadcentralaz.com, inquiry, ' + planTag(shortPlan)
        },
        {
          request_type: 'sample',
          source: 'leadcentralaz.com',
          feed: vertical,
          short_plan: shortPlan,
          name: name,
          email: email,
          note: note
        }
      ).then(function (ok) {
        button.disabled = false;
        interestStatus.textContent = ok
          ? 'Thanks, ' + name.split(' ')[0] + ' — your request is in. We will reply with the right sample, pricing, or launch notice for that feed.'
          : 'We could not confirm delivery just now. Please try once more in a moment — your details are still in the form.';
      });
    });
  }

  // Feed order forms (official invoice via ACH or domestic wire).
  document.querySelectorAll('.order-form').forEach(function (form) {
    var status = form.querySelector('.form-status');
    var panel = form.querySelector('.invoice-panel');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = value(form, 'name');
      var business = value(form, 'business');
      var email = value(form, 'email');
      var phone = value(form, 'phone');
      var tradeField = field(form, 'trade');
      var trade = tradeField ? tradeField.value : '';
      var territoryField = field(form, 'territory');
      var territory = territoryField ? territoryField.value.trim() : '';
      var planSelect = field(form, 'plan');
      var plan = planSelect ? planSelect.value : '';
      var option = planSelect ? planSelect.options[planSelect.selectedIndex] : null;

      if (!name || !business || !email || !phone || !plan) {
        status.textContent = 'Please complete your name, business, email, phone, and plan — then submit again.';
        return;
      }
      if (tradeField && !trade) {
        status.textContent = 'Please choose your trade — then submit again.';
        return;
      }
      if (territoryField && !territory) {
        status.textContent = 'Please enter your territory or metro.';
        return;
      }
      if (!validEmail(email)) {
        status.textContent = 'That email does not look complete — check it and submit again.';
        return;
      }
      if (phone.replace(/\D/g, '').length < 7) {
        status.textContent = 'That phone number does not look complete — check it and submit again.';
        return;
      }

      var amount = option ? option.getAttribute('data-amount') : '';
      var shortPlan = option ? option.getAttribute('data-short-plan') : plan;
      var cycle = option ? option.getAttribute('data-cycle') : 'monthly';

      if (panel) {
        var amtEl = panel.querySelector('.invoice-amount');
        if (amtEl) amtEl.textContent = amount || plan;
        var planEl = panel.querySelector('.invoice-plan');
        if (planEl) planEl.textContent = plan;
        var cycEl = panel.querySelector('.invoice-cycle');
        if (cycEl) {
          cycEl.textContent = cycle === 'monthly'
            ? 'This monthly plan is invoiced each month. No card is kept on file, and you can cancel anytime by simply not renewing.'
            : (cycle === 'annual'
              ? 'This annual plan is one invoice for the year — no monthly renewal and no card on file.'
              : (cycle === 'custom'
                ? 'We will review your scope and follow up with a tailored proposal and invoice.'
                : 'One-time invoice. No subscription, no card on file, and no renewal.'));
        }
      }

      var button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      status.textContent = 'Submitting your order…';

      var feedName = form.getAttribute('data-feed') || 'Lead Central';
      var web3Payload = {
        subject: 'Lead Central order — ' + feedName + ' — ' + shortPlan,
        feed: feedName,
        plan: plan,
        amount: amount || 'Custom quote',
        name: name,
        business: business,
        email: email,
        phone: phone,
        payment: 'Official Lead Central invoice (ACH bank transfer or domestic wire)',
        source: 'leadcentralaz.com',
        tags: 'leadcentralaz.com, order, ' + planTag(shortPlan)
      };
      if (trade) web3Payload.trade = trade;
      if (territory) web3Payload.territory = territory;

      var dbRecord = {
        request_type: 'order',
        source: 'leadcentralaz.com',
        feed: feedName,
        plan: plan,
        short_plan: shortPlan,
        amount: amount || 'Custom quote',
        name: name,
        business: business,
        email: email,
        phone: phone,
        trade: trade || null,
        territory: territory || null
      };

      deliver(web3Payload, dbRecord).then(function (ok) {
        button.disabled = false;
        if (ok) {
          status.textContent = 'Order received. We will email your official Lead Central invoice to ' + email + '.';
          if (panel) {
            panel.hidden = false;
            panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        } else {
          status.textContent = 'We could not confirm delivery just now. Please try once more in a moment — your details are still in the form.';
        }
      });
    });
  });
})();
