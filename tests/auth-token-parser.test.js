import test from 'node:test';import assert from 'node:assert/strict';import {parseConfirmationToken} from '../src/auth.js';
test('verification accepts only numeric OTP or exact Finances Supabase signup/email confirmation links',()=>{
 assert.deepEqual(parseConfirmationToken(' 001234 ','a@example.invalid'),{email:'a@example.invalid',token:'001234',type:'signup'});
 const token='0123456789abcdef0123456789abcdef';assert.deepEqual(parseConfirmationToken('https://gzddhjuixuklmhcahdcl.supabase.co/auth/v1/verify?token='+token+'&type=signup'),{token_hash:token,type:'signup'});
 assert.deepEqual(parseConfirmationToken('https://gzddhjuixuklmhcahdcl.supabase.co/auth/v1/verify?token_hash='+token+'&type=email'),{token_hash:token,type:'email'});
 for(const url of ['http://gzddhjuixuklmhcahdcl.supabase.co/auth/v1/verify?token='+token+'&type=signup','https://evil.example/auth/v1/verify?token='+token+'&type=signup','https://gzddhjuixuklmhcahdcl.supabase.co.evil.example/auth/v1/verify?token='+token+'&type=signup','https://gzddhjuixuklmhcahdcl.supabase.co/auth/v1/verify?token='+token+'&type=recovery','https://gzddhjuixuklmhcahdcl.supabase.co/auth/v1/verify?token=x&type=signup','https://gzddhjuixuklmhcahdcl.supabase.co/other?token='+token+'&type=signup'])assert.throws(()=>parseConfirmationToken(url,'a@example.invalid'));
});
