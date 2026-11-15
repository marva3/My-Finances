import {updateBotBranding} from '../scripts/telegram-branding.mjs';
import {configureTelegram} from '../scripts/configure-telegram.mjs';
const AUTH_URL='https://gzddhjuixuklmhcahdcl.supabase.co/auth/v1/user';
const PUBLIC_KEY='sb_publishable_UC_6_zeaLsEDQ83MOj05cg_9j2XO8bo';
export function createSetupHandler({env=process.env,fetchImpl=(...args)=>fetch(...args),configure=configureTelegram,brand=updateBotBranding}={}){
 return async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
 if(!env.TELEGRAM_SETUP_USER_ID)return res.status(503).json({error:'Setup not configured'});
 const token=req.headers?.authorization;
 if(typeof token!=='string'||!/^Bearer [A-Za-z0-9._-]+$/.test(token))return res.status(401).json({error:'Sign in required'});
 try{
 const auth=await fetchImpl(AUTH_URL,{headers:{apikey:PUBLIC_KEY,Authorization:token},signal:AbortSignal.timeout(8000),redirect:'error'});
 if(!auth.ok)return res.status(401).json({error:'Session expired'});
 const user=await auth.json();if(user.id!==env.TELEGRAM_SETUP_USER_ID)return res.status(403).json({error:'Owner access required'});
 if(req.query?.action==='branding'){
  await brand({env,fetchImpl});
  return res.status(200).json({ok:true});
 }
 if(!env.TELEGRAM_BOT_TOKEN||!env.TELEGRAM_WEBHOOK_SECRET)return res.status(503).json({error:'Подключение Telegram сейчас недоступно.'});
 const result=await configure({env,fetchImpl,log:()=>{}});
 return res.status(200).json({ok:true,url:'https://t.me/'+result.username});
 }catch{return res.status(502).json({error:'Не удалось обновить настройки бота.'});}
 };
}
export default createSetupHandler();
