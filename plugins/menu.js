const os = require('os');
const config = require('../config');

const CATEGORIES = {
  tools: {
    icon: '🔧',
    items: [
      ['.sticker', 'Gambar/video → sticker'],
      ['.sa', 'Sticker audio (video/foto+VN)'],
      ['.calc <expr>', 'Kalkulator'],
      ['.quote', 'Motivasi random'],
    ],
  },
  downloader: {
    icon: '📥',
    items: [
      ['.ytmp3 <url>', 'Audio YouTube'],
      ['.ytmp4 <url>', 'Video YouTube'],
      ['.tiktok <url>', 'Video TikTok'],
      ['.igdl <url>', 'Media Instagram'],
    ],
  },
  server: {
    icon: '🌐',
    items: [
      ['.ping <host>', 'Ping server'],
      ['.speedtest', 'Speedtest + info server'],
    ],
  },
  group: {
    icon: '👥',
    items: [
      ['.kick @user', 'Kick member'],
      ['.add 628xxx', 'Tambah member'],
      ['.promote @user', 'Jadikan admin'],
      ['.demote @user', 'Turunkan admin'],
      ['.antilink on/off', 'Toggle anti-link'],
    ],
  },
  owner: {
    icon: '👑',
    items: [
      ['.broadcast <teks>', 'Broadcast ke semua grup'],
      ['.block @user', 'Block user'],
      ['.unblock @user', 'Unblock user'],
      ['.join <link>', 'Join grup via link'],
      ['.leave', 'Keluar dari grup'],
      ['.ban @user', 'Ban user'],
      ['.restart', 'Restart bot'],
      ['.owner', 'Kirim kontak owner'],
      ['.contactowner', 'Kirim kontak owner'],
      ['.setprefix <char>', 'Ubah prefix'],
      ['.setowner <nomor>', 'Atur nomor owner'],
      ['.setwm Pack | Author', 'Atur watermark sticker'],
      ['.getconfig', 'Lihat konfigurasi bot'],
      ['.status', 'Status bot & server'],
      ['.eval <code>', 'Eval JavaScript'],
      ['.exec <cmd>', 'Exec shell command'],
    ],
  },
};

function formatUptime() {
  const sec = process.uptime();
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(Math.floor(sec % 60)).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function formatDate() {
  const opts = { timeZone: 'Asia/Jakarta' };
  const now = new Date();
  const tgl = now.toLocaleDateString('id-ID', { ...opts, day: 'numeric', month: 'long', year: 'numeric' });
  const waktu = now.toLocaleTimeString('id-ID', { ...opts, hour12: false });
  const hari = now.toLocaleDateString('id-ID', { ...opts, weekday: 'long' });
  return { hari, tgl, waktu };
}

function serverInfo() {
  const up = os.uptime();
  const d = Math.floor(up / 86400);
  const h = Math.floor((up % 86400) / 3600);
  const m = Math.floor((up % 3600) / 60);
  const totalMem = (os.totalmem() / 1073741824).toFixed(1);
  const usedMem = ((os.totalmem() - os.freemem()) / 1073741824).toFixed(1);
  return { serverUptime: `${d}d ${h}h ${m}m`, ram: `${usedMem}/${totalMem} GB` };
}

function menuText(category) {
  const p = global.BOT_PREFIX || '.';
  const { hari, tgl, waktu } = formatDate();
  const { serverUptime, ram } = serverInfo();
  const cat = category?.toLowerCase();

  // header
  const header =
    `Hi! Saya *${config.botName}* 🤖\n` +
    `${config.botDescription}\n\n` +
    `┌  ◦ Bot Uptime : ${formatUptime()}\n` +
    `│  ◦ Server : ${serverUptime}\n` +
    `│  ◦ RAM : ${ram}\n` +
    `│  ◦ Hari : ${hari}\n` +
    `│  ◦ Tanggal : ${tgl}\n` +
    `│  ◦ Waktu : ${waktu} WIB\n` +
    `└  ◦ Prefix : [ ${p} ]\n`;

  // specific category
  if (cat && cat !== 'all' && CATEGORIES[cat]) {
    const c = CATEGORIES[cat];
    let text = header + `\n${c.icon} *${cat.toUpperCase()}*\n`;
    for (const [cmd, desc] of c.items) {
      text += `│  ◦ ${cmd} — ${desc}\n`;
    }
    text += `└\n\n▸ *Auto*\n`;
    text += `  Gambar/video tanpa caption → sticker\n`;
    text += `  Link YT/TikTok/IG → auto download\n`;
    text += `\n_Ketik ${p}menu untuk daftar kategori_`;
    return text;
  }

  // show all
  if (cat === 'all') {
    let text = header;
    for (const [key, c] of Object.entries(CATEGORIES)) {
      text += `\n${c.icon} *${key.toUpperCase()}*\n`;
      for (const [cmd, desc] of c.items) {
        text += `│  ◦ ${cmd} — ${desc}\n`;
      }
      text += `└\n`;
    }
    text += `\n▸ *Auto*\n`;
    text += `  Gambar/video tanpa caption → sticker\n`;
    text += `  Link YT/TikTok/IG → auto download\n`;
    text += `\n_danma bot_`;
    return text;
  }

  // default: category list
  let text = header + `\n┌  ◦ *DAFTAR MENU*\n`;
  for (const [key, c] of Object.entries(CATEGORIES)) {
    text += `│  ◦ ${p}menu ${key}  ${c.icon}\n`;
  }
  text += `│  ◦ ${p}menu all\n`;
  text += `└\n`;
  text += `\n_Ketik ${p}menu <category> untuk detail_\n`;
  text += `_Contoh: ${p}menu tools_`;
  return text;
}

module.exports = { menuText };
