import test from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {build} from 'esbuild';
const wait=()=>new Promise(r=>setTimeout(r,50));let bundle;
async function setup(){bundle??=(await build({entryPoints:['src/app.js'],bundle:true,write:false,format:'iife',platform:'browser'})).outputFiles[0].text;const dom=new JSDOM('<div id="app"></div><dialog id="modal"></dialog><div id="toast"></div>',{url:'https://finances.test',runScripts:'outside-only'});const w=dom.window,d=w.document;w.Headers=Headers;w.Response=Response;w.Request=Request;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};const requests=[];let emailBlocked=false,verifyFail=false;const uid='82000000-0000-4000-8000-000000000001';const user={id:uid,email:'new-person@example.invalid',role:'authenticated',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-11-11T00:00:00Z'};const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
 w.fetch=async(input,init={})=>{const u=new URL(typeof input==='string'?input:input.url),method=init.method||'GET',body=init.body?JSON.parse(init.body):null;requests.push({origin:u.origin,path:u.pathname,method,body});
 if(u.pathname==='/auth/v1/signup'){if(emailBlocked)return json({code:'email_address_not_authorized',msg:'Email address not authorized'},400);return json(user);}
 if(u.pathname==='/auth/v1/resend')return json({});
 if(u.pathname==='/auth/v1/verify'){if(verifyFail)return json({code:'otp_expired',msg:'Expired verification code'},403);const b64=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const token=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:uid,exp:4102444800,role:'authenticated'})+'.signature';return json({access_token:token,refresh_token:'fixture-refresh',expires_in:3600,token_type:'bearer',user});}
 if(['/rest/v1/accounts','/rest/v1/operations','/rest/v1/monthly_budgets'].includes(u.pathname))return json([]);
 throw Error('Unexpected request '+method+' '+u.origin+u.pathname);};w.eval(bundle);await wait();await wait();return {dom,w,d,requests,setEmailBlocked(v){emailBlocked=v;},setVerifyFail(v){verifyFail=v;},click(s){const el=d.querySelector(s);assert.ok(el,'Expected '+s);el.click();},submit(f){f.dispatchEvent(new w.Event('submit',{cancelable:true}));}};}
function fillSignup(d,password='Long-test-password-1!',confirmation=password){const f=d.querySelector('#signup-form');f.elements.email.value='new-person@example.invalid';f.elements.password.value=password;f.elements.password_confirmation.value=confirmation;return f;}
test('public signup validates password confirmation and waits for email verification before showing finances',async()=>{const {dom,d,requests,click,submit}=await setup();click('#show-signup');let f=fillSignup(d,'Long-test-password-1!','different-password');submit(f);await wait();assert.equal(requests.filter(r=>r.path==='/auth/v1/signup').length,0);assert.ok(d.querySelector('#signup-form'));f=fillSignup(d);submit(f);await wait();await wait();assert.equal(requests.filter(r=>r.path==='/auth/v1/signup').length,1);assert.ok(d.querySelector('#verify-form'),'No session means verification is required');assert.equal(d.querySelector('.dashboard'),null);assert.equal(requests.filter(r=>r.path.startsWith('/rest/')).length,0);dom.window.close();});
test('email delivery restriction is surfaced instead of pretending registration completed',async()=>{const {dom,d,requests,setEmailBlocked,click,submit}=await setup();setEmailBlocked(true);click('#show-signup');submit(fillSignup(d));await wait();await wait();assert.ok(d.querySelector('#signup-form'));assert.equal(d.querySelector('#verify-form'),null);assert.match(d.querySelector('#signup-form .form-error').textContent,/почт|письм|сервис|Email/i);assert.equal(requests.filter(r=>r.path.startsWith('/rest/')).length,0);dom.window.close();});
test('verification refuses external links and invalid OTP does not create an authenticated workspace',async()=>{const {dom,d,requests,setVerifyFail,click,submit}=await setup();click('#show-signup');submit(fillSignup(d));await wait();await wait();let f=d.querySelector('#verify-form');f.elements.confirmation.value='https://evil.example/auth/v1/verify?token=stolen&type=signup';submit(f);await wait();assert.equal(requests.filter(r=>r.path==='/auth/v1/verify').length,0);assert.ok(d.querySelector('#verify-form'));setVerifyFail(true);f.elements.confirmation.value='123456';submit(f);await wait();assert.equal(requests.filter(r=>r.path==='/auth/v1/verify').length,1);assert.equal(d.querySelector('.dashboard'),null);assert.ok(d.querySelector('#verify-form'));assert.ok(f.querySelector('.form-error').textContent);setVerifyFail(false);submit(f);await wait();await wait();assert.ok(d.querySelector('[data-page="accounts"]'),'Verified session may open private workspace');assert.ok(requests.some(r=>r.path==='/rest/v1/accounts'));assert.equal(requests.some(r=>r.origin==='https://evil.example'),false);dom.window.close();});

test('pending users can request another confirmation email with the same address',async()=>{
 const {dom,d,requests,click,submit}=await setup();
 try {
  click('#show-signup');
  submit(fillSignup(d));
  await wait();
  const form=d.querySelector('#verify-form');
  assert.equal(form.elements.email.value,'new-person@example.invalid');
  click('#resend-confirmation');
  await wait();
  const resend=requests.filter(r=>r.path==='/auth/v1/resend');
  assert.equal(resend.length,1);
  assert.equal(resend[0].body.type,'signup');
  assert.equal(resend[0].body.email,'new-person@example.invalid');
  assert.ok(d.querySelector('#resend-confirmation').disabled);
  assert.ok(d.querySelector('#resend-status').textContent);
  assert.equal(d.querySelector('.dashboard'),null);
 } finally {dom.window.close();}
});
