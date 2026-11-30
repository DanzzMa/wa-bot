const { downloadMediaMessage, prepareWAMessageMedia, proto } = require('@whiskeysockets/baileys');
const { execSync } = require('child_process');
const { Image } = require('node-webpmux');
const fs = require('fs');
const path = require('path');
const os = require('os');
const config = require('../config');

const TMP = path.join(os.tmpdir(), 'danma-sa');
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true });

const userSlots = new Map();

// ── protobuf helpers (embed audioMessage as field 26 in stickerMessage) ──
const varint = (n) => {
  const out = [];
  while (n > 127) { out.push((n & 127) | 128); n >>>= 7; }
  out.push(n);
  return out;
};
const pbField = (num, bytes) =>
  Uint8Array.from([...varint((num << 3) | 2), ...varint(bytes.length), ...bytes]);

// ── exif builder ──
function buildExif(pack, author) {
  const json = JSON.stringify({
    'sticker-pack-id': 'danmabot',
    'sticker-pack-name': pack,
    'sticker-pack-publisher': author,
    'emojis': ['🤖'],
  });
  const len = json.length;
  const header = Buffer.from([
    0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00,
    0x41, 0x57, 0x07, 0x00,
    (len & 0xff), ((len >> 8) & 0xff), ((len >> 16) & 0xff), ((len >> 24) & 0xff),
    0x16, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  ]);
  return Buffer.concat([header, Buffer.from(json, 'utf-8')]);
}

async function addExif(webpBuf) {
  const tmp = path.join(TMP, `exif_${Date.now()}.webp`);
  fs.writeFileSync(tmp, webpBuf);
  try {
    const img = new Image();
    await img.load(tmp);
    img.exif = buildExif(config.stickerPack, config.stickerAuthor);
    await img.save(tmp);
    return fs.readFileSync(tmp);
  } finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
}

// ── slot management ──
function cleanSlots() {
  const now = Date.now();
  for (const [k, v] of userSlots) {
    if (now - v.updatedAt > config.slotTtlMs) userSlots.delete(k);
  }
  while (userSlots.size > config.maxUserSlots) {
    const oldest = userSlots.keys().next().value;
    if (oldest !== undefined) userSlots.delete(oldest); else break;
  }
}

function getSlot(jid) {
  cleanSlots();
  const s = userSlots.get(jid);
  if (!s || Date.now() - s.updatedAt > config.slotTtlMs) { userSlots.delete(jid); return null; }
  return s;
}

function setSlot(jid, patch) {
  cleanSlots();
  const cur = getSlot(jid) || {};
  const next = { ...cur, ...patch, updatedAt: Date.now() };
  userSlots.delete(jid);
  userSlots.set(jid, next);
  return next;
}

// ── ffmpeg helpers ──
function toOpus(inputBuf) {
  const id = Date.now().toString(36);
  const inP = path.join(TMP, `sa_in_${id}.bin`);
  const outP = path.join(TMP, `sa_out_${id}.ogg`);
  fs.writeFileSync(inP, inputBuf);
  try {
    execSync(`ffmpeg -y -loglevel error -i "${inP}" -t ${config.maxAudioSec} -vn -c:a libopus -b:a 64k -ar 48000 -ac 1 -f ogg "${outP}"`, { timeout: 30000 });
    if (!fs.existsSync(outP)) throw new Error('opus convert failed');
    return fs.readFileSync(outP);
  } finally { for (const f of [inP, outP]) if (fs.existsSync(f)) fs.unlinkSync(f); }
}

function extractAudioFromVideo(inputBuf) {
  const id = Date.now().toString(36);
  const inP = path.join(TMP, `vid_in_${id}.mp4`);
  const outP = path.join(TMP, `vid_out_${id}.ogg`);
  fs.writeFileSync(inP, inputBuf);
  try {
    execSync(`ffmpeg -y -loglevel error -i "${inP}" -t ${config.maxVideoSec} -vn -c:a libopus -b:a 64k -ar 48000 -ac 1 -f ogg "${outP}"`, { timeout: 30000 });
    if (!fs.existsSync(outP) || fs.statSync(outP).size === 0) return null;
    return fs.readFileSync(outP);
  } catch { return null; }
  finally { for (const f of [inP, outP]) if (fs.existsSync(f)) fs.unlinkSync(f); }
}

