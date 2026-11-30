const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const { handleMessage, handleGroupEvent } = require('./handler');

let starting = false;

async function start() {
  if (starting) return;
  starting = true;
  const { state, saveCreds } = await useMultiFileAuthState('./session');
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), printQRInTerminal: false });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) qrcode.generate(qr, { small: true });
    if (connection === 'open') { starting = false; console.log('✅ Danma Bot connected via Baileys'); }
    if (connection === 'close') {
      starting = false;
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code !== DisconnectReason.loggedOut) setTimeout(start, 3000);
      else console.log('Logged out. Delete ./session and scan ulang.');
    }
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    // log sementara untuk debug View Once: semua pesan non-teks (termasuk yang tanpa isi)
    for (const m of messages) {
      const k = Object.keys(m.message || {});
      if (!k.includes('conversation') && !k.includes('extendedTextMessage')) {
        console.log('[UPSERT]', type, m.key.id, m.key.fromMe ? 'fromMe' : '', k.join(',') || '(no message)', m.messageStubType ?? '', m.messageStubParameters ? JSON.stringify(m.messageStubParameters).slice(0, 150) : '');
      }
    }
    if (type !== 'notify') return;
    for (const msg of messages) {
      if (msg.key.fromMe || !msg.message) continue;
      try { await handleMessage(sock, msg); }
      catch (e) { console.error('Handler error:', e.message); }
    }
  });
  sock.ev.on('group-participants.update', async (event) => {
    try { await handleGroupEvent(sock, event); }
    catch (e) { console.error('Group handler error:', e.message); }
  });
}

start().catch((error) => { starting = false; console.error('Startup error:', error); setTimeout(start, 5000); });
