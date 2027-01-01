/* Lead Central national totals. Aggregate counts only; static HTML remains if both sources fail. */
(function () {
  'use strict';
  var script = document.currentScript;
  var root = document.getElementById('live-markets');
  var key = (root && root.getAttribute('data-anon-key')) || (script && script.getAttribute('data-anon-key'));
  var NAMES = {AZ:'Arizona',CA:'California',CO:'Colorado',CT:'Connecticut',IL:'Illinois',KY:'Kentucky',LA:'Louisiana',MI:'Michigan',MN:'Minnesota',NV:'Nevada',NY:'New York',ND:'North Dakota',OH:'Ohio',OR:'Oregon',TX:'Texas',WA:'Washington'};
  var fmt = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  function add(o, k, n) { if (k != null) o[k] = (o[k] || 0) + n; }
  function sorted(o) { return Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (a,b) { return b[1]-a[1] || a[0].localeCompare(b[0]); }); }
  function bars(list, limit) {
    var top = list.slice(0, limit || list.length);
    var max = Math.max.apply(null, top.map(function (x) { return x[1]; }).concat([1]));
    return '<div class="bars">' + top.map(function (x) {
      return '<div class="bar"><span>' + esc(x[0]) + '</span><span class="t"><i style="width:' + Math.max(2, Math.round(x[1]/max*100)) + '%"></i></span><span class="n">' + fmt(x[1]) + '</span></div>';
    }).join('') + '</div>';
  }
  function build(payload) {
    var rows = Array.isArray(payload) ? payload : (payload && payload.rows) || [];
    if (!rows.length) throw new Error('empty');
    var d = {total:0, d7:0, h24:0, statesObj:{}, marketsObj:{}, tradesObj:{}, stateMarkets:{}};
    rows.forEach(function (r) {
      var t = Number(r.total) || 0;
      d.total += t; d.d7 += Number(r.last_7d) || 0; d.h24 += Number(r.last_24h) || 0;
      add(d.statesObj,r.state,t); add(d.marketsObj,r.market,t); add(d.tradesObj,r.trade,t);
      (d.stateMarkets[r.state] || (d.stateMarkets[r.state] = {}))[r.market] = 1;
    });
    d.markets=Object.keys(d.marketsObj).length;
    d.states=Object.keys(d.statesObj).length;
    d.trades=Object.keys(d.tradesObj).length;
    return d;
  }
  function card(label,title,total,sub,content,src,h) {
    h=h||'3';
    return '<article class="market"><div class="mh"><div class="st">'+label+'</div><h'+h+'>'+title+'</h'+h+'></div><div class="mb"><div class="big">'+fmt(total)+'<small>'+sub+'</small></div>'+content+'<p class="src">'+src+'</p></div></article>';
  }
  function cards(d,h) {
    var states=sorted(d.statesObj).map(function(x){return [NAMES[x[0]] || x[0],x[1]];});
    return card('Across the U.S.','Leading states',d.total,'permit leads in the live database',bars(states,5),fmt(d.states)+' live states in total.',h) +
      card('City and county markets','Leading markets',d.markets,'live markets across the U.S.',bars(sorted(d.marketsObj).map(function(x){return [x[0],x[1]];}),5),'Public city and county permit records, tagged by trade and territory.',h) +
      card('Matched to your work','Leads by trade',d.d7,'permit leads issued in the last 7 days',bars(sorted(d.tradesObj),5),'Every market uses the same record format.',h);
  }
  function statesTable(d) {
    var states=sorted(d.statesObj);
    var left='<div class="box"><h3>Permit leads by state</h3>'+bars(states.map(function(x){return [NAMES[x[0]]||x[0],x[1]];}),8)+'</div>';
    var right='<div class="box"><h3>National coverage</h3><div class="rows">'+
      [['Permit leads',d.total],['Live markets',d.markets],['Live states',d.states],['Trade categories',d.trades],['Issued in the last 7 days',d.d7]].map(function(x){return '<div class="r"><span>'+x[0]+'</span><b>'+fmt(x[1])+'</b></div>';}).join('')+
      '<div class="r"><span>Morning send</span><b>7:00 AM</b></div></div></div>';
    return '<div class="two">'+left+right+'</div>';
  }
  var current=null;
  function fill() {
    if(!current)return;
    var d=current;
    document.querySelectorAll('[data-national]').forEach(function(el){
      var k=el.getAttribute('data-national');
      if(typeof d[k]==='number')el.textContent=fmt(d[k]);
      el.setAttribute('data-source',d.kind);
    });
    document.querySelectorAll('[data-national-cards]').forEach(function(el){el.innerHTML=cards(d,el.getAttribute('data-national-cards')==='h2'?'2':'3');});
    document.querySelectorAll('[data-national-detail]').forEach(function(el){el.innerHTML=statesTable(d);});
    var p=document.getElementById('panel');
    if(p && p.getAttribute('data-national-default')==='1') {
      p.innerHTML='<h2>Lead Central across the U.S.</h2><p>Lead Central is live in '+fmt(d.markets)+' markets across '+fmt(d.states)+' states, with '+fmt(d.total)+' permit leads in the live database and '+fmt(d.d7)+' issued in the last 7 days.</p><p class="note">Select a state tile to see its datasets, update cadence and coverage details.</p>';
    }
  }
  function render(payload,kind) {
    if(kind!=='live' && current && current.kind==='live')return;
    var d=build(payload);d.kind=kind;current=d;
    fill();
  }
  window.LCNational={fill:fill,sync:function(){
    if(!current)return;
    document.querySelectorAll('[data-national]').forEach(function(el){
      var k=el.getAttribute('data-national');
      if(typeof current[k]==='number'){
        var v=fmt(current[k]);
        if(!el.hasAttribute('data-source') || el.textContent!==v){
          // A visible counter may still be animating; only initialize new elements.
          if(!el.hasAttribute('data-source')){el.textContent=v;el.setAttribute('data-source',current.kind);}
        }
      }
    });
  }};
  function get(url,opts) {
    var c=window.AbortController?new AbortController():null;
    var timer=setTimeout(function(){if(c)c.abort();},8000);
    opts=opts||{}; if(c) opts.signal=c.signal;
    return fetch(url,opts).then(function(r){clearTimeout(timer);if(!r.ok)throw new Error('HTTP '+r.status);return r.json();});
  }
  var started=false;
  function load() {
    if(started)return; started=true;
    function snapshot() {
      return get('/assets/markets-live-snapshot.json',{cache:'no-cache'}).then(function(s){render(s,'snapshot');}).catch(function(){});
    }
    function live() {
      if(!key)return Promise.reject(new Error('no key'));
      return get('https://evrzrolchmycmkrwjcjk.supabase.co/rest/v1/rpc/market_lead_counts',{
        method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:'{}'
      }).then(function(rows){render(rows,'live');});
    }
    live().catch(snapshot);
  }
  function init() {
  var style=document.createElement('style');
  style.textContent='[data-national-cards] .bar{grid-template-columns:128px minmax(0,1fr) 52px}';
  document.head.appendChild(style);


    if(root) {
      var received=false;
      var accept=function(x){if(!x)return;try{render(x.payload,x.kind);received=true;}catch(e){}};
      document.addEventListener('lc-map-data',function(e){accept(e.detail);});
      accept(window.lcMapData);
      // The map normally supplies both sources. Load independently if its own assets fail.
      setTimeout(function(){if(!received)load();},9000);
      document.addEventListener('lc-map-error',function(){if(!current || current.kind!=='live')load();});
    } else load();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
