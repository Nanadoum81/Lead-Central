// Lead Central forms — one delivery endpoint for hub interest/sample
// requests and every order form.
// Endpoint: Web3Forms API for nanadoum81@gmail.com (switched 2026-11-05
// after FormSubmit suffered a full outage — both its form and AJAX
// endpoints returned 522). The public forms also carry the matching
// non-AJAX action as a no-JavaScript fallback.
(function () {
  var ENDPOINT = 'https://api.web3forms.com/submit';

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

  var PAY_NOTE = 'After you order, we email you an official Lead Central invoice, payable by ACH bank transfer or domestic wire.';

  function planTag(shortPlan) {
    return 'plan-' + String(shortPlan || 'inquiry').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function send(form, payload) {
    var body = {};
    Object.keys(payload).forEach(function (key) { body[key] = payload[key]; });
    body.access_key = 'b9f27151-7eb3-4f7d-8809-85e49c76f481';
    return fetch(ENDPOINT, {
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

  // Plan buttons preselect the matching option in this page's order form.
  document.querySelectorAll('[data-plan]').forEach(function (button) {
    button.addEventListener('click', function () {
      var form = document.querySelector('.zelle-order-form');
      if (!form) return;
      var plan = field(form, 'plan');
      if (plan) plan.value = button.getAttribute('data-plan');
    });
  });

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
        interestStatus.textContent = 'That email doesn\'t look complete — check it and send again.';
        return;
      }

      var button = interestForm.querySelector('button[type="submit"]');
      button.disabled = true;
      interestStatus.textContent = 'Sending your request…';
      send(interestForm, {
        subject: 'Lead Central interest / sample request',
        name: name,
        email: email,
        feed: vertical,
        note: note,
        source: 'leadcentralaz.com',
        tags: 'leadcentralaz.com, inquiry, ' + planTag(vertical.split(' — ')[0])
      }).then(function (ok) {
        button.disabled = false;
        interestStatus.textContent = ok
          ? 'Thanks, ' + name.split(' ')[0] + ' — your request is in. We\'ll come back with the right sample, pricing, or launch notice for that feed.'
          : 'We couldn\'t confirm delivery just now. Please try once more in a moment — your details are still in the form.';
      });
    });
  }

  document.querySelectorAll('.zelle-order-form').forEach(function (form) {
    var status = form.querySelector('.form-status');
    var panel = form.querySelector('.zelle-instructions');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = value(form, 'name');
      var business = value(form, 'business');
      var email = value(form, 'email');
      var phone = value(form, 'phone');
      var tradeField = field(form, 'trade');
      var trade = tradeField ? tradeField.value : '';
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
      if (!validEmail(email)) {
        status.textContent = 'That email doesn\'t look complete — check it and submit again.';
        return;
      }
      if (phone.replace(/\D/g, '').length < 7) {
        status.textContent = 'That phone number doesn\'t look complete — check it and submit again.';
        return;
      }

      var territoryField = field(form, 'territory');
      var territory = territoryField ? territoryField.value.trim() : '';
      if (territoryField && !territory) {
        status.textContent = 'Please enter your territory or metro.';
        return;
      }
      var amount = option.getAttribute('data-amount');
      var shortPlan = option.getAttribute('data-short-plan');
      var cycle = option.getAttribute('data-cycle');
      panel.querySelector('.zelle-amount').textContent = amount;
      var planOut = panel.querySelector('.order-plan');
      if (planOut) planOut.textContent = plan;
      panel.querySelector('.zelle-cycle').textContent = cycle === 'monthly'
        ? 'This monthly plan is invoiced each month. No card is kept on file, and you can cancel anytime by simply not renewing.'
        : (cycle === 'annual'
          ? 'This annual plan is one invoice for the year — no monthly renewal and no card on file.'
          : (cycle === 'system'
            ? 'Lead System is invoiced as the setup fee, then monthly. No card is kept on file.'
            : (cycle === 'quote'
              ? 'We will follow up with a custom quote for your company.'
              : 'This is a one-time invoice — no subscription, no renewal, and no card on file.')));

      var button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      status.textContent = 'Sending your order details…';
      var payload = {
        subject: 'Lead Central order — ' + form.getAttribute('data-feed') + ' — ' + shortPlan,
        feed: form.getAttribute('data-feed'),
        name: name,
        business: business,
        email: email,
        phone: phone,
        plan: plan,
        amount: amount,
        billing_cycle: cycle,
        payment: 'Official Lead Central invoice (ACH or domestic wire)',
        source: 'leadcentralaz.com',
        tags: 'leadcentralaz.com, order, ' + planTag(shortPlan)
      };
      if (tradeField) payload.trade = trade;
      if (territoryField) payload.territory = territory;
      send(form, payload).then(function (ok) {
        button.disabled = false;
        if (ok) {
          panel.classList.add('visible');
          panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        status.textContent = ok
          ? 'Order received. ' + PAY_NOTE + ' Activation happens the same day payment confirms.'
          : 'We couldn\'t confirm your order went through just now. Please try once more in a moment — your details are still in the form.';
      });
    });
  });
})();

  // Code Enforcement filter chips: toggle, summarize, and carry picks into this page's forms
  var chipToggles = document.querySelectorAll('.chip-toggle');
  if (chipToggles.length) {
    var setHidden = function (form, name, value) {
      var input = form.querySelector('input[name="' + name + '"]');
      if (!input) {
        input = document.createElement('input');
        input.type = 'hidden'; input.name = name;
        form.appendChild(input);
      }
      input.value = value;
    };
    var updateFilters = function () {
      var picked = { city: [], type: [], date: [] };
      chipToggles.forEach(function (chip) {
        if (chip.getAttribute('aria-pressed') === 'true') picked[chip.dataset.filterGroup].push(chip.dataset.filterValue);
      });
      var cities = picked.city.length ? picked.city.join(', ') : 'All 5 live cities';
      var types = picked.type.length ? picked.type.join(', ') : 'All violation types';
      var date = picked.date.length ? picked.date[0].replace('Opened ', 'Opened ') : 'Opened last 30 days';
      document.querySelectorAll('[data-filter-summary]').forEach(function (el) {
        el.textContent = 'Your filter: ' + cities + ' \u00B7 ' + types + ' \u00B7 ' + date.charAt(0).toLowerCase() + date.slice(1) + '. Tap the chips to narrow it — your picks ride along with the sample and order forms on this page.';
      });
      document.querySelectorAll('form').forEach(function (form) {
        setHidden(form, 'filter_cities', cities);
        setHidden(form, 'filter_violation_types', types);
        setHidden(form, 'filter_case_date', date);
      });
    };
    chipToggles.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var group = chip.dataset.filterGroup;
        var on = chip.getAttribute('aria-pressed') === 'true';
        if (group === 'date') {
          chipToggles.forEach(function (c) { if (c.dataset.filterGroup === 'date') c.setAttribute('aria-pressed', 'false'); });
          chip.setAttribute('aria-pressed', 'true');
        } else {
          chip.setAttribute('aria-pressed', on ? 'false' : 'true');
        }
        updateFilters();
      });
    });
    updateFilters();
  }
