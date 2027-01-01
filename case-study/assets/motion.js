(function(){
 'use strict';
 const $= (s,r=document)=>r.querySelector(s);
 const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
 const root=document.documentElement;
 const media=window.matchMedia('(prefers-reduced-motion: reduce)');
 const header=$('.bar');

 // Reading progress remains useful with reduced motion because it only follows scrolling.
 const progress=document.createElement('div');
 progress.className='scroll-progress';
 progress.setAttribute('aria-hidden','true');
 progress.innerHTML='<span></span>';
 if(header)header.appendChild(progress);
 const nav=$$('.bar nav a[href^="#"]');
 let scrollQueued=false;
 function updateProgress(){
   scrollQueued=false;
   const max=root.scrollHeight-window.innerHeight;
   const value=max>0?Math.min(1,Math.max(0,window.scrollY/max)):0;
   progress.firstElementChild.style.transform='scaleX('+value+')';
   if(header)progress.classList.toggle('pinned',header.getBoundingClientRect().bottom<=0);
   let current=null;
   for(const a of nav){
     const target=document.getElementById(a.hash.slice(1));
     if(target&&target.getBoundingClientRect().top<=window.innerHeight*.35)current=a;
   }
   const expansion=document.getElementById('skills');
   if(expansion&&expansion.getBoundingClientRect().top<=window.innerHeight*.35)current=null;
   for(const a of nav){
     if(a===current)a.setAttribute('aria-current','location');
     else a.removeAttribute('aria-current');
   }
 }
 function queueProgress(){
   if(!scrollQueued){scrollQueued=true;requestAnimationFrame(updateProgress);}
 }
 window.addEventListener('scroll',queueProgress,{passive:true});
 window.addEventListener('resize',queueProgress,{passive:true});
 window.addEventListener('load',queueProgress);
 updateProgress();

 if(media.matches||!('IntersectionObserver' in window))return;
 root.classList.add('motion');

 const jobs=new Map();
 const observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
     if(entry.isIntersecting)trigger(entry.target);
   }
 },{threshold:0,rootMargin:'0px 0px -24px 0px'});

 function watch(el,fn){
   if(!el)return;
   if(!jobs.has(el)){jobs.set(el,[]);observer.observe(el);}
   jobs.get(el).push(fn);
 }
 function trigger(el){
   const list=jobs.get(el);
   if(!list)return;
   jobs.delete(el);observer.unobserve(el);
   list.forEach(fn=>fn());
 }

 let disabled=false;
 const timers=new Set();
 function later(fn,ms){
   if(disabled){fn();return;}
   const id=setTimeout(()=>{timers.delete(id);fn();},ms);
   timers.add(id);
 }

 // Reveal headings and content; stagger items within each group.
 const revealed=new Set();
 function reveal(el,index=0){
   if(!el||revealed.has(el))return;
   revealed.add(el);
   el.classList.add('motion-pending');
   el.style.setProperty('--motion-delay',Math.min(index,5)*90+'ms');
   const done=e=>{
     if(e&&e.target!==el)return;
     if(e&&e.animationName&&e.animationName!=='lc-reveal')return;
     el.classList.remove('motion-in','motion-pending');
     el.style.removeProperty('--motion-delay');
     el.removeEventListener('animationend',done);
   };
   el.addEventListener('animationend',done);
   watch(el,()=>{
     el.classList.remove('motion-pending');
     if(!disabled)el.classList.add('motion-in');
   });
   el.addEventListener('focusin',()=>{trigger(el);done();},{once:true});
 }
 function group(selector,start=0){
   const parents=new Map();
   $$(selector).forEach(el=>{
     const p=el.parentElement;
     const i=parents.get(p)||0;
     parents.set(p,i+1);
     reveal(el,i+start);
   });
 }
 reveal($('.hero .hero-byline'),0);
 reveal($('.hero h1'),1);
 reveal($('.hero .sub'),2);
 $$('.hero-grid>div').forEach((e,i)=>reveal(e,i+2));
 group('.shead');
 group('.facts>div,.exp>div,.gal>figure,.gal>.product-note');
 group('.two>div,.story>div');
 group('#system .stages,.build>div,.skills tr,.section-end,.close-layout,.foot .footer-main>div');

 // Number tickers. Static HTML always contains the final values.
 const tickers=[];
 let active=new Set();
 let frame=0;
 const fmt=(n,comma)=>comma?n.toLocaleString('en-US'):String(n);

 function makeTicker(node,matchIndex,length,opts={}){
   const original=node.nodeValue;
   const raw=original.substr(matchIndex,length);
   const first=raw.split('/')[0];
   const suffix=raw.includes('/')?'/'+raw.split('/')[1]:'';
   const to=Number(first.replace(/,/g,''));
   const from=opts.from===undefined?0:opts.from;
   const comma=first.includes(',');
   const isSVG=!!node.parentElement.closest('svg');
   const t={finished:false};
   let valueEl=null,wrap=null;
   let trailing='';

   if(isSVG){
     const parent=node.parentElement;
     const tail=node.splitText(matchIndex);
     tail.splitText(length);
     valueEl=document.createElementNS('http://www.w3.org/2000/svg','tspan');
     parent.replaceChild(valueEl,tail);
     valueEl.textContent=raw;
   }else{
     const tail=node.splitText(matchIndex);
     tail.splitText(length);
     wrap=document.createElement('span');
     wrap.className='tick';
     wrap.setAttribute('data-reserve',from>to?(opts.fromText||String(from)):raw);
     // Reserve the widest representation for either endpoint.
     if(from>to&&fmt(from,comma).length>=raw.length)wrap.setAttribute('data-reserve',fmt(from,comma)+suffix);
     valueEl=document.createElement('span');
     valueEl.textContent=raw;
     wrap.appendChild(valueEl);
     node.parentNode.replaceChild(wrap,tail);
     // Keep short following words beside the changing number.
     // Any unused reserved space then falls after the phrase.
     const next=wrap.nextSibling;
     if(next&&next.nodeType===Node.TEXT_NODE&&!wrap.closest('.facts,.exp,.trend,.src')){
       const m=next.nodeValue.match(/^(?: |\u2011)[^\d\n,.;]*/);
       if(m){
         let phrase=m[0].replace(/\s+$/,'');
         if(phrase.length>28)phrase='';
         if(phrase){
           trailing=phrase;
           const inner=document.createElement('span');
           wrap.replaceChild(inner,valueEl);
           inner.appendChild(valueEl);
           inner.appendChild(document.createTextNode(trailing));
           wrap.setAttribute('data-reserve',wrap.getAttribute('data-reserve')+trailing);
           next.nodeValue=next.nodeValue.slice(phrase.length);
         }
       }
     }
   }

   function set(n){
     valueEl.textContent=(opts.pulse?first:fmt(n,comma))+suffix;
   }
   function finish(){
     if(t.finished)return;
     t.finished=true;
     active.delete(t);
     if(isSVG){
       const parent=valueEl.parentNode;
       valueEl.replaceWith(document.createTextNode(raw));
       if(parent)parent.normalize();
     }else{
       const parent=wrap.parentNode;
       wrap.replaceWith(document.createTextNode(raw+trailing));
       if(parent)parent.normalize();
     }
   }
   function start(){
     if(t.finished||t.started)return;
     t.started=true;
     t.begin=performance.now()+(opts.delay||0);
     t.duration=opts.duration||(to>=1000?1500:1100);
     active.add(t);
     if(!frame)frame=requestAnimationFrame(loop);
   }
   function update(now){
     if(t.finished)return;
     if(now<t.begin)return;
     if(!t.began){t.began=true;if(opts.onStart)opts.onStart();}
     const p=Math.min(1,(now-t.begin)/t.duration);
     if(p>=1){finish();return;}
     const eased=opts.drop?(p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2):1-Math.pow(1-p,3);
     set(Math.round(from+(to-from)*eased));
   }
   Object.assign(t,{start,finish,update});
   if(!opts.pulse)set(from);
   tickers.push(t);
   return t;
 }
 function loop(now){
   frame=0;
   for(const t of Array.from(active))t.update(now);
   if(active.size)frame=requestAnimationFrame(loop);
 }

 // Resolve all text nodes and matches before changing the DOM.
 function attach(el,pattern,callback){
   if(!el)return;
   const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
   const nodes=[];let n;
   while((n=walker.nextNode()))nodes.push(n);
   const found=[];
   for(const node of nodes){
     const re=new RegExp(pattern.source,'g');
     let m;
     while((m=re.exec(node.nodeValue))){
       found.push({node,index:m.index,text:m[0]});
       if(!m[0].length)re.lastIndex++;
     }
   }
   // Process from the end so earlier offsets in the same node remain valid.
   const results=[];
   for(let i=found.length-1;i>=0;i--){
     const f=found[i];
     results[i]=callback(f,i);
   }
   return results;
 }
 const NUMBER=/\d[\d,]*(?:\/\d+)?/;

 // SVG normalization: recreating adjacent text is avoided by finishing each ticker once.
 function simple(el,opts={}){
   if(!el)return [];
   return attach(el,NUMBER,(f,i)=>makeTicker(f.node,f.index,f.text.length,Object.assign({},opts,{delay:(opts.delay||0)+i*80})))||[];
 }
 function onView(el,list){
   if(el&&list.length)watch(el,()=>list.forEach(t=>t.start()));
 }

 $$('.facts .n,.exp .n').forEach((el,i)=>{
   const index=Array.from(el.parentElement.parentElement.children).indexOf(el.parentElement);
   onView(el,simple(el,{delay:100+index*90,pulse:el.textContent.trim()==='0'}));
 });

 // Hero log.
 const heroStart=$$('.runlog .ln');
 const heroTickers=[];
 heroStart.forEach((line,i)=>{
   const body=$('.body',line);
   if(!body)return;
   const text=body.textContent;
   const date=line.firstElementChild.textContent.trim();
   let opts={delay:250+i*70};
   if(text.includes('phoenix permits=')){
     if(date==='Dec 26')opts={delay:200,duration:700};
     if(date==='Dec 27')opts={delay:550,duration:700};
     if(date==='Dec 28')opts={from:689,drop:true,delay:1250,duration:850};
     if(date==='Dec 29')opts={from:0,delay:2200,duration:1000};
   }else if(date==='Dec 29'&&text.includes('[ingest]')){
     opts={delay:2400,duration:1200};
   }else if(text.includes('13/13')){
     opts={delay:2800,duration:900};
   }else if(text.includes('1,917')){
     opts={delay:1000,duration:1100};
   }
   // Only animate the numeric content, not the stage label.
   const content=body.lastElementChild;
   heroTickers.push(...simple(content,opts));
 });

 // Play the hero's outage and recovery in chronological order.
 onView($('.runlog'),heroTickers);

 // Diagram counts.
 $$('.diagram svg text,.mobile-pipeline .mp-label,.mobile-pipeline .mp-node>span').forEach(el=>{
   const t=el.textContent.trim();
   if(t==='9 adapters'||t.startsWith('14')){
     onView(el,simple(el,{delay:200,duration:1000}));
   }
 });

 // Feed table.
 $$('#system .src tr').forEach((row,i)=>{
   const cells=row.children;
   if(cells.length<2||cells[0].tagName!=='TD')return;
   const name=cells[0].textContent.trim();
   const value=cells[1];
   if(!/^\d[\d,]*$/.test(value.textContent.trim()))return;
   const opts=name==='Phoenix'?{from:689,drop:true,delay:700,duration:1000}:{delay:100+Math.min(i,10)*45};
   onView(row,simple(value,opts));
 });

 // Contextual counts in the system heading and surrounding explanations.
 const context=[
   ['#system h2',/14/],
   ['#system .stages .d',/14/],
   ['#system .section-end p',/1,917/],
   ['#incident h2',/0/],
   ['#incident .section-end p',/723|13/],
   ['#product .live-caption',/70 leads|3 markets/],
   ['#status .close-layout p',/13/]
 ];
 // Animate story text sparingly; leave dates and paragraph prose unchanged for readability.
 context.slice(0,3).concat(context.slice(4)).forEach(([selector,pattern])=>{
   $$(selector).forEach(el=>{
     const list=attach(el,pattern,f=>{
       const numeric=f.text.match(NUMBER)[0];
       return makeTicker(f.node,f.index,numeric.length,{delay:150,duration:1100});
     });
     onView(el,list);
   });
 });

 // December 28 incident: previous nights -> drop to zero -> recovery.
 const trend=$('#incident .trend');
 const bars=$$('#incident .bars i');
 if(trend){
   const cells=$$('.n',trend);
   const timeline=[
     {from:0,delay:0,duration:750},
     {from:0,delay:450,duration:750},
     {from:689,drop:true,delay:1350,duration:950},
     {from:0,delay:2450,duration:1150}
   ];
   bars.forEach(b=>b.classList.add('bar-wait'));
   const sequence=cells.map((el,i)=>simple(el,Object.assign({},timeline[i],{
     onStart(){
       const b=bars[i];
       if(b){
         b.classList.remove('bar-wait');
         b.classList.add('bar-grow');
         if(i===2)b.style.animationDuration='.95s';
         later(()=>{b.classList.remove('bar-grow');b.style.removeProperty('animation-duration');},1200);
       }
       if(i===2||i===3){
         const parent=el.parentElement;
         const cls=i===2?'drop-lit':'recover-lit';
         parent.classList.add(cls);
         later(()=>parent.classList.remove(cls),1200);
       }
     }
   }))[0]);
   watch($('#incident .story .panel'),()=>sequence.forEach(t=>t&&t.start()));
 }

 // Pipeline stages light up in order.
 function light(el,cls='step-lit'){
   el.classList.remove('step-wait');
   if(disabled)return;
   el.classList.add(cls);
   later(()=>el.classList.remove(cls),1300);
 }
 function sequence(container,steps,interval=300){
   if(!container)return;
   steps.flat().filter(Boolean).forEach(el=>el.classList.add('step-wait'));
   watch(container,()=>{
     steps.forEach((step,i)=>later(()=>{
       (Array.isArray(step)?step:[step]).filter(Boolean).forEach(el=>light(el));
     },150+i*interval));
   });
 }
 const stages=$('#system .stages');
 if(stages)sequence(stages,Array.from(stages.children),300);

 const svg=$('.diagram svg');
 if(svg){
   const gs=Array.from(svg.children).filter(e=>e.tagName.toLowerCase()==='g');
   const rects=$$('rect',svg);
   const paths=gs[2]?Array.from(gs[2].children):[];
   sequence(svg,[
     [gs[0],gs[1]],
     rects[0],
     [rects[1],paths[0]],
     [rects[2],paths[1]],
     [rects[3],paths[2]],
     [rects[4],paths[3]],
     [rects[5],rects[6],paths[4],paths[5]]
   ],280);
 }

 // On mobile the pipeline is long, so each step lights as it enters the viewport.
 let mobileTime=0;
 $$('.mobile-pipeline .mp-input,.mobile-pipeline .mp-node').forEach(el=>{
   el.classList.add('step-wait');
   watch(el,()=>{
     const now=performance.now();
     mobileTime=Math.max(now,mobileTime+280);
     later(()=>light(el),mobileTime-now);
   });
 });

 // Restore the complete, static page for printing or a change in motion preference.
 function completeAll(){
   disabled=true;
   timers.forEach(clearTimeout);timers.clear();
   if(frame)cancelAnimationFrame(frame);
   frame=0;
   observer.disconnect();
   jobs.clear();
   tickers.forEach(t=>t.finish());
   $$('.motion-pending,.motion-in').forEach(el=>{
     el.classList.remove('motion-pending','motion-in');
     el.style.removeProperty('--motion-delay');
   });
   $$('.step-wait,.step-lit,.bar-wait,.bar-grow,.drop-lit,.recover-lit').forEach(el=>{
     el.classList.remove('step-wait','step-lit','bar-wait','bar-grow','drop-lit','recover-lit');
   });
   root.classList.remove('motion');
 }
 window.addEventListener('beforeprint',completeAll);
 if(media.addEventListener)media.addEventListener('change',e=>{if(e.matches)completeAll();});
 // Elements skipped by a direct jump should not remain hidden above the viewport.
 window.addEventListener('scroll',()=>{
   if(!jobs.size)return;
   for(const el of Array.from(jobs.keys())){
     const r=el.getBoundingClientRect();
     if(r.height&&r.bottom<0)trigger(el);
   }
 },{passive:true});
})();
