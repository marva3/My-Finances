const AUTH_HOST='gzddhjuixuklmhcahdcl.supabase.co';
export function parseConfirmationToken(value,email){
 const text=String(value).trim();
 if(/^\d{6,10}$/.test(text))return {email,token:text,type:'signup'};
 let link;try{link=new URL(text);}catch{throw Error('Введи код из письма или полную ссылку подтверждения');}
 if(link.protocol!=='https:'||link.hostname!==AUTH_HOST||link.pathname!=='/auth/v1/verify')throw Error('Это не ссылка подтверждения Finances');
 const token=link.searchParams.get('token_hash')||link.searchParams.get('token'),type=link.searchParams.get('type');
 if(!token||token.length<16||!['signup','email'].includes(type))throw Error('Ссылка подтверждения неполная или другого типа');
 return {token_hash:token,type};
}
