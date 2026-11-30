const { WaClient, createStore, createNoopLogger } = require('zapo-js');

const logger = createNoopLogger();
const log = (...args) => console.log(new Date().toISOString().slice(11, 19), ...args);
const { createSqliteStore } = require('@zapo-js/store-sqlite');
const qrcode = require('qrcode-terminal');
const { handleMessage } = require('./handler-zapo');
const { execFile } = require('child_process');
const path = require('path');
execFile(path.join(__dirname, 'scripts/backup.sh'), { timeout: 30000 }, (err, stdout, stderr) => {
  if (err) log('[BACKUP ERROR]', String(stderr || err.message).trim());
  else log('[BACKUP]', stdout.trim());
});

const store = createStore({
  backends: { sqlite: createSqliteStore({ path: './session-zapo/state.sqlite' }) },
  providers: {
    auth: 'sqlite', signal: 'sqlite', preKey: 'sqlite', session: 'sqlite',
    identity: 'sqlite', senderKey: 'sqlite', appState: 'sqlite',
    privacyToken: 'sqlite', messages: 'sqlite', threads: 'sqlite', contacts: 'sqlite',
  },
});

const client = new WaClient({ store, sessionId: 'danma-bot' }, logger);
client.on('auth_qr', ({ qr }) => {
  log('[AUTH] Scan QR berikut');
  qrcode.generate(qr, { small: true });
});
client.on('auth_paired', ({ credentials }) => log('[AUTH] Paired', credentials?.meJid || ''));
let reconnecting = false;
client.on('connection', (event) => {
  const state = event.state || event.status;
  if (state && state !== 'open') log('[CONNECTION]', state);
  if (state === 'open') { reconnecting = false; log('[READY] Danma Bot online'); }
  if (['close', 'closed', 'error'].includes(String(state).toLowerCase()) && !reconnecting) {
    reconnecting = true;
    setTimeout(() => client.connect().catch((e) => { reconnecting = false; log('[RECONNECT ERROR]', e.message || e); }), 5000);
  }
});
client.on('group', async (event) => {
  try { await require('./handler-zapo').handleGroupEvent(client, event); }
  catch (e) { log('[GROUP EVENT ERROR]', e.message || e); }
});
const handledRevokes = new Set();
function findProtocol(value, seen = new Set()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return null;
  seen.add(value);
  if (value.protocolMessage || value.protocol_message) return value.protocolMessage || value.protocol_message;
  for (const child of Object.values(value)) { const found = findProtocol(child, seen); if (found) return found; }
  return null;
}
client.on('message', async (event) => {
  try {
    const protocol = findProtocol(event);
    const key = protocol?.key || protocol?.messageKey || protocol?.message_key;
    const type = protocol?.type;
    if (protocol) log('[ANTI-DELETE RAW]', JSON.stringify({ type, key: key ? { id: key.id, remoteJid: key.remoteJid, fromMe: key.fromMe, participant: key.participant } : null }));
    if (key?.id && (type === 0 || type === 'REVOKE' || type === 'revoke' || type === 7 || type === 8)) {
      if (handledRevokes.has(key.id)) return;
      handledRevokes.add(key.id);
      setTimeout(() => handledRevokes.delete(key.id), 120000);
      log('[ANTI-DELETE DETECTED]', key.id, type);
      const h = require('./handler-zapo');
      const saved = h.getRecentMessage?.(key.id);
      if (saved) await h.handleDelete(client, event, saved);
      else log('[ANTI-DELETE MISS]', key.id);
      return;
    }
    await handleMessage(client, event);
  } catch (e) { log('[ERROR]', e.message || e); }
});

client.connect().catch((e) => { log('[START ERROR]', e.message || e); process.exitCode = 1; });
