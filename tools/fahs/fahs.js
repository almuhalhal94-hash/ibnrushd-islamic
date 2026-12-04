// فحص شامل للتطبيق العام: كل باب، كل زر في الشريط السفلي، كل بطاقة، كل أيقونة في ملف التلاوة وروابطها، الجرس، المجلة، وكل رابط داخلي
const {chromium}=require('playwright');
const BASE=process.argv[2]||'http://localhost:8766/';
const bad=[],seen=new Set();let checks=0;
function rec(where,msg){bad.push(where+' :: '+msg)}
(async()=>{
const b=await chromium.launch();
async function fresh(){const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await c.newPage();
 p.on('pageerror',e=>rec(p.__w||'?','JS: '+e.message));
 p.on('response',r=>{const u=r.url();if(r.status()>=400&&u.startsWith(BASE))rec(p.__w||'?','HTTP '+r.status()+' '+u)});
 return p}
async function home(p,role){p.__w='home';await p.goto(BASE+(BASE.includes('?')?'&':'?')+'t='+Date.now());await p.waitForTimeout(2600);
 if(role==='s'){await p.click('#swap');await p.waitForTimeout(500)}}
async function urlOK(u,where){if(seen.has(u))return;seen.add(u);checks++;
 try{const r=await fetch(u,{method:'HEAD'});if(r.status>=400)rec(where,'رابط مكسور '+r.status+' '+u)}catch(e){rec(where,'رابط ما فتح '+u)}}
for(const role of ['p','s']){
 const p=await fresh();await home(p,role);
 const doors=await p.$$eval('#doors .door',d=>d.map(x=>({go:x.dataset.go||null,href:x.dataset.href||null,t:x.innerText.split('\n').filter(Boolean)[0]})));
 for(const d of doors){checks++;p.__w='باب '+d.t+' ('+role+')';
  if(d.href){await urlOK(new URL(d.href,BASE).href,p.__w);continue}
  await home(p,role);p.__w='باب '+d.t+' ('+role+')';
  await p.click('#doors .door[data-go="'+d.go+'"]');await p.waitForTimeout(1600);
  const v=await p.evaluate(()=>document.querySelector('.view.on')&&document.querySelector('.view.on').id);
  if(v!==d.go&&!(d.go==='study'&&v)) rec(p.__w,'فتح '+v+' بدل '+d.go);
  if(!p.url().startsWith(BASE))rec(p.__w,'خرج لرابط '+p.url());
 }
 const navs=await p.$$eval('#nav button',d=>d.map(x=>({go:x.dataset.go||null,href:x.dataset.href||null,t:x.innerText.trim()})));
 for(const d of navs){checks++;p.__w='الشريط السفلي '+d.t+' ('+role+')';
  if(d.href){await urlOK(new URL(d.href,BASE).href,p.__w);continue}
  await home(p,role);p.__w='الشريط السفلي '+d.t+' ('+role+')';await p.click('#nav button[data-go="'+d.go+'"]');await p.waitForTimeout(1400);
  const v=await p.evaluate(()=>document.querySelector('.view.on').id);if(v!==d.go)rec(p.__w,'فتح '+v+' بدل '+d.go)}
 await p.context().close();
}
// strip cards
{const p=await fresh();await home(p,'p');p.__w='شريط الأذكار';
 const cards=await p.$$eval('#ann .ac',d=>d.map(x=>({h:x.dataset.href||null,t:x.querySelector('.tg').textContent})));
 if(cards.length<10)rec('شريط الأذكار','عدد البطاقات '+cards.length);
 for(const c of cards){checks++;if(c.h&&c.h.charAt(0)!=='#')await urlOK(new URL(c.h,BASE).href,'بطاقة '+c.t)}
 // magazine card -> news
 await p.evaluate(()=>{const c=[...document.querySelectorAll('#ann .ac')].find(x=>x.dataset.href==='#news');c.dataset.p='0';c.style.zIndex=9});
 await p.evaluate(()=>{[...document.querySelectorAll('#ann .ac')].find(x=>x.dataset.href==='#news').click()});await p.waitForTimeout(1500);
 checks++;const v=await p.evaluate(()=>document.querySelector('.view.on').id);if(v!=='news')rec('بطاقة المجلة','فتحت '+v);
 // magazine
 p.__w='المجلة';const imgs=await p.$$eval('#mBook img',d=>d.map(x=>x.getAttribute('data-src')||x.getAttribute('src')));
 for(const i of imgs)await urlOK(new URL(i,BASE).href,'صفحات المجلة');
 for(const k of ['3','2','1']){checks++;await p.click('#iss button[data-iss="'+k+'"]');await p.waitForTimeout(600);
  const links=await p.$$eval('#magDl a',d=>d.map(x=>x.href));for(const l of links)await urlOK(l,'تنزيل المجلة '+k);
  const pi=await p.$$eval('#mBook img',d=>d.map(x=>x.getAttribute('data-src')||x.getAttribute('src')));for(const i of pi)await urlOK(new URL(i,BASE).href,'صفحات العدد '+k)}
 const vids=await p.$$eval('#news a.vd',d=>d.map(x=>x.href));for(const l of vids)await urlOK(l,'المرئيات');
 // bell
 await home(p,'p');p.__w='الجرس';await p.click('#bell');await p.waitForTimeout(600);
 const bl=await p.$$eval('#sheet a.nt',d=>d.map(x=>x.getAttribute('href')));checks++;
 const dot=await p.evaluate(()=>document.querySelector('#bell .dot').hidden);if(!dot)rec('الجرس','العداد ما اختفى بعد الفتح');
 for(const h of bl){if(h.charAt(0)==='#')continue;await urlOK(new URL(h,BASE).href.split('#')[0],'إعلانات الجرس')}
 await p.context().close()}
// tilawa icons and every link inside
{const p=await fresh();await home(p,'p');await p.click('#nav button[data-go="tilawa"]');await p.waitForTimeout(1400);
 for(let k=1;k<=5;k++){p.__w='ملف التلاوة أيقونة '+k;checks++;
  await p.click('#tGrid [data-tg="'+k+'"]');await p.waitForTimeout(k===3?2500:700);
  const vis=await p.evaluate(()=>!document.getElementById('tSh').hidden&&document.getElementById('tShIn').innerText.length);if(!vis)rec(p.__w,'الورقة ما فتحت');
  if(k===3){const n=await p.evaluate(()=>[document.querySelectorAll('#tShIn .mzg').length,document.querySelectorAll('#tShIn .mzd').length]);if(n[0]<5||n[1]<9)rec(p.__w,'جولات مزمار داود ناقصة '+n)
   const im=await p.$$eval('#tShIn img',d=>d.map(x=>x.getAttribute('src')));for(const i of im)await urlOK(new URL(i,BASE).href,'صور مزمار داود');
   const vv=await p.$$eval('#tShIn video',d=>d.map(x=>[x.getAttribute('src'),x.getAttribute('poster')]));for(const v of vv)for(const u of v)await urlOK(new URL(u,BASE).href,'فيديو مزمار داود')}
  const im2=await p.$$eval('#tShIn img',d=>d.map(x=>x.getAttribute('src')));for(const i of im2)await urlOK(new URL(i,BASE).href,p.__w+' صورة');
  const links=await p.$$eval('#tShIn a',d=>d.map(x=>x.getAttribute('href')));
  for(const l of links){if(l.charAt(0)==='#'){continue}await urlOK(new URL(l,BASE).href.split('#')[0],p.__w+' رابط')}
  await p.click('#tSh .tsh-x');await p.waitForTimeout(400);
  const hid=await p.evaluate(()=>document.getElementById('tSh').hidden);if(!hid)rec(p.__w,'زر الإغلاق ما سكّر')}
 // reciter buttons in mushaf sheet
 await p.click('#tGrid [data-tg="1"]');await p.waitForTimeout(600);p.__w='أزرار القرّاء';
 for(const q of ['afasy','dosari']){checks++;await p.click('#tShIn .acts [data-q="'+q+'"]');await p.waitForTimeout(500)}
 await p.context().close()}
// every same-site link and asset referenced by the built page
{const fs=require('fs');const html=fs.readFileSync(process.argv[3]||'index.html','utf8');
 const re=/(?:href|src|data-src)="([^"#][^"]*)"/g;let m;while((m=re.exec(html))){const u=m[1];if(/^(https?:|mailto:|tel:|data:|javascript:|\{\{)/.test(u)||u.includes("'+"))continue;await urlOK(new URL(u,BASE).href.split('#')[0],'رابط في الصفحة')}}
// the pages a visitor can land on from the app
for(const pg of ['tilawa-file.html','mushaf/','rudud.html','yawm/','game.html','hoop.html','bridge.html','rumat/','site.html']){
 const p=await fresh();p.__w='صفحة '+pg;checks++;await p.goto(BASE+pg);await p.waitForTimeout(3000);await p.context().close()}
await b.close();
console.log('checks',checks,'urls',seen.size);console.log(bad.length?bad.join('\n'):'صفر أخطاء');
})();
