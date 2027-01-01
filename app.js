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
      return response.json().catch(function () { return {}; }).then(function (data) {
        return response.ok && !!data && String(data.success) === 'true';
      });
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
      return response.json().catch(function () { return {}; }).then(function (data) {
        return response.ok && !!data && data.ok === true;
      });
    }).catch(function () {
      return false;
    });
  }

  // Both destinations must succeed. Retry only the destination that failed.
  var deliveries = new Map();
  function deliver(web3Payload, dbRecord, form) {
    var owner = form || 'shared';
    var signature = JSON.stringify([web3Payload, dbRecord]);
    var state = deliveries.get(owner);
    if (!state || state.signature !== signature) {
      state = { signature: signature, email: false, stored: false };
      deliveries.set(owner, state);
    }
    function attempt(done, send) {
      if (done) return Promise.resolve(true);
      return send().then(function (ok) { return ok ? true : send(); });
    }
    return Promise.all([
      attempt(state.email, function () { return sendWeb3Forms(web3Payload); }),
      attempt(state.stored, function () { return sendSupabase(dbRecord); })
    ]).then(function (results) {
      state.email = results[0];
      state.stored = results[1];
      var ok = state.email && state.stored;
      if (ok) deliveries.delete(owner);
      return ok;
    });
  }
  function failureText(form) {
    var state = deliveries.get(form);
    if (state && state.stored) return 'Your request is saved, but the email notification could not be confirmed. Please submit again to retry the notification. Your request will not be saved twice.';
    if (state && state.email) return 'The email notification was sent, but we could not confirm that your request was saved. Please submit again to retry saving it.';
    return 'We could not confirm delivery just now. Please try again shortly. Your details are still in the form.';
  }
  window.LC_FORMS = { deliver: deliver, failureText: failureText };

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
    var interestFeeds = {
      permit: 'Permit Central — contractor permit feed',
      authority: 'Authority Leads — trucking authority leads',
      code: 'Code Enforcement Leads — code-violation cases',
      licensee: 'Licensee Directory — Arizona licensees waitlist',
      lead: 'Lead System — $2,500 setup + $497/mo',
      revenue: 'Revenue System — custom quote'
    };
    function setInterestFeed(key) {
      if (!Object.prototype.hasOwnProperty.call(interestFeeds, key)) return;
      field(interestForm, 'vertical').value = interestFeeds[key];
      var heading = document.getElementById('interest-title');
      var submitLabel = interestForm.querySelector('button[type="submit"]');
      var waitlist = key === 'licensee';
      if (heading) heading.textContent = waitlist ? 'Join the waitlist' : 'Request a sample or quote';
      if (submitLabel) submitLabel.firstChild.textContent = (waitlist ? 'Join the waitlist' : 'Request my sample') + ' ';
    }
    function feedFromPath(path) {
      var file = path.split('/').pop();
      return {
        'permit-central.html': 'permit',
        'authority-leads.html': 'authority',
        'code-enforcement.html': 'code',
        'licensee-directory.html': 'licensee'
      }[file] || '';
    }
    var requestedFeed = new URLSearchParams(location.search).get('feed') || '';
    if (!requestedFeed && location.hash === '#interest' && document.referrer) {
      try {
        var ref = new URL(document.referrer);
        if (ref.origin === location.origin) requestedFeed = feedFromPath(ref.pathname);
      } catch (err) {}
    }
    if (requestedFeed) setInterestFeed(requestedFeed);
    document.querySelectorAll('a[href="#interest"]').forEach(function (link) {
      link.addEventListener('click', function () {
        setInterestFeed(link.getAttribute('data-interest-feed') || requestedFeed || 'permit');
      });
    });

    interestForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var button = interestForm.querySelector('button[type="submit"]');
      if (button.disabled) return;
      var name = value(interestForm, 'name');
      var email = value(interestForm, 'email');
      var trade = value(interestForm, 'trade');
      var territory = value(interestForm, 'territory');
      var phone = value(interestForm, 'phone');
      var vertical = value(interestForm, 'vertical') || interestFeeds.permit;

      if (!name || !email || !trade || !territory) {
        interestStatus.textContent = 'Please add your name, email, trade, and market or city.';
        return;
      }
      if (!validEmail(email)) {
        interestStatus.textContent = 'That email does not look complete — check it and send again.';
        return;
      }
      if (phone && phone.replace(/\D/g, '').length < 7) {
        interestStatus.textContent = 'That phone number does not look complete — check it or leave it blank.';
        return;
      }

      button.disabled = true;
      interestStatus.textContent = 'Sending your request…';

      var shortPlan = vertical.split(' — ')[0];
      var note = 'Trade: ' + trade + '; Market / city: ' + territory + (phone ? '; Phone: ' + phone : '');
      var mail = {
        subject: 'Lead Central interest / sample request',
        name: name,
        email: email,
        feed: vertical,
        trade: trade,
        territory: territory,
        note: note,
        source: 'leadcentralaz.com',
        tags: 'leadcentralaz.com, inquiry, ' + planTag(shortPlan)
      };
      var record = {
        request_type: 'sample',
        source: 'leadcentralaz.com',
        feed: vertical,
        short_plan: shortPlan,
        name: name,
        email: email,
        trade: trade,
        territory: territory,
        note: note
      };
      if (phone) {
        mail.phone = phone;
        record.phone = phone;
      }
      deliver(mail, record, interestForm).then(function (ok) {
        button.disabled = false;
        interestStatus.textContent = ok
          ? 'Thanks, ' + name.split(' ')[0] + ' — your request is in. We will reply with the right sample, pricing, or launch notice for that feed.'
          : failureText(interestForm);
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

      deliver(web3Payload, dbRecord, form).then(function (ok) {
        button.disabled = false;
        if (ok) {
          status.textContent = 'Your official Lead Central invoice will arrive by email within 1 business day.';
          if (panel) {
            panel.hidden = false;
            panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        } else {
          status.textContent = failureText(form);
        }
      });
    });
  });

  var checkout = document.getElementById('checkout-form');
  if (checkout) {
    var PLANS = {
      'lead-feed': {name:'Lead Feed', cycles:{
        monthly:{amount:'$149/mo', label:'Monthly — $149/mo', short:'Lead Feed monthly', ids:['6b36a79d492b77d0fd911637']},
        annual:{amount:'$1,490/yr', label:'Annual — $1,490/yr (2 months free)', short:'Lead Feed annual', ids:['6b36a79fe73cc5ac45c94541']}
      }},
      'metro': {name:'Lead Feed Metro', cycles:{
        monthly:{amount:'$299/mo', label:'Monthly — $299/mo', short:'Lead Feed Metro monthly', ids:['6b36a79e9f0627936fcddf53']},
        annual:{amount:'$2,990/yr', label:'Annual — $2,990/yr (2 months free)', short:'Lead Feed Metro annual', ids:['6b36a7a1abe86aaebf6cceb0']}
      }},
      'lead-system': {name:'Lead System', cycles:{
        monthly:{amount:'$2,500 setup + $497/mo', label:'Monthly — $2,500 setup + $497/mo', short:'Lead System', ids:['6b36a7a2dff99006835c5570','6b36a7a43f299f315b9602a0']}
      }},
      'revenue': {name:'Revenue System', cycles:{
        custom:{amount:'Custom quote', label:'Custom quote', short:'Revenue System', ids:[]}
      }}
    };
    var planEl=field(checkout,'checkout_plan'), cycleEl=field(checkout,'billing_cycle');
    var coStatus=checkout.querySelector('.form-status');
    var coButton=checkout.querySelector('button[type="submit"]');
    var params=new URLSearchParams(location.search);
    var source=params.get('from')==='permitcentralaz.com'?'permitcentralaz.com':'leadcentralaz.com';
    var busy=false;
    function setCycles(preferred) {
      var p=PLANS[planEl.value];
      cycleEl.innerHTML='';
      cycleEl.disabled=!p;
      if(!p) cycleEl.add(new Option('Choose a plan first',''));
      else {
        Object.keys(p.cycles).forEach(function(c){cycleEl.add(new Option(p.cycles[c].label,c));});
        if(preferred && Object.prototype.hasOwnProperty.call(p.cycles,preferred)) cycleEl.value=preferred;
      }
      updateSummary();
    }
    function updateSummary() {
      var p=PLANS[planEl.value], c=p && p.cycles[cycleEl.value];
      document.getElementById('summary-plan').textContent=p?p.name:'Choose a plan';
      document.getElementById('summary-price').textContent=c?c.amount:'—';
      document.getElementById('summary-cycle').textContent=c?(cycleEl.value==='custom'?'Custom scope':cycleEl.value==='annual'?'Billed annually':'Billed monthly'):'';
      coButton.textContent=planEl.value==='revenue'?'Request a custom quote':'Start your subscription';
    }
    var initial=params.get('plan')||'';
    planEl.value=Object.prototype.hasOwnProperty.call(PLANS,initial)?initial:'';
    setCycles(params.get('cycle'));
    planEl.addEventListener('change',function(){setCycles(cycleEl.value);});
    cycleEl.addEventListener('change',updateSummary);
    checkout.addEventListener('submit',function(e){
      e.preventDefault();
      if(busy)return;
      var p=Object.prototype.hasOwnProperty.call(PLANS,planEl.value)?PLANS[planEl.value]:null;
      var c=p&&p.cycles[cycleEl.value];
      var name=value(checkout,'name'),business=value(checkout,'business');
      var email=value(checkout,'email'),phone=value(checkout,'phone');
      if(!p||!c){coStatus.textContent='Please choose your plan and billing cycle.';return;}
      if(!name||!business||!validEmail(email)||phone.replace(/\D/g,'').length<7){
        coStatus.textContent='Please enter your business name, your name, a valid email and a phone number.';return;
      }
      busy=true;coButton.disabled=true;coStatus.textContent='Submitting your order…';
      var plan=p.name+' — '+c.amount;
      var payment='Official Lead Central invoice (ACH bank transfer or domestic wire)';
      var record={request_type:'order',source:source,feed:'Lead Central',plan:plan,short_plan:c.short,
        amount:c.amount,billing_cycle:cycleEl.value,name:name,business:business,email:email,phone:phone,
        trade:value(checkout,'trade')||null,territory:value(checkout,'territory')||null,
        ghl_product_ids:c.ids,ghl_invoice_template_id:'6b33f7835f97b83c003886f2',payment:payment};
      var mail=Object.assign({},record,{subject:'Lead Central order — '+plan,from_name:'Lead Central',
        tags:source+', order, '+planTag(c.short)});
      deliver(mail,record,checkout).then(function(ok){
        busy=false;coButton.disabled=false;
        if(ok){
          document.getElementById('checkout-fields').hidden=true;
          document.getElementById('confirmed-plan').textContent=p.name;
          document.getElementById('confirmed-price').textContent=c.amount;
          document.getElementById('confirmed-email').textContent=email;
          var confirmation=document.getElementById('checkout-confirmation');
          confirmation.hidden=false;confirmation.focus();
        }else coStatus.textContent=failureText(checkout);
      });
    });
  }

  window.LC_FORMS.profile=function(form,p){
    var record={request_type:'inquiry',source:'leadcentralaz.com',feed:'Lead Central client workspace',
      name:p.contact,business:p.company||null,email:p.email,trade:p.trade||null,territory:p.area||null,
      short_plan:'workspace profile',note:'Client workspace company details and lead preferences.'};
    var mail=Object.assign({subject:'Lead Central — client workspace details',from_name:'Lead Central',
      tags:'leadcentralaz.com, inquiry, '+planTag('workspace profile')},record);
    return deliver(mail,record,form);
  };

})();
