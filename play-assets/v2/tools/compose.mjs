import {chromium} from '/Users/dreamographer/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs';
import fs from 'fs';
const S=new URL('.',import.meta.url).pathname,R=process.argv[2],OUT=R+'/play-assets/v2/';fs.mkdirSync(OUT+'phone',{recursive:true});
const img=n=>'data:image/png;base64,'+fs.readFileSync(S+'raw/'+n+'.png').toString('base64');
const logo=w=>fs.readFileSync(`${R}/public/brand/allocat-logo-horizontal${w?'-white':''}.svg`,'utf8').replace(/ width="[^"]*"/,'').replace(/ height="[^"]*"/,'');
const mark=fs.readFileSync(`${R}/public/brand/allocat-mark-white.svg`,'utf8');
const css=`@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@400;500;600;700&family=Noto+Color+Emoji&display=block');
*{box-sizing:border-box;margin:0}body{font-family:Inter,"Noto Color Emoji";overflow:hidden}
.s{position:relative;width:1080px;height:1920px;overflow:hidden;text-align:center}
.ink{background:radial-gradient(900px 620px at 50% 62%,#0a84ff66,#0a84ff00),#0b0b0d;color:#fff}.paper{background:radial-gradient(900px 620px at 50% 62%,#007aff40,#007aff00),#f2f2f7;color:#000}
.logo{position:absolute;top:64px;left:0;right:0}.logo svg{height:62px;width:auto}
h1{position:absolute;top:166px;left:50px;right:50px;font:800 96px/1.02 "Bricolage Grotesque";letter-spacing:-3px;text-wrap:balance}
.sub{position:absolute;top:388px;left:60px;right:60px;font-size:38px;line-height:1.3;font-weight:500;opacity:.74}
.ph{position:absolute;top:492px;left:50%;transform:translateX(-50%);width:836px;padding:18px;border-radius:104px;background:#17171a;box-shadow:0 0 0 3px #55555c,0 60px 120px -20px #0009}
.scr{border-radius:87px;overflow:hidden;background:#e4ecf8;position:relative}.scr img{display:block;width:800px}
.bar{height:74px;display:flex;justify-content:space-between;align-items:center;padding:8px 56px 0;color:#000;font-weight:600;font-size:29px;background:linear-gradient(90deg,#eef1f7,#d3e4fa)}
.cam{position:absolute;top:22px;left:50%;margin-left:-15px;width:30px;height:30px;border-radius:50%;background:#0b0b0d;z-index:2}
.n{position:absolute;left:70px;right:70px;background:#fff;color:#000;border-radius:44px;padding:30px 34px;display:flex;gap:26px;text-align:left;align-items:center;box-shadow:0 30px 70px -10px #0007;z-index:5}
.n i{flex:none;width:88px;height:88px;border-radius:26px;display:grid;place-items:center;background:#0b0b0d}.n i svg{width:58px;height:58px}.n b{font-size:33px;display:block;margin-bottom:6px}.n p{font-size:30px;line-height:1.32;color:#3c3c43}.n small{font-size:25px;color:#6b6b70;position:absolute;right:34px;top:32px}
.tag{display:inline-block;font-size:26px;font-weight:700;padding:6px 20px;border-radius:40px;background:#ffd66b;color:#3a2700;margin-left:12px;vertical-align:4px}`;
const icons='<svg height="28" viewBox="0 0 92 28"><path d="M0 26 26 26 26 2z"/><path d="M34 9a18 18 0 0 1 26 0L47 25z"/><rect x="68" y="3" width="15" height="24" rx="4"/><rect x="72" y="0" width="7" height="5"/></svg>';
const phone=n=>`<div class="ph"><div class="scr"><div class="cam"></div><div class="bar"><span>9:41</span>${icons}</div><img src="${img(n)}"></div></div>`;
const P='<span class="tag">Premium</span>';
const slides=[
['01-sms-to-budget','home','Every rupee, right where it belongs','A bank SMS lands. The spend files itself.',`<div class="n" style="top:1406px"><i style="background:#34c759"><svg viewBox="0 0 24 24" fill="#fff"><path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></svg></i><div><b>Your bank</b><p>Rs 742.00 debited from A/c XX1234 to BLINKIT</p></div><small>now</small></div><div class="n" style="top:1574px"><i>${mark}</i><div><b>🐾 Sorted: ₹742 → Groceries</b><p>Auto-logged to Groceries.</p></div><small>now</small></div>`],
['02-budget','budget',"Know what's left until payday",'Your month starts on salary day, not the 1st.'],
['03-transactions','sms','One tap to<br>file a spend','The SMS text never leaves your phone.'],
['04-voice','voice','Just say what<br>you spent','Cash, chai, metro. All in one go.'+P],
['05-bill','bill','Snap a bill, skip the typing','Each line lands in the right budget.'+P],
['06-net-worth','networth',"See what you're really worth",'Savings, funds and gold, minus what you owe.'],
['07-goals','goals','Watch your<br>goals fill up','Emergency fund, Goa, that new laptop.'],
['08-debt','debt','Clear your debts,<br>calmly','No loans. No ads. No sales calls.']];
const br=await chromium.launch({channel:'chrome'});
const render=async(html,w,h,path)=>{const p=await br.newPage({viewport:{width:w,height:h}});await p.setContent(`<style>${css}</style>${html}`,{waitUntil:'load'});await p.evaluate(()=>document.fonts.ready);await p.screenshot({path});
 const o=await p.evaluate(()=>{const h=document.querySelector('.s h1')?.getBoundingClientRect(),s=document.querySelector('.sub')?.getBoundingClientRect(),f=document.querySelector('.ph')?.getBoundingClientRect();return h&&[h.bottom<=s.top,s.bottom<=f.top]});console.log(path.split('/').pop(),o);await p.close();};
await Promise.all([...slides.map(([f,n,t,s,x=''],i)=>render(`<div class="s ${i%2?'paper':'ink'}"><div class="logo">${logo(i%2===0)}</div><h1>${t}</h1><p class="sub">${s}</p>${phone(n)}${x}</div>`,1080,1920,OUT+'phone/'+f+'.png')),
render(`<div class="ink" style="position:relative;width:1024px;height:500px;overflow:hidden;background:radial-gradient(520px 420px at 78% 60%,#0a84ff80,#0a84ff00),#0b0b0d"><div style="position:absolute;left:64px;top:70px">${logo(true).replace('<svg','<svg height="60"')}</div><div style="position:absolute;left:64px;top:172px;width:530px;font:800 64px/1.03 'Bricolage Grotesque';letter-spacing:-2px">Every rupee, right where it belongs</div><div style="position:absolute;left:64px;top:336px;font-size:25px;font-weight:500;opacity:.76">Budget once. AlloCat tracks the rest.</div><div style="position:absolute;right:70px;top:46px;width:836px;height:1800px;transform:scale(.4);transform-origin:top right"><div class="ph" style="top:0">${phone('home').slice(16)}</div></div>`,1024,500,OUT+'feature-graphic.png')]);
await Promise.race([br.close(),new Promise(r=>setTimeout(r,3000))]);process.exit(0);
