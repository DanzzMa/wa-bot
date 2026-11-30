const config = require('./config');
const { execFileSync, execFile } = require('child_process');
const os = require('os');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const RPG = require('./rpg-engine');
const Gacha = require('./gacha-engine');
const PREFIX = config.prefix || '.';
const TMP = path.join(os.tmpdir(), 'danma-zapo-dl');
fs.mkdirSync(TMP, { recursive: true });
const YTDLP = fs.existsSync('/usr/local/bin/yt-dlp') ? '/usr/local/bin/yt-dlp' : 'yt-dlp';
const OWNER = `${config.ownerNumber}@s.whatsapp.net`;
const started = Date.now();
const DATA = path.join(__dirname, 'data');
const DB = path.join(DATA, 'bot-data.json');
fs.mkdirSync(DATA, { recursive: true });
function loadData() { try { return JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { return { users: {}, reminders: [], warns: {}, muted: {}, groups: {}, chats: [] }; } }
const data = loadData();
data.muted ||= {};
data.groups ||= {};
data.identities ||= {};
data.antiDelete ||= {};
const recentMessages = new Map();
function saveData() { fs.writeFileSync(DB, JSON.stringify(data, null, 2)); }
function userData(jid) { return data.users[jid] ||= { messages: 0, commands: 0, points: 0, joined: Date.now() }; }
function rememberIdentity(event) {
  const key = event.key || {};
  const lid = event.senderJid?.endsWith('@lid') ? event.senderJid : key.participant?.endsWith('@lid') ? key.participant : key.remoteJid?.endsWith('@lid') ? key.remoteJid : null;
  const pn = event.senderJidAlt?.endsWith('@s.whatsapp.net') ? event.senderJidAlt : key.participantAlt?.endsWith('@s.whatsapp.net') ? key.participantAlt : key.remoteJidAlt?.endsWith('@s.whatsapp.net') ? key.remoteJidAlt : null;
  if (lid && pn) { data.identities[lid] = pn; saveData(); }
  return (lid && data.identities[lid]) || pn || null;
}
setInterval(() => { const now = Date.now(); for (const r of [...(data.reminders || [])]) { if (r.at > now) continue; clientForReminder?.message.send(r.chat, `✦ *REMINDER* ✦\\n\\n${r.text}`).catch(() => {}); if (r.intervalMs > 0) r.at = now + r.intervalMs; else data.reminders.splice(data.reminders.indexOf(r), 1); } saveData(); }, 15000).unref();
let clientForReminder;

const CATEGORIES = {
  main: [
    ['.menu', 'Tampilkan menu'], ['.rpg', 'MMORPG Fantasy'], ['.gacha', 'Standalone Gacha'], ['.donasi', 'Link payment / QRIS'], ['.owner', 'Kirim kontak owner'], ['.ping', 'Cek respons bot'], ['.status', 'Status bot'],
    ['.calc <rumus>', 'Kalkulator'], ['.quote', 'Kutipan motivasi'],
  ],
  automation: [
    ['Auto-sticker', 'Gambar/video → sticker otomatis'],
    ['Auto-download', 'Link YouTube/TikTok/Instagram → media'],
  ],
  utility: [
    ['.server', 'Info RAM, CPU, Node.js'], ['.speedtest', 'Tes koneksi internet'], ['.cuaca <kota>', 'Info cuaca kota'], ['.removebg', 'Hapus background gambar'],
    ['.tomp3', 'Video/audio → MP3'], ['.compress', 'Kompres video'], ['.qr <teks>', 'Buat QR'],
  ],
  admin: [
    ['.tagall', 'Tag semua member'], ['.hidetag', 'Tag tanpa menampilkan mention'],
    ['.antilink on/off', 'Blokir link grup'], ['.antispam on/off', 'Proteksi spam'],
  ],
  media: [
    ['.sticker', 'Media → sticker'], ['.toimg', 'Sticker → gambar PNG'], ['.togif', 'Sticker animasi → GIF'], ['.tomp3', 'Media → MP3'], ['.compress', 'Kompres video'],
  ],
  fun: [
    ['.tebak start', 'Game tebak angka'], ['.suit batu/kertas/gunting', 'Game suit'],
  ],
  automation: [
    ['Auto-sticker', 'Gambar/video → sticker otomatis'], ['Auto-download', 'Link → media otomatis'],
  ],
  extras: [
    ['.rules', 'Lihat aturan grup'], ['.poll <tanya> | <opsi>', 'Buat polling'], ['.welcome preview', 'Preview welcome'],
    ['.tiktokstalk <username>', 'Profil TikTok publik'], ['.igstalk <username>', 'Profil Instagram publik'],
    ['.ytstalk <channel>', 'Profil YouTube publik'], ['.xstalk <username>', 'Profil X publik'],
  ],
  stalk: [
    ['.tiktokstalk <username>', 'Profil TikTok publik'], ['.igstalk <username>', 'Profil Instagram publik'],
    ['.ytstalk <channel>', 'Profil YouTube publik'], ['.xstalk <username>', 'Profil X publik'],
  ],
  rpg: [
    ['.rpg', 'Menu RPG'], ['.rpg register Nama | class', 'Buat karakter'], ['.rpg profile', 'Profil RPG'], ['.hunt', 'Lawan monster'], ['.inventory', 'Tas item'], ['.shop', 'Toko'], ['.quest', 'Quest'], ['.dungeon', 'Dungeon'], ['.party', 'Party'], ['.guild', 'Guild'], ['.boss', 'World Boss'], ['.leaderboard', 'Ranking RPG'],
  ],
  gacha: [
    ['.gacha', 'Menu Gacha'], ['.summon', 'Single summon'], ['.summon 10', 'Multi summon'], ['.banner', 'Banner aktif'], ['.dailylogin', 'Login reward'], ['.dailyquest', 'Daily quest'], ['.claimquest', 'Claim quest'], ['.collection', 'Koleksi'], ['.gachashop', 'Exchange shard'], ['.gachahistory', 'Riwayat summon'], ['.gachaleaderboard', 'Leaderboard Gacha'],
  ],
  tools: [
    ['.calc <rumus>', 'Kalkulator'], ['.qr <teks>', 'Buat QR code'], ['.stats', 'Statistik bot'], ['.leaderboard', 'Peringkat poin'], ['.profile @user', 'Profil pengguna'], ['.ingat 30m <teks>', 'Pengingat'],
  ],
  sticker: [
    ['.s', 'Gambar/GIF → sticker'], ['.toimg', 'Sticker → gambar PNG'], ['.togif', 'Sticker animasi → GIF'], ['.sa', 'Sticker audio native'],
  ],
  media: [
    ['.sticker', 'Media → sticker'], ['.toimg', 'Sticker → gambar PNG'], ['.togif', 'Sticker animasi → GIF'], ['.tomp3', 'Media → MP3'], ['.compress', 'Kompres video'],
  ],

  downloader: [
    ['.ytmp3 <url>', 'YouTube → audio'], ['.ytmp4 <url>', 'YouTube → video'],
    ['.tiktok <url>', 'TikTok → video'], ['.igdl <url>', 'Instagram → media'],
  ],
  group: [
    ['.antilink on/off', 'Anti-link grup'], ['.antidelete on/off', 'Pulihkan pesan terhapus'], ['.kick @user', 'Keluarkan member'],
    ['.add <nomor>', 'Tambah member'], ['.promote @user', 'Jadikan admin'], ['.demote @user', 'Turunkan admin'],
  ],
  server: [
    ['.ping', 'Cek respons bot'], ['.status', 'Status bot dan uptime'], ['.speed', 'Cek kecepatan respons'], ['.speedtest', 'Tes internet via Speedtest'],
  ],
  owner: [
    ['.broadcast <teks>', 'Broadcast pesan'], ['.setprefix <simbol>', 'Ganti prefix'],
    ['.restart', 'Restart bot'], ['.eval <kode>', 'Evaluasi kode'],
  ],
  info: [
    ['.menu', 'Tampilkan semua kategori'], ['.quote', 'Kutipan motivasi'], ['.calc <rumus>', 'Kalkulator'],
    ['.stats', 'Statistik runtime bot'], ['.tebak', 'Game tebak angka'],
  ],
  games: [
    ['.tebak', 'Tebak angka 1–10'], ['.suit batu/kertas/gunting', 'Game suit'],
  ],
  security: [
    ['.antispam', 'Proteksi spam command'], ['.antilink', 'Proteksi link grup'],
  ],
};

function unwrap(m) {
  return m?.ephemeralMessage?.message || m?.viewOnceMessage?.message || m || {};
}
function quotedOf(event) {
  const m = unwrap(event.message);
  const ctx = m.extendedTextMessage?.contextInfo || m.imageMessage?.contextInfo || m.videoMessage?.contextInfo || m.contextInfo;
  return event.quotedMessage || event.quoted?.message || event.quoted?.msg || ctx?.quotedMessage || ctx?.quotedMessage?.message;
}
function mediaOf(event) {
  const own = unwrap(event.message);
  const quoted = unwrap(quotedOf(event));
  const visual = (m) => m?.videoMessage || m?.imageMessage || m?.stickerMessage;
  if (visual(own)) return { message: own, event };
  if (visual(quoted)) return { message: quoted, event: { ...event, message: quoted } };
  // Zapo wrappers can expose quoted media under raw decoded payload.
  const seen = new Set();
  const walk = (value) => {
    if (!value || typeof value !== 'object' || seen.has(value)) return null;
    seen.add(value);
    if (visual(value)) return value;
    for (const child of Object.values(value)) { const hit = walk(child); if (hit) return hit; }
    return null;
  };
  const found = walk(event.rawNode);
  return found ? { message: found, event: { ...event, message: found } } : null;
}
function buttonIdOf(event) {
  const m = unwrap(event.message);
  return m.buttonsResponseMessage?.selectedButtonId
    || m.templateButtonReplyMessage?.selectedId
    || m.listResponseMessage?.singleSelectReply?.selectedRowId
    || m.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson
    || '';
}
function textOf(event) {
  const m = unwrap(event.message);
  const button = buttonIdOf(event);
  if (button) {
    const toCommand = (id) => {
      if (!String(id).startsWith('rpg:')) return '';
      const action = String(id).slice(4);
      return action === 'profile' ? `${PREFIX}rpg profile` : `${PREFIX}${action}`;
    };
    const direct = toCommand(button);
    if (direct) return direct;
    try {
      const parsed = JSON.parse(button);
      const directJson = toCommand(parsed.id || parsed.action || '');
      if (directJson) return directJson;
    } catch {}
  }
  return String(m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '').trim();
}
function chatOf(event) { return event.chatJid || event.key?.remoteJid; }
function senderOf(event) {
  return event.participantJidAlt || event.key?.participantAlt || event.key?.remoteJidAlt || event.senderJid || event.participantJid || event.key?.participant || chatOf(event);
}
function normalizePhone(value) {
  let n = String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  if (n.startsWith('00')) n = n.slice(2);
  if (n.startsWith('0')) n = `62${n.slice(1)}`;
  return n;
}
function jidLabel(jid) { return String(jid || '-').replace('@s.whatsapp.net', '').replace('@g.us', '').replace('@lid', ' (WhatsApp ID)'); }
function msgType(event) { const m = unwrap(event.message); return Object.keys(m).find((k) => /Message$/.test(k))?.replace('Message', '') || 'Unknown'; }
function logBox(direction, event, text = '') {
  const chat = event?.chatJid || event?.key?.remoteJid || '-';
  const sender = senderOf(event) || '-';
  const time = new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false });
  const body = String(text || textOf(event)).replace(/\n/g, ' ').slice(0, 120);
  console.log(`▣────────────···\n│ ${direction === 'IN' ? '📥 DITERIMA' : '📤 DIKIRIM'}\n│⏰ ${time} GMT+0700\n│📤 ${jidLabel(sender)}\n│📥 ${jidLabel(chat)}\n│💬 ${msgType(event)}\n│📄 ${body}\n▣────────────···`);
}
function reply(client, chat, event, text) {
  logBox('OUT', { ...event, chatJid: chat }, text);
  return client.message.send(chat, String(text), { quote: event }).catch((error) => {
    if (!/contextInfo|compatible submessage|quote/i.test(String(error?.message || error))) throw error;
    logBox('ERR', { ...event, chatJid: chat }, 'quote fallback');
    return client.message.send(chat, String(text));
  });
}
function react(client, chat, event, emoji) {
  return client.message.send(chat, { type: 'reaction', emoji, target: event });
}
function uptime() {
  const s = Math.floor((Date.now() - started) / 1000);
  return `${Math.floor(s / 3600)}j ${Math.floor(s % 3600 / 60)}m ${s % 60}d`;
}
function bytes(n) { const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return `${n.toFixed(2)} ${u[i]}`; }
function formatCount(value) { return value === '' || value == null ? '' : Number(value).toLocaleString('id-ID'); }
function serverInfo() {
  const m = process.memoryUsage();
  const total = os.totalmem();
  const used = total - os.freemem();
  const cpu = os.cpus()[0] || { model: '-', speed: 0 };
  const s = Math.floor((Date.now() - started) / 1000);
  const runtime = `${String(Math.floor(s / 86400)).padStart(2, '0')}D ${String(Math.floor(s % 86400 / 3600)).padStart(2, '0')}H ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}M ${String(s % 60).padStart(2, '0')}S`;
  const time = new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false });
  const memory = ['rss         : ' + bytes(m.rss), 'heapTotal   : ' + bytes(m.heapTotal), 'heapUsed    : ' + bytes(m.heapUsed), 'external    : ' + bytes(m.external), 'arrayBuffers: ' + bytes(m.arrayBuffers || 0)].join('\n');
  return ['*ᴘ ɪ ɴ ɢ*', '0 ms', '', '*ʀ ᴜ ɴ ᴛ ɪ ᴍ ᴇ*', runtime, '', '*ᴄ ʜ ᴀ ᴛ s*', '• *0* Group Chats', '• *0* Groups Joined', '• *0* Groups Left', '• *0* Personal Chats', '• *0* Total Chats', '', '*s ᴇ ʀ ᴠ ᴇ ʀ*', '*🛑 ʀᴀᴍ:* ' + bytes(used) + ' / ' + bytes(total), '*🔵 ғʀᴇᴇRAM:* ' + bytes(os.freemem()), '*🔴 ᴄᴘᴜ ᴛʏᴘᴇ:* ' + cpu.model, '*🔭 ᴘʟᴀᴛғᴏʀᴍ:* ' + process.platform, '*🧿 s ᴇ ʀ ᴠ ᴇ ʀ:* ' + os.hostname(), '*💻 ᴏs:* ' + process.platform, '*⏰ ᴛɪᴍᴇ s ᴇ ʀ ᴠ ᴇ ʀ:* ' + time, '', '_NodeJS Memory Usage_', '```' + memory + '```'].join('\n');
}
function runSpeedtest() {
  return new Promise((resolve, reject) => execFile('speedtest-cli', ['--share'], { timeout: 180000 }, (err, stdout, stderr) => {
    if (err) return reject(new Error(stderr.trim() || 'speedtest gagal'));
    const lines = stdout.trim().split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const pick = (label) => lines.find((x) => x.toLowerCase().startsWith(label))?.split(':').slice(1).join(':').trim() || '-';
    const share = lines.find((x) => /^https?:\/\/.*\.(png|jpg)$/i.test(x)) || '-';
    resolve(`🔭 *Testing From* ${pick('testing from') || '-'}\n\n📑 *Hosted By* ${pick('hosted by')}\n🌎 *Server* ${pick('server')}\n⚡ *Ping* ${pick('ping')}\n\n📫 *Download:* ${pick('download')}\n🚀 *Upload:* ${pick('upload')}\n\n▶︎ POWERED BY *OOKLA*\nShare results: ${share}`);
  }));
}
function formatMenu(category = '') {
  const now = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'full', timeStyle: 'short' });
  const names = Object.keys(CATEGORIES);
  const header = `✦ *${config.botName || 'DANMA BOT'}* ✦\n_${config.botDescription || 'Bot serbaguna'}_\n\n⌁ Prefix: ${PREFIX}  •  Uptime: ${uptime()}\n⌁ Waktu: ${now} WIB`;
  if (!category) {
    return `${header}\n\n✧ *MENU UTAMA* ✧\n${names.map((x, i) => `⌁ ${i + 1}. ${PREFIX}menu ${x}`).join('\n')}\n\n✦ Ketik *${PREFIX}menu all* untuk semua fitur.`;
  }
  if (category === 'all') {
    return `${header}\n\n${names.map((name) => `✧ *${name.toUpperCase()}* ✧\n${CATEGORIES[name].map(([cmd]) => `• *${cmd}*`).join('\n')}`).join('\n\n')}\n\n✦ Ketik ${PREFIX}menu <kategori> untuk membuka kategori.`
  }
  const rows = CATEGORIES[category];
  if (!rows) return `${header}\n\nKategori tidak ditemukan.\nTersedia: ${names.map((x) => `*${x}*`).join(' • ')}`;
  return `${header}\n\n✧ *${category.toUpperCase()}* ✧\n${rows.map(([a]) => `• *${a}*`).join('\n')}\n\n✦ Ketik ${PREFIX}menu untuk kembali.`;
}
function calc(expr) {
  if (!/^[\d+\-*/().%\s]+$/.test(expr)) throw new Error('Ekspresi tidak valid');
  return Function(`"use strict"; return (${expr})`)();
}
const quotes = ['Proses kecil tetap kemajuan.', 'Konsisten lebih kuat daripada sempurna.', 'Mulai dulu, rapikan sambil berjalan.'];
const games = new Map();
const commandStats = { received: 0, commands: 0, sent: 0 };
const antiSpam = new Map();
const antiLink = new Set();
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    require('https').get(url, { headers: { 'User-Agent': 'DanmaBot/1.0' } }, (res) => {
      let data = ''; res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch { reject(new Error('respons layanan tidak valid')); } });
    }).on('error', reject);
  });
}
async function weather(city) {
  const geo = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=id&format=json`);
  const place = geo.results?.[0];
  if (!place) throw new Error('kota tidak ditemukan');
  const data = await fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m&timezone=auto`);
  const c = data.current;
  return `*CUACA ${place.name}*\n${place.country}\n\nSuhu: ${c.temperature_2m}°C\nTerasa: ${c.apparent_temperature}°C\nLembap: ${c.relative_humidity_2m}%\nAngin: ${c.wind_speed_10m} km/h`;
}