function toWebpStatic(inputBuf) {
  const id = Date.now().toString(36);
  const inP = path.join(TMP, `img_in_${id}.png`);
  const outP = path.join(TMP, `img_out_${id}.webp`);
  fs.writeFileSync(inP, inputBuf);
  try {
    execSync(`ffmpeg -y -loglevel error -i "${inP}" -frames:v 1 -vf "scale=512:512:force_original_aspect_ratio=decrease" -c:v libwebp -lossless 0 -q:v 80 -f webp "${outP}"`, { timeout: 15000 });
    return fs.readFileSync(outP);
  } finally { for (const f of [inP, outP]) if (fs.existsSync(f)) fs.unlinkSync(f); }
}

function toWebpAnimated(inputBuf, q = 50, fps = 10) {
  const id = Date.now().toString(36);
  const inP = path.join(TMP, `vid_in_${id}.mp4`);
  const outP = path.join(TMP, `vid_out_${id}.webp`);
  fs.writeFileSync(inP, inputBuf);
  try {
    execSync(`ffmpeg -y -loglevel error -i "${inP}" -t ${config.maxVideoSec} -fs 0.7M -an -vf "fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,format=yuva420p" -c:v libwebp -lossless 0 -q:v ${q} -preset default -loop 0 -f webp "${outP}"`, { timeout: 45000 });
    return fs.readFileSync(outP);
  } finally { for (const f of [inP, outP]) if (fs.existsSync(f)) fs.unlinkSync(f); }
}

// ── webp parser ──
const isWebpBuffer = (b) =>
  Buffer.isBuffer(b) && b.length >= 30 &&
  b.toString('ascii', 0, 4) === 'RIFF' &&
  b.toString('ascii', 8, 12) === 'WEBP';

function parseWebp(b) {
  if (!isWebpBuffer(b)) throw new Error('Not valid WebP');
  const c = b.toString('ascii', 12, 16);
  if (c === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, isAnimated: false };
  if (c === 'VP8L') return { width: 1 + (b[21] | ((b[22] & 0x3f) << 8)), height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)), isAnimated: false };
  if (c === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3), isAnimated: (b[20] & 2) !== 0 };
  return { width: 512, height: 512, isAnimated: false };
}

// ── download media helper ──
function getMediaMsg(msg) {
  const q = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  return {
    image: msg.message?.imageMessage || q?.imageMessage || null,
    video: msg.message?.videoMessage || q?.videoMessage || null,
    audio: msg.message?.audioMessage || q?.audioMessage || null,
    sticker: msg.message?.stickerMessage || q?.stickerMessage || null,
  };
}

async function dlMedia(msg, type) {
  const q = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const mediaMsg = q?.[type] ? { ...msg, message: { [type]: q[type] } } : msg;
  return downloadMediaMessage(mediaMsg, 'buffer', {});
}

// ── send sticker with embedded audio (protobuf field 26) ──
async function sendStickerAudio(sock, from, msg, { stickerBuf, webp, opusBuf }) {
  // upload audio to WA server
  const audioUpload = await prepareWAMessageMedia(
    { audio: opusBuf },
    { upload: sock.waUploadToServer }
  );

  // upload sticker to WA server
  const stickerUpload = await prepareWAMessageMedia(
    { sticker: stickerBuf },
    { upload: sock.waUploadToServer }
  );

  // encode audioMessage protobuf
  const audioMsg = proto.Message.AudioMessage.encode({
    ...audioUpload.audioMessage,
    mimetype: 'audio/ogg; codecs=opus',
    ptt: true,
  }).finish();

  // build stickerMessage with field 26 = embedded audio
  const stickerMsg = {
    ...stickerUpload.stickerMessage,
    mimetype: 'image/webp',
    height: webp.height,
    width: webp.width,
    isAnimated: webp.isAnimated,
  };

  // encode the stickerMessage, then append field 26
  const stickerBytes = proto.Message.StickerMessage.encode(stickerMsg).finish();
  const audioField = pbField(26, audioMsg);

  // combine: stickerMessage bytes + field 26 (audioMessage)
  const combined = Buffer.concat([stickerBytes, Buffer.from(audioField)]);

  // wrap in Message envelope with raw stickerMessage
  const fullMsg = proto.Message.encode({}).finish(); // empty base

  // send via relayMessage with raw protobuf
  const msgId = 'SA' + Date.now().toString(36).toUpperCase();
  await sock.relayMessage(from, {
    stickerMessage: proto.Message.StickerMessage.decode(combined),
  }, { messageId: msgId, participant: { jid: msg.key.remoteJid } });
}

