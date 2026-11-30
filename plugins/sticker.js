const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { execSync } = require('child_process');
const { Image } = require('node-webpmux');
const fs = require('fs');
const path = require('path');
const os = require('os');
const config = require('../config');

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

async function addExif(webpBuffer) {
  const tmpFile = path.join(os.tmpdir(), `exif_${Date.now()}.webp`);
  fs.writeFileSync(tmpFile, webpBuffer);
  try {
    const img = new Image();
    await img.load(tmpFile);
    img.exif = buildExif(config.getSetting('stickerPack', config.stickerPack), config.getSetting('stickerAuthor', config.stickerAuthor));
    await img.save(tmpFile);
    return fs.readFileSync(tmpFile);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
}

async function handleSticker(sock, msg, from) {
  const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const imgMsg = msg.message?.imageMessage || quoted?.imageMessage;
  const vidMsg = msg.message?.videoMessage || quoted?.videoMessage;

  if (!imgMsg && !vidMsg) {
    return sock.sendMessage(from, { text: 'Kirim/reply gambar/video dengan caption .sticker' }, { quoted: msg });
  }

  const isVideo = !!vidMsg;
  const mediaKey = isVideo ? 'videoMessage' : 'imageMessage';
  const mediaMsg = isVideo ? vidMsg : imgMsg;
  const target = mediaMsg === msg.message?.[mediaKey] ? msg : {
    ...msg,
    message: { [mediaKey]: mediaMsg },
  };

  const buffer = await downloadMediaMessage(target, 'buffer', {});

  if (isVideo) {
    const tmpIn = path.join(os.tmpdir(), `stk_${Date.now()}.mp4`);
    const tmpOut = path.join(os.tmpdir(), `stk_${Date.now()}.webp`);
    fs.writeFileSync(tmpIn, buffer);
    try {
      execSync(`ffmpeg -i "${tmpIn}" -vf "scale=512:512:force_original_aspect_ratio=decrease,fps=15" -t 6 -vcodec libwebp -lossless 0 -compression_level 6 -q:v 50 -loop 0 -preset default -an -vsync 0 "${tmpOut}"`, { timeout: 30000 });
      const webp = await addExif(fs.readFileSync(tmpOut));
      await sock.sendMessage(from, { sticker: webp }, { quoted: msg });
    } catch {
      await sock.sendMessage(from, { text: '❌ Gagal convert video ke sticker.' }, { quoted: msg });
    }
    if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  } else {
    const tmpIn = path.join(os.tmpdir(), `stk_${Date.now()}.png`);
    const tmpOut = path.join(os.tmpdir(), `stk_${Date.now()}.webp`);
    fs.writeFileSync(tmpIn, buffer);
    try {
      execSync(`ffmpeg -i "${tmpIn}" -vf "scale=512:512:force_original_aspect_ratio=decrease" -vcodec libwebp -lossless 0 -q:v 80 "${tmpOut}"`, { timeout: 15000 });
      const webp = await addExif(fs.readFileSync(tmpOut));
      await sock.sendMessage(from, { sticker: webp }, { quoted: msg });
    } catch {
      await sock.sendMessage(from, { sticker: buffer, mimetype: 'image/webp' }, { quoted: msg });
    }
    if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  }
}

module.exports = { handleSticker };
