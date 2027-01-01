/* Lead Central progressive motion; content stays visible without JavaScript. */
(function(){
'use strict';
var $=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
var mq=window.matchMedia('(prefers-reduced-motion: reduce)');
var reduce=mq.matches;
var counters=new Map(), reveals=[];
var fmt=function(n){return n.toLocaleString('en-US');};
function write(el,c,n){c.last=fmt(n);if(el.textContent!==c.last)el.textContent=c.last;}
function finish(el,c){cancelAnimationFrame(c.raf);c.running=false;c.done=true;write(el,c,c.target);}
function start(el){
var c=counters.get(el);if(!c)return;
c.visible=true;
if(c.done||c.running)return;
if(reduce){finish(el,c);return;}
c.running=true;var t0=performance.now();
function tick(t){
if(!el.isConnected){counters.delete(el);return;}
var p=Math.min(1,(t-t0)/1200);
write(el,c,Math.round(c.target*(1-Math.pow(1-p,3))));
if(p<1)c.raf=requestAnimationFrame(tick);
else{c.running=false;c.done=true;write(el,c,c.target);}
}
c.raf=requestAnimationFrame(tick);
}
var co='IntersectionObserver' in window?new IntersectionObserver(function(es){
es.forEach(function(e){if(e.isIntersecting){co.unobserve(e.target);start(e.target);}});
},{threshold:.15}):null;
function track(){
if(reduce||!co)return;
$('[data-national],#live-markets [data-k]').forEach(function(el){
if(counters.has(el)||el.children.length)return;
var raw=el.textContent.trim();
if(!/^\d[\d,]*$/.test(raw))return;
var c={target:Number(raw.replace(/,/g,'')),last:raw,done:false,running:false};
counters.set(el,c);
var mo=new MutationObserver(function(){
var text=el.textContent.trim();
if(text===c.last||!/^\d[\d,]*$/.test(text))return;
c.target=Number(text.replace(/,/g,''));c.last=text;
if(c.running){write(el,c,c.target);finish(el,c);}
});
mo.observe(el,{childList:true,characterData:true,subtree:true});
co.observe(el);
});
}
function reveal(el){
el.classList.add('lv-in');
setTimeout(function(){el.classList.remove('lv-enter','lv-in');el.style.removeProperty('--lv-delay');},1400);
}
var ro='IntersectionObserver' in window?new IntersectionObserver(function(es){
es.forEach(function(e){if(e.isIntersecting){ro.unobserve(e.target);reveal(e.target);}});
},{threshold:.08,rootMargin:'0px 0px -25px 0px'}):null;
var seen=new WeakSet();
function scan(){
track();
if(reduce||!ro)return;
var selector='main .sec-head,main section > .wrap > h2,main .strip .stat,main .stats .stat,main .feed-card,main .market,main .pc-col,main .plan,main .card,main .steps > .step,main .box,main .cta-band,main .email,main .form-card,main .mcard,main .lm-kpis,main .lc-walkthrough-head,#authView .auth-card';
var app=!!document.querySelector('.app:not([hidden])');
if(app)selector+=' ,main .market,main .mcard';
$(selector).forEach(function(el){
if(seen.has(el))return;seen.add(el);
if(el.closest('.hero')||el.parentElement.closest('.lv-enter'))return;
var r=el.getBoundingClientRect();
if(!r.width||!r.height)return;
var pricing=el.matches('.pc-col,.plan');
if(r.top<innerHeight-30 && !pricing)return;
if(r.bottom<0)return;
var siblings=Array.prototype.slice.call(el.parentElement.children);
var delay=Math.min(Math.max(siblings.indexOf(el),0),5)*(pricing?110:65);
el.style.setProperty('--lv-delay',delay+'ms');
el.classList.add('lv-enter');reveals.push(el);ro.observe(el);
});
}
var headers=$('header.site-head,header.bar,.auth-shell > .lcx-appbar,.app > .main > .topbar');
if(!headers.length)headers=$('header.topbar');
var navs=$('.site-head nav a,.lcx-appbar a,header.bar nav a');
var queued=false;
function norm(p){return p.replace(/\/index\.html$/,'/');}
function update(){
queued=false;
headers.forEach(function(h){h.classList.toggle('lv-scrolled',scrollY>24);});
var path=norm(location.pathname), best=null, bestTop=-Infinity, sectionMatch=false;
var candidates=navs.map(function(a){
var u=new URL(a.getAttribute('href'),location.href);
return {a:a,u:u,same:u.origin===location.origin&&norm(u.pathname)===path};
});
candidates.forEach(function(x){
if(!x.same||!x.u.hash||x.u.hash.length<2||document.querySelector('.app:not([hidden])'))return;
var id;try{id=decodeURIComponent(x.u.hash.slice(1));}catch(e){return;}
var el=document.getElementById(id);if(!el)return;
var r=el.getBoundingClientRect();
if(r.top<=160&&r.bottom>100&&r.top>bestTop){best=x.a;bestTop=r.top;sectionMatch=true;}
});
if(!sectionMatch){
candidates.forEach(function(x){
if(x.same&&!x.a.matches('.cta,.lv-cta')&&!x.u.hash)best=x.a;
});
}
navs.forEach(function(a){
var app=a.closest('.side,.mobile-nav');
if(!app)a.classList.toggle('lv-active',a===best);
});
}
function schedule(){if(!queued){queued=true;requestAnimationFrame(update);}}
addEventListener('scroll',schedule,{passive:true});
addEventListener('resize',schedule,{passive:true});
addEventListener('hashchange',schedule);
document.addEventListener('click',function(e){
var a=e.target.closest('a[href]');
if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target==='_blank')return;
var u=new URL(a.href,location.href);
if(u.origin!==location.origin||norm(u.pathname)!==norm(location.pathname)||!u.hash||document.querySelector('.app:not([hidden])'))return;
var el;try{el=document.getElementById(decodeURIComponent(u.hash.slice(1)));}catch(err){return;}
if(!el)return;
e.preventDefault();
if(location.hash!==u.hash)history.pushState(null,'',u.hash);
$('.lv-enter').forEach(function(n){if(n===el||n.contains(el)||el.contains(n))reveal(n);});
var top=el.getBoundingClientRect().top+scrollY-(headers[0]?headers[0].getBoundingClientRect().height:0)-12;
window.scrollTo({top:Math.max(0,top),behavior:reduce?'auto':'smooth'});
var menu=document.getElementById('menuBtn'),nav=document.getElementById('siteNav');
if(menu&&nav){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');}
});
document.addEventListener('focusin',function(e){
var el=e.target.closest('.lv-enter');if(el)reveal(el);
});
function disable(){
reveals.forEach(function(el){el.classList.remove('lv-enter','lv-in');el.style.removeProperty('--lv-delay');});
counters.forEach(function(c,el){finish(el,c);});
}
if(mq.addEventListener)mq.addEventListener('change',function(e){reduce=e.matches;if(reduce)disable();});
addEventListener('beforeprint',disable);
scan();update();
var pending=false;
new MutationObserver(function(ms){
var changed=ms.some(function(m){return Array.prototype.some.call(m.addedNodes,function(n){return n.nodeType===1&&!n.matches('style,script');});});
if(changed&&!pending){pending=true;requestAnimationFrame(function(){pending=false;scan();});}
}).observe(document.body,{childList:true,subtree:true});
})();