async function handleGroupEvent(client, event) {
  if (!event?.groupJid || !['add', 'remove'].includes(event.action)) return;
  const cfg = data.groups?.[event.groupJid]?.[event.action === 'add' ? 'welcome' : 'goodbye'];
  if (!cfg?.enabled || !Array.isArray(event.participants)) return;
  const ids = event.participants.map((p) => p.phoneNumber || p.jid || p.lid).filter(Boolean);
  if (!ids.length) return;
  const subject = (await client.group.queryGroupMetadata(event.groupJid).catch(() => null))?.subject || 'grup';
  const text = String(cfg.text || '').replaceAll('{group}', subject).replaceAll('{name}', ids.map((j) => `@${j.split('@')[0]}`).join(', ')).replaceAll('{number}', ids.map((j) => j.split('@')[0]).join(', '));
  for (const jid of ids) {
    try {
      const picture = await client.profile.getProfilePicture(jid, 'image');
      if (!picture?.url) throw new Error('foto tidak tersedia');
      const image = await new Promise((resolve, reject) => require('https').get(picture.url, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      }).on('error', reject));
      await client.message.send(event.groupJid, { type: 'image', media: image, mimetype: 'image/jpeg', caption: text, mentions: [jid] });
      return;
    } catch (error) { logBox('ERR', { key: { remoteJid: event.groupJid, participant: jid } }, `group picture: ${error.message}`); }
  }
  await client.message.send(event.groupJid, { text, mentions: ids });
}

