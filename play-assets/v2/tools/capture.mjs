import {chromium} from '/Users/dreamographer/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs';
import {UID,item} from './seed.mjs'; import fs from 'fs';
const S=new URL('.',import.meta.url).pathname, OUT=S+'raw/'; fs.mkdirSync(OUT,{recursive:true});
const only=process.argv[2]?.split(',');
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'); const exp=1900000000;
const user={id:UID,aud:'authenticated',role:'authenticated',email:'demo@example.com',app_metadata:{},user_metadata:{},created_at:'2026-06-01T00:00:00Z'};
const sess={access_token:`${b64({alg:'HS256',typ:'JWT'})}.${b64({sub:UID,exp,role:'authenticated',email:user.email})}.c2ln`,token_type:'bearer',expires_in:9e6,expires_at:exp,refresh_token:'demo',user};
const br=await chromium.launch({channel:'chrome',headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
const access={userId:UID,premium:true,subscription:null,credits:null,founder:false,trials:{chat:{used:0,limit:5},voice:{used:0,limit:1},bill:{used:0,limit:1}}};
const spends=[['Coffee',240,'Eating out','Wants'],['Metro',90,'Metro and auto','Needs'],['Vegetables',310,'Groceries','Needs']].map(([name,amount,i,category])=>({key:name+amount,name,amount,itemId:item[i],category}));
async function shot(name,url,act){ if(only&&!only.includes(name))return; const t0=Date.now();
 const c=await br.newContext({viewport:{width:400,height:name==='voice'?785:836},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'en-IN',timezoneId:'Asia/Kolkata',colorScheme:'light',permissions:['microphone'],reducedMotion:'reduce'});
 const v='base64-'+Buffer.from(JSON.stringify(sess)).toString('base64url');
 await c.addCookies([{name:'sb-127-auth-token',value:v,url:'http://localhost:3111'}]);
 await c.addInitScript(()=>{localStorage.setItem('theme','light');localStorage.setItem('push-prompt-dismissed',String(Date.now()));localStorage.setItem('allocat-last-seen-day',new Date().toISOString().slice(0,10));
  const st=document.createElement('style');st.textContent=':root,[data-theme]{--font:var(--font-inter,Inter),"Noto Color Emoji",sans-serif!important}nextjs-portal{display:none!important}*{caret-color:transparent!important}::-webkit-scrollbar{display:none}';document.addEventListener('DOMContentLoaded',()=>{document.head.append(st);const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&display=block';document.head.append(l);});});
 const p=await c.newPage(); await p.clock.install({time:new Date('2027-01-08T09:41:00+05:30')});
 await p.route('**/api/ai/access',r=>r.fulfill({json:access}));
 await p.route('**/ingest/**',r=>r.abort());
 await p.route('**/api/ai/voice/session',r=>r.fulfill({json:{token:'t',sessionId:'s1',maxSeconds:60}}));
 await p.route('**/api/ai/voice/parse',r=>r.fulfill({json:{spends}}));
 await p.routeWebSocket(/elevenlabs/,ws=>{ws.send(JSON.stringify({message_type:'session_started',session_id:'x',config:{}}));setTimeout(()=>ws.send(JSON.stringify({message_type:'committed_transcript',text:'240 on coffee, 90 for the metro and 310 for vegetables'})),1200);});
 await p.route('**/api/ai/bill/parse',r=>{const c=r.request().postDataJSON().candidates||[];const g=n=>c.find(x=>x.name===n)?.id??null;const L=[['Masala Dosa',180,2,90,'Eating out','Wants'],['Filter Coffee',80,2,40,'Eating out','Wants'],['Atta 5 kg',265,1,265,'Groceries','Needs'],['Milk 1 L',136,2,68,'Groceries','Needs'],['Shampoo',199,1,199,'Shopping','Wants']];
  r.fulfill({json:{docToken:'d',parse:{docType:'bill',merchant:'Sri Ganesh Stores',lines:L.map(([d,a,q,u,i,cat],k)=>({key:'b'+k,date:'2027-01-08',description:d,amount:a,candidateId:g(i),category:cat,newItemName:g(i)?null:i,kind:'spend',quantity:q,unitPrice:u}))}}});});
 const errs=[];p.on('pageerror',e=>{if(!e.message.startsWith('Hydration'))errs.push(e.message.slice(0,200))});
 try{await p.goto('http://localhost:3111'+url,{timeout:60000});await p.waitForTimeout(3500);await p.reload();await p.waitForTimeout(4500);if(act)await act(p);await p.waitForTimeout(1200);}catch(e){errs.push(e.message.slice(0,300));}
 await p.screenshot({path:OUT+name+'.png'}); console.log(name,p.url(),Date.now()-t0,errs.slice(0,3)); await c.close();}
const jobs=[['home','/dashboard'],['budget','/budget'],['sms','/sms'],['networth','/wealth'],['goals','/wealth?tab=goals'],['debt','/wealth?tab=debt'],
['ai','/chat'],['voice','/chat',async p=>{await p.click('#ai-mode-voice, button:has-text("Voice log")');await p.waitForTimeout(1500);await p.click('.voice-orb');await p.waitForTimeout(5000);}],
['bill','/chat',async p=>{await p.click('button:has-text("Bill log")');await p.waitForTimeout(1500);await p.setInputFiles('input[type=file]>>nth=0',{name:'bill.jpg',mimeType:'image/png',buffer:fs.readFileSync(S+'receipt.png')});await p.waitForTimeout(5000);}]];
const q=[...jobs];await Promise.all([0,1,2,3].map(async()=>{while(q.length)await shot(...q.shift());}));
await Promise.race([br.close(),new Promise(r=>setTimeout(r,3000))]);process.exit(0);
