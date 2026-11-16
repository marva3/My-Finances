import { timingSafeEqual } from 'node:crypto';

export const APP_URL = 'https://allmyfinances.vercel.app';
const MAX_BODY_BYTES = 64 * 1024;
const SECRET_PATTERN = /^[A-Za-z0-9_-]{32,256}$/;
const TOKEN_PATTERN = /^\d{5,}:[A-Za-z0-9_-]{20,200}$/;

function send(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(status).json(body);
}

function validSecret(received, expected) {
  if (typeof received !== 'string' || !SECRET_PATTERN.test(received)) return false;
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function readUpdate(req) {
  const length = req.headers?.['content-length'];
  if (length !== undefined && (!/^\d+$/.test(String(length)) || Number(length) > MAX_BODY_BYTES)) {
    throw new RangeError('Body too large');
  }
  let body = req.body;
  if (body === undefined && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes > MAX_BODY_BYTES) throw new RangeError('Body too large');
      chunks.push(buffer);
    }
    body = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') {
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) throw new RangeError('Body too large');
    body = JSON.parse(body);
  } else if (body && Buffer.byteLength(JSON.stringify(body)) > MAX_BODY_BYTES) {
    throw new RangeError('Body too large');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !Number.isSafeInteger(body.update_id) || body.update_id < 0) throw new TypeError('Invalid update');
  return body;
}

function replyFor(text, english) {
  const command = /^\/(start|app|help)(?:\s|$)/.exec(text)?.[1];
  if (!command) return null;
  if (english) {
    if (command === 'help') return 'My Finances tracks your income and expenses in multiple currencies.\n\n/start — get started\n/app — open the app\n/help — show help\n\nUse the button below to open your account.';
    return 'Open My Finances to view your accounts or record a transaction.';
  }
  if (command === 'help') {
    return 'Finances — учёт доходов и расходов в разных валютах.\n\n/start — начало\n/app — открыть приложение\n/help — помощь\n\nНажми кнопку ниже и войди в свой аккаунт. Финансовые записи и пароли в этот чат отправлять не нужно.';
  }
  return command === 'start'
    ? 'Добро пожаловать в Finances! Здесь можно открыть приложение для учёта личных финансов.\n\nНажми «Открыть Finances» и войди в свой аккаунт.'
    : 'Открой Finances, чтобы посмотреть счета или добавить операцию.';
}

/** Single-platform, stateless launcher: no financial data or Telegram login authority. */
export function createTelegramHandler({ env = process.env, fetchImpl = (...args) => fetch(...args) } = {}) {
  return async function telegram(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return send(res, 405, { error: 'Method not allowed' });
    }
    const secret = env.TELEGRAM_WEBHOOK_SECRET;
    const botToken = env.TELEGRAM_BOT_TOKEN;
    if (typeof secret !== 'string' || !SECRET_PATTERN.test(secret) ||
        typeof botToken !== 'string' || !TOKEN_PATTERN.test(botToken)) {
      return send(res, 503, { error: 'Bot is not configured' });
    }
    if (!validSecret(req.headers?.['x-telegram-bot-api-secret-token'], secret)) {
      return send(res, 401, { error: 'Unauthorized' });
    }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers?.['content-type'] || '')) {
      return send(res, 415, { error: 'JSON required' });
    }
    let update;
    try {
      update = await readUpdate(req);
    } catch (error) {
      return send(res, error instanceof RangeError ? 413 : 400, { error: 'Invalid update' });
    }
    // Only an original, direct private-chat command can trigger a reply.
    // Edited/channel/business/callback events are deliberately ignored.
    const message = update.message;
    if (!message) return send(res, 200, { ok: true });
    if (typeof message !== 'object' || Array.isArray(message) || !message.chat) {
      return send(res, 400, { error: 'Invalid message' });
    }
    if (message.chat.type !== 'private' || message.from?.is_bot ||
        message.forward_origin || message.forward_date || message.via_bot || message.business_connection_id) {
      return send(res, 200, { ok: true });
    }
    const chatId = message.chat.id;
    if (!Number.isSafeInteger(chatId) || chatId <= 0 || message.from?.id !== chatId ||
        !Number.isSafeInteger(message.message_id) || message.message_id < 0) {
      return send(res, 400, { error: 'Invalid message' });
    }
    if (typeof message.text !== 'string' || message.text.length > 4096) return send(res, 200, { ok: true });
    const english = /^en(?:-|$)/i.test(message.from?.language_code || '');
    const reply = replyFor(message.text, english);
    if (!reply) return send(res, 200, { ok: true });
    try {
      const result = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: reply,
          reply_markup: {
            inline_keyboard: [[{ text: english ? 'Open My Finances' : 'Открыть Finances', web_app: { url: APP_URL } }]],
          },
        }),
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      // Do not relay Telegram's response or error text: it may contain private data.
      if (!result.ok || !(await result.json()).ok) return send(res, 502, { error: 'Delivery failed' });
      return send(res, 200, { ok: true });
    } catch {
      return send(res, 502, { error: 'Delivery failed' });
    }
  };
}

export default createTelegramHandler();
