import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
const ORIGIN = 'https://marva-finances.sincerecapybara1.chatgpt.site';
const headers = {'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'content-type,x-setup-token','Access-Control-Allow-Methods':'POST,OPTIONS','Content-Type':'application/json'};
Deno.serve(async req => {
 if(req.method==='OPTIONS') return new Response(null,{headers});
 if(req.method!=='POST') return new Response('{}',{status:405,headers});
 const token=req.headers.get('x-setup-token')||'';
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!=='aed84f5e4e31d47debe387946d6ada00da0a39540c501e45b5ef35402f71c1ea') return new Response(JSON.stringify({error:'Ссылка настройки недействительна'}),{status:403,headers});
 try {
 const {email,password}=await req.json();
 if(typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<12||password.length>128) return new Response(JSON.stringify({error:'Укажите почту и пароль от 12 до 128 символов'}),{status:400,headers});
 const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 const existing=await admin.auth.admin.listUsers({page:1,perPage:1});
 if(existing.error) throw existing.error;
 if(existing.data.users.length) return new Response(JSON.stringify({error:'Личный аккаунт уже создан. Войдите с паролем.'}),{status:409,headers});
 const ownerId=crypto.randomUUID();
 const reserved=await admin.rpc('reserve_finance_owner',{owner_id:ownerId});
 if(reserved.error)throw reserved.error;
 const {error}=await admin.auth.admin.createUser({id:ownerId,email,password,email_confirm:true,app_metadata:{finances_owner:true}});
 if(error) throw error;
 const {data:backupKey}=await admin.rpc('finance_backup_key');
 if(backupKey) await fetch(Deno.env.get('SUPABASE_URL')!+'/functions/v1/finance-backup',{method:'POST',headers:{'x-backup-token':backupKey,'Content-Type':'application/json'},body:'{}'}).catch(()=>{});
 return new Response(JSON.stringify({ok:true}),{headers});
 }catch (error) {console.error('Owner setup error',error.message);return new Response(JSON.stringify({error:'Не удалось создать аккаунт. Проверьте данные или попробуйте войти.'}),{status:400,headers});}
});
