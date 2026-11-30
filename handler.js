const fs = require('fs');
const path = require('path');
const { downloadMediaMessage, normalizeMessageContent } = require('@whiskeysockets/baileys');
const config = require('./config');
const { menuText } = require('./plugins/menu');
const { handleSticker } = require('./plugins/sticker');
const { handleDownload } = require('./plugins/downloader');
const { handleCalc } = require('./plugins/calc');
const { handleQuote } = require('./plugins/quote');
const { handlePing, handleSpeedtest } = require('./plugins/server');
const { handleAdmin } = require('./plugins/admin');
const { handleOwner } = require('./plugins/owner');
const RPG = require('./rpg-engine');
const GACHA = require('./gacha-engine');

const DATA_FILE = path.join(__dirname, 'data', 'bot-data.json');
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
let data = {};
try { data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { data = {}; }
function saveData() { const tmp = `${DATA_FILE}.tmp`; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, DATA_FILE); }
const cooldowns = new Map();

function unwrap(m) { return normalizeMessageContent(m || {}) || m || {}; }
function bodyOf(msg) { const m = unwrap(msg.message); return String(m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '').trim(); }
function quoted(msg) { const m = unwrap(msg.message); for (const v of Object.values(m)) if (v?.contextInfo?.quotedMessage) return v.contextInfo.quotedMessage; return null; }
function isViewOnce(m) { if (!m || typeof m !== 'object') return false; if (m.viewOnceMessage || m.viewOnceMessageV2 || m.viewOnceMessageV2Extension) return true; return Object.values(m).some(v => v && typeof v === 'object' && isViewOnce(v)); }
function jidNumber(jid) {
  return String(jid || '').split(':')[0].split('@')[0].replace(/\D/g, '');
}
function owner(...jids) {
  const number = String(config.ownerNumber).replace(/\D/g, '');
  return jids.some(jid => jidNumber(jid) === number);
}
function media(m) { const x = unwrap(m); for (const [key, type] of [['imageMessage','image'],['videoMessage','video'],['audioMessage','audio'],['documentMessage','document'],['stickerMessage','sticker']]) if (x[key]) return { key, type, value: x[key] }; return null; }

async function handleView(sock, msg, from, reply) {
  const participant = msg.key.participant || from;
  const participantAlt = msg.key.participantAlt || msg.key.remoteJidAlt;
  if (!owner(participant, participantAlt, from === msg.key.remoteJid ? msg.key.remoteJidAlt : null)) return reply('❌ Khusus owner.');
  const source = quoted(msg) || msg.message;
  if (isViewOnce(source)) return reply('❌ View Once tidak diproses.');
  const found = media(source);
  if (!found || found.type === 'sticker') return reply('Reply gambar, video, audio, atau dokumen biasa dengan .view.');
  try {
    const buffer = await downloadMediaMessage({ key: msg.key, message: source }, 'buffer', {});
    const p = found.value;
    const payload = found.type === 'image' ? { image: buffer, caption: p.caption } : found.type === 'video' ? { video: buffer, caption: p.caption } : found.type === 'audio' ? { audio: buffer, mimetype: p.mimetype, ptt: p.ptt } : { document: buffer, mimetype: p.mimetype, fileName: p.fileName || 'file' };
    await sock.sendMessage(from, payload, { quoted: msg });
  } catch (e) { await reply(`❌ Gagal memproses media: ${e.message}`); }
}

async function handleMessage(sock, msg) {
  const from = msg.key.remoteJid;
  const sender = msg.key.participant || from;
  const body = bodyOf(msg);
  if (!body) return;
  const reply = (text, extra = {}) => sock.sendMessage(from, { text, ...extra }, { quoted: msg });
  if (/^\.view(?:\s|$)/i.test(body)) return handleView(sock, msg, from, reply);
  const prefix = global.BOT_PREFIX || config.prefix || '.';
  if (!body.startsWith(prefix)) return;
  const parts = body.slice(prefix.length).trim().split(/\s+/);
  const c = (parts.shift() || '').toLowerCase();
  const text = parts.join(' ');
  if (!c) return;
  const last = cooldowns.get(sender) || 0;
  if (Date.now() - last < (config.commandCooldownMs || 0) && !owner(sender)) return;
  cooldowns.set(sender, Date.now());
  const send = (content, options) => typeof content === 'string' ? reply(content, options) : sock.sendMessage(from, content, { quoted: msg });
  const save = () => saveData();
  try {
    if (c === 'menu' || c === 'help') return send(menuText(parts[0]));
    if (c === 'owner' || c === 'contactowner') {
      const number = String(config.ownerNumber).replace(/\D/g, '');
      const name = config.ownerName || 'Owner Bot';
      const vcard = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`, `TEL;type=CELL;type=VOICE;waid=${number}:+${number}`, 'END:VCARD'].join('\n');
      return sock.sendMessage(from, { contacts: { displayName: name, contacts: [{ displayName: name, vcard }] } }, { quoted: msg });
    }
    if (c === 'ping') return send('🏓 PONG');
    if (c === 'calc') return send(handleCalc(text));
    if (c === 'quote') return send(handleQuote());
    if (c === 'server' || c === 'speedtest') return send(await handleSpeedtest(send));
    if (c === 'pinghost') return send(handlePing(text));
    if (['sticker','s'].includes(c)) return handleSticker(sock, msg, from);
    if (['ytmp3','ytmp4','tiktok','tt','igdl'].includes(c)) return handleDownload(sock, msg, from, c, parts[0], reply);
    if (['kick','add','promote','demote','antilink'].includes(c)) return handleAdmin(sock, msg, from, sender, c, text, reply, from.endsWith('@g.us'));
    if (owner(sender) && ['broadcast','bc','block','unblock','join','leave','ban','restart','setprefix','setowner','setwm','getconfig','status','eval','>','exec','$'].includes(c)) return handleOwner(sock, msg, from, sender, c, text, reply, from.endsWith('@g.us'));
    const targetJid = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    const args = parts.slice();
    const common = { data, c, args, text, jid: sender, send, saveData: save, owner: owner(sender), targetJid, onReward: reward => RPG.addGachaReward(data, sender, reward) };
    if (RPG.command(common)) return;
    if (GACHA.command(common)) return;
    return send(`❓ Command tidak dikenal: ${c}\nKetik ${prefix}menu`);
  } catch (e) { console.error('[HANDLER]', c, e); return send(`❌ Error ${c}: ${String(e.message || e).slice(0, 300)}`); }
}
async function handleGroupEvent() {}
module.exports = { handleMessage, handleGroupEvent };
