import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_URL, createTelegramHandler } from '../api/telegram.js';
import { configureTelegram, WEBHOOK_URL } from '../scripts/configure-telegram.mjs';

const secret = 'testing_secret_0123456789_abcdefghijklmnopqrstuvwxyz';
const token = '123456789:abcdefghijklmnopqrstuvwxyz0123456789';
const env = { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret };
const privateMessage = (text = '/start') => ({
  update_id: 10,
  message: { message_id: 6, chat: { id: 123456, type: 'private' }, from: { id: 123456, is_bot: false }, text },
});

async function request({ body = privateMessage(), method = 'POST', headers = {}, config = env, fail = false, reply = { ok: true } } = {}) {
  const calls = [];
  const handler = createTelegramHandler({
    env: config,
    fetchImpl: async (url, options) => {
      calls.push({ url, options, body: JSON.parse(options.body) });
      if (fail) throw new Error('unsafe upstream URL ' + token);
      return { ok: true, json: async () => reply };
    },
  });
  const req = { method, body, headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': secret, ...headers } };
  const res = { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.statusCode = n; return this; }, json(v) { this.body = v; return this; } };
  await handler(req, res);
  return { res, calls };
}

test('webhook fails closed with missing server config, bad authentication and wrong methods', async () => {
  for (const config of [{}, { ...env, TELEGRAM_BOT_TOKEN: '' }, { ...env, TELEGRAM_WEBHOOK_SECRET: 'short' }]) {
    const { res, calls } = await request({ config });
    assert.equal(res.statusCode, 503); assert.equal(calls.length, 0);
  }
  for (const supplied of ['', 'x'.repeat(secret.length), ['bad', secret], '☃'.repeat(40)]) {
    const { res, calls } = await request({ headers: { 'x-telegram-bot-api-secret-token': supplied } });
    assert.equal(res.statusCode, 401); assert.equal(calls.length, 0);
  }
  const { res, calls } = await request({ method: 'GET' });
  assert.equal(res.statusCode, 405); assert.equal(res.headers.Allow, 'POST'); assert.equal(calls.length, 0);
});

test('malformed, non-JSON and oversized input cannot trigger Telegram requests', async () => {
  for (const body of ['{', null, [], { update_id: '1' }, { update_id: 2, message: [] }, { update_id: 2, message: { chat: { id: '@victim', type: 'private' }, from: { id: '@victim' } } }]) {
    const { res, calls } = await request({ body });
    assert.equal(res.statusCode, 400); assert.equal(calls.length, 0);
  }
  const oversized = await request({ body: { ...privateMessage(), padding: 'x'.repeat(65536) } });
  assert.equal(oversized.res.statusCode, 413); assert.equal(oversized.calls.length, 0);
  const declared = await request({ headers: { 'content-length': '999999999' } });
  assert.equal(declared.res.statusCode, 413); assert.equal(declared.calls.length, 0);
  const media = await request({ headers: { 'content-type': 'text/plain' } });
  assert.equal(media.res.statusCode, 415); assert.equal(media.calls.length, 0);
});

