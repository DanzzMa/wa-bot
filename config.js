const fs = require('fs');

function setSetting(key, value) {
  const source = fs.readFileSync(__filename, 'utf8');
  const literal = typeof value === 'string' ? `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : JSON.stringify(value);
  const pattern = new RegExp(`(^\\s*${key}:\\s*)([^,\\n]+)(,?)`, 'm');
  if (!pattern.test(source)) throw new Error(`Unknown config key: ${key}`);
  fs.writeFileSync(`${__filename}.tmp`, source.replace(pattern, `$1${literal}$3`));
  fs.renameSync(`${__filename}.tmp`, __filename);
  module.exports[key] = value;
}

module.exports = {
  setSetting,
  // bot
  botName: 'Danma Bot',
  botDescription: 'WhatsApp assistant — search, download, tools.',
  prefix: '.',
  timezone: 'Asia/Jakarta',
  language: 'id',

  // fitur otomatis
  autoSticker: true,
  autoDownload: true,
  autoReact: true,

  // downloader
  downloadTimeoutMs: 180000,
  maxDownloadBytes: 50 * 1024 * 1024,
  allowedDownloadHosts: ['youtube.com', 'youtu.be', 'tiktok.com', 'instagram.com', 'facebook.com', 'fb.watch'],

  // anti-spam
  commandCooldownMs: 1200,
  maxBroadcastChats: 100,
  broadcastDelayMs: 1500,

  // maintenance
  backupDir: './backups',
  maxBackups: 5,

  // pesan
  messages: {
    processing: '⏳ Sedang diproses...',
    success: '✅ Selesai.',
    failed: '❌ Gagal diproses.',
  },

  // owner
  ownerNumber: '6285186060529',
  ownerJid: '6285186060529@s.whatsapp.net',
  ownerName: 'Danma',

  // donasi
  donation: {
    enabled: true,
    paymentLink: 'https://bagibagi.co/Danmaa',
    qrisImage: '', // path absolut file QRIS, kosong = tanpa gambar
    note: 'Terima kasih atas dukungannya.'
  },

  // sticker watermark
  stickerPack: 'DANMA BOT',
  stickerAuthor: '© SHIT COMMUNITY',

  // sticker-audio limits
  maxAudioSec: 10,
  maxVideoSec: 10,
  maxStickerBytes: 1024 * 1024, // 1MB

  // slot ttl (sticker-audio pairing)
  slotTtlMs: 10 * 60 * 1000, // 10 menit
  maxUserSlots: 200,
};
