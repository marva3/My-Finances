import {createHmac, timingSafeEqual} from 'node:crypto';

const API = 'https://gzddhjuixuklmhcahdcl.supabase.co';
const PUBLIC_KEY = 'sb_publishable_UC_6_zeaLsEDQ83MOj05cg_9j2XO8bo';
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX_BYTES = 3 * 1024 * 1024;

export function verifiedChat(initData, token, now = Date.now()) {
  if (typeof initData !== 'string' || initData.length > 8192) return null;
  const fields = new URLSearchParams(initData);
  if (new Set(fields.keys()).size !== [...fields.keys()].length) return null;
  const hash = fields.get('hash');
  const timestamp = Number(fields.get('auth_date')) * 1000;
  if (!/^[a-f0-9]{64}$/.test(hash ?? '') || !Number.isFinite(timestamp) ||
      timestamp > now + 60_000 || now - timestamp > 3_600_000) return null;
  fields.delete('hash');
  fields.sort();
  const payload = [...fields].map(([name,value]) => name + '=' + value).join('\n');
  const key = createHmac('sha256', 'WebAppData').update(token).digest();
  const expected = createHmac('sha256', key).update(payload).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return null;
  try {
    const user = JSON.parse(fields.get('user'));
    return Number.isSafeInteger(user?.id) && user.id > 0 && !user.is_bot ? user.id : null;
  } catch {
    return null;
  }
}

async function reportBytes(req) {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > MAX_BYTES) throw new RangeError();
    return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new RangeError();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export default async function telegramReport(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (req.headers['content-type'] !== MIME) return res.status(415).end();
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return res.status(503).end();
  const chat = verifiedChat(req.headers['x-telegram-init-data'], token);
  const authorization = req.headers.authorization;
  if (!chat || typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return res.status(401).end();
  }
  try {
    const user = await fetch(API + '/auth/v1/user', {
      headers: {apikey: PUBLIC_KEY, Authorization: authorization},
      signal: AbortSignal.timeout(5000),
    });
    if (!user.ok) return res.status(401).end();
    const file = await reportBytes(req);
    if (file.length < 4 || file.readUInt32LE(0) !== 0x04034b50) return res.status(400).end();
    const form = new FormData();
    form.set('chat_id', String(chat));
    form.set('protect_content', 'true');
    form.set('document', new Blob([file], {type: MIME}), 'my-finances.xlsx');
    const result = await fetch('https://api.telegram.org/bot' + token + '/sendDocument', {
      method: 'POST',
      body: form,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    return res.status(result.ok && (await result.json()).ok ? 204 : 502).end();
  } catch (error) {
    return res.status(error instanceof RangeError ? 413 : 502).end();
  }
}
