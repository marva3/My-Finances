import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
const pause=()=>new Promise(r=>setTimeout(r,40));
let bundle;
async function setup(){
 bundle??=(await build({entryPoints:['src/app.js'],bundle:true,write:false,format:'iife',platform:'browser'})).outputFiles[0].text;
 const dom=new JSDOM('<div id="app"></div><dialog id="modal"></dialog><div id="toast"></div>',{url:'https://finances.test',runScripts:'outside-only'});
 const w=dom.window,d=w.document;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};w.confirm=()=>true;
 w.fetch=()=>Promise.reject(Error('Demo must not use live database'));
 w.eval(bundle);await pause();d.querySelector('#try-demo').click();
 return {dom,w,d,click(s){const el=d.querySelector(s);assert.ok(el,'Expected '+s);el.click();},submit(f){f.dispatchEvent(new w.Event('submit',{cancelable:true}));}};
}
test('archiving hides active balance/card but keeps history, analytics and edit access',async()=>{
 const {dom,d,click}=await setup();
 const totals=d.querySelector('.flow-strip').textContent;
 click('[data-page="accounts"]');click('[data-account="a"]');click('#archive-account');
 assert.match(d.querySelector('#modal').textContent,/истори|операци/i);
 click('#archive-confirm');await pause();
 assert.match(d.querySelector('[data-account="a"]').closest('.account-card').textContent,/В архиве/);if(d.querySelector('#show-archived').checked)click('#show-archived');assert.equal(d.querySelector('[data-account="a"]'),null);
 click('[data-page="home"]');assert.equal(d.querySelector('.flow-strip').textContent,totals,'Archive must not rewrite monthly income/expense history');
 assert.equal(d.querySelector('.wallet-panel [data-account="a"]'),null);assert.match(d.querySelector('.big-number').textContent.replace(/\s/g,''),/4650000UZS/,'Active balance excludes archived accounts');
 click('#add');assert.equal(d.querySelector('#operation-form [name="account_id"] option[value="a"]'),null,'Archived account cannot receive new operations');d.querySelector('#operation-form [value="transfer"]').click();assert.equal(d.querySelector('#operation-form [name="to_account_id"] option[value="a"]'),null,'Archived account cannot be a new transfer destination');click('#close-modal');
 click('[data-page="operations"]');const historical=[...d.querySelectorAll('.transaction')].find(r=>r.textContent.includes('Продукты'));assert.ok(historical,'Archived account history remains visible');historical.querySelector('[data-edit]').click();assert.ok(d.querySelector('#operation-form [name="account_id"] option[value="a"]'),'Old account remains selectable for editing its record');
 dom.window.close();
});
test('archived account can be found and restored without losing its records',async()=>{
 const {dom,d,click}=await setup();click('[data-page="accounts"]');click('[data-account="a"]');click('#archive-account');click('#archive-confirm');await pause();
 if(!d.querySelector('#show-archived').checked)click('#show-archived');click('[data-account="a"]');click('#restore-account');await pause();
 click('[data-page="home"]');assert.ok(d.querySelector('.wallet-panel [data-account="a"]'));click('#add');assert.ok(d.querySelector('#operation-form [name="account_id"] option[value="a"]'));dom.window.close();
});
test('typed deletion confirmation prevents accidental cascade; deleting transfer account recalculates remaining balance',async()=>{
 const {dom,w,d,click,submit}=await setup();
 click('[data-page="operations"]');click('#add');let form=d.querySelector('#operation-form');form.querySelector('[value="transfer"]').click();form.elements.account_id.value='a';form.elements.to_account_id.value='b';form.elements.amount.value='10000';form.elements.received.value='10000';form.elements.note.value='Lifecycle transfer';submit(form);await pause();
 click('[data-page="accounts"]');click('[data-account="a"]');click('#delete-account');form=d.querySelector('#delete-account-form');assert.ok(form);assert.match(d.querySelector('#modal').textContent,/перевод|других|остальн/i,'Explain impact on counterpart accounts');
 form.elements.confirmation.value='wrong name';submit(form);await pause();assert.equal(d.querySelector('#modal').open,true);assert.ok(d.querySelector('#delete-account-form'));
 form.elements.confirmation.value='Основная карта';submit(form);await pause();
 assert.equal(d.querySelector('[data-account="a"]'),null);const b=d.querySelector('[data-account="b"]').closest('.account-card');assert.match(b.textContent.replace(/\s/g,''),/4650000UZS/,'Removing transfer must also remove its credit on other account');
 click('[data-page="operations"]');assert.doesNotMatch(d.querySelector('#operation-results').textContent,/Lifecycle transfer|Продукты|Такси|Зарплата/);click('[data-page="settings"]');click('#deletion-copies');await pause();assert.equal(d.querySelectorAll('[data-deletion-copy]').length,1,'One completed deletion creates one recovery snapshot; rejected confirmation creates none');assert.match(d.querySelector('#deletion-list').textContent,/Основная карта/);dom.window.close();
});
test('duplicate opens a draft with today date and never writes until explicitly saved',async()=>{
 const {dom,d,click}=await setup();click('[data-page="operations"]');const before=d.querySelectorAll('.transaction').length;
 const source=[...d.querySelectorAll('.transaction')].find(r=>r.textContent.includes('Продукты'));assert.ok(source.querySelector('[data-duplicate]'));source.querySelector('[data-duplicate]').click();
 const f=d.querySelector('#operation-form');assert.equal(f.elements.amount.value,'185000');assert.equal(f.elements.note.value,'Продукты');
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tashkent'}).format(new Date());assert.equal(f.elements.occurred_on.value,today);assert.equal(d.querySelectorAll('.transaction').length,before,'Opening draft must not save a duplicate');click('#close-modal');assert.equal(d.querySelectorAll('.transaction').length,before);dom.window.close();
});
test('all accounts can be archived without erasing history or trapping new-operation flow',async()=>{
 const {dom,d,click}=await setup();click('[data-page="accounts"]');
 for(const id of ['a','b','c']){click(`[data-account="${id}"]`);click('#archive-account');click('#archive-confirm');await pause();}
 click('[data-page="operations"]');assert.equal(d.querySelectorAll('.transaction').length,4,'Archiving all accounts must preserve four historical operations');
 click('#add');assert.ok(d.querySelector('#account-form'),'Without active accounts, adding an operation must offer a new account');dom.window.close();
});
test('cancelling the account prerequisite clears the pending operation intent',async()=>{
 const {dom,w,d,click,submit}=await setup();click('[data-page="accounts"]');
 for(const id of ['a','b','c']){click(`[data-account="${id}"]`);click('#archive-account');click('#archive-confirm');await pause();}
 click('[data-page="operations"]');click('#add');assert.ok(d.querySelector('#account-form'));
 const dialog=d.querySelector('#modal');dialog.dispatchEvent(new w.Event('cancel',{cancelable:true}));dialog.close();
 click('[data-page="accounts"]');click('#new-account');let f=d.querySelector('#account-form');f.elements.name.value='Independent card';f.elements.opening.value='0';submit(f);await pause();
 assert.equal(d.querySelector('#modal').open,false,'Independent account creation must not unexpectedly open an operation');dom.window.close();
});
test('historical operations remain editable when every account is archived',async()=>{
 const {dom,d,click,submit}=await setup();click('[data-page="accounts"]');
 for(const id of ['a','b','c']){click(`[data-account="${id}"]`);click('#archive-account');click('#archive-confirm');await pause();}
 click('[data-page="operations"]');const row=[...d.querySelectorAll('.transaction')].find(r=>r.textContent.includes('Продукты'));row.querySelector('[data-edit]').click();
 const f=d.querySelector('#operation-form');assert.ok(f,'Editing history must not require creating a new active account');assert.equal(f.elements.account_id.value,'a');f.elements.note.value='Corrected historical purchase';submit(f);await pause();
 assert.equal(d.querySelectorAll('.transaction').length,4,'Editing must not duplicate the historical record');assert.match(d.querySelector('#operation-results').textContent,/Corrected historical purchase/);dom.window.close();
});
test('duplicating an archived-account operation preserves currency or clears the amount',async()=>{
 const {dom,d,click}=await setup();
 async function archive(id){click('[data-page="accounts"]');click(`[data-account="${id}"]`);click('#archive-account');click('#archive-confirm');await pause();}
 function repeatPurchase(){click('[data-page="operations"]');const row=[...d.querySelectorAll('.transaction')].find(r=>r.textContent.includes('Продукты'));row.querySelector('[data-duplicate]').click();return d.querySelector('#operation-form');}
 await archive('a');let f=repeatPurchase();assert.equal(f.elements.account_id.value,'b','Choose another UZS account when available');assert.equal(f.elements.amount.value,'185000','Same-currency draft may retain its amount');click('#close-modal');
 await archive('b');f=repeatPurchase();assert.equal(f.elements.account_id.value,'c','Only the USD account remains active');assert.equal(f.elements.amount.value,'','Never reinterpret a UZS amount as USD');assert.match(d.querySelector('#toast').textContent,/Валюта|сумму/);assert.equal(d.querySelectorAll('.transaction').length,4,'Opening either draft must not save it');dom.window.close();
});
