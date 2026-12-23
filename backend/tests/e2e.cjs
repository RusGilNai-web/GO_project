const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const ctx1=await browser.newContext({viewport:{width:420,height:850}}),ctx2=await browser.newContext({viewport:{width:420,height:850}});
 const a=await ctx1.newPage(),b=await ctx2.newPage();
 const errors=[];
 for(const p of [a,b])p.on('pageerror', e=>errors.push(String(e)));
 try {
 const base=process.env.GO_E2E_URL || 'http://127.0.0.1:8000';
 await a.goto(base);
 await a.getByText('Играть с другом',{exact:true}).click();
 await a.getByText('Пригласить по QR',{exact:false}).click();
 await a.getByRole('button',{name:'Создать приглашение'}).click();
 await a.waitForURL(/\/invites\/[^/]+\/waiting/);
 const invitation=a.url().replace(/\/waiting$/,'');
 await b.goto(invitation);
 await b.getByRole('button',{name:'Присоединиться к партии'}).click();
 await Promise.all([a.waitForURL(/\/games\/[^/]+$/),b.waitForURL(/\/games\/[^/]+$/)]);
 assert.equal(a.url(),b.url());
 for (const p of [a,b]) await p.getByRole('application').waitFor();
 async function turn(p){return p.getByRole('button',{name:'Пас',exact:true}).isEnabled()}
 let first=await turn(a)?a:b;
 let second=first===a?b:a;
 for (const [page,key] of [[first,'ArrowRight'],[second,'ArrowDown']]) {
   await page.getByText('Ваш ход',{exact:true}).waitFor();
   const board=page.getByRole('application');
   await board.press(key);
   await board.press('Enter');
   await page.getByText('Ваш ход',{exact:true}).waitFor({state:'detached'});
 }
 await first.getByText('Ваш ход',{exact:true}).waitFor();
 for(const p of [a,b]) {
   await p.waitForFunction(()=>document.querySelectorAll('svg circle.stone').length===2);
 }
 await first.getByRole('button',{name:'Пас',exact:true}).click();
 await second.getByText('Ваш ход',{exact:true}).waitFor();
 await second.getByRole('button',{name:'Пас',exact:true}).click();
 await second.getByRole('button',{name:'Пас и подсчёт'}).click();
 await Promise.all([a.waitForURL(/\/scoring$/),b.waitForURL(/\/scoring$/)]);
 await a.getByRole('button',{name:'Подтвердить результат'}).click();
 await b.getByRole('button',{name:'Подтвердить результат'}).click();
 await Promise.all([a.waitForURL(/\/result$/),b.waitForURL(/\/result$/)]);
 await a.getByText(/Вы (победили|проиграли)/).waitFor();
 await b.getByText(/Вы (победили|проиграли)/).waitFor();
 await a.getByText('Просмотреть партию',{exact:true}).click();
 await a.getByText('Ход 4 из 4',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('E2E PASS: independent browser contexts, invite, 2 moves, 2 passes, score confirmations, replay, no page errors');
 } catch(e) {console.log('FAILED', e, 'A',a.url(), (await a.locator('body').innerText()).slice(0,1200),'B',b.url(),(await b.locator('body').innerText()).slice(0,1200),'errors',errors);process.exitCode=1}
 finally {await browser.close()}
})()
