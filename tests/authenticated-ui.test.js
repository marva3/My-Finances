import test from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {build} from 'esbuild';
const pause=()=>new Promise(r=>setTimeout(r,50));
test('authenticated mutation uses server-generated records and rejected writes stay out of UI',async()=>{
 const out=await build({entryPoints:['src/app.js'],bundle:true,write:false,format:'iife',platform:'browser'});
 const dom=new JSDOM('<div id="app"></div><dialog id="modal"></dialog><div id="toast"></div>',{url:'https://finances.test',runScripts:'outside-only'});const w=dom.window,d=w.document;
 w.Headers=Headers;w.Response=Response;w.Request=Request;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};w.confirm=()=>true;
 const uid='10000000-0000-4000-8000-000000000001',aid='10000000-0000-4000-8000-000000000011';
 const account={id:aid,name:'Server card',currency:'UZS',opening_minor:10000,user_id:uid,last_four:'',created_at:'2026-11-10T00:00:00Z'};
 const b64=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const token=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:uid,exp:4102444800,role:'authenticated'})+'.signature';
 w.localStorage.setItem('sb-gzddhjuixuklmhcahdcl-auth-token',JSON.stringify({access_token:token,refresh_token:'test-refresh',expires_at:4102444800,token_type:'bearer',user:{id:uid,email:'local-fixture@example.invalid',app_metadata:{},user_metadata:{},aud:'authenticated',created_at:'2026-11-10T00:00:00Z'}}));
 let rows=[],reject=false;const requests=[];
 w.fetch=async(input,init={})=>{const url=new URL(typeof input==='string'?input:input.url);const method=init.method||'GET';requests.push({path:url.pathname,method});let payload=init.body?JSON.parse(init.body):null;const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
 if(url.pathname==='/rest/v1/accounts')return json([account]);
 if(url.pathname==='/rest/v1/monthly_budgets')return json([]);
 if(url.pathname==='/rest/v1/operations'){
  if(method==='POST'){if(reject)return json({message:'Fixture rejected write',code:'23514'},400);let record={...payload,id:'10000000-0000-4000-8000-000000000101',user_id:uid,created_at:new Date().toISOString()};rows.push(record);return json((new Headers(init.headers).get('accept')||'').includes('object')?record:[record],201);}
  if(method==='PATCH'){rows=rows.map(r=>({...r,...payload}));return json(rows[0]);}
  if(method==='DELETE'){rows=[];return new Response(null,{status:204});}
  return json(rows);
 }
 throw Error('Unexpected mocked request '+method+' '+url.pathname);
 };
 w.eval(out.outputFiles[0].text);await pause();await pause();assert.match(d.body.textContent,/Server card/);
 d.querySelector('[data-page="operations"]').click();d.querySelector('#add').click();let f=d.querySelector('#operation-form');f.elements.amount.value='25';f.elements.note.value='Persisted fixture';f.dispatchEvent(new w.Event('submit',{cancelable:true}));await pause();await pause();
 assert.match(d.querySelector('#operation-results').textContent,/Persisted fixture/,JSON.stringify({error:f.querySelector('.form-error')?.textContent,requests,rows}));assert.equal(d.querySelector('[data-edit]').dataset.edit,'10000000-0000-4000-8000-000000000101');
 reject=true;d.querySelector('#add').click();f=d.querySelector('#operation-form');f.elements.amount.value='20';f.elements.note.value='Rejected fixture';f.dispatchEvent(new w.Event('submit',{cancelable:true}));await pause();
 assert.match(f.querySelector('.form-error').textContent,/Не удалось выполнить действие/);assert.doesNotMatch(d.querySelector('#operation-results').textContent,/Rejected fixture/);
 assert.equal(rows.length,1);assert.equal(requests.filter(r=>r.path==='/rest/v1/operations'&&r.method==='GET').length,1,'Saving must not refetch the complete history');assert.ok(requests.some(r=>r.method==='POST'));dom.window.close();
});
