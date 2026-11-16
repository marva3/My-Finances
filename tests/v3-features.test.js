import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
const pause=()=>new Promise(r=>setTimeout(r,40));
let bundle;
async function setup({authenticated=false,theme='light',noAccounts=false,username='existing_user',login}={}){
 bundle??=(await build({entryPoints:['src/app.js'],bundle:true,write:false,format:'iife',platform:'browser'})).outputFiles[0].text;
 const dom=new JSDOM('<div id="app"></div><dialog id="modal"></dialog><div id="toast"></div>',{url:'https://finances.test',runScripts:'outside-only'});
 const w=dom.window,d=w.document;w.Headers=Headers;w.Response=Response;w.Request=Request;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};w.confirm=()=>true;w.localStorage.setItem('finances-theme',theme);
 const uid='10000000-0000-4000-8000-000000000001',aid='10000000-0000-4000-8000-000000000011';
 const requests=[],budgets=[];let rejectBudget=false;
 const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
 if(authenticated){const b64=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const token=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:uid,exp:4102444800,role:'authenticated'})+'.signature';w.localStorage.setItem('sb-gzddhjuixuklmhcahdcl-auth-token',JSON.stringify({access_token:token,refresh_token:'test-refresh',expires_at:4102444800,token_type:'bearer',user:{id:uid,email:'local-fixture@example.invalid',app_metadata:login?{finances_login:login}:{},user_metadata:{},aud:'authenticated',created_at:'2026-11-10T00:00:00Z'}}));}
 w.fetch=async(input,init={})=>{const url=new URL(typeof input==='string'?input:input.url),method=init.method||'GET';requests.push({path:url.pathname,method});if(!authenticated)throw Error('Demo must not contact the database');
 if(url.pathname==='/rest/v1/accounts')return json(noAccounts?[]:[{id:aid,name:'Budget card',currency:'UZS',opening_minor:10000,user_id:uid,last_four:'',created_at:'2026-11-10T00:00:00Z'}]);
 if(url.pathname==='/rest/v1/operations')return json([]);
 if(url.pathname==='/rest/v1/rpc/sharing_username'){
  const {new_username}=JSON.parse(init.body);
  if(new_username==='taken')return json({message:'sharing_username_taken',code:'P0001'},400);
  if(new_username)username=new_username.toLowerCase();
  return json(username);
 }
 if(url.pathname==='/rest/v1/monthly_budgets'){
  if(method==='POST'||method==='PATCH'){if(rejectBudget)return json({message:'Budget fixture rejected',code:'23514'},400);const payload=JSON.parse(init.body),row={...(Array.isArray(payload)?payload[0]:payload),id:'10000000-0000-4000-8000-000000000101',user_id:uid};const old=budgets.findIndex(b=>b.month===row.month&&b.currency===row.currency);if(old>=0)budgets.splice(old,1);budgets.push(row);return json((new Headers(init.headers).get('accept')||'').includes('object')?row:[row],201);}
  if(method==='DELETE'){budgets.splice(0);return new Response(null,{status:204});}
  return json(budgets);
 }
 throw Error('Unexpected mocked request '+method+' '+url.pathname);};
 w.eval(bundle);await pause();await pause();if(!authenticated)d.querySelector('#try-demo').click();
 return {dom,w,d,requests,budgets,setReject(v){rejectBudget=v;},click(selector){const el=d.querySelector(selector);assert.ok(el,'Expected '+selector);el.click();},submit(form){form.dispatchEvent(new w.Event('submit',{cancelable:true}));}};
}
test('theme preference persists through navigation and is stored outside financial data',async()=>{
 const {dom,w,d,click}=await setup({theme:'light'});assert.equal(d.documentElement.dataset.theme,'light');click('[data-page="settings"]');click('#theme-toggle');assert.equal(d.documentElement.dataset.theme,'dark');assert.equal(w.localStorage.getItem('finances-theme'),'dark');click('[data-page="accounts"]');assert.equal(d.documentElement.dataset.theme,'dark');click('[data-page="settings"]');assert.equal(d.documentElement.dataset.theme,'dark');dom.window.close();
});
test('custom category is escaped, saved and preserved while editing the same operation',async()=>{
 const {dom,w,d,click,submit}=await setup();click('[data-page="operations"]');click('#add');click('#custom-category-toggle');let f=d.querySelector('#operation-form');f.elements.amount.value='2.50';f.elements.custom_category.value='<b>Мой расход</b>';f.elements.note.value='Custom fixture';submit(f);await pause();const row=[...d.querySelectorAll('.transaction')].find(r=>r.textContent.includes('Custom fixture'));assert.ok(row);assert.match(row.textContent,/<b>Мой расход<\/b>/);assert.equal(row.querySelector('b b'),null);row.querySelector('[data-edit]').click();f=d.querySelector('#operation-form');assert.equal(f.elements.category.value,'<b>Мой расход</b>');f.elements.note.value='Custom fixture edited';submit(f);await pause();const edited=[...d.querySelectorAll('.transaction')].find(r=>r.textContent.includes('Custom fixture edited'));assert.match(edited.textContent,/<b>Мой расход<\/b>/);dom.window.close();
});
test('demo budget belongs to selected month and currency and removal affects only that budget',async()=>{
 const {dom,d,click,submit}=await setup();click('[data-page=reports]');click('#edit-budget');let f=d.querySelector('#budget-form');f.elements.limit.value='500000';submit(f);await pause();click('[data-currency="USD"]');click('#edit-budget');f=d.querySelector('#budget-form');assert.equal(f.elements.limit.value,'','UZS budget must not carry into USD');f.elements.limit.value='50';submit(f);await pause();click('[data-currency="UZS"]');click('#edit-budget');f=d.querySelector('#budget-form');assert.equal(f.elements.limit.value,'500000');click('#remove-budget');await pause();click('#edit-budget');assert.equal(d.querySelector('#budget-form').elements.limit.value,'');click('#close-modal');click('[data-currency="USD"]');click('#edit-budget');assert.equal(d.querySelector('#budget-form').elements.limit.value,'50');click('#close-modal');click('#next-month');click('#edit-budget');assert.equal(d.querySelector('#budget-form').elements.limit.value,'','Previous month budget must not silently apply to next month');dom.window.close();
});
test('authenticated budget uses server records, rejected upsert leaves prior value intact',async()=>{
 const {dom,d,requests,budgets,setReject,click,submit}=await setup({authenticated:true});click('[data-page=reports]');click('#edit-budget');let f=d.querySelector('#budget-form');f.elements.limit.value='1000';submit(f);await pause();await pause();assert.equal(budgets.length,1);assert.equal(budgets[0].limit_minor,100000);click('#edit-budget');assert.equal(d.querySelector('#budget-form').elements.limit.value,'1000');setReject(true);f=d.querySelector('#budget-form');f.elements.limit.value='2000';submit(f);await pause();assert.match(f.querySelector('.form-error').textContent,/Не удалось выполнить действие/);assert.equal(budgets[0].limit_minor,100000);click('#close-modal');click('#edit-budget');assert.equal(d.querySelector('#budget-form').elements.limit.value,'1000');assert.equal(requests.filter(r=>r.path==='/rest/v1/operations'&&r.method==='GET').length,1);dom.window.close();
});

