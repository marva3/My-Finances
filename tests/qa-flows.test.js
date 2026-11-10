import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
const pause=()=>new Promise(r=>setTimeout(r,30));
async function setup(){
 const out=await build({entryPoints:['src/app.js'],bundle:true,write:false,format:'iife',platform:'browser'});
 const dom=new JSDOM('<div id="app"></div><dialog id="modal"></dialog><div id="toast"></div>',{url:'https://finances.test',runScripts:'outside-only'});
 const w=dom.window;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};w.confirm=()=>true;w.fetch=()=>Promise.reject(Error('Demo must not contact database'));
 w.eval(out.outputFiles[0].text);await pause();w.document.querySelector('#try-demo').click();return {dom,w,d:w.document};
}
function submit(w,form){form.dispatchEvent(new w.Event('submit',{cancelable:true}));}
test('invalid transfers and amounts cannot enter the ledger; user text stays escaped',async()=>{
 const {dom,w,d}=await setup();
 d.querySelector('[data-page="operations"]').click();d.querySelector('#add').click();
 let f=d.querySelector('#operation-form');f.elements.amount.value='-1';submit(w,f);await pause();assert.match(f.querySelector('.form-error').textContent,/больше нуля/);
 f.querySelector('[value="transfer"]').click();f.elements.amount.value='100';f.elements.to_account_id.value='a';f.elements.received.value='100';submit(w,f);await pause();assert.match(f.querySelector('.form-error').textContent,/разные счета/);
 f.elements.to_account_id.value='b';f.elements.received.value='99';submit(w,f);await pause();assert.match(f.querySelector('.form-error').textContent,/должны совпадать/);
 f.querySelector('[value="expense"]').click();f.elements.amount.value='1.01';f.elements.note.value='<img src=x onerror="alert(1)">';submit(w,f);await pause();
 assert.equal(d.querySelector('#operation-results img'),null);assert.match(d.querySelector('#operation-results').textContent,/<img src=x/);
 dom.window.close();
});
test('accounts referenced by operations cannot be deleted; currency stays locked',async()=>{
 const {dom,d}=await setup();d.querySelector('[data-page="accounts"]').click();d.querySelector('[data-account="a"]').click();
 assert.equal(d.querySelector('#account-form').elements.currency.disabled,true);
 d.querySelector('#delete-account').click();await pause();assert.match(d.querySelector('#toast').textContent,/есть операции/);assert.equal(d.querySelector('#modal').open,true);
 dom.window.close();
});
