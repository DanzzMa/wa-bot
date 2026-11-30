const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, normalizeMessageContent } = require('@whiskeysockets/baileys');
const config = require('./config');

function messageText(message) {
  const m = normalizeMessageContent(message || {}) || message || {};
  return String(m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '').replace(/\s+/g, ' ').trim();
}

function shortJid(jid) {
  return String(jid || '-').replace('@s.whatsapp.net', '').replace('@g.us', ' (Group)');
}

const TECHNICAL_TYPES = new Set([
  'senderKeyDistributionMessage', 'senderKeyDistribution', 'protocolMessage', 'messageContextInfo',
  'reactionMessage', 'pollUpdateMessage', 'pinInChatMessage', 'keepInChatMessage',
]);

function messageType(message) {
  return Object.keys(message || {})
    .filter(key => !TECHNICAL_TYPES.has(key))
    .map(key => key.replace('Message', ''))
    .join(', ') || 'Unknown';
}

function isChatMessage(msg) {
  if (!msg?.message || msg.message.protocolMessage || msg.message.senderKeyDistributionMessage) return false;
  return Boolean(messageText(msg.message) || Object.keys(msg.message).some(key => !TECHNICAL_TYPES.has(key)));
}

function logMessage(msg, direction) {
  const chat = msg.key.remoteJid || '-';
  const sender = msg.key.participant || (msg.key.fromMe ? config.ownerNumber : chat);
  const text = messageText(msg.message) || Object.keys(msg.message || {}).join(',') || '(empty)';
  const arrow = direction === 'IN' ? '📥 DITERIMA' : '📤 DIKIRIM';
  const time = new Date().toLocaleTimeString('id-ID', { timeZone: config.timezone, hour12: false });
  const line = '▣────────────···';
  console.log([
    line,
    `│ ${arrow}`,
    `│⏰ ${time} GMT+0700`,
    `│📤 ${shortJid(sender)}`,
    `│📥 ${shortJid(chat)}`,
    `│💬 ${messageType(msg.message)}`,
    `│📄 ${text.slice(0, 500)}`,
    line,
  ].join('\n'));
}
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
    if (type !== 'notify') return;
    for (const msg of messages) {
      if (!isChatMessage(msg)) continue;
      logMessage(msg, msg.key.fromMe ? 'OUT' : 'IN');
      if (msg.key.fromMe || !msg.message) continue;
      try { await handleMessage(sock, msg); }
      catch (e) { console.error(`[HANDLER ERROR] ${msg.key.id}:`, e.message); }
    }
  });

  sock.ev.on('group-participants.update', async (event) => {
    try { await handleGroupEvent(sock, event); }
    catch (e) { console.error('Group handler error:', e.message); }
  });
}

start().catch((error) => { starting = false; console.error('Startup error:', error); setTimeout(start, 5000); });
