import { pathToFileURL } from 'node:url';

export const APP_URL = 'https://allmyfinances.vercel.app';
export const WEBHOOK_URL = APP_URL + '/api/telegram';

/** Requires explicit execution; importing this module never calls Telegram. */
export async function configureTelegram({ env = process.env, fetchImpl = (...args) => fetch(...args), log = console.log } = {}) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const secret = env.TELEGRAM_WEBHOOK_SECRET;
  if (typeof token !== 'string' || !/^\d{5,}:[A-Za-z0-9_-]{20,200}$/.test(token)) {
    throw new Error('Set TELEGRAM_BOT_TOKEN in the secure server environment first.');
  }
  if (typeof secret !== 'string' || !/^[A-Za-z0-9_-]{32,256}$/.test(secret)) {
    throw new Error('Set TELEGRAM_WEBHOOK_SECRET to 32–256 random A–Z, a–z, 0–9, _ or - characters.');
  }
  async function call(method, payload = {}) {
    try {
      const response = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error('Telegram request rejected');
      const data = await response.json();
      if (!data.ok) throw new Error('Telegram request rejected');
      return data.result;
    } catch {
      // An SDK/fetch error may contain the URL with the bot token. Never print it.
      throw new Error(`Telegram ${method} failed. Check server credentials, deployment and connectivity.`);
    }
  }
  const bot = await call('getMe');
  if (!bot?.is_bot || typeof bot.username !== 'string' || !/^[A-Za-z0-9_]{5,32}$/.test(bot.username)) {
    throw new Error('Telegram did not return a valid bot identity.');
  }
  await call('setWebhook', {
    url: WEBHOOK_URL,
    secret_token: secret,
    allowed_updates: ['message'],
    max_connections: 5,
    // Leave queued updates intact; rerunning setup does not silently discard messages.
    drop_pending_updates: false,
  });
  await call('setMyCommands', {
    commands: [
      { command: 'start', description: 'Начало' },
      { command: 'app', description: 'Открыть Finances' },
      { command: 'help', description: 'Помощь' },
    ],
    scope: { type: 'all_private_chats' },
  });
  await call('setChatMenuButton', {
    menu_button: { type: 'web_app', text: 'Finances', web_app: { url: APP_URL } },
  });
  const info = await call('getWebhookInfo');
  if (info?.url !== WEBHOOK_URL) throw new Error('Webhook verification failed: deployment URL differs.');
  log(`Telegram launcher configured: https://t.me/${bot.username}`);
  return { username: bot.username, webhookUrl: WEBHOOK_URL };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 2) {
    console.error('This script takes no arguments. Configure secrets through server environment variables.');
    process.exitCode = 1;
  } else {
    configureTelegram().catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
  }
}