function richRpgMenuSvg() {
  const esc = (s) => String(s).replace(/[&<>\"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&apos;' }[x]));
  const rows = [
    ['👤', 'PROFILE', '.rpg profile', 'Status karakter, level, EXP'],
    ['⚔️', 'ADVENTURE', '.hunt  /  .dungeon', 'Lawan monster dan dungeon'],
    ['🎒', 'INVENTORY', '.inventory  /  .equipment', 'Kelola item dan equipment'],
    ['🛒', 'ECONOMY', '.shop  /  .daily  /  .quest', 'Gold, daily reward, quest'],
    ['🏆', 'RANKING', '.leaderboard', 'Peringkat pemain terbaik'],
    ['🐾', 'COMPANION', '.pet  /  .summon', 'Pet dan summon companion'],
  ];
  const cards = rows.map((r, i) => { const x = 70 + (i % 2) * 560, y = 360 + Math.floor(i / 2) * 190; return `<g><rect x="${x}" y="${y}" width="500" height="150" rx="24" fill="#171d35" stroke="#34456f"/><text x="${x + 28}" y="${y + 52}" font-size="34">${r[0]}</text><text x="${x + 84}" y="${y + 42}" fill="#71d7ff" font-size="22" font-family="Arial" font-weight="700">${esc(r[1])}</text><text x="${x + 84}" y="${y + 78}" fill="#fff" font-size="20" font-family="monospace">${esc(r[2])}</text><text x="${x + 28}" y="${y + 120}" fill="#9ba9c9" font-size="17" font-family="Arial">${esc(r[3])}</text></g>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1000"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#0b1024"/><stop offset="1" stop-color="#241344"/></linearGradient><linearGradient id="glow"><stop stop-color="#5ce1e6"/><stop offset="1" stop-color="#9a6bff"/></linearGradient></defs><rect width="1200" height="1000" fill="url(#bg)"/><circle cx="1050" cy="100" r="190" fill="#6b4bdb" opacity=".18"/><circle cx="120" cy="890" r="230" fill="#24b9c9" opacity=".12"/><text x="70" y="105" fill="#fff" font-size="48" font-family="Arial" font-weight="700">✦ DANMA RPG ✦</text><text x="72" y="155" fill="#aab7d5" font-size="24" font-family="Arial">Fantasy adventure inside WhatsApp</text><rect x="70" y="205" width="1060" height="95" rx="22" fill="#11182e" stroke="url(#glow)" stroke-width="2"/><text x="105" y="248" fill="#72e6ff" font-size="20" font-family="Arial">GAME STATUS</text><text x="105" y="280" fill="#fff" font-size="22" font-family="monospace">MODE: GLOBAL   •   COMMAND: .rpg   •   ONLINE</text>${cards}<text x="70" y="955" fill="#91a1c5" font-size="18" font-family="Arial">Reply .rpg untuk mulai • Gunakan .rpg register Nama | class</text></svg>`;
}

const RPG_BUTTON_SETS = {
  main: [['rpg:profile', '👤 Profile'], ['rpg:hunt', '⚔️ Hunt'], ['rpg:inventory', '🎒 Inventory'], ['rpg:shop', '🛒 Shop'], ['rpg:dungeon', '🏰 Dungeon'], ['rpg:pet', '🐾 Pet'], ['rpg:quest', '📜 Quest'], ['rpg:daily', '🎁 Daily'], ['rpg:leaderboard', '🏆 Leaderboard'], ['rpg:gacha', '🎰 Gacha']],
  battle: [['rpg:attack', '🗡️ Attack'], ['rpg:skill', '🔮 Skill'], ['rpg:defend', '🛡️ Defend'], ['rpg:potion', '🧪 Potion'], ['rpg:escape', '🏃 Escape'], ['rpg:hunt', '⚔️ New Hunt'], ['rpg:inventory', '🎒 Inventory']],
  profile: [['rpg:profile', '🔄 Refresh Profile'], ['rpg:inventory', '🎒 Inventory'], ['rpg:equipment', '🛡️ Equipment'], ['rpg:skills', '✨ Skills'], ['rpg:balance', '💰 Balance']],
  inventory: [['rpg:inventory', '🔄 Refresh Inventory'], ['rpg:equipment', '🛡️ Equipment'], ['rpg:shop', '🛒 Shop'], ['rpg:craft', '⚒️ Craft'], ['rpg:profile', '👤 Profile']],
  shop: [['rpg:shop', '🔄 Refresh Shop'], ['rpg:buy', '🛒 Buy Item'], ['rpg:sell', '💰 Sell Item'], ['rpg:inventory', '🎒 Inventory'], ['rpg:balance', '💰 Balance']],
  dungeon: [['rpg:dungeon', '🏰 Enter Dungeon'], ['rpg:attack', '🗡️ Fight'], ['rpg:potion', '🧪 Potion'], ['rpg:escape', '🏃 Escape'], ['rpg:profile', '👤 Profile']],
  pet: [['rpg:pet', '🐾 Pet Status'], ['rpg:petevolve', '🧬 Evolve Pet'], ['rpg:inventory', '🎒 Inventory'], ['rpg:hunt', '⚔️ Hunt'], ['rpg:profile', '👤 Profile']],
  quest: [['rpg:quest', '📜 Quest List'], ['rpg:claim', '✅ Claim Quest'], ['rpg:hunt', '⚔️ Hunt'], ['rpg:daily', '🎁 Daily'], ['rpg:profile', '👤 Profile']],
  social: [['rpg:party', '👥 Party'], ['rpg:guild', '🏰 Guild'], ['rpg:duel', '⚔️ Duel'], ['rpg:pvp', '🏟️ PvP'], ['rpg:leaderboard', '🏆 Leaderboard']],
  advanced: [['rpg:craft', '⚒️ Craft'], ['rpg:enhance', '🔨 Enhance'], ['rpg:skilltree', '🌳 Skill Tree'], ['rpg:shadow', '👻 Shadow'], ['rpg:gacha', '🎰 Gacha'], ['rpg:summon', '✨ Summon']]
};

async function sendRpgButtons(client, chat, event, mode = 'main') {
  const rows = RPG_BUTTON_SETS[mode] || RPG_BUTTON_SETS.main;
  const listMessage = {
    title: `✦ DANMA RPG • ${mode.toUpperCase()} ✦`,
    description: 'Pilih tindakan untuk fitur ini.',
    buttonText: 'Pilih tindakan',
    listType: 1,
    footerText: 'Command fallback tetap aktif.',
    sections: [{ title: mode === 'battle' ? 'BATTLE ACTIONS' : 'ACTIONS', rows: rows.map(([rowId, title]) => ({ rowId, title, description: `Buka ${title}` })) }]
  };
  try { return await client.message.send(chat, { listMessage }, { quote: event }); }
  catch (error) {
    logBox('ERR', { ...event, chatJid: chat }, `RPG list fallback: ${error?.message || error}`);
    return reply(client, chat, event, '✦ *DANMA RPG* ✦\\n\\nKetik `.rpg help` untuk semua fitur.');
  }
}

async function sendRichRpgMenu(client, chat, event) {
  const file = path.join(TMP, `rpg_menu_${Date.now()}.png`);
  const svg = path.join(TMP, `rpg_menu_${Date.now()}.svg`);
  try { fs.writeFileSync(svg, richRpgMenuSvg()); execFileSync('/usr/bin/convert', [svg, '-strip', '-quality', '90', file], { timeout: 30000 }); return await client.message.send(chat, { type: 'image', media: file, mimetype: 'image/png', caption: '🎮 *RPG MENU*\n\nKetik `.rpg` untuk mulai.' }, { quote: event }); } finally { for (const f of [svg, file]) if (fs.existsSync(f)) fs.unlinkSync(f); }
}

async function handleMessage(client, event) {
  clientForReminder = client;
  const chat = chatOf(event);
  const sender = senderOf(event);
  const mappedSender = rememberIdentity(event);
  const profile = userData(mappedSender || sender);
  profile.messages++;
  profile.points++;
  if (textOf(event).startsWith(PREFIX)) profile.commands++;
  saveData();
  if (!chat) return;
  const body = textOf(event);
  const protocol = event.protocolMessage || event.message?.protocolMessage || event.message?.protocol_message;
  if (event.key?.id && event.message && !protocol && body) {
    recentMessages.set(event.key.id, { event, body, chat, sender });
    if (recentMessages.size > 500) recentMessages.delete(recentMessages.keys().next().value);
  }
  if (config.maintenance && !body.startsWith(`${PREFIX}maintenance`) && senderOf(event) !== OWNER) return;
  if (data.muted[`${chat}:${sender}`] && Date.now() < data.muted[`${chat}:${sender}`]) return;
  commandStats.received++;
  logBox('IN', event, body);
  const greeting = /^(halo|hai|hallo|hi|hello|hei|hey|pagi|siang|sore|malam|assalamualaikum|assalamu'?alaikum)\b/i.test(body.trim());
  const firstContact = !profile.welcomedAt;
  if ((firstContact || greeting) && !body.startsWith(PREFIX)) {
    profile.welcomedAt ||= Date.now();
    saveData();
    await reply(client, chat, event,
      `Halo${firstContact ? ', selamat datang' : ''} di *${config.botName}* 🤖\n\n` +
      `Ketik *${PREFIX}menu* untuk melihat semua fitur.\n` +
      `Contoh:\n` +
      `• *${PREFIX}sticker* — gambar/video jadi sticker\n` +
      `• *${PREFIX}ytmp4 <URL>* — download video YouTube\n` +
      `• *${PREFIX}ytmp3 <URL>* — download audio YouTube\n` +
      `• *${PREFIX}rpg* — menu RPG\n` +
      `• *${PREFIX}gacha* — menu Gacha\n\n` +
      `Gunakan prefix *${PREFIX}* sebelum perintah.`
    );
    if (firstContact) return;
  }
  if (body.startsWith(PREFIX)) {
    const now = Date.now();
    const last = antiSpam.get(senderOf(event)) || 0;
    if (now - last < config.commandCooldownMs) return;
    antiSpam.set(senderOf(event), now);
  }
  if (chat.endsWith('@g.us') && antiLink.has(chat) && /https?:\/\/\S+/i.test(body) && !body.startsWith(`${PREFIX}antilink`)) {
    try { await client.message.send(chat, { type: 'revoke', target: event }, { quote: event }); } catch {}
    return;
  }
  if (!body.startsWith(PREFIX)) {
    const ownMedia = mediaOf(event);
    if (ownMedia && !body) {
      // Auto-sticker: only images/videos, never quoted media, avoids command recursion.
      const own = unwrap(event.message);
      if (own.imageMessage || own.videoMessage) {
        try {
          const bytes = await client.message.downloadBytes(event, { maxBytes: 12 * 1024 * 1024 });
          const id = `auto_${Date.now()}`;
          const input = path.join(TMP, `${id}.bin`), output = path.join(TMP, `${id}.webp`);
          fs.writeFileSync(input, bytes);
          execFileSync('/usr/bin/ffmpeg', ['-y','-loglevel','error','-i',input,'-frames:v','1','-vf','scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000','-c:v','libwebp','-q:v','75',output], { timeout: 30000 });
          await client.message.send(chat, { type: 'sticker', media: output, mimetype: 'image/webp' }, { quote: event });
          for (const f of [input, output]) if (fs.existsSync(f)) fs.unlinkSync(f);
        } catch (e) { logBox('ERR', event, `auto-sticker: ${e.message}`); }
      }
      return;
    }
    const url = body.match(/https?:\/\/\S+/i)?.[0];
    if (!url || !/(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|fb\.watch)/i.test(url)) return;
    const host = new URL(url).hostname;
    const auto = /tiktok/i.test(host) ? 'tiktok' : /instagram/i.test(host) ? 'igdl' : 'ytmp4';
    return handleMessage(client, { ...event, message: { conversation: `${PREFIX}${auto} ${url}` } });
  }
  const [raw, ...args] = body.slice(PREFIX.length).trim().split(/\s+/);
  const c = (raw || '').toLowerCase();
  commandStats.commands++;
  const text = args.join(' ');
  const send = (value, options) => {
    if (!options) return reply(client, chat, event, value);
    const payload = { text: String(value), ...options };
    return client.message.send(chat, payload).catch((error) => {
      logBox('ERR', { ...event, chatJid: chat }, `options send failed: ${error?.message || error}`);
      throw error;
    });
  };
  const ownerNumber = normalizePhone(config.ownerNumber);
  const ownerIds = [sender, mappedSender, event.senderJidAlt, event.participantJidAlt, event.key?.participantAlt, event.key?.remoteJidAlt].filter(Boolean).map(normalizePhone);
  const owner = ownerIds.includes(ownerNumber);
  const isGroup = chat.endsWith('@g.us');
  const contextInfo = unwrap(event.message).extendedTextMessage?.contextInfo || {};
  const senderAlt = event.senderJidAlt || event.key?.participantAlt || event.key?.remoteJidAlt;
  const mentioned = contextInfo.mentionedJid || [];
  const quotedTarget = contextInfo.participant || contextInfo.remoteJid;
  const targets = (mentioned.length ? mentioned : args.filter((x) => /^@?\d{8,16}$/.test(x)).map((x) => `${x.replace('@', '')}@s.whatsapp.net`)).map((jid) => data.identities?.[jid] || jid);
  if (!targets.length && quotedTarget && quotedTarget !== sender) targets.push(quotedTarget);
  async function groupMeta() {
    if (!isGroup) throw new Error('Command ini hanya untuk grup.');
    return client.group.queryGroupMetadata(chat);
  }
  async function requireGroupAdmin() {
    const meta = await groupMeta();
    const me = meta.participants.find((p) => p.jid === client.getState?.().meJid || p.jid === OWNER || p.phoneNumber === config.ownerNumber);
    if (!owner && !me?.isAdmin && !me?.isSuperAdmin) throw new Error('Bot harus menjadi admin grup.');
    return meta;
  }
  const gachaCommands = new Set(['gacha', 'summon', 'banner', 'gachainfo', 'dailyquest', 'claimquest', 'questprogress', 'dailylogin', 'gachaticket', 'givegachaticket', 'gachaticketall', 'gachaticketlog', 'collection', 'shard', 'gachashop', 'exchange', 'gachahistory', 'gachaleaderboard', 'gachacollector', 'gachalucky', 'gachaadmin', 'setdroprate', 'setpity', 'gachaevent', 'gachagift', 'gachaachievement', 'gachatitle']);
  if (gachaCommands.has(c)) {
    const gachaTarget = c === 'givegachaticket' && args.length === 1 && /^\d+$/.test(args[0]) ? undefined : targets[0];
    const handled = Gacha.command({ data, c, args, text, jid: mappedSender || sender, targetJid: gachaTarget, send, saveData, owner, onReward: (reward) => RPG.addGachaReward(data, mappedSender || sender, reward) });
    if (handled !== false) return await handled;
  }
  const rpgCommands = new Set(['rpg', 'register', 'hunt', 'attack', 'skill', 'skills', 'defend', 'potion', 'escape', 'adventure', 'location', 'inventory', 'inv', 'item', 'equip', 'equipment', 'shop', 'buy', 'sell', 'balance', 'daily', 'claim', 'quest', 'dungeon', 'leaderboard', 'top', 'party', 'guild', 'duel', 'pet', 'craft', 'shadow', 'worldboss', 'boss', 'enhance', 'skilltree', 'petevolve', 'achievement', 'title', 'trade', 'pvp', 'rpgadmin']);
  data.rpgAccess ||= { mode: 'global', chats: {} };
  if (c === 'rpgmode' || (c === 'rpg' && ['enable', 'disable', 'mode'].includes(args[0]?.toLowerCase()))) {
    const sub = c === 'rpgmode' ? args[0]?.toLowerCase() : args[0]?.toLowerCase();
    const value = c === 'rpgmode' ? args[1]?.toLowerCase() : args[1]?.toLowerCase();
    if (sub === 'status') return send(`✦ *RPG ACCESS* ✦\\n\\nMode global: ${data.rpgAccess.mode}\\nChat ini: ${data.rpgAccess.chats[chat] ? 'ON' : 'OFF'}\\nRank dan data pemain: global`);
    if (!owner && !(isGroup && await requireGroupAdmin().catch(() => null))) return send('❌ Owner atau admin grup saja.');
    if (!['global', 'group', 'private', 'chat'].includes(sub)) return send('Format: .rpgmode global|group|private|chat on/off/status');
    if (sub === 'chat') {
      if (!['on', 'off'].includes(value)) return send(`Status RPG chat: ${data.rpgAccess.chats[chat] ? 'ON' : 'OFF'}`);
      data.rpgAccess.chats[chat] = value === 'on';
    } else {
      if (!['on', 'off'].includes(value)) return send(`Format: .rpgmode ${sub} on/off`);
      data.rpgAccess.mode = value === 'on' ? sub : 'disabled';
    }
    saveData(); return send(`✅ RPG ${sub} ${value === 'on' ? 'ON' : 'OFF'}\\nData karakter, rank, dan leaderboard tetap global.`);
  }
  const rpgAllowed = data.rpgAccess.mode !== 'disabled' && (data.rpgAccess.mode === 'global' || (data.rpgAccess.mode === 'group' && isGroup) || (data.rpgAccess.mode === 'private' && !isGroup) || (data.rpgAccess.mode === 'chat' && data.rpgAccess.chats[chat]));
  if (rpgCommands.has(c)) {
    if (!rpgAllowed) return send(`❌ RPG tidak aktif di chat ini.\\nMode: ${data.rpgAccess.mode}\\nAdmin/owner dapat mengatur: .rpgmode status`);
    if (c === 'rpg' && args.length === 0) return sendRpgButtons(client, chat, event);
    const rpgSend = async (value, options) => {
      await send(value, options);
      const panel = ['attack', 'skill', 'defend', 'potion', 'escape'].includes(c) ? 'battle' : ({ profile: 'profile', inventory: 'inventory', inv: 'inventory', item: 'inventory', shop: 'shop', buy: 'shop', sell: 'shop', dungeon: 'dungeon', pet: 'pet', petevolve: 'pet', quest: 'quest', claim: 'quest', party: 'social', guild: 'social', duel: 'social', pvp: 'social', craft: 'advanced', enhance: 'advanced', skilltree: 'advanced', shadow: 'advanced', gacha: 'advanced', summon: 'advanced' }[c] || 'main');
      return sendRpgButtons(client, chat, event, panel);
    };
    const handled = await RPG.command({ data, c, args, text, jid: mappedSender || sender, send: rpgSend, saveData, owner });
    if (handled !== false) return handled;
  }

  if (c === 'rpgmenu' || c === 'gamemenu') return sendRichRpgMenu(client, chat, event);
  if (c === 'menu' || c === 'help') return send(formatMenu(args[0]?.toLowerCase()));
  if (c === 'donasi') {
    if (!config.donation?.enabled) return send('❌ Donasi sedang tidak tersedia.');
    const d = config.donation;
    const text = `✦ *DONASI* ✦\n\nLink pembayaran:\n${d.paymentLink}\n\n${d.note || ''}`;
    if (d.qrisImage && fs.existsSync(d.qrisImage)) {
      return client.message.send(chat, { type: 'image', media: d.qrisImage, mimetype: 'image/png', caption: text }, { quote: event });
    }
    return send(text);
  }
  if (c === 'owner') {
    const number = config.ownerNumber;
    const name = config.ownerName || config.botName;
    const link = `https://wa.me/${number}`;
    return send(`👤 *${name}*\n📞 +${number}\n🔗 ${link}`);
  }
  if (c === 'profile' || c === 'me') {
    let target = targets[0] || sender;
    if (data.identities[target]) target = data.identities[target];
    const ownJid = client.getState?.().meJid || client.getState?.().user?.jid;
    if (target.endsWith('@lid') && (target === ownJid || target === sender) && config.ownerNumber) target = `${config.ownerNumber}@s.whatsapp.net`;
    const targetProfile = userData(target);
    const isPhoneJid = target.endsWith('@s.whatsapp.net');
    const number = isPhoneJid ? target.split('@')[0] : null;
    const isSelf = target === sender || (sender.endsWith('@lid') && isPhoneJid && target.startsWith(config.ownerNumber));
    const name = isSelf ? (event.pushName || event.notifyName || profile.name || config.ownerName || 'Tidak diketahui') : (targetProfile.name || 'Tidak diketahui');
    const numberLabel = number ? `+${number}` : 'Tidak tersedia (LID WhatsApp)';
    if (isSelf && name !== 'Tidak diketahui') { profile.name = name; saveData(); }
    const caption = `✦ *PROFILE* ✦\n\n👤 Nama: ${name}\n📞 Nomor: ${numberLabel}\n🆔 JID: ${target}\n\n💬 Pesan: ${targetProfile.messages}\n⚡ Command: ${targetProfile.commands}\n🏆 Poin: ${targetProfile.points}`;
    try {
      const picture = await client.profile.getProfilePicture(target, 'image');
      if (picture?.url) {
        const image = await new Promise((resolve, reject) => require('https').get(picture.url, (res) => { const chunks = []; res.on('data', (x) => chunks.push(x)); res.on('end', () => resolve(Buffer.concat(chunks))); }).on('error', reject));
        return client.message.send(chat, { type: 'image', media: image, mimetype: 'image/jpeg', caption }, { quote: event });
      }
    } catch (e) { logBox('ERR', event, `profile picture: ${e.message}`); }
    return send(caption);
  }
  if (c === 'ingat' || c === 'remind') {
    const match = text.match(/^(\d+)(s|m|h|d)(?:\s+(\d+)(s|m|h|d))?\s+(.+)$/i);
    if (!match) return send(`Format: ${PREFIX}ingat 30m cek server atau ${PREFIX}ingat 30m 1d cek server`);
    const unit = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
    const ms = Number(match[1]) * unit[match[2].toLowerCase()];
    const intervalMs = match[3] ? Number(match[3]) * unit[match[4].toLowerCase()] : 0;
    data.reminders.push({ chat, at: Date.now() + ms, intervalMs, text: match[5] }); saveData();
    return send(`✅ Pengingat ${intervalMs ? 'berulang ' : ''}disimpan: ${match[5]}`);
  }
  if (c === 'warn') {
    if (!isGroup) return send('❌ Hanya untuk grup.');
    try { await requireGroupAdmin(); } catch (e) { return send(`❌ ${e.message}`); }
    const target = targets[0] || sender;
    const key = `${chat}:${target}`; data.warns[key] = (data.warns[key] || 0) + 1; saveData();
    return send(`⚠️ @${target.split('@')[0]} mendapat peringatan ${data.warns[key]}/3`, { mentions: [target] });
  }
  if (c === 'warnings' || c === 'warns') {
    const target = targets[0] || sender; return send(`⚠️ Peringatan @${target.split('@')[0]}: ${data.warns[`${chat}:${target}`] || 0}`);
  }
  if (c === 'mute') {
    if (!isGroup) return send('❌ Hanya untuk grup.');
    try { await requireGroupAdmin(); } catch (e) { return send(`❌ ${e.message}`); }
    const target = targets[0]; const minutes = Math.max(1, Number(args.find((x) => /^\d+$/.test(x)) || 10));
    if (!target) return send(`Contoh: ${PREFIX}mute @628xxx 10`);
    data.muted[`${chat}:${target}`] = Date.now() + minutes * 60000; saveData();
    return send(`🔇 @${target.split('@')[0]} dibisukan ${minutes} menit`, { mentions: [target] });
  }
  if (c === 'unmute') {
    if (!isGroup) return send('❌ Hanya untuk grup.');
    try { await requireGroupAdmin(); } catch (e) { return send(`❌ ${e.message}`); }
    const target = targets[0]; if (!target) return send(`Contoh: ${PREFIX}unmute @628xxx`);
    delete data.muted[`${chat}:${target}`]; saveData(); return send(`🔊 @${target.split('@')[0]} dibuka mute`, { mentions: [target] });
  }
  if (c === 'antidelete') {
    if (!isGroup) return send('❌ Hanya untuk grup.');
    try { await requireGroupAdmin(); } catch (e) { return send(`❌ ${e.message}`); }
    const mode = args[0]?.toLowerCase();
    if (!['on', 'off'].includes(mode)) return send(`Status anti-delete: ${data.antiDelete[chat] ? 'ON' : 'OFF'}`);
    data.antiDelete[chat] = mode === 'on'; saveData(); return send(`✅ Anti-delete ${mode.toUpperCase()}`);
  }
  if (c === 'rules') {
    return send(data.groups?.[chat]?.rules || '✦ *ATURAN GRUP* ✦\n\nBelum diatur admin.');
  }
  if (c === 'setrules') {
    if (!isGroup) return send('❌ Hanya untuk grup.');
    try { await requireGroupAdmin(); } catch (e) { return send(`❌ ${e.message}`); }
    if (!text) return send(`Format: ${PREFIX}setrules <aturan>`);
    data.groups[chat] ||= {}; data.groups[chat].rules = text; saveData(); return send('✅ Aturan grup diperbarui.');
  }
  if (c === 'poll') {
    const parts = text.split('|').map((x) => x.trim()).filter(Boolean);
    if (parts.length < 3) return send(`Format: ${PREFIX}poll Pertanyaan | Opsi 1 | Opsi 2`);
    const [question, ...options] = parts;
    return client.message.send(chat, { poll: { name: question, values: options, selectableCount: 1 } }, { quote: event });
  }
  if (c === 'welcome' || c === 'goodbye') {
    if (!isGroup) return send('❌ Hanya untuk grup.');
    if (args[0]?.toLowerCase() === 'preview') {
      const cfg = data.groups?.[chat]?.[c]; const sample = String(cfg?.text || (c === 'welcome' ? '✦ Selamat datang, {name}! ✦' : '✦ Sampai jumpa, {name}! ✦')).replaceAll('{name}', '@628xxxxxxxxxx').replaceAll('{number}', '628xxxxxxxxxx').replaceAll('{group}', 'Nama Grup');
      return send(sample, { mentions: ['628xxxxxxxxxx@s.whatsapp.net'] });
    }
    try { await requireGroupAdmin(); } catch (e) { return send(`❌ ${e.message}`); }
    const mode = args[0]?.toLowerCase();
    if (!['on', 'off'].includes(mode)) return send(`Status ${c}: ${data.groups[chat]?.[c]?.enabled ? 'ON' : 'OFF'}\nPesan: ${data.groups[chat]?.[c]?.text || 'default'}\n\nPlaceholder: {name} {number}`);
    data.groups[chat] ||= {};
    data.groups[chat][c] = { enabled: mode === 'on', text: args.slice(1).join(' ') || data.groups[chat][c]?.text || (c === 'welcome' ? '✦ Selamat datang, {name}! ✦' : '✦ Sampai jumpa, {name}! ✦') };
    saveData();
    return send(`✅ ${c} ${mode.toUpperCase()}\nPesan: ${data.groups[chat][c].text}\n\nTag otomatis: {name}`);
  }
  if (c === 'broadcast') return send('❌ Broadcast aman belum tersedia: Zapo tidak menyediakan daftar chat yang dapat dipercaya.');
  if (['tagall', 'hidetag'].includes(c)) {
    try {
      const meta = await groupMeta();
      const ids = meta.participants.map((p) => p.jid);
      const text = args.length ? args.join(' ') : '👥 Semua anggota';
      return client.message.send(chat, { text: `${text}\n${ids.map((j) => `@${j.split('@')[0]}`).join(' ')}`, mentions: ids }, { quote: event });
    } catch (e) { return send(`❌ ${e.message}`); }
  }
  if (['kick', 'add', 'promote', 'demote'].includes(c)) {
    try {
      await requireGroupAdmin();
      if (!targets.length) return send(`Contoh: ${PREFIX}${c} @628xxx`);
      const method = { kick: 'removeParticipants', add: 'addParticipants', promote: 'promoteParticipants', demote: 'demoteParticipants' }[c];
      const result = await client.group[method](chat, targets);
      return send(`✅ ${c}: ${result.filter((x) => x.status === 'ok').length}/${targets.length} berhasil.`);
    } catch (e) { return send(`❌ ${e.message}`); }
  }
  if (c === 'antilink') {
    if (!isGroup) return send('❌ Hanya untuk grup.');
    if (!owner) { try { await requireGroupAdmin(); } catch (e) { return send(`❌ ${e.message}`); } }
    const mode = args[0]?.toLowerCase();
    if (!['on', 'off'].includes(mode)) return send(`Status: ${antiLink.has(chat) ? 'ON' : 'OFF'}`);
    mode === 'on' ? antiLink.add(chat) : antiLink.delete(chat);
    return send(`✅ Antilink ${mode.toUpperCase()}`);
  }
  if (c === 'antispam') return send('✅ Anti-spam aktif: jeda command 1,2 detik per pengirim.');
  if (c === 'ping') return send(`✦ *PONG* ✦\n\nStatus: Online\nLatensi: Normal\nUptime: ${uptime()}`);
  if (c === 'speed') {
    const t = Date.now();
    await send('⏳ Mengukur respons bot...');
    return send(`✦ *BOT SPEED* ✦\n\nRespons: ${Date.now() - t} ms\nStatus: Stabil`);
  }
  if (c === 'speedtest') {
    await send('✦ *SPEEDTEST* ✦\n\n🔭 Testing koneksi...\n📑 Memilih server terbaik...');
    try {
      const result = await runSpeedtest();
      return send(result);
    } catch (e) { return send(`✦ *SPEEDTEST GAGAL* ✦\n\n${e.message}`); }
  }
  if (c === 'removebg') {
    const picked = mediaOf(event);
    await react(client, chat, event, '⏳');
    if (!picked?.message?.imageMessage) return send(`Reply gambar dengan ${PREFIX}removebg`);
    const input = path.join(TMP, `bg_${Date.now()}.jpg`), output = path.join(TMP, `bg_${Date.now()}_out.png`);
    try {
      event = picked.event;
      const bytes = await client.message.downloadBytes(event, { maxBytes: 12 * 1024 * 1024 });
      fs.writeFileSync(input, bytes);
      if (!bytes?.length) throw new Error('gambar kosong');
      await new Promise((resolve, reject) => execFile('/usr/local/bin/rembg-rs', ['--input', input, '--output', output, '--model', '/opt/rembg-rs/models/u2net.onnx'], { timeout: 180000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => { if (err) { const detail = String(stderr || stdout || '').trim().replace(/\s+/g, ' ').slice(-300); reject(new Error(`${err.code || err.signal || 'exit'}${detail ? `: ${detail}` : ''}`)); } else resolve(); }));
      await client.message.send(chat, { type: 'image', media: output, mimetype: 'image/png', caption: '✅ Background dihapus.' }, { quote: event });
      await react(client, chat, event, '✅');
    } catch (e) { await react(client, chat, event, '❌').catch(() => {}); return send(`❌ Remove background gagal: ${e.message.slice(0, 160)}`); }
    finally { for (const f of [input, output]) if (fs.existsSync(f)) fs.unlinkSync(f); }
    return;
  }
  if (c === 'server') return send(serverInfo());
  if (c === 'cuaca' || c === 'weather') {
    if (!text) return send(`Contoh: ${PREFIX}cuaca Jakarta`);
    try { return send(await weather(text)); } catch (e) { return send(`❌ Cuaca gagal: ${e.message}`); }
  }
  if (c === 'status') return send(`✦ *BOT STATUS* ✦\n\nStatus: Online\nMode: Zapo-js\nUptime: ${uptime()}\nWaktu: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`);
  if (c === 'calc') { try { return send(`🧮 ${calc(text)}`); } catch (e) { return send(`❌ ${e.message}`); } }
  if (c === 'qr') {
    if (!text) return send(`Contoh: ${PREFIX}qr https://contoh.com`);
    const file = path.join(TMP, `qr_${Date.now()}.png`);
    try {
      await QRCode.toFile(file, text, { width: 800, margin: 2, errorCorrectionLevel: 'M' });
      return await client.message.send(chat, { type: 'image', media: file, mimetype: 'image/png', caption: `✦ *QR CODE* ✦\n\n${text}` }, { quote: event });
    } catch (e) { return send(`❌ QR gagal: ${e.message}`); }
    finally { if (fs.existsSync(file)) fs.unlinkSync(file); }
  }
  if (c === 'quote') return send(`“${quotes[Math.floor(Math.random() * quotes.length)]}”`);
  if (c === 'leaderboard' || c === 'top') { const rows = Object.entries(data.users).sort((a, b) => (b[1].points || 0) - (a[1].points || 0)).slice(0, 10); return send(`✦ *LEADERBOARD* ✦\n\n${rows.map(([j, u], i) => `${i + 1}. ${u.name || j.split('@')[0]} — ${u.points || 0} poin`).join('\n') || 'Belum ada data.'}`); }
  if (c === 'stats') return send(`✦ *BOT STATS* ✦\n\nPesan masuk: ${commandStats.received}\nCommand: ${commandStats.commands}\nUser: ${Object.keys(data.users).length}\nUptime: ${uptime()}`);
  if (c === 'tebak') {
    const key = `${chat}:${senderOf(event)}`;
    const n = Number(args[0]);
    if (!games.has(key) || args[0] === 'start') { const answer = 1 + Math.floor(Math.random() * 10); games.set(key, answer); return send('🎯 Tebak angka 1–10. Kirim `.tebak <angka>`.'); }
    if (!Number.isInteger(n) || n < 1 || n > 10) return send('Gunakan angka 1–10.');
    const answer = games.get(key);
    if (n === answer) { games.delete(key); return send('✅ Benar.'); }
    return send(n < answer ? '⬆️ Lebih besar.' : '⬇️ Lebih kecil.');
  }
  if (c === 'suit') {
    const choices = ['batu', 'kertas', 'gunting']; const user = args[0]?.toLowerCase();
    if (!choices.includes(user)) return send('Contoh: `.suit batu`');
    const bot = choices[Math.floor(Math.random() * 3)]; const win = (user === 'batu' && bot === 'gunting') || (user === 'kertas' && bot === 'batu') || (user === 'gunting' && bot === 'kertas');
    return send(`Kamu: ${user}\nBot: ${bot}\n${user === bot ? '🤝 Seri.' : win ? '✅ Menang.' : '❌ Kalah.'}`);
  }
  if (c === 'backup') {
    if (!owner) return send('❌ Owner only.');
    return new Promise((resolve) => execFile(path.join(__dirname, 'scripts/backup.sh'), { timeout: 30000 }, (err, stdout, stderr) => resolve(send(err ? `❌ Backup gagal: ${stderr || err.message}` : `✅ Backup selesai.\\n${stdout.trim()}`))));
  }
  if (c === 'maintenance') {
    if (!owner) return send('❌ Owner only.');
    config.maintenance = ['on', 'true'].includes(args[0]?.toLowerCase());
    return send(`✅ Maintenance ${config.maintenance ? 'ON' : 'OFF'}`);
  }
  if (c === 'setconfig') {
    if (!owner) return send('❌ Owner only.');
    const key = args.shift();
    const value = args.join(' ');
    const editable = ['botName', 'botDescription', 'prefix', 'ownerName', 'stickerPack', 'stickerAuthor'];
    if (!editable.includes(key) || !value) return send(`Format: ${PREFIX}setconfig ${editable.join('|')} <nilai>`);
    config[key] = value;
    return send(`✅ ${key} diperbarui. Efektif sekarang, permanen setelah config.js disimpan manual.`);
  }
  if (c === 'setprefix') { if (!owner) return send('❌ Owner only.'); return send('Gunakan .setconfig prefix !'); }
  if (c === 'restart') { if (!owner) return send('❌ Owner only.'); await send('♻️ Restarting...'); return process.exit(0); }
  if (['tiktokstalk', 'ttstalk', 'igstalk', 'ytstalk', 'xstalk'].includes(c)) {
    const raw = args[0]?.replace(/^@/, '').trim();
    if (!raw) return send(`Contoh: ${PREFIX}${c} username`);
    const urls = {
      tiktokstalk: `https://www.tiktok.com/@${raw}`, ttstalk: `https://www.tiktok.com/@${raw}`,
      igstalk: `https://www.instagram.com/${raw}/`, ytstalk: /^https?:\/\//i.test(raw) ? raw : `https://www.youtube.com/@${raw}`,
      xstalk: `https://x.com/${raw}`,
    };
    try {
      const info = await publicSocialProfile(urls[c]);
      const lines = [
        `✦ *${info.platform}-STALK* ✦`, '',
        `👤 *Profil:* ${info.title || 'Tidak tersedia'}`,
        `🆔 *User ID:* ${info.userId || 'Tidak tersedia'}`,
        `📝 *About:* ${info.description || 'Tidak tersedia'}`,
        `🌍 *Wilayah:* ${info.region || 'Tidak tersedia'}`,
        `🗣️ *Bahasa:* ${info.language || 'Tidak tersedia'}`,
        `📅 *Dibuat:* ${info.created || 'Tidak tersedia'}`,
        '',
        `👥 *Followers:* ${formatCount(info.followers) || 'Tidak tersedia'}`,
        `👤 *Following:* ${formatCount(info.following) || 'Tidak tersedia'}`,
        `❤️ *Likes/Hearts:* ${formatCount(info.hearts || info.likes) || 'Tidak tersedia'}`,
        `🎬 *Video/Post:* ${formatCount(info.videos || info.posts) || 'Tidak tersedia'}`,
        `🤝 *Friends:* ${formatCount(info.friends) || 'Tidak tersedia'}`,
        '', `🔗 *URL:* ${info.url}`,
      ];
      const caption = lines.join('\n');
      if (info.avatar) {
        try {
          const image = await fetch(info.avatar, { signal: AbortSignal.timeout(20000) });
          if (image.ok) {
            const media = Buffer.from(await image.arrayBuffer());
            return client.message.send(chat, { type: 'image', media, mimetype: image.headers.get('content-type') || 'image/jpeg', caption }, { quote: event });
          }
        } catch {}
      }
      return send(caption);
    } catch (e) { return send(`❌ Stalk gagal: ${e.message.slice(0, 180)}`); }
  }
  if (['ytmp3', 'ytmp4', 'tiktok', 'tt', 'igdl'].includes(c)) {
    const url = args.find((x) => /^https?:\/\//i.test(x));
    if (!url) return send(`Contoh: ${PREFIX}${c} https://...`);
    const id = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const output = path.join(TMP, `${id}_%(title)s.%(ext)s`);
    try {
      await send('⏳ Downloading...');
      const flags = c === 'ytmp3'
        ? ['-x', '--audio-format', 'mp3']
        : ['-f', 'b[ext=mp4][height<=480][filesize<45M]/b[ext=mp4][height<=360][filesize<45M]/b[height<=360][filesize<45M]', '--no-part', '--max-filesize', '45M', '--merge-output-format', 'mp4'];
      let fallbackFile = null;
      try {
        await new Promise((resolve, reject) => execFile(YTDLP, [...flags, '--no-playlist', '--no-progress', '-o', output, url], { timeout: 180000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => err ? reject(new Error(String(stderr || err.message).trim().slice(-240))) : resolve()));
      } catch (downloadError) {
        if (!['tiktok', 'tt'].includes(c)) throw downloadError;
        fallbackFile = await downloadTikTokFallback(url, id);
      }
      const found = fallbackFile ? path.basename(fallbackFile) : fs.readdirSync(TMP).find((f) => f.startsWith(id) && !f.endsWith('.part'));
      if (!found) throw new Error('file hasil tidak ditemukan');
      const file = path.join(TMP, found);
      const ext = path.extname(found).toLowerCase();
      const downloadedTitle = found.replace(/^.*?_[^_]+_/, '').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_').trim() || 'download';
      const audio = c === 'ytmp3';
      const image = /\.(jpe?g|png|webp)$/i.test(found);
      const mimetype = audio ? 'audio/mpeg' : image ? `image/${found.split('.').pop().toLowerCase().replace('jpg', 'jpeg')}` : 'video/mp4';
      await client.message.send(chat, audio ? { type: 'document', media: file, mimetype: 'application/octet-stream', fileName: `${downloadedTitle}.mp3`, title: `${downloadedTitle}.mp3`, caption: '📁 File MP3' } : { type: image ? 'image' : 'video', media: file, mimetype, caption: '✅ Danma Bot' }, { quote: event });
      if (audio) {
        await client.message.send(chat, { type: 'audio', media: file, mimetype, ptt: true }, { quote: event });
      }
      fs.unlinkSync(file);
    } catch (e) { await send(`❌ Download gagal: ${e.message.slice(0, 160)}`); }
    return;
  }
  if (['tomp3', 'compress'].includes(c)) {
    const picked = mediaOf(event);
    if (!picked) return send(`Reply video/audio dengan ${PREFIX}${c}`);
    event = picked.event;
    const id = `convert_${Date.now()}`;
    const input = path.join(TMP, `${id}.bin`);
    const output = path.join(TMP, `${id}.${c === 'tomp3' ? 'mp3' : 'mp4'}`);
    try {
      const bytes = await client.message.downloadBytes(event, { maxBytes: 50 * 1024 * 1024 });
      fs.writeFileSync(input, bytes);
      const args = c === 'tomp3'
        ? ['-y','-loglevel','error','-i',input,'-vn','-c:a','libmp3lame','-b:a','128k',output]
        : ['-y','-loglevel','error','-i',input,'-vf','scale=iw*min(1\\,1280/iw):ih*min(1\\,1280/iw)','-c:v','libx264','-crf','28','-c:a','aac','-b:a','96k',output];
      if (c === 'compress') args[args.indexOf('c:v')] = '-c:v';
      execFileSync('/usr/bin/ffmpeg', args, { timeout: 120000 });
      await client.message.send(chat, { type: c === 'tomp3' ? 'audio' : 'video', media: output, mimetype: c === 'tomp3' ? 'audio/mpeg' : 'video/mp4', caption: '✅ Danma Bot' }, { quote: event });
    } catch (e) { return send(`❌ ${c} gagal: ${e.message.slice(0, 140)}`); }
    finally { for (const f of [input, output]) if (fs.existsSync(f)) fs.unlinkSync(f); }
    return;
  }
  if (c === 'toimg' || c === 'togif') {
    const picked = mediaOf(event);
    if (!picked?.message?.stickerMessage) return send(`Reply sticker dengan ${PREFIX}${c}`);
    event = picked.event;
    const id = `sticker_${Date.now()}`;
    const input = path.join(TMP, `${id}.webp`);
    const output = path.join(TMP, `${id}.${c === 'toimg' ? 'png' : 'mp4'}`);
    try {
      await send('⏳ Mengonversi sticker...');
      const bytes = await client.message.downloadBytes(event, { maxBytes: 12 * 1024 * 1024 });
      if (!bytes?.length) throw new Error('media kosong');
      fs.writeFileSync(input, bytes);
      const args = c === 'toimg'
        ? ['-y', '-loglevel', 'error', '-i', input, '-frames:v', '1', '-vf', 'scale=1024:1024:force_original_aspect_ratio=decrease,pad=1024:1024:(ow-iw)/2:(oh-ih)/2:color=white', '-c:v', 'png', output]
        : ['-y', '-loglevel', 'error', '-i', input, '-t', '10', '-vf', 'fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=white', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output];
      execFileSync('/usr/bin/ffmpeg', args, { timeout: 60000, maxBuffer: 1024 * 1024 });
      const result = c === 'toimg'
        ? await client.message.send(chat, { type: 'image', media: output, mimetype: 'image/png', caption: '✅ Sticker → gambar' }, { quote: event })
        : await client.message.send(chat, { type: 'video', media: output, mimetype: 'video/mp4', gifPlayback: true, caption: '✅ Sticker → GIF' }, { quote: event });
      return result;
    } catch (e) { return send(`❌ Konversi sticker gagal: ${e.message.slice(0, 160)}`); }
    finally { for (const file of [input, output]) if (fs.existsSync(file)) fs.unlinkSync(file); }
  }
  if (c === 'sticker' || c === 's') {
    const picked = mediaOf(event);
    if (!picked) return send(`Reply gambar/video dengan ${PREFIX}sticker`);
    event = picked.event;
    const id = `sticker_${Date.now()}`;
    const input = path.join(TMP, `${id}.bin`), output = path.join(TMP, `${id}.webp`);
    try {
      const bytes = await client.message.downloadBytes(event, { maxBytes: 12 * 1024 * 1024 });
      fs.writeFileSync(input, bytes);
      execFileSync('/usr/bin/ffmpeg', ['-y', '-loglevel', 'error', '-i', input, '-frames:v', '1', '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000', '-c:v', 'libwebp', '-q:v', '75', output], { timeout: 30000 });
      return await client.message.send(chat, { type: 'sticker', media: output, mimetype: 'image/webp' }, { quote: event });
    } catch (e) { return send(`❌ Sticker gagal: ${e.message.slice(0, 160)}`); }
    finally { for (const file of [input, output]) if (fs.existsSync(file)) fs.unlinkSync(file); }
  }
  if (['sa', 'stcaudio', 'saudio'].includes(c)) {
    const picked = mediaOf(event);
    if (!picked?.message?.videoMessage) return send(`Reply video bersuara dengan ${PREFIX}sa`);
    event = picked.event;
    const id = `sa_${Date.now()}`;
    const input = path.join(TMP, `${id}.mp4`);
    const webp = path.join(TMP, `${id}.webp`);
    const audio = path.join(TMP, `${id}.ogg`);
    try {
      await send('⏳ Membuat sticker audio...');
      const bytes = await client.message.downloadBytes(event, { maxBytes: 20 * 1024 * 1024 });
      fs.writeFileSync(input, bytes);
      execFileSync('/usr/bin/ffmpeg', ['-y','-loglevel','error','-i',input,'-t','10','-an','-vf','fps=10,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p','-c:v','libwebp_anim','-lossless','0','-q:v','55','-loop','0','-vsync','0','-f','webp',webp], { timeout: 60000 });
      execFileSync('/usr/bin/ffmpeg', ['-y','-loglevel','error','-i',input,'-t','10','-vn','-c:a','libopus','-b:a','64k','-ar','48000','-ac','1','-f','ogg',audio], { timeout: 30000 });
      const [stk, aud] = await Promise.all([
        client.message.upload(webp, { type: 'image', mimetype: 'image/webp' }),
        client.message.upload(audio, { type: 'audio', mimetype: 'audio/ogg; codecs=opus' }),
      ]);
      const audioBytes = require('zapo-js').proto.Message.AudioMessage.encode({ ...aud, mimetype: 'audio/ogg; codecs=opus', ptt: true }).finish();
      const field = (n, b) => { const v=[]; let x=(n<<3)|2; while(x>127){v.push((x&127)|128);x>>>=7;}v.push(x); let l=b.length; while(l>127){v.push((l&127)|128);l>>>=7;}v.push(l); return Uint8Array.from([...v,...b]); };
      const result = { ...stk, mimetype:'image/webp', isAnimated:true, $unknowns:[field(26,audioBytes)] };
      await client.message.send(chat, { stickerMessage: result }, { quote: event });
      return send('✅ Sticker audio selesai.');
    } catch (e) { return send(`❌ Sticker audio gagal: ${e.message.slice(0, 180)}`); }
    finally { for (const f of [input, webp, audio]) if (fs.existsSync(f)) fs.unlinkSync(f); }
  }
  return send(`❓ Command tidak dikenal: ${c}\nKetik ${PREFIX}menu`);
}
async function handleDelete(client, event, saved) {
  if (!data.antiDelete[saved.chat]) return;
  const author = saved.sender || event.protocolMessage?.key?.participant || event.message?.protocolMessage?.key?.participant || 'unknown';
  if (author.endsWith('@g.us') || author === 'unknown') return;
  const tag = author.includes('@') ? `@${author.split('@')[0]}` : author;
  const content = saved.body || '[media/pesan tanpa teks]';
  await client.message.send(saved.chat, `✦ *ANTI-DELETE* ✦\n\n👤 ${tag}\n📝 ${content}`, { mentions: author.includes('@') ? [author] : [] });
}
function getRecentMessage(id) { return recentMessages.get(id); }
async function publicSocialProfile(url) {
  const response = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; DanmaBot/1.0)' }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`akses publik HTTP ${response.status}`);
  const html = await response.text();
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (host === 'tiktok.com') {
    const detail = html.match(/"webapp\.user-detail":([\s\S]{0,30000}?)(?:,"shareMeta"|\}\}<\/script>)/)?.[1] || '';
    const pick = (key) => {
      const m = detail.match(new RegExp(`"${key}":(?:"((?:\\\\.|[^"\\\\])*)"|(\\d+))`));
      return (m?.[1] ?? m?.[2] ?? '').replace(/\\u002F/g, '/').replace(/\\n/g, '\\n');
    };
    const nickname = pick('nickname');
    const uniqueId = pick('uniqueId');
    if (!nickname && !uniqueId) throw new Error('profil TikTok tidak terbaca');
    const createdTs = Number(pick('createTime'));
    const stats = {
      followers: pick('followerCount'), following: pick('followingCount'), hearts: pick('heartCount') || pick('heart'),
      videos: pick('videoCount'), friends: pick('friendCount'),
    };
    return {
      platform: 'TIKTOK', title: nickname ? `${nickname} (@${uniqueId})` : `@${uniqueId}`,
      userId: pick('id'), description: pick('signature') || 'Tidak tersedia', region: pick('region') || pick('regionCode'),
      language: pick('language'), created: createdTs ? new Date(createdTs * 1000).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '',
      ...stats, avatar: pick('avatarLarger') || pick('avatarMedium'), url,
    };
  }
  const meta = (name) => { const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']*)["']`, 'i'); return html.match(re)?.[1]?.replace(/&amp;/g, '&').trim() || ''; };
  const title = meta('og:title') || html.match(/<title[^>]*>([^<]+)</i)?.[1]?.trim() || 'Profil publik';
  const description = meta('og:description') || meta('description') || 'Tidak tersedia';
  return { platform: host.split('.')[0].toUpperCase(), title: title.slice(0, 160), description: description.slice(0, 300), avatar: meta('og:image'), url };
}
async function downloadTikTokFallback(url, id) {
  const response = await fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`fallback HTTP ${response.status}`);
  const payload = await response.json();
  const mediaUrl = payload?.data?.hdplay || payload?.data?.play;
  if (!payload?.data || payload.code !== 0 || !mediaUrl) throw new Error(payload?.msg || 'TikTok tidak dapat diakses anonim');
  const media = await fetch(mediaUrl, { signal: AbortSignal.timeout(120000) });
  if (!media.ok) throw new Error(`media HTTP ${media.status}`);
  const file = path.join(TMP, `${id}_${String(payload.data.title || 'tiktok').replace(/[^a-z0-9 _-]/gi, '').trim().slice(0, 80) || 'tiktok'}.mp4`);
  fs.writeFileSync(file, Buffer.from(await media.arrayBuffer()));
  return file;
}
module.exports = { handleMessage, handleGroupEvent, handleDelete, getRecentMessage };
