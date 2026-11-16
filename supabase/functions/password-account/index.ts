import {createClient} from 'npm:@supabase/supabase-js@2.119.0';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const publishableKey = 'sb_publishable_UC_6_zeaLsEDQ83MOj05cg_9j2XO8bo';
const options = {auth:{autoRefreshToken:false,persistSession:false}};
const admin = createClient(url,serviceKey,options);
const encoder = new TextEncoder();
const allowedOrigins = new Set([
  'https://allmyfinances.vercel.app','https://finances-zirabad.vercel.app','https://finances-steel-eta.vercel.app',
]);
const hex = (bytes: Uint8Array) => Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
const randomCode = () => hex(crypto.getRandomValues(new Uint8Array(16)));
const hash = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))));
const internalEmail = () => randomCode()+'@login.myfinances.invalid';

async function readPayload(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw Error('Missing body');
  const bytes = new Uint8Array(4096);
  let length = 0;
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    if (length+value.length>bytes.length) {
      await reader.cancel();
      throw Error('Payload too large');
    }
    bytes.set(value,length);
    length+=value.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0,length)));
}

Deno.serve(async req=>{
  const origin = req.headers.get('Origin');
  const headers = new Headers({'Cache-Control':'no-store','Vary':'Origin'});
  if (origin && allowedOrigins.has(origin)) headers.set('Access-Control-Allow-Origin',origin);
  const reply = (status:number, payload:object) => Response.json(payload,{status,headers});
  if (origin && !allowedOrigins.has(origin)) return reply(403,{error:'unavailable'});
  if (req.method==='OPTIONS') {
    headers.set('Access-Control-Allow-Methods','POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers','apikey, content-type');
    return new Response(null,{status:204,headers});
  }
  if (req.method!=='POST' || req.headers.get('apikey')!==publishableKey ||
      !req.headers.get('content-type')?.startsWith('application/json')) return reply(400,{error:'invalid'});
  let body;
  try { body=await readPayload(req); } catch { return reply(400,{error:'invalid'}); }
  const {action,login,password,code} = body ?? {};
  if (typeof action!=='string' || !['register','login','recover','renew'].includes(action) ||
      typeof login!=='string' || !/^[a-z0-9_]{3,24}$/.test(login) || typeof password!=='string' ||
      password.length<1 || encoder.encode(password).length>72 ||
      (['register','recover'].includes(action) && Array.from(password).length<8) ||
      (action==='recover' && (typeof code!=='string' || !/^[a-f0-9]{32}$/.test(code)))) {
    return reply(400,{error:'invalid'});
  }
  const limited = async (bucket_key:string,maximum:number) => {
    const {data,error} = await admin.rpc('finances_password_rate',{bucket_key,maximum});
    if (error) throw error;
    return !data;
  };
  try {
    if (await limited('password-account:'+action,action==='register'?20:160) ||
        await limited(action+':'+await hash(login),action==='login'?8:4)) {
      return reply(429,{error:'rate'});
    }
    if (action==='register') {
      const recoveryCode = randomCode();
      const id = crypto.randomUUID();
      const email = internalEmail();
      const enrollment = await admin.rpc('finances_password_enroll',{
        uid:id,account_email:email,account_login:login,digest:await hash(recoveryCode),
      });
      if (enrollment.error) throw enrollment.error;
      const {error} = await admin.auth.admin.createUser({
        id,email,password,email_confirm:true,app_metadata:{finances_login:login},
      });
      if (error) return reply(400,{error:'register'});
      return reply(201,{recoveryCode});
    }

    if (action==='recover') {
      const claim = crypto.randomUUID();
      const digest = await hash(code);
      const {data:uid,error} = await admin.rpc('finances_take_recovery',{account_login:login,digest,claim});
      if (error) throw error;
      if (!uid) return reply(400,{error:'recovery'});
      const changed = await admin.auth.admin.updateUserById(uid,{password});
      if (changed.error && [400,422].includes(changed.error.status ?? 0)) {
        const restored = await admin.rpc('finances_finish_recovery',{account_uid:uid,claim,retry_digest:digest});
        if (restored.error || !restored.data) throw restored.error ?? Error('Recovery claim lost');
        return reply(400,{error:'weak'});
      }
      if (changed.error) throw changed.error;
      const finished = await admin.rpc('finances_finish_recovery',{account_uid:uid,claim});
      if (finished.error || !finished.data) throw finished.error ?? Error('Recovery claim lost');
      return reply(200,{ok:true});
    }

    const {data:email,error} = await admin.rpc('finances_password_lookup',{account_login:login});
    if (error) throw error;
    const auth = createClient(url,publishableKey,options);
    const {data,error:loginError} = await auth.auth.signInWithPassword({email:email ?? internalEmail(),password});
    if (loginError || !data.session || !email) {
      return reply(loginError?.status===429?429:401,{error:loginError?.status===429?'rate':'login'});
    }
    if (action==='login') {
      return reply(200,{access_token:data.session.access_token,refresh_token:data.session.refresh_token});
    }
    try {
      const recoveryCode = randomCode();
      const claims = await auth.auth.getClaims(data.session.access_token);
      if (claims.error || typeof claims.data?.claims.session_id!=='string') throw Error('No valid session');
      const renewed = await admin.rpc('finances_renew_recovery',{
        account_uid:data.user.id,session_uid:claims.data.claims.session_id,digest:await hash(recoveryCode),
      });
      if (renewed.error) throw renewed.error;
      return renewed.data ? reply(200,{recoveryCode}) : reply(403,{error:'unavailable'});
    } finally {
      await auth.auth.signOut({scope:'local'});
    }
  } catch {
    return reply(503,{error:'unavailable'});
  }
});
