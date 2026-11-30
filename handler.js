const fs = require('fs');
const config = require('./config');
const {
  downloadMediaMessage,
  normalizeMessageContent,
} = require('@whiskeysockets/baileys');
const { handleMessage: handleLegacyMessage, handleGroupEvent: handleLegacyGroupEvent } = require('./handler-zapo');

function unwrap(message) {
  return normalizeMessageContent(message || {}) || message || {};
}

function quoteOf(options) {
  const q = options?.quote;
  return q?._baileys || q;
}

function hasViewOnce(message) {
  if (!message || typeof message !== 'object') return false;
  if (message.viewOnceMessage || message.viewOnceMessageV2 || message.viewOnceMessageV2Extension) return true;
  return Object.values(message).some((v) => v && typeof v === 'object' && hasViewOnce(v));
}

function quotedMessage(msg) {
  const m = msg.message || {};
  for (const value of Object.values(m)) {
    const ctx = value?.contextInfo;
    if (ctx?.quotedMessage) return ctx.quotedMessage;
  }
  return null;
}

function ordinaryMedia(msg) {
  const own = msg.message || {};
  const quoted = quotedMessage(msg) || {};
  for (const source of [own, quoted]) {
    if (source.imageMessage) return ['image', source.imageMessage];
    if (source.videoMessage) return ['video', source.videoMessage];
    if (source.audioMessage) return ['audio', source.audioMessage];
    if (source.documentMessage) return ['document', source.documentMessage];
  }
  return null;
}

function makeAdapter(sock) {
  const group = {
    queryGroupMetadata: async (jid) => {
      const meta = await sock.groupMetadata(jid);
      return {
        subject: meta.subject,
        participants: meta.participants.map((p) => ({ jid: p.id, phoneNumber: p.id, isAdmin: p.admin === 'admin', isSuperAdmin: p.admin === 'superadmin' })),
      };
    },
    kick: (jid, ids) => sock.groupParticipantsUpdate(jid, ids, 'remove'),
    add: (jid, ids) => sock.groupParticipantsUpdate(jid, ids, 'add'),
    promote: (jid, ids) => sock.groupParticipantsUpdate(jid, ids, 'promote'),
    demote: (jid, ids) => sock.groupParticipantsUpdate(jid, ids, 'demote'),
    leave: (jid) => sock.groupLeave(jid),
  };
  return {
    getState: () => ({ meJid: sock.user?.id, user: { jid: sock.user?.id } }),
    group,
    profile: {
      getProfilePicture: async (jid) => ({ url: await sock.profilePictureUrl(jid, 'image').catch(() => '') }),
    },
    message: {
      send: async (chat, content, options = {}) => {
        if (typeof content === 'string') content = { text: content };
        if (content?.type === 'reaction') return sock.sendMessage(chat, { react: { text: content.emoji, key: options.quote?.key || content.target?.key } });
        if (content?.type === 'revoke') return sock.sendMessage(chat, { delete: content.target?.key || content.target?._baileys?.key });
        if (content?.listMessage) {
          const rows = content.listMessage.sections?.flatMap((s) => s.rows || []) || [];
          content = { text: `${content.listMessage.title || 'Menu'}\n\n${rows.map((r) => `• ${r.title}`).join('\n')}\n\nCommand fallback tetap aktif.` };
        }
        let payload = content;
        const type = content?.type;
        if (['image', 'video', 'audio', 'sticker', 'document'].includes(type)) {
          payload = { [type]: content.media };
          for (const key of ['caption', 'mimetype', 'fileName', 'gifPlayback', 'ptt', 'mentions']) if (content[key] !== undefined) payload[key] = content[key];
        } else if (type) {
          payload = { ...content };
          delete payload.type;
        }
        const sendOptions = {};
        const quoted = quoteOf(options);
        if (quoted?.key) sendOptions.quoted = quoted;
        return sock.sendMessage(chat, payload, sendOptions);
      },
      upload: async (file) => file,
      downloadBytes: async (event, opts = {}) => {
        const original = event?._baileys || event;
        const buffer = await downloadMediaMessage(original, 'buffer', {});
        if (opts.maxBytes && buffer.length > opts.maxBytes) throw new Error('Media terlalu besar.');
        return buffer;
      },
    },
  };
}

function toEvent(msg) {
  const from = msg.key.remoteJid;
  const participant = msg.key.participant || from;
  return { ...msg, _baileys: msg, chatJid: from, senderJid: participant, participantJid: participant, message: unwrap(msg.message), key: msg.key };
}

// Cache pesan View Once yang masuk (in-memory). WhatsApp sering membuang isi media
// dari quotedMessage, jadi .view mengambil pesan aslinya lewat stanzaId.
const viewOnceCache = new Map();

function cacheViewOnce(msg) {
  if (!msg.key?.id) return;
  viewOnceCache.set(msg.key.id, msg);
  if (viewOnceCache.size > 200) viewOnceCache.delete(viewOnceCache.keys().next().value);
}

function isOwnerMsg(msg) {
  const k = msg.key || {};
  return [k.participant, k.participantAlt, k.remoteJid, k.remoteJidAlt].some((j) => j && j === config.ownerJid);
}

function quotedStanzaId(msg) {
  for (const value of Object.values(msg.message || {})) {
    const id = value?.contextInfo?.stanzaId;
    if (id) return id;
  }
  return null;
}

async function handleView(sock, msg) {
  const from = msg.key.remoteJid;
  const reply = (text) => sock.sendMessage(from, { text }, { quoted: msg });
  if (!isOwnerMsg(msg)) return reply('❌ Khusus owner.');

  const stanzaId = quotedStanzaId(msg);
  const cached = stanzaId ? viewOnceCache.get(stanzaId) : null;
  const source = cached ? cached.message : (quotedMessage(msg) || msg.message);
  if (!source) return reply('Reply pesan View Once / media dengan .view');

  const inner = unwrap(source);
  const type = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage'].find((t) => inner[t]);
  if (!type) return reply('❌ Tidak ada media yang bisa diambil. Untuk View Once, bot harus sudah online saat pesannya masuk.');

  let buffer;
  try {
    buffer = await downloadMediaMessage({ key: cached?.key || msg.key, message: inner }, 'buffer', {});
  } catch (e) {
    return reply(`❌ Gagal download media: ${e.message}`);
  }

  const media = inner[type];
  const payload =
    type === 'imageMessage' ? { image: buffer, caption: media.caption } :
    type === 'videoMessage' ? { video: buffer, caption: media.caption, gifPlayback: media.gifPlayback } :
    type === 'audioMessage' ? { audio: buffer, mimetype: media.mimetype, ptt: media.ptt } :
    { document: buffer, mimetype: media.mimetype, fileName: media.fileName || 'file' };
  await sock.sendMessage(from, payload, { quoted: msg });
}

async function handleMessage(sock, msg) {
  const body = String(msg.message?.conversation || msg.message?.extendedTextMessage?.text || msg.message?.imageMessage?.caption || '').trim();
  if (/^\.view(?:\s|$)/i.test(body)) return handleView(sock, msg);
  if (hasViewOnce(msg.message)) { cacheViewOnce(msg); return; }
  return handleLegacyMessage(makeAdapter(sock), toEvent(msg));
}

async function handleGroupEvent(sock, event) {
  return handleLegacyGroupEvent(makeAdapter(sock), { groupJid: event.id, participants: event.participants, action: event.action });
}

module.exports = { handleMessage, handleGroupEvent };
