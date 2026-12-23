const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:420,height:850}});
 const errors=[];page.on('pageerror', e=>errors.push(String(e)));
 try {
 const base=process.env.GO_E2E_URL || 'http://127.0.0.1:8000';
 await page.goto(base);
 await page.getByText('Играть с ботом',{exact:true}).click();
 await page.getByRole('button',{name:'Начать партию'}).click();
 await page.waitForURL(/\/games\/[^/]+$/);
 await page.getByRole('application').waitFor();
 await page.getByText('Ваш ход',{exact:true}).waitFor({timeout:30000});
 const n=await page.locator('svg circle.stone').count();
 const board=page.getByRole('application');
 await board.press('ArrowRight');await board.press('Enter');
 await page.waitForFunction(n=>document.querySelectorAll('svg circle.stone').length>=n+2,n,{timeout:35000});
 await page.getByText('Ваш ход',{exact:true}).waitFor();
 await page.getByText(/GNU Go/).first().waitFor();
 assert.deepEqual(errors,[]);
 console.log('BOT UI PASS: actual GNU Go name, human move, bot reply, turn restored, no JS errors');
 } catch(e){console.error(e,page.url(),(await page.locator('body').innerText()).slice(0,1200),errors);process.exitCode=1}
 finally {await browser.close()}
})()