test('planning remains available before the first account is created',async()=>{
 const {dom,d,budgets,click,submit}=await setup({authenticated:true,noAccounts:true});
 assert.ok(d.querySelector('#first-account'));
 assert.equal(d.querySelector('#edit-budget'),null);
 assert.equal(d.querySelector('#add'),null);
 assert.equal(d.querySelector('#choose-username'),null);
 click('[data-page=reports]');
 click('#edit-budget');const f=d.querySelector('#budget-form');f.elements.limit.value='1000';submit(f);await pause();await pause();assert.equal(budgets[0].limit_minor,100000);assert.ok(d.querySelector('#edit-budget'));dom.window.close();
});

test('new users can choose a sharing username after sign-in and retry a taken name',async()=>{
 const {dom,d,click,submit}=await setup({authenticated:true,noAccounts:true,username:null,login:'my_login'});
 const form=d.querySelector('#choose-username');
 assert.ok(form);
 assert.equal(form.elements.username.value,'my_login');
 form.elements.username.value='taken';
 submit(form);
 await pause();
 assert.match(form.querySelector('.form-error').textContent,/Имя пользователя уже занято/);
 form.elements.username.value='New_name';
 submit(form);
 await pause();
 assert.equal(d.querySelector('dialog').open,false);
 assert.match(d.querySelector('#toast').textContent,/Имя пользователя сохранено/);
 click('[data-page=reports]');
 click('button[data-page=home]');
 assert.equal(d.querySelector('dialog').open,false);
 dom.window.close();
});