test('start, app and help reply only to the inbound private sender with a Web App launch button', async () => {
  for (const command of ['/start', '/start campaign', '/app', '/help']) {
    const { res, calls } = await request({ body: JSON.stringify(privateMessage(command)) });
    assert.equal(res.statusCode, 200); assert.equal(calls.length, 1);
    const [call] = calls;
    assert.equal(call.url, `https://api.telegram.org/bot${token}/sendMessage`);
    assert.equal(call.options.method, 'POST'); assert.equal(call.options.redirect, 'error'); assert.ok(call.options.signal);
    assert.equal(call.body.chat_id, 123456);
    assert.deepEqual(call.body.reply_markup, { inline_keyboard: [[{ text: 'Открыть Finances', web_app: { url: APP_URL } }]] });
    assert.ok(call.body.text.includes('Finances'));
    assert.ok(!call.body.text.includes('campaign'));
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
});

test('group messages, forwarded messages and arbitrary text do not produce unsolicited replies', async () => {
  const base = privateMessage();
  const ignored = [
    { ...base, message: { ...base.message, chat: { id: -20, type: 'group' } } },
    { ...base, message: { ...base.message, forward_origin: { type: 'user' } } },
    { ...base, message: { ...base.message, forward_date: 1 } },
    { ...base, message: { ...base.message, business_connection_id: 'connection' } },
    { ...base, message: { ...base.message, from: { id: 123456, is_bot: true } } },
    { update_id: 20, edited_message: base.message },
    { update_id: 20, channel_post: base.message },
    privateMessage('доход 1000000'),
    privateMessage('/start@another_bot'),
    privateMessage('/starter'),
    privateMessage(' /app'),
  ];
  for (const body of ignored) {
    const { res, calls } = await request({ body });
    assert.equal(res.statusCode, 200); assert.equal(calls.length, 0);
  }
});

test('payload cannot select a different recipient than its private sender', async () => {
  const body = privateMessage(); body.message.from.id = 999999;
  const { res, calls } = await request({ body });
  assert.equal(res.statusCode, 400); assert.equal(calls.length, 0);
});

test('Telegram delivery failures are retriable without disclosing upstream secrets', async () => {
  for (const opts of [{ fail: true }, { reply: { ok: false, description: token } }]) {
    const { res, calls } = await request(opts);
    assert.equal(res.statusCode, 502); assert.equal(calls.length, 1);
    assert.deepEqual(res.body, { error: 'Delivery failed' });
    assert.ok(!JSON.stringify(res.body).includes(token));
  }
});

test('configuration requires env secrets and never performs network work without them', async () => {
  let count = 0;
  for (const config of [{}, { ...env, TELEGRAM_WEBHOOK_SECRET: 'bad' }, { ...env, TELEGRAM_BOT_TOKEN: 'bad' }]) {
    await assert.rejects(configureTelegram({ env: config, fetchImpl: async () => { count++; }, log() {} }));
  }
  assert.equal(count, 0);
});

test('configuration registers only message updates, private commands and the public Web App menu', async () => {
  const calls = [], output = [];
  const result = await configureTelegram({
    env,
    fetchImpl: async (url, options) => {
      const method = url.split('/').at(-1); calls.push({ method, body: JSON.parse(options.body) });
      return { ok: true, json: async () => ({ ok: true, result: method === 'getMe' ? { is_bot: true, username: 'finances_test_bot' } : method === 'getWebhookInfo' ? { url: WEBHOOK_URL } : true }) };
    },
    log: line => output.push(line),
  });
  assert.deepEqual(calls.map(c => c.method), ['getMe', 'setWebhook', 'setMyCommands', 'setChatMenuButton', 'getWebhookInfo']);
  assert.deepEqual(calls[1].body, { url: WEBHOOK_URL, secret_token: secret, allowed_updates: ['message'], max_connections: 5, drop_pending_updates: false });
  assert.deepEqual(calls[2].body.scope, { type: 'all_private_chats' });
  assert.deepEqual(calls[2].body.commands.map(c => c.command), ['start', 'app', 'help']);
  assert.deepEqual(calls[3].body, { menu_button: { type: 'web_app', text: 'Finances', web_app: { url: APP_URL } } });
  assert.equal(result.username, 'finances_test_bot');
  assert.match(output.join(''), /https:\/\/t.me\/finances_test_bot/);
  assert.ok(!output.join('').includes(token)); assert.ok(!output.join('').includes(secret));
});

test('configuration failure never leaks tokens from a thrown network error', async () => {
  let error;
  try { await configureTelegram({ env, fetchImpl: async () => { throw new Error(`Failed https://api.telegram.org/bot${token}`); }, log() {} }); } catch (e) { error = e; }
  assert.ok(error); assert.match(error.message, /getMe failed/); assert.ok(!error.message.includes(token));
});