// ── send plain sticker (no audio) ──
async function sendPlainSticker(sock, from, msg, stickerBuf) {
  await sock.sendMessage(from, { sticker: stickerBuf }, { quoted: msg });
}

// ── main handler ──
async function handleStickerAudio(sock, msg, from, text, reply) {
  const sender = msg.key.participant || msg.key.remoteJid;
  const sub = text?.toLowerCase().trim();

  if (['reset', 'clear', 'hapus'].includes(sub)) {
    userSlots.delete(sender);
    return reply('✅ Slot sticker-audio dihapus.');
  }

  const media = getMediaMsg(msg);
  const hasVisual = !!(media.image || media.video || media.sticker);
  const hasAudio = !!media.audio;
  const curSlot = getSlot(sender);

  if (!hasVisual && !hasAudio && !(curSlot?.stickerBuf && curSlot?.opusBuf)) {
    return reply(
      `🎵 *Sticker Audio* (maks ${config.maxAudioSec}s)\n\n` +
      `Cara pakai:\n` +
      `• Reply *video bersuara* → langsung jadi sticker audio\n` +
      `• Reply *sticker/foto* lalu *audio/VN* (urutan bebas)\n` +
      `• .sa reset — hapus antrian`
    );
  }

  try {
    // jalur langsung: video bersuara → sticker + embedded audio
    if (media.video && sub !== 'set') {
      const rawVid = await dlMedia(msg, 'videoMessage');
      let webpBuf = toWebpAnimated(rawVid);
      webpBuf = await addExif(webpBuf);
      if (webpBuf.length > config.maxStickerBytes) {
        webpBuf = toWebpAnimated(rawVid, 35, 8);
        webpBuf = await addExif(webpBuf);
      }
      const opusBuf = extractAudioFromVideo(rawVid);
      const webp = parseWebp(webpBuf);

      if (opusBuf) {
        await sendStickerAudio(sock, from, msg, { stickerBuf: webpBuf, webp, opusBuf });
      } else {
        await sendPlainSticker(sock, from, msg, webpBuf);
      }
      userSlots.delete(sender);
      return;
    }

    let slot = curSlot || {};

    // visual (image/sticker)
    if (hasVisual) {
      const type = media.image ? 'imageMessage' : media.sticker ? 'stickerMessage' : 'videoMessage';
      const rawBuf = await dlMedia(msg, type);
      let webpBuf;
      if (media.video) {
        webpBuf = toWebpAnimated(rawBuf);
      } else if (media.sticker && isWebpBuffer(rawBuf)) {
        webpBuf = rawBuf;
      } else {
        webpBuf = toWebpStatic(rawBuf);
      }
      webpBuf = await addExif(webpBuf);
      const webp = parseWebp(webpBuf);
      slot = setSlot(sender, { stickerBuf: webpBuf, webp });

      if (sub === 'set' || !slot.opusBuf) {
        return reply('✅ Sticker disimpan. Sekarang kirim/reply audio/VN dengan .sa');
      }
    }

    // audio
    if (hasAudio) {
      const rawAud = await dlMedia(msg, 'audioMessage');
      const opusBuf = toOpus(rawAud);
      slot = setSlot(sender, { opusBuf });

      if (!slot.stickerBuf) {
        return reply('✅ Audio disimpan. Sekarang kirim/reply sticker/foto dengan .sa');
      }
    }

    // both ready → send embedded sticker audio
    if (slot.stickerBuf && slot.opusBuf && slot.webp) {
      await sendStickerAudio(sock, from, msg, {
        stickerBuf: slot.stickerBuf,
        webp: slot.webp,
        opusBuf: slot.opusBuf,
      });
      userSlots.delete(sender);
    }

  } catch (e) {
    console.error('[SA ERROR]', e.message, e.stack);
    reply('❌ Gagal: ' + (e.message || 'error').slice(0, 200));
  }
}

module.exports = { handleStickerAudio };
