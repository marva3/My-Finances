import {readFileSync} from 'node:fs';

const username = 'my_finances_app';
const shortDescription = {
  ru: 'Личные финансы в Telegram: доходы, расходы и бюджет в сумах и долларах.',
  en: 'Track income, expenses, and your budget in UZS and USD inside Telegram.',
};

export async function updateBotBranding({
  env = process.env,
  fetchImpl = fetch,
  photo = readFileSync(new URL('./telegram-profile.jpg',import.meta.url))
} = {}) {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!/^\d{5,}:[A-Za-z0-9_-]{20,200}$/.test(token || '')) throw Error('Bot unavailable');

  async function call(method, body) {
    try {
      const multipart = body instanceof FormData;
      const response = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`,{
        method:'POST',
        headers:multipart ? undefined : {'Content-Type':'application/json'},
        body:multipart ? body : JSON.stringify(body || {}),
        signal:AbortSignal.timeout(7000),
        redirect:'error'
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!data.ok) throw Error();
      return data.result;
    } catch {
      throw Error(`Telegram ${method} failed`);
    }
  }

  const bot = await call('getMe');
  if (!bot?.is_bot || bot.username?.toLowerCase()!==username) throw Error('Unexpected bot');
  const data = new FormData();
  data.set('photo',JSON.stringify({type:'static',photo:'attach://avatar'}));
  data.set('avatar',new Blob([photo],{type:'image/jpeg'}),'my-finances.jpg');

  await Promise.all([
    call('setMyProfilePhoto',data),
    ...['','ru','en'].flatMap(language_code=>{
      const description = shortDescription[language_code==='en'?'en':'ru'];
      return [
        call('setMyShortDescription',{language_code,short_description:description}),
        call('setMyDescription',{language_code,description})
      ];
    })
  ]);
}
